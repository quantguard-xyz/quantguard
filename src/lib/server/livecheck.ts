import "server-only";
import { checkHost, type CheckOutput } from "@/lib/probe/check";
import { normalizeHost } from "@/lib/probe/hostname";
import { hybridSupported } from "@/lib/probe/tlsprobe";
import { OPT_OUT } from "@/config/hosts";
import type { Store } from "@/lib/server/store";

/*
 * The live check behind /check: one host, three handshakes from this server, never written on chain. A result is cached
 * for 10 minutes per host (in the shared store when configured, else per server instance), so the site cannot be used to
 * hit one host over and over; concurrent requests for the same host share one check.
 */

export const CACHE_SEC = 600;

export type LiveResult = CheckOutput & { cached: boolean; at: number; vantage: string; runtime: Runtime };
export type Runtime = { node: string; openssl: string; hybrid: boolean };

export const runtimeInfo = (): Runtime => ({ node: process.versions.node, openssl: process.versions.openssl, hybrid: hybridSupported() });

export function vantage(): string {
  // VERCEL_REGION on Vercel; HOSTING_REGION (e.g. "Singapore") when self-hosted.
  const region = process.env.VERCEL_REGION ?? process.env.HOSTING_REGION;
  return region ? `this site's server (hosting region ${region})` : "this site's server";
}

const memory = new Map<string, { at: number; value: CheckOutput }>();
const flying = new Map<string, Promise<CheckOutput>>();

export async function liveCheck(input: string, store: Store | null, runFresh: () => Promise<boolean>): Promise<LiveResult | { refused: string; status: number }> {
  const n = normalizeHost(input);
  const rt = runtimeInfo();
  if (!n.ok) return { ok: false, host: String(input ?? "").slice(0, 80), reason: n.reason, stage: "input", cached: false, at: Date.now(), vantage: vantage(), runtime: rt };
  if (OPT_OUT.includes(n.host)) return { ok: false, host: n.host, reason: "The operator of this host asked not to be checked.", stage: "input", cached: false, at: Date.now(), vantage: vantage(), runtime: rt };
  const key = `check:${n.host}`;
  const mem = memory.get(n.host);
  if (mem && Date.now() - mem.at < CACHE_SEC * 1000) return { ...mem.value, cached: true, at: mem.at, vantage: vantage(), runtime: rt };
  if (store) {
    const raw = await store.get(key).catch(() => null);
    if (raw) {
      try {
        const v = JSON.parse(raw) as { at: number; value: CheckOutput };
        memory.set(n.host, v);
        return { ...v.value, cached: true, at: v.at, vantage: vantage(), runtime: rt };
      } catch {
        // stale format: run again
      }
    }
  }
  const busy = flying.get(n.host);
  if (busy) return { ...(await busy), cached: true, at: Date.now(), vantage: vantage(), runtime: rt };
  if (!(await runFresh())) return { refused: "Live checks are busy right now (a site-wide limit protects the hosts we check). Try again in a minute.", status: 429 };
  const p = checkHost(n.host).finally(() => flying.delete(n.host));
  flying.set(n.host, p);
  const value = await p;
  const at = Date.now();
  if (memory.size > 2_000) memory.clear();
  memory.set(n.host, { at, value });
  if (store && value.ok) await store.setEx(key, JSON.stringify({ at, value }), CACHE_SEC).catch(() => undefined);
  return { ...value, cached: false, at, vantage: vantage(), runtime: rt };
}

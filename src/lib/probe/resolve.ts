import { promises as dns } from "node:dns";
import { isIP } from "node:net";
import { isPublicIp } from "./ipguard";

/*
 * Resolves a host to the address we will connect to, with the DNS-rebinding rule: EVERY A/AAAA record must be a public
 * address, otherwise the host is refused; the connection then goes to that exact address (pinned), never through a
 * second lookup. Default source is DNS-over-HTTPS to Google Public DNS by IP (some networks, including the machine this
 * was built on, rewrite answers for crypto hosts); the system resolver is the fallback when DoH is not reachable.
 */

export type Resolved = { ok: true; address: string; family: 4 | 6; all: string[]; via: "doh" | "system" } | { ok: false; reason: string };

const DOH = "https://8.8.8.8/resolve";
const DOH_TIMEOUT_MS = 3_000;

type DohAnswer = { Status: number; Answer?: { type: number; data: string }[] };

async function doh(host: string, type: "A" | "AAAA", fetchImpl: typeof fetch): Promise<string[] | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), DOH_TIMEOUT_MS);
  try {
    const r = await fetchImpl(`${DOH}?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: ctl.signal, cache: "no-store" });
    if (!r.ok) return null;
    const body = (await r.json()) as DohAnswer;
    if (body.Status === 3) return []; // NXDOMAIN
    if (body.Status !== 0) return null;
    const want = type === "A" ? 1 : 28;
    return (body.Answer ?? []).filter((a) => a.type === want).map((a) => a.data.trim()).filter((a) => isIP(a) === (type === "A" ? 4 : 6));
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function system(host: string): Promise<{ v4: string[]; v6: string[] }> {
  const [v4, v6] = await Promise.all([dns.resolve4(host).catch(() => [] as string[]), dns.resolve6(host).catch(() => [] as string[])]);
  return { v4, v6 };
}

export async function resolveHost(host: string, opts: { mode?: "doh" | "system"; fetchImpl?: typeof fetch } = {}): Promise<Resolved> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  let v4: string[] | null = null;
  let v6: string[] | null = null;
  let via: "doh" | "system" = "doh";
  if (opts.mode !== "system") {
    [v4, v6] = await Promise.all([doh(host, "A", fetchImpl), doh(host, "AAAA", fetchImpl)]);
  }
  if (v4 === null || v6 === null) {
    via = "system";
    const s = await system(host);
    v4 = s.v4;
    v6 = s.v6;
  }
  const all = [...v4, ...v6];
  if (all.length === 0) return { ok: false, reason: "The name does not resolve to any address (no A or AAAA record)." };
  const blocked = all.filter((a) => !isPublicIp(a));
  if (blocked.length) return { ok: false, reason: "The name resolves to a private or reserved address, so it is not checked." };
  const address = v4[0] ?? v6[0];
  return { ok: true, address, family: isIP(address) === 6 ? 6 : 4, all, via };
}

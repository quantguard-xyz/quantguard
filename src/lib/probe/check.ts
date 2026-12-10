import { classify } from "../qg/classify";
import { ZERO32, RESULT } from "../qg/leaf";
import type { BundleEntry } from "../qg/bundle";
import type { Hex } from "viem";
import { normalizeHost } from "./hostname";
import { resolveHost, type Resolved } from "./resolve";
import { handshake, hybridSupported, type HandshakeOutcome, type ModeName } from "./tlsprobe";

/*
 * One full check of one host: validate the name, resolve it (every address public, then pin one), run the three
 * handshakes one after another on port 443, classify. Used by /api/check (server-side, one visitor request) and by the
 * prober (daily rounds). Nothing here retries: one handshake per mode.
 */

export type CheckOutput =
  | { ok: true; entry: BundleEntry; resolvedVia: "doh" | "system"; addresses: string[] }
  | { ok: false; host: string; reason: string; stage: "input" | "dns" | "runtime" };

export type CheckDeps = {
  resolve?: (host: string) => Promise<Resolved>;
  shake?: (address: string, host: string, mode: ModeName) => Promise<HandshakeOutcome>;
  now?: () => number;
};

export async function checkHost(input: string, deps: CheckDeps = {}): Promise<CheckOutput> {
  const n = normalizeHost(input);
  if (!n.ok) return { ok: false, host: String(input ?? "").slice(0, 80), reason: n.reason, stage: "input" };
  if (!deps.shake && !hybridSupported()) {
    return { ok: false, host: n.host, reason: "This server's TLS library cannot offer X25519MLKEM768 (needs OpenSSL 3.5+), so no check was run.", stage: "runtime" };
  }
  const r = await (deps.resolve ?? ((h: string) => resolveHost(h)))(n.host);
  if (!r.ok) return { ok: false, host: n.host, reason: r.reason, stage: "dns" };
  const shake = deps.shake ?? ((a: string, h: string, m: ModeName) => handshake(a, h, m));
  const checkedAt = Math.floor((deps.now ?? Date.now)() / 1000);
  const hybridOnly = await shake(r.address, n.host, "hybridOnly");
  const classicalOnly = await shake(r.address, n.host, "classicalOnly");
  const browserLike = await shake(r.address, n.host, "browserLike");
  const c = classify({ hybridOnly, classicalOnly, browserLike });
  const main = browserLike.ok ? browserLike : hybridOnly.ok ? hybridOnly : classicalOnly;
  const strip = (o: HandshakeOutcome) => ({ ok: o.ok, ms: o.ms, ...(o.protocol ? { protocol: o.protocol } : {}), ...(o.group ? { group: o.group } : {}), ...(o.error ? { error: o.error } : {}) });
  const entry: BundleEntry = {
    host: n.host,
    ip: r.address,
    result: c.result,
    modes: c.modes,
    group: c.group,
    tls: c.tls,
    cipher: c.result === RESULT.UNREACHABLE ? "" : main.cipher ?? "",
    certFp: (c.result === RESULT.UNREACHABLE ? ZERO32 : (main.certFp as Hex | undefined) ?? ZERO32) as Hex,
    checkedAt,
    detail: { hybridOnly: strip(hybridOnly), classicalOnly: strip(classicalOnly), browserLike: strip(browserLike) },
  };
  return { ok: true, entry, resolvedVia: r.via, addresses: r.all };
}

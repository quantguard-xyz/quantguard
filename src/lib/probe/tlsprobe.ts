import tls from "node:tls";
import { createHash } from "node:crypto";
import { GROUP } from "../qg/leaf";
import { groupFromNodeName } from "../qg/classify";
import type { ModeOutcome } from "../qg/bundle";

/*
 * One TLS handshake to a pinned address on port 443, with SNI and normal certificate validation. Each check runs three:
 *   hybridOnly     offers only X25519MLKEM768 (TLS 1.3 only)            → completes only if the server supports hybrid
 *   classicalOnly  offers only X25519, P-256, P-384 (TLS 1.3 only)      → completes if classical TLS 1.3 works
 *   browserLike    offers X25519MLKEM768, X25519, P-256, P-384, TLS 1.2+ → what a current browser would negotiate
 * Node reports classical groups through getEphemeralKeyInfo() but returns an empty object for the hybrid group. In the
 * browser-like offer X25519MLKEM768 is the only non-elliptic-curve group offered, so an empty answer on a completed
 * TLS 1.3 handshake means X25519MLKEM768 was negotiated. Needs Node built with OpenSSL 3.5 or newer.
 */

export const OFFERS = {
  hybridOnly: { groups: "X25519MLKEM768", minVersion: "TLSv1.3" as const },
  classicalOnly: { groups: "X25519:P-256:P-384", minVersion: "TLSv1.3" as const },
  browserLike: { groups: "X25519MLKEM768:X25519:P-256:P-384", minVersion: "TLSv1.2" as const },
};
export type ModeName = keyof typeof OFFERS;

/** True when this runtime's OpenSSL can offer X25519MLKEM768. */
export function hybridSupported(): boolean {
  try {
    tls.createSecureContext({ ecdhCurve: "X25519MLKEM768" });
    return true;
  } catch {
    return false;
  }
}

export type HandshakeOutcome = ModeOutcome & { cipher?: string; certFp?: string };

export function handshake(
  address: string,
  servername: string,
  mode: ModeName,
  opts: { timeoutMs?: number; port?: number; ca?: string | Buffer } = {},
): Promise<HandshakeOutcome> {
  const offer = OFFERS[mode];
  const started = Date.now();
  const timeoutMs = opts.timeoutMs ?? 5_000;
  return new Promise((resolve) => {
    let settled = false;
    const done = (o: HandshakeOutcome, socket?: tls.TLSSocket) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (socket && !socket.destroyed) socket.destroy();
      resolve(o);
    };
    let socket: tls.TLSSocket;
    try {
      socket = tls.connect({
        host: address,
        port: opts.port ?? 443,
        servername,
        ecdhCurve: offer.groups,
        minVersion: offer.minVersion,
        maxVersion: "TLSv1.3",
        ALPNProtocols: ["http/1.1"],
        rejectUnauthorized: true,
        ...(opts.ca ? { ca: opts.ca } : {}),
      });
    } catch (e) {
      resolve({ ok: false, ms: 0, error: (e as Error).message.slice(0, 120) });
      return;
    }
    const timer = setTimeout(() => done({ ok: false, ms: Date.now() - started, error: "timeout" }, socket), timeoutMs);
    socket.once("secureConnect", () => {
      const ms = Date.now() - started;
      const protocol = socket.getProtocol() ?? undefined;
      const eph = socket.getEphemeralKeyInfo() as { name?: string } | null;
      let group = 0;
      if (mode === "hybridOnly") group = GROUP.X25519MLKEM768;
      else if (eph && eph.name) group = groupFromNodeName(eph.name);
      else if (protocol === "TLSv1.3" && mode === "browserLike") group = GROUP.X25519MLKEM768;
      const cert = socket.getPeerCertificate();
      const certFp = cert?.raw ? `0x${createHash("sha256").update(cert.raw).digest("hex")}` : undefined;
      // Handshake only: no HTTP request is sent, the connection closes right after the server's Finished.
      done({ ok: true, ms, protocol, group, cipher: socket.getCipher()?.standardName ?? socket.getCipher()?.name, certFp }, socket);
    });
    socket.once("error", (e: NodeJS.ErrnoException) => done({ ok: false, ms: Date.now() - started, error: errorText(e) }, socket));
  });
}

function errorText(e: NodeJS.ErrnoException): string {
  const code = e.code ?? "";
  if (/HANDSHAKE_FAILURE|NO_SHARED|ILLEGAL_PARAMETER|INSUFFICIENT_SECURITY/i.test(code)) return "handshake refused for this offer";
  if (/PROTOCOL_VERSION|UNSUPPORTED_PROTOCOL|WRONG_VERSION/i.test(code)) return "protocol version refused";
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS_CERT_ALTNAME/i.test(code)) return `certificate not valid (${code})`;
  if (code === "ECONNREFUSED") return "connection refused on port 443";
  if (code === "ECONNRESET") return "connection reset";
  if (code === "EHOSTUNREACH" || code === "ENETUNREACH") return "address not reachable";
  return (code || e.message || "error").slice(0, 120);
}

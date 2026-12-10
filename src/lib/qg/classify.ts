import { GROUP, MODE, RESULT, TLS, type ResultCode } from "./leaf";
import type { ModeOutcome } from "./bundle";

/*
 * Turns three handshakes into one result:
 *   green  (HYBRID)      the handshake that offers ONLY X25519MLKEM768 completed: the server accepts hybrid key exchange
 *   yellow (CLASSICAL)   TLS 1.3 works, but the hybrid-only handshake was refused
 *   red    (OLD_TLS)     the server completed TLS 1.2 or older only
 *   grey   (UNREACHABLE) no handshake completed (DNS, refused, timeout, certificate not valid, ...) — never red
 * `group` is the group the browser-like offer actually negotiated, kept as a separate fact: a server can accept hybrid
 * and still pick X25519 for a browser-like offer, and the result page says so.
 */
export function classify(d: { hybridOnly: ModeOutcome; classicalOnly: ModeOutcome; browserLike: ModeOutcome }): {
  result: ResultCode;
  modes: number;
  group: number;
  tls: number;
} {
  const modes = (d.hybridOnly.ok ? MODE.HYBRID_ONLY : 0) | (d.classicalOnly.ok ? MODE.CLASSICAL_ONLY : 0) | (d.browserLike.ok ? MODE.BROWSER_LIKE : 0);
  const b = d.browserLike;
  const bTls = b.ok ? protocolCode(b.protocol) : 0;
  const group = b.ok ? b.group ?? 0 : d.hybridOnly.ok ? GROUP.X25519MLKEM768 : d.classicalOnly.ok ? d.classicalOnly.group ?? 0 : 0;
  if (d.hybridOnly.ok) return { result: RESULT.HYBRID, modes, group, tls: TLS.TLS13 };
  if (d.classicalOnly.ok || bTls === TLS.TLS13) return { result: RESULT.CLASSICAL, modes, group, tls: TLS.TLS13 };
  if (b.ok) return { result: RESULT.OLD_TLS, modes, group, tls: bTls };
  return { result: RESULT.UNREACHABLE, modes, group: 0, tls: 0 };
}

export function protocolCode(p?: string): number {
  switch (p) {
    case "TLSv1.3":
      return TLS.TLS13;
    case "TLSv1.2":
      return TLS.TLS12;
    case "TLSv1.1":
      return 0x0302;
    case "TLSv1":
      return 0x0301;
    default:
      return 0;
  }
}

/** Node reports classical groups by OpenSSL name; map them to IANA ids. */
export function groupFromNodeName(name?: string): number {
  switch (name) {
    case "X25519":
      return GROUP.x25519;
    case "prime256v1":
    case "P-256":
      return GROUP.secp256r1;
    case "secp384r1":
    case "P-384":
      return GROUP.secp384r1;
    default:
      return 0;
  }
}

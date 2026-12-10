import { bytesToHex, hexToBytes, type Hex } from "viem";
import { hostHash, type Leaf, type ResultCode } from "./leaf";

/*
 * The round bundle: every result of one round, the prober's ML-DSA-44 signature and where it ran, as JSON compressed
 * with deflate-raw and prefixed with one version byte. It travels as calldata of QguardLedger.postRound; the contract
 * stores only its keccak256. The browser reads the transaction input back from the chain and decodes it here.
 * CompressionStream / DecompressionStream exist in every current browser and in Node, so one code path serves both.
 */

export const BUNDLE_VERSION = 1;
/** Decoded bundles larger than this are refused (a compressed bundle can expand a lot). */
export const MAX_DECODED = 1_000_000;

export type ModeOutcome = { ok: boolean; ms: number; protocol?: string; group?: number; error?: string };

export type BundleEntry = {
  host: string;
  ip: string;
  result: ResultCode;
  modes: number;
  group: number;
  tls: number;
  cipher: string;
  certFp: Hex;
  checkedAt: number;
  detail: { hybridOnly: ModeOutcome; classicalOnly: ModeOutcome; browserLike: ModeOutcome };
};

export type Bundle = {
  v: number;
  chainId: number;
  ledger: Hex;
  prober: Hex;
  window: number;
  /** Free text the operator sets: where the prober runs (city/provider). Not verified by anyone. */
  vantage: string;
  /** Prober software and runtime (Node, OpenSSL). */
  software: string;
  root: Hex;
  count: number;
  entries: BundleEntry[];
  /** ML-DSA-44 signature over roundDigest(...), hex. */
  sig: Hex;
};

export function entryLeaf(e: BundleEntry): Leaf {
  return { hostHash: hostHash(e.host), result: e.result, modes: e.modes, group: e.group, tlsVersion: e.tls, certFp: e.certFp, checkedAt: e.checkedAt };
}

async function pump(input: Uint8Array, stream: CompressionStream | DecompressionStream, cap: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(input as unknown as BufferSource).then(() => writer.close()).catch(() => undefined);
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > cap) {
      await reader.cancel().catch(() => undefined);
      throw new Error("bundle too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function encodeBundle(b: Bundle): Promise<Hex> {
  const json = new TextEncoder().encode(JSON.stringify(b));
  const packed = await pump(json, new CompressionStream("deflate-raw"), 10 * MAX_DECODED);
  const out = new Uint8Array(packed.length + 1);
  out[0] = BUNDLE_VERSION;
  out.set(packed, 1);
  return bytesToHex(out);
}

export async function decodeBundle(data: Hex): Promise<Bundle> {
  const bytes = hexToBytes(data);
  if (bytes.length < 2 || bytes[0] !== BUNDLE_VERSION) throw new Error("unknown bundle version");
  const raw = await pump(bytes.subarray(1), new DecompressionStream("deflate-raw"), MAX_DECODED);
  const parsed = JSON.parse(new TextDecoder().decode(raw)) as Bundle;
  if (!parsed || parsed.v !== BUNDLE_VERSION || !Array.isArray(parsed.entries)) throw new Error("malformed bundle");
  return parsed;
}

import { encodeAbiParameters, keccak256, toBytes, type Hex } from "viem";

/*
 * Result encoding shared by the prober, the site, the browser verifier and contracts/src/QguardLedger.sol.
 * Any change here must change the contract's leafHash/roundDigest too; tests pin both sides to the same vectors.
 */

export const RESULT = { UNREACHABLE: 0, OLD_TLS: 1, CLASSICAL: 2, HYBRID: 3 } as const;
export type ResultCode = (typeof RESULT)[keyof typeof RESULT];

export const RESULT_LABEL: Record<ResultCode, string> = {
  0: "No handshake",
  1: "Older TLS",
  2: "Classical key exchange",
  3: "Hybrid post-quantum key exchange",
};
/** Short traffic-light word used in chips. */
export const RESULT_TONE: Record<ResultCode, "grey" | "red" | "yellow" | "green"> = { 0: "grey", 1: "red", 2: "yellow", 3: "green" };

/** IANA "TLS Supported Groups" registry values for the groups this project names. */
export const GROUP = {
  NONE: 0,
  secp256r1: 23,
  secp384r1: 24,
  x25519: 29,
  SecP256r1MLKEM768: 0x11eb,
  X25519MLKEM768: 0x11ec,
} as const;
export const GROUP_NAME: Record<number, string> = {
  0: "none",
  23: "P-256 (secp256r1)",
  24: "P-384 (secp384r1)",
  29: "X25519",
  0x11eb: "SecP256r1MLKEM768",
  0x11ec: "X25519MLKEM768",
};
export const groupName = (id: number) => GROUP_NAME[id] ?? `group 0x${id.toString(16).padStart(4, "0")}`;

export const TLS = { NONE: 0, TLS12: 0x0303, TLS13: 0x0304 } as const;
export const tlsName = (v: number) => (v === 0x0304 ? "TLS 1.3" : v === 0x0303 ? "TLS 1.2" : v === 0x0302 ? "TLS 1.1" : v === 0x0301 ? "TLS 1.0" : v ? `0x${v.toString(16)}` : "none");

/** Bits of Leaf.modes: which of the three handshakes completed. */
export const MODE = { HYBRID_ONLY: 1, CLASSICAL_ONLY: 2, BROWSER_LIKE: 4 } as const;

export type Leaf = {
  hostHash: Hex;
  result: ResultCode;
  modes: number;
  group: number;
  tlsVersion: number;
  certFp: Hex;
  checkedAt: number;
};

export const ZERO32 = `0x${"0".repeat(64)}` as Hex;

/** keccak256 of the lower-case host name, exactly as stored in a leaf. */
export function hostHash(host: string): Hex {
  return keccak256(toBytes(host.toLowerCase()));
}

/** Same as QguardLedger.leafHash(window, leaf). */
export function leafHash(window: bigint | number, l: Leaf): Hex {
  const inner = keccak256(
    encodeAbiParameters(
      [
        { type: "uint64" },
        { type: "bytes32" },
        { type: "uint8" },
        { type: "uint8" },
        { type: "uint16" },
        { type: "uint16" },
        { type: "bytes32" },
        { type: "uint64" },
      ],
      [BigInt(window), l.hostHash, l.result, l.modes, l.group, l.tlsVersion, l.certFp, BigInt(l.checkedAt)],
    ),
  );
  return keccak256(inner);
}

export const ROUND_TAG = keccak256(toBytes("QGUARD_ROUND_V1"));

/** Same as QguardLedger.roundDigest: what a prober signs with ML-DSA-44 for one round. */
export function roundDigest(args: { chainId: number; ledger: Hex; prober: Hex; window: bigint | number; root: Hex; count: number }): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, { type: "uint256" }, { type: "address" }, { type: "address" }, { type: "uint64" }, { type: "bytes32" }, { type: "uint16" }],
      [ROUND_TAG, BigInt(args.chainId), args.ledger, args.prober, BigInt(args.window), args.root, args.count],
    ),
  );
}

/** One UTC day, as in QguardLedger.WINDOW. */
export const WINDOW_SEC = 86_400;
export const windowOf = (unixSec: number) => Math.floor(unixSec / WINDOW_SEC);
export const windowStart = (w: number) => new Date(w * WINDOW_SEC * 1000);

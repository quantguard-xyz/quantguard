import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { bytesToHex, hexToBytes, type Hex } from "viem";
import { encodeBundle, entryLeaf, type Bundle, type BundleEntry } from "./bundle";
import { leafHash, roundDigest } from "./leaf";
import { merkleRoot } from "./merkle";

/*
 * Builds one signed round from a list of check results: leaves → root → digest → ML-DSA-44 signature → bundle bytes.
 * The secret key never leaves the caller (the prober process); this function only receives it to sign.
 */
export async function buildRound(args: {
  chainId: number;
  ledger: Hex;
  prober: Hex;
  window: number;
  vantage: string;
  software: string;
  entries: BundleEntry[];
  secretKey: Uint8Array;
}): Promise<{ bundle: Bundle; bundleBytes: Hex; root: Hex; count: number; digest: Hex }> {
  if (args.entries.length === 0) throw new Error("a round needs at least one result");
  const hosts = new Set(args.entries.map((e) => e.host));
  if (hosts.size !== args.entries.length) throw new Error("a host appears twice in one round");
  const root = merkleRoot(args.entries.map((e) => leafHash(args.window, entryLeaf(e))));
  const count = args.entries.length;
  const digest = roundDigest({ chainId: args.chainId, ledger: args.ledger, prober: args.prober, window: args.window, root, count });
  const sig = bytesToHex(ml_dsa44.sign(hexToBytes(digest), args.secretKey));
  const bundle: Bundle = {
    v: 1,
    chainId: args.chainId,
    ledger: args.ledger,
    prober: args.prober,
    window: args.window,
    vantage: args.vantage.slice(0, 80),
    software: args.software.slice(0, 80),
    root,
    count,
    entries: args.entries,
    sig,
  };
  return { bundle, bundleBytes: await encodeBundle(bundle), root, count, digest };
}

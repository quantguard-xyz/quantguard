import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { hexToBytes, keccak256, type Hex } from "viem";
import { entryLeaf, type Bundle } from "./bundle";
import { leafHash, roundDigest, WINDOW_SEC } from "./leaf";
import { merkleRoot } from "./merkle";

/*
 * The browser check of one anchored round. Every input comes from the chain: the round struct (QguardLedger.round),
 * the postRound transaction's calldata (the bundle) and the prober's published key (ProberRegistered calldata/log).
 * Nothing is taken from this site's server. The ML-DSA-44 check runs here, in the browser; the contract never sees it.
 */

export type OnChainRound = {
  id: number;
  prober: Hex;
  window: number;
  count: number;
  root: Hex;
  pkHash: Hex;
  bundleHash: Hex;
};

export type Step = { id: string; label: string; ok: boolean; detail: string };

export function verifyRound(args: {
  chainId: number;
  ledger: Hex;
  round: OnChainRound;
  bundleBytes: Hex;
  bundle: Bundle;
  publicKey: Hex;
  graceSec?: number;
}): { ok: boolean; steps: Step[] } {
  const { round, bundle } = args;
  const grace = args.graceSec ?? 3600;
  const steps: Step[] = [];
  const push = (id: string, label: string, ok: boolean, detail: string) => steps.push({ id, label, ok, detail });

  const bh = keccak256(args.bundleBytes);
  push("bundle-hash", "The bundle read from the transaction is the one anchored", bh === round.bundleHash.toLowerCase(), `keccak256 = ${bh}`);

  const pkh = keccak256(args.publicKey);
  push("key", "The public key is the prober's key in force for this round", pkh === round.pkHash.toLowerCase() && hexToBytes(args.publicKey).length === 1312, `keccak256(key) = ${pkh}`);

  const sameHeader =
    bundle.chainId === args.chainId &&
    bundle.ledger.toLowerCase() === args.ledger.toLowerCase() &&
    bundle.prober.toLowerCase() === round.prober.toLowerCase() &&
    bundle.window === round.window &&
    bundle.count === round.count &&
    bundle.root.toLowerCase() === round.root.toLowerCase() &&
    bundle.entries.length === round.count;
  push("header", "Bundle header matches the anchored round (chain, ledger, prober, window, count, root)", sameHeader, `${bundle.entries.length} results in the bundle, ${round.count} anchored`);

  let root: Hex | null = null;
  try {
    root = merkleRoot(bundle.entries.map((e) => leafHash(round.window, entryLeaf(e))));
  } catch {
    root = null;
  }
  push("root", "Merkle root recomputed from every result equals the anchored root", root !== null && root === round.root.toLowerCase(), root ?? "could not build the tree");

  const start = round.window * WINDOW_SEC;
  const inWindow = bundle.entries.every((e) => e.checkedAt >= start - grace && e.checkedAt < start + WINDOW_SEC + grace);
  push("time", "Every check time falls inside the round's day", inWindow, new Date(start * 1000).toISOString().slice(0, 10));

  const digest = roundDigest({ chainId: args.chainId, ledger: args.ledger, prober: round.prober, window: round.window, root: round.root, count: round.count });
  let sigOk = false;
  try {
    sigOk = ml_dsa44.verify(hexToBytes(bundle.sig), hexToBytes(digest), hexToBytes(args.publicKey));
  } catch {
    sigOk = false;
  }
  push("signature", "ML-DSA-44 signature (FIPS 204) over the round digest is valid — checked in this browser", sigOk, `digest ${digest}`);

  return { ok: steps.every((s) => s.ok), steps };
}

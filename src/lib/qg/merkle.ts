import { concatHex, keccak256, type Hex } from "viem";

/*
 * Round tree, identical to QguardLedger.verify: parents are keccak256 of the two children in ascending order
 * (sorted pairs), and an odd node at the end of a level is carried up unchanged. Leaves are already double-hashed
 * (see leafHash), so a leaf can never be confused with an inner node.
 */

const pair = (a: Hex, b: Hex): Hex => (BigInt(a) < BigInt(b) ? keccak256(concatHex([a, b])) : keccak256(concatHex([b, a])));

export function buildLevels(leaves: Hex[]): Hex[][] {
  if (leaves.length === 0) throw new Error("empty tree");
  const levels: Hex[][] = [leaves.map((l) => l.toLowerCase() as Hex)];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1];
    const next: Hex[] = [];
    for (let i = 0; i < cur.length; i += 2) next.push(i + 1 < cur.length ? pair(cur[i], cur[i + 1]) : cur[i]);
    levels.push(next);
  }
  return levels;
}

export const merkleRoot = (leaves: Hex[]): Hex => {
  const levels = buildLevels(leaves);
  return levels[levels.length - 1][0];
};

export function merkleProof(leaves: Hex[], index: number): Hex[] {
  if (index < 0 || index >= leaves.length) throw new Error("index out of range");
  const levels = buildLevels(leaves);
  const proof: Hex[] = [];
  let i = index;
  for (let d = 0; d < levels.length - 1; d++) {
    const level = levels[d];
    const sibling = i % 2 === 0 ? i + 1 : i - 1;
    if (sibling < level.length) proof.push(level[sibling]);
    i = Math.floor(i / 2);
  }
  return proof;
}

export function verifyProof(proof: Hex[], root: Hex, leaf: Hex): boolean {
  let h = leaf.toLowerCase() as Hex;
  for (const s of proof) h = pair(h, s.toLowerCase() as Hex);
  return h === root.toLowerCase();
}

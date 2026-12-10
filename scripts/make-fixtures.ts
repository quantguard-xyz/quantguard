// Writes contracts/test/fixtures/vectors.json: leaves, root, proofs and the round digest computed by the TypeScript code,
// so the Solidity tests can check that QguardLedger computes the very same values. Deterministic.
import { writeFileSync, mkdirSync } from "node:fs";
import { keccak256, toBytes, type Hex } from "viem";
import { hostHash, leafHash, roundDigest, RESULT, GROUP, TLS, MODE, ZERO32 } from "../src/lib/qg/leaf";
import { merkleProof, merkleRoot } from "../src/lib/qg/merkle";
import { entryLeaf, type BundleEntry } from "../src/lib/qg/bundle";

const window = 20432;
const t0 = window * 86400 + 7200;
const mk = (host: string, result: number, group: number, tls: number, modes: number, i: number): BundleEntry => ({
  host, ip: "203.0.114.1", result: result as BundleEntry["result"], modes, group, tls, cipher: "TLS_AES_128_GCM_SHA256",
  certFp: result ? keccak256(toBytes(`cert-${host}`)) : ZERO32, checkedAt: t0 + i * 7,
  detail: { hybridOnly: { ok: false, ms: 0 }, classicalOnly: { ok: false, ms: 0 }, browserLike: { ok: false, ms: 0 } },
});
const entries = [
  mk("rpc.vector-one.org", RESULT.HYBRID, GROUP.X25519MLKEM768, TLS.TLS13, 7, 0),
  mk("explorer.vector-two.org", RESULT.CLASSICAL, GROUP.x25519, TLS.TLS13, MODE.CLASSICAL_ONLY | MODE.BROWSER_LIKE, 1),
  mk("bridge.vector-three.org", RESULT.OLD_TLS, GROUP.secp256r1, TLS.TLS12, MODE.BROWSER_LIKE, 2),
  mk("app.vector-four.org", RESULT.UNREACHABLE, 0, 0, 0, 3),
  mk("api.vector-five.org", RESULT.HYBRID, GROUP.X25519MLKEM768, TLS.TLS13, 7, 4),
];
const leaves = entries.map((e) => leafHash(window, entryLeaf(e)));
const root = merkleRoot(leaves);
const ledger = "0x00000000000000000000000000000000000a11ce" as Hex;
const prober = "0x00000000000000000000000000000000000b0b00" as Hex;
const out = {
  window,
  entries,
  solLeaves: entries.map((e) => ({ hostHash: hostHash(e.host), result: e.result, modes: e.modes, group: e.group, tlsVersion: e.tls, certFp: e.certFp, checkedAt: e.checkedAt })),
  hostHashes: entries.map((e) => hostHash(e.host)),
  leaves,
  root,
  proofs: leaves.map((_, i) => merkleProof(leaves, i)),
  digest: { chainId: 4663, ledger, prober, window, root, count: entries.length, value: roundDigest({ chainId: 4663, ledger, prober, window, root, count: entries.length }) },
};
mkdirSync(new URL("../contracts/test/fixtures/", import.meta.url), { recursive: true });
writeFileSync(new URL("../contracts/test/fixtures/vectors.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log("root", root);

// A 40-result round with a real ML-DSA-44 signature, used by the fork test to measure postRound gas with a bundle of
// realistic size. The key is derived from a public string: tests only.
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { bytesToHex } from "viem";
import { buildRound } from "../src/lib/qg/buildRound";
const keys = ml_dsa44.keygen(keccak256(toBytes("quantguard fork-test key, public, tests only"), "bytes"));
const forty: BundleEntry[] = Array.from({ length: 40 }, (_, i) => {
  const r = [RESULT.HYBRID, RESULT.CLASSICAL, RESULT.CLASSICAL, RESULT.OLD_TLS, RESULT.UNREACHABLE][i % 5];
  return {
    ...mk(`host-${i}.chain-service-${i % 7}.org`, r, r === RESULT.HYBRID ? GROUP.X25519MLKEM768 : r ? GROUP.x25519 : 0, r === RESULT.OLD_TLS ? TLS.TLS12 : r ? TLS.TLS13 : 0, r === RESULT.HYBRID ? 7 : r === RESULT.CLASSICAL ? 6 : r ? 4 : 0, i),
    ip: `203.0.114.${i + 10}`,
    detail: { hybridOnly: { ok: r === RESULT.HYBRID, ms: 40 + i, ...(r === RESULT.HYBRID ? {} : { error: "handshake refused for this offer" }) }, classicalOnly: { ok: r >= RESULT.CLASSICAL, ms: 38 + i }, browserLike: { ok: r !== RESULT.UNREACHABLE, ms: 45 + i, protocol: r === RESULT.OLD_TLS ? "TLSv1.2" : "TLSv1.3", group: r === RESULT.HYBRID ? GROUP.X25519MLKEM768 : GROUP.x25519 } },
  };
});
const fork = await buildRound({ chainId: 4663, ledger: "0x0000000000000000000000000000000000000000", prober: "0x0000000000000000000000000000000000000000", window: 0, vantage: "fork test", software: "node", entries: forty, secretKey: keys.secretKey });
writeFileSync(new URL("../contracts/test/fixtures/round40.json", import.meta.url), JSON.stringify({ root: fork.root, count: fork.count, bundle: fork.bundleBytes, pk: bytesToHex(keys.publicKey) }) + "\n");
console.log("round40 bundle bytes", (fork.bundleBytes.length - 2) / 2);

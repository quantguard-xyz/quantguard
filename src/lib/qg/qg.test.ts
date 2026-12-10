import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { bytesToHex, hexToBytes, keccak256, toBytes, type Hex } from "viem";
import { createHash } from "node:crypto";
import { merkleProof, merkleRoot, verifyProof } from "./merkle";
import { hostHash, leafHash, RESULT, GROUP, TLS, MODE, ZERO32 } from "./leaf";
import { decodeBundle, encodeBundle, entryLeaf, type BundleEntry } from "./bundle";
import { buildRound } from "./buildRound";
import { verifyRound } from "./verifyRound";
import { classify } from "./classify";

const acvp = JSON.parse(readFileSync(new URL("./fixtures/acvp-mldsa44.json", import.meta.url), "utf8")) as {
  keygen: { tcId: number; seed: string; pk: string; skSha256: string }[];
  sigver: { tcId: number; pk: string; message: string; context: string; signature: string; testPassed: boolean; reason: string }[];
};

test("ML-DSA-44 keyGen: all 25 NIST ACVP vectors reproduce pk and sk", () => {
  assert.equal(acvp.keygen.length, 25);
  for (const v of acvp.keygen) {
    const { publicKey, secretKey } = ml_dsa44.keygen(hexToBytes(`0x${v.seed}`));
    assert.equal(bytesToHex(publicKey).slice(2), v.pk, `tc ${v.tcId} pk`);
    assert.equal(createHash("sha256").update(secretKey).digest("hex"), v.skSha256, `tc ${v.tcId} sk`);
  }
});

test("ML-DSA-44 sigVer: all 15 NIST ACVP vectors (pure, with context) give the expected verdict", () => {
  assert.equal(acvp.sigver.length, 15);
  for (const v of acvp.sigver) {
    const ok = ml_dsa44.verify(hexToBytes(`0x${v.signature}`), hexToBytes(`0x${v.message}`), hexToBytes(`0x${v.pk}`), { context: hexToBytes(`0x${v.context}` as Hex) });
    assert.equal(ok, v.testPassed, `tc ${v.tcId}: ${v.reason}`);
  }
});

const leafs = (n: number) => Array.from({ length: n }, (_, i) => keccak256(toBytes(`leaf-${i}`)));

test("Merkle: every proof verifies for sizes 1..33, and a wrong leaf does not", () => {
  for (let n = 1; n <= 33; n++) {
    const ls = leafs(n);
    const root = merkleRoot(ls);
    for (let i = 0; i < n; i++) assert.ok(verifyProof(merkleProof(ls, i), root, ls[i]), `n=${n} i=${i}`);
    assert.equal(verifyProof(merkleProof(ls, 0), root, keccak256(toBytes("other"))), n === 0);
  }
  assert.equal(merkleRoot([leafs(1)[0]]), leafs(1)[0]);
});

function entry(host: string, result: number, checkedAt: number): BundleEntry {
  const d = {
    hybridOnly: { ok: result === RESULT.HYBRID, ms: 40 },
    classicalOnly: { ok: result >= RESULT.CLASSICAL, ms: 38 },
    browserLike: { ok: result !== RESULT.UNREACHABLE, ms: 41, protocol: result === RESULT.OLD_TLS ? "TLSv1.2" : "TLSv1.3", group: result === RESULT.HYBRID ? GROUP.X25519MLKEM768 : GROUP.x25519 },
  };
  const c = classify(d);
  return { host, ip: "203.0.114.9", result: c.result, modes: c.modes, group: c.group, tls: c.tls, cipher: "TLS_AES_128_GCM_SHA256", certFp: result ? keccak256(toBytes(host)) : ZERO32, checkedAt, detail: d };
}

const CHAIN = 4663;
const LEDGER = "0x00000000000000000000000000000000000a11ce" as Hex;
const PROBER = "0x00000000000000000000000000000000000b0b00" as Hex;
const WINDOW = 20432;
const T0 = WINDOW * 86400 + 3600;
const keys = ml_dsa44.keygen(keccak256(toBytes("quantguard test key, public, tests only"), "bytes"));

async function signedRound() {
  const entries = [entry("a.example.org", RESULT.HYBRID, T0), entry("b.example.org", RESULT.CLASSICAL, T0 + 5), entry("c.example.org", RESULT.OLD_TLS, T0 + 9), entry("d.example.org", RESULT.UNREACHABLE, T0 + 20)];
  const r = await buildRound({ chainId: CHAIN, ledger: LEDGER, prober: PROBER, window: WINDOW, vantage: "test", software: "test", entries, secretKey: keys.secretKey });
  const onchain = { id: 1, prober: PROBER, window: WINDOW, count: r.count, root: r.root, pkHash: keccak256(keys.publicKey), bundleHash: keccak256(r.bundleBytes) };
  return { r, onchain };
}

test("classify: the four classes from the three handshakes", () => {
  assert.equal(entry("x.org", RESULT.HYBRID, 1).result, RESULT.HYBRID);
  assert.equal(entry("x.org", RESULT.CLASSICAL, 1).result, RESULT.CLASSICAL);
  assert.equal(entry("x.org", RESULT.OLD_TLS, 1).result, RESULT.OLD_TLS);
  assert.equal(entry("x.org", RESULT.UNREACHABLE, 1).result, RESULT.UNREACHABLE);
  // Server accepts hybrid but picks X25519 for a browser-like offer: green, and the negotiated group stays X25519.
  const c = classify({ hybridOnly: { ok: true, ms: 1 }, classicalOnly: { ok: true, ms: 1 }, browserLike: { ok: true, ms: 1, protocol: "TLSv1.3", group: GROUP.x25519 } });
  assert.equal(c.result, RESULT.HYBRID);
  assert.equal(c.group, GROUP.x25519);
  // A timeout is grey, never red.
  assert.equal(classify({ hybridOnly: { ok: false, ms: 5000, error: "timeout" }, classicalOnly: { ok: false, ms: 5000, error: "timeout" }, browserLike: { ok: false, ms: 5000, error: "timeout" } }).result, RESULT.UNREACHABLE);
  assert.equal(c.modes, MODE.HYBRID_ONLY | MODE.CLASSICAL_ONLY | MODE.BROWSER_LIKE);
  assert.equal(c.tls, TLS.TLS13);
});

test("bundle: encode → decode round trip is exact", async () => {
  const { r } = await signedRound();
  const back = await decodeBundle(r.bundleBytes);
  assert.deepEqual(back, r.bundle);
  await assert.rejects(decodeBundle(`0x02${r.bundleBytes.slice(4)}` as Hex));
});

test("round verification: an untouched round passes every step", async () => {
  const { r, onchain } = await signedRound();
  const v = verifyRound({ chainId: CHAIN, ledger: LEDGER, round: onchain, bundleBytes: r.bundleBytes, bundle: await decodeBundle(r.bundleBytes), publicKey: bytesToHex(keys.publicKey) });
  assert.ok(v.ok, JSON.stringify(v.steps.filter((s) => !s.ok)));
  assert.equal(v.steps.length, 6);
});

test("round verification: one changed result, one flipped signature byte, a foreign key, another chain — each fails", async () => {
  const { r, onchain } = await signedRound();
  const pk = bytesToHex(keys.publicKey);
  // 1. Change one result in the decoded bundle (and re-encode, as an attacker serving a different bundle would).
  const tampered = structuredClone(r.bundle);
  tampered.entries[1].result = RESULT.HYBRID;
  const tBytes = await encodeBundle(tampered);
  const v1 = verifyRound({ chainId: CHAIN, ledger: LEDGER, round: onchain, bundleBytes: tBytes, bundle: tampered, publicKey: pk });
  assert.equal(v1.ok, false);
  assert.equal(v1.steps.find((s) => s.id === "root")!.ok, false);
  assert.equal(v1.steps.find((s) => s.id === "bundle-hash")!.ok, false);
  // 2. One byte of the signature flipped.
  const s2 = structuredClone(r.bundle);
  const sig = hexToBytes(s2.sig);
  sig[100] ^= 1;
  s2.sig = bytesToHex(sig);
  const v2 = verifyRound({ chainId: CHAIN, ledger: LEDGER, round: onchain, bundleBytes: r.bundleBytes, bundle: s2, publicKey: pk });
  assert.equal(v2.steps.find((s) => s.id === "signature")!.ok, false);
  // 3. A different ML-DSA key.
  const other = ml_dsa44.keygen(new Uint8Array(32).fill(7));
  const v3 = verifyRound({ chainId: CHAIN, ledger: LEDGER, round: onchain, bundleBytes: r.bundleBytes, bundle: r.bundle, publicKey: bytesToHex(other.publicKey) });
  assert.equal(v3.steps.find((s) => s.id === "key")!.ok, false);
  assert.equal(v3.steps.find((s) => s.id === "signature")!.ok, false);
  // 4. The same round claimed for another chain id.
  const v4 = verifyRound({ chainId: 1, ledger: LEDGER, round: onchain, bundleBytes: r.bundleBytes, bundle: r.bundle, publicKey: pk });
  assert.equal(v4.ok, false);
});

test("round build refuses a host listed twice", async () => {
  await assert.rejects(buildRound({ chainId: CHAIN, ledger: LEDGER, prober: PROBER, window: WINDOW, vantage: "", software: "", entries: [entry("a.org", 3, T0), entry("a.org", 2, T0)], secretKey: keys.secretKey }));
});

test("shared vector with contracts/test/fixtures/vectors.json (written by npm run fixtures)", async () => {
  const fx = JSON.parse(readFileSync(new URL("../../../contracts/test/fixtures/vectors.json", import.meta.url), "utf8"));
  const e = fx.entries as BundleEntry[];
  const leaves = e.map((x) => leafHash(fx.window, entryLeaf(x)));
  assert.deepEqual(leaves, fx.leaves);
  assert.equal(merkleRoot(leaves), fx.root);
  assert.equal(hostHash(e[0].host), fx.hostHashes[0]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { keccak256 } from "viem";
import { windowPlan } from "./run.ts";
import { keysConfigured, loadGasKey, loadSigner } from "./keys.ts";

const DAY = 86_400;

test("windowPlan: same day, first hour of the next day, then refused", () => {
  const start = 20_000 * DAY + 5 * 3600;
  assert.deepEqual(windowPlan(start, start + 60), { window: 20_000, ok: true });
  assert.equal(windowPlan(start, 20_001 * DAY + 3599).ok, true);
  assert.equal(windowPlan(start, 20_001 * DAY + 3600).ok, false);
  assert.equal(windowPlan(start, 20_002 * DAY).ok, false);
});

test("key files: unset, missing, readable by others, then accepted", () => {
  const dir = mkdtempSync(join(tmpdir(), "qg-keys-"));
  const sk = join(dir, "p.seed");
  const gas = join(dir, "g.key");
  assert.equal(keysConfigured({}).ok, false);
  assert.match((keysConfigured({ QUANTGUARD_PROBER_SK_PATH: sk, QUANTGUARD_PROBER_GAS_KEY_PATH: gas }) as { reason: string }).reason, /does not exist/);
  writeFileSync(sk, "11".repeat(32) + "\n");
  writeFileSync(gas, "0x" + "22".repeat(32) + "\n");
  chmodSync(sk, 0o644);
  chmodSync(gas, 0o600);
  assert.match((keysConfigured({ QUANTGUARD_PROBER_SK_PATH: sk, QUANTGUARD_PROBER_GAS_KEY_PATH: gas }) as { reason: string }).reason, /chmod 600/);
  chmodSync(sk, 0o600);
  assert.deepEqual(keysConfigured({ QUANTGUARD_PROBER_SK_PATH: sk, QUANTGUARD_PROBER_GAS_KEY_PATH: gas }), { ok: true });
  const s = loadSigner(sk);
  assert.equal((s.publicKey.length - 2) / 2, 1312);
  assert.equal(s.keyHash, keccak256(s.publicKey));
  assert.equal(loadSigner(sk).publicKey, s.publicKey, "same seed, same key");
  assert.equal(loadGasKey(gas), "0x" + "22".repeat(32));
});

test("key files with the wrong format are refused without echoing them", () => {
  const dir = mkdtempSync(join(tmpdir(), "qg-keys-"));
  const bad = join(dir, "bad");
  writeFileSync(bad, "not a key");
  assert.throws(() => loadSigner(bad), (e: Error) => /64 hex/.test(e.message) && !e.message.includes("not a key"));
  assert.throws(() => loadGasKey(bad), (e: Error) => /0x followed by 64 hex/.test(e.message) && !e.message.includes("not a key"));
});

test("a contract refusal is reported by its error name", async () => {
  const { describeError } = await import("./run.ts");
  const { toFunctionSelector } = await import("viem");
  const sel = toFunctionSelector("AlreadyRegistered()");
  assert.equal(describeError(new Error(`Execution reverted with reason: custom error ${sel}.\nRaw Call Arguments: ...`)), "QguardLedger refused: AlreadyRegistered");
  assert.equal(describeError(new Error("socket hang up\nmore")), "socket hang up");
});

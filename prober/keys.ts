/*
 * The prober's two keys live in files on the operator's machine. The code only ever receives their PATHS through the
 * environment and never prints, logs or sends their contents:
 *   QUANTGUARD_PROBER_SK_PATH        64 hex characters (optionally 0x-prefixed): the 32-byte ML-DSA-44 key-generation seed.
 *   QUANTGUARD_PROBER_GAS_KEY_PATH   0x + 64 hex characters: the secp256k1 key of the prober's address. This address is the
 *                                    prober in QguardLedger: it registers (locking the 0.005 ETH bond) and posts rounds.
 */
import { readFileSync, statSync } from "node:fs";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { keccak256, toHex } from "viem";

export type KeyStatus = { ok: true } | { ok: false; reason: string };

export function keyPaths(env: Record<string, string | undefined> = process.env) {
  return { sk: env.QUANTGUARD_PROBER_SK_PATH?.trim() || "", gas: env.QUANTGUARD_PROBER_GAS_KEY_PATH?.trim() || "" };
}

/** Describes problems with a key file without reading more than its size and mode. */
function checkFile(path: string, label: string): string | null {
  if (!path) return `${label} is not set`;
  try {
    const st = statSync(path);
    if (!st.isFile()) return `${label} does not point at a file`;
    if ((st.mode & 0o077) !== 0) return `${label} is readable by other users; run chmod 600 on it`;
    return null;
  } catch {
    return `${label} points at a file that does not exist`;
  }
}

export function keysConfigured(env: Record<string, string | undefined> = process.env): KeyStatus {
  const p = keyPaths(env);
  const problem = checkFile(p.sk, "QUANTGUARD_PROBER_SK_PATH") ?? checkFile(p.gas, "QUANTGUARD_PROBER_GAS_KEY_PATH");
  return problem ? { ok: false, reason: problem } : { ok: true };
}

const HEX64 = /^(0x)?[0-9a-fA-F]{64}$/;

/** Loads the ML-DSA-44 signer. Returns the public key and the secret key bytes for buildRound; nothing is printed. */
export function loadSigner(path: string) {
  const raw = readFileSync(path, "utf8").trim();
  if (!HEX64.test(raw)) throw new Error("QUANTGUARD_PROBER_SK_PATH: the file must hold 64 hex characters (the ML-DSA-44 seed).");
  const seed = Uint8Array.from(Buffer.from(raw.replace(/^0x/, ""), "hex"));
  const { publicKey, secretKey } = ml_dsa44.keygen(seed);
  seed.fill(0);
  return { publicKey: toHex(publicKey), keyHash: keccak256(publicKey), secretKey };
}

export function loadGasKey(path: string): `0x${string}` {
  const raw = readFileSync(path, "utf8").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(raw)) throw new Error("QUANTGUARD_PROBER_GAS_KEY_PATH: the file must hold 0x followed by 64 hex characters.");
  return raw as `0x${string}`;
}

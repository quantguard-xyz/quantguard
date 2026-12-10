/*
 * Operator tool: creates a NEW ML-DSA-44 prober key on this machine.
 *   npm run prober:keygen -- /absolute/path/to/quantguard-prober.seed
 * Writes the seed (mode 600, refuses to overwrite) and <path>.pub with the public key, then prints only the key hash.
 * Keep the seed private and backed up offline. The site and the contract only ever see the public key.
 */
import { closeSync, existsSync, openSync, writeFileSync, writeSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { keccak256, toHex } from "viem";

const path = process.argv[2];
if (!path || !path.startsWith("/")) {
  console.error("Give an absolute path for the new seed file.");
  process.exit(2);
}
if (existsSync(path) || existsSync(`${path}.pub`)) {
  console.error("A file already exists at that path; nothing was written.");
  process.exit(2);
}
const seed = randomBytes(32);
const fd = openSync(path, "wx", 0o600);
writeSync(fd, seed.toString("hex") + "\n");
closeSync(fd);
const { publicKey } = ml_dsa44.keygen(Uint8Array.from(seed));
seed.fill(0);
writeFileSync(`${path}.pub`, toHex(publicKey) + "\n", { flag: "wx", mode: 0o644 });
console.log(JSON.stringify({ wrote: [path, `${path}.pub`], publicKeyBytes: publicKey.length, keyHash: keccak256(publicKey) }));

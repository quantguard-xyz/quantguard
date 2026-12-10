#!/usr/bin/env node
// Copies the compiled QguardLedger ABI and creation bytecode from contracts/out into src/lib/contracts, for the site, the
// prober, the local deploy script and verify-deployment. Run after `forge build` in contracts/.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const art = JSON.parse(readFileSync(join(root, "contracts", "out", "QguardLedger.sol", "QguardLedger.json"), "utf8"));
mkdirSync(join(root, "src", "lib", "contracts"), { recursive: true });
writeFileSync(join(root, "src", "lib", "contracts", "ledger-abi.json"), JSON.stringify(art.abi) + "\n");
const bytecode = art.bytecode.object;
const sha256 = createHash("sha256").update(Buffer.from(bytecode.slice(2), "hex")).digest("hex");
writeFileSync(join(root, "src", "lib", "contracts", "bytecode.json"), JSON.stringify({ QguardLedger: bytecode, sha256 }) + "\n");
console.log(`QguardLedger ${(bytecode.length - 2) / 2} B creation code, sha256 ${sha256}`);

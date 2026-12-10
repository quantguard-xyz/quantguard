#!/usr/bin/env node
// Checks a QguardLedger deployment against this repository, using only the chain:
//   node scripts/verify-deployment.mjs --ledger 0x… --tx 0x…
// 1. chain id is 4663; 2. the creation transaction carries exactly this repo's compiled QguardLedger creation code (no
// constructor arguments) and created exactly that address; 3. the runtime code is non-empty; 4. the constants read from the
// contract (bond, delay, window, limits) equal the ones the site states; 5. it holds no ETH beyond the probers' bonds.
// RPC: VERIFY_RPC_URL if set (any URL), otherwise the official Robinhood Chain RPC resolved over DNS-over-HTTPS.
// Exit code 0 only when every check passes.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { decodeFunctionResult, encodeFunctionData, getAddress } from "viem";
import { rpc as rhRpc } from "./rhrpc.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith("--") ? [...acc, [v.slice(2), all[i + 1]]] : acc), []));
const URL_ = process.env.VERIFY_RPC_URL;
const rpc = URL_
  ? async (method, params = []) => {
      const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json());
      if (r.error) throw new Error(r.error.message);
      return r.result;
    }
  : rhRpc;
const art = JSON.parse(readFileSync(new URL("../src/lib/contracts/bytecode.json", import.meta.url)));
const abi = JSON.parse(readFileSync(new URL("../src/lib/contracts/ledger-abi.json", import.meta.url)));
const chainWanted = Number(args.chain ?? 4663);

let failed = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
};
const read = async (to, functionName, a = []) => decodeFunctionResult({ abi, functionName, data: await rpc("eth_call", [{ to, data: encodeFunctionData({ abi, functionName, args: a }) }, "latest"]) });

const ledger = args.ledger && getAddress(args.ledger);
if (!ledger || !args.tx) {
  console.log("usage: verify-deployment.mjs --ledger 0x… --tx 0x…");
  process.exit(2);
}
const sha = createHash("sha256").update(Buffer.from(art.QguardLedger.slice(2), "hex")).digest("hex");
check("bytecode.json sha256 matches its recorded value", sha === art.sha256, sha);
const chainId = Number(BigInt(await rpc("eth_chainId")));
check(`chain id ${chainWanted}`, chainId === chainWanted, `got ${chainId}`);
const code = (await rpc("eth_getCode", [ledger, "latest"])) ?? "0x";
check("ledger has code", code.length > 2, `${(code.length - 2) / 2} bytes`);
const tx = await rpc("eth_getTransactionByHash", [args.tx]);
const rc = await rpc("eth_getTransactionReceipt", [args.tx]);
check("creation tx created this ledger", !!rc && rc.status === "0x1" && rc.contractAddress && getAddress(rc.contractAddress) === ledger, rc?.contractAddress ?? "no receipt");
check("creation code equals this repo's QguardLedger exactly", (tx?.input ?? "").toLowerCase() === art.QguardLedger.toLowerCase(), `${(art.QguardLedger.length - 2) / 2} bytes compiled`);
const want = { BOND: 5_000_000_000_000_000n, BOND_DELAY: 604_800n, WINDOW: 86_400n, GRACE: 3_600n, MAX_COUNT: 512n, PK_LENGTH: 1312n };
for (const [k, v] of Object.entries(want)) {
  const got = BigInt(await read(ledger, k));
  check(`${k} = ${v}`, got === v, `read ${got}`);
}
const bal = BigInt(await rpc("eth_getBalance", [ledger, "latest"]));
const bonded = BigInt(await read(ledger, "totalBonded"));
check("balance equals the sum of bonds", bal === bonded, `balance ${bal}, bonded ${bonded}`);
console.log(`\nroundCount ${await read(ledger, "roundCount")}, disputeCount ${await read(ledger, "disputeCount")}`);
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);

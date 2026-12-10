#!/usr/bin/env node
// Local chain only: deploys QguardLedger to an anvil node started with --chain-id 4663 and prints the address, block and
// transaction as JSON (for NEXT_PUBLIC_QGUARD_LOCAL_LEDGER / _BLOCK in an end-to-end build). Uses anvil's well-known first
// dev account; refuses any RPC that is not on localhost.
//   node scripts/deploy-anvil.mjs http://127.0.0.1:4982
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync } from "node:fs";

const url = process.argv[2] ?? "http://127.0.0.1:4982";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("local RPC only");
const ANVIL_DEV_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"; // anvil default account 0 (public)
const chain = { id: 4663, name: "anvil-4663", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [url] } } };
const account = privateKeyToAccount(ANVIL_DEV_KEY);
const pub = createPublicClient({ chain, transport: http(url) });
const wallet = createWalletClient({ chain, transport: http(url), account });
const art = JSON.parse(readFileSync(new URL("../src/lib/contracts/bytecode.json", import.meta.url)));
const abi = JSON.parse(readFileSync(new URL("../src/lib/contracts/ledger-abi.json", import.meta.url)));
const tx = await wallet.deployContract({ abi, bytecode: art.QguardLedger });
const r = await pub.waitForTransactionReceipt({ hash: tx });
if (r.status !== "success") throw new Error("deploy failed");
console.log(JSON.stringify({ ledger: r.contractAddress, deployBlock: Number(r.blockNumber), tx, gasUsed: Number(r.gasUsed) }));

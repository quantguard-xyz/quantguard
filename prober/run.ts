/*
 * QuantGuard prober: one pass per invocation, meant for cron once a day on the operator's machine (a VPS is better than a
 * laptop that sleeps):
 *   cd <repo> && QUANTGUARD_PROBER_SK_PATH=… QUANTGUARD_PROBER_GAS_KEY_PATH=… QUANTGUARD_PROBER_VANTAGE="city, provider" npm run prober
 * A pass reads today's window from the chain, skips if this prober already posted it, checks every board host (three TLS
 * handshakes each, one host after another, port 443 only, nothing but a ClientHello is sent), builds the Merkle tree, signs
 * the round digest with ML-DSA-44, verifies its own round exactly as the browser will, runs postRound as an eth_call, sends it
 * with explicit EIP-1559 fees, waits for the receipt and prints ONE JSON line.
 * Flags:
 *   --no-send                 everything except broadcasting (prints the round summary and the eth_call result)
 *   --register "<label>"      publish this ML-DSA key in QguardLedger, locking the 0.005 ETH bond (once per address)
 *   --rotate "<label>"        publish a new key for this address (keeps the bond)
 *   --retire                  stop for good; the bond can be withdrawn 7 days later
 *   --withdraw-bond           return the bond to this address (7 days after --retire)
 * Optional env: QUANTGUARD_RPC_URL (default: the official RPC resolved over DNS-over-HTTPS), QUANTGUARD_LEDGER (override the
 * ledger address from src/config/contracts.ts), QUANTGUARD_PROBER_STATE_DIR (where a copy of each round is written).
 */
import { closeSync, mkdirSync, openSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPublicClient, createWalletClient, custom, decodeErrorResult, encodeFunctionData, formatEther, http, isAddress, keccak256, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import ledgerAbi from "../src/lib/contracts/ledger-abi.json" with { type: "json" };
import { BOARD_HOSTS, OPT_OUT } from "../src/config/hosts.ts";
import { CONTRACTS } from "../src/config/contracts.ts";
import { checkHost } from "../src/lib/probe/check.ts";
import { hybridSupported } from "../src/lib/probe/tlsprobe.ts";
import { buildRound } from "../src/lib/qg/buildRound.ts";
import { decodeBundle, type BundleEntry } from "../src/lib/qg/bundle.ts";
import { verifyRound } from "../src/lib/qg/verifyRound.ts";
import { WINDOW_SEC } from "../src/lib/qg/leaf.ts";
import { rpcRaw } from "../scripts/rhrpc.mjs";
import { keysConfigured, keyPaths, loadGasKey, loadSigner } from "./keys.ts";

const abi = ledgerAbi as never;
const BOND = 5_000_000_000_000_000n;
const GRACE_SEC = 3600;

export function transportFor(env: NodeJS.ProcessEnv) {
  if (env.QUANTGUARD_RPC_URL) return http(env.QUANTGUARD_RPC_URL, { timeout: 45_000 });
  return custom({
    async request({ method, params }) {
      const j = JSON.parse(await rpcRaw(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }))) as { result?: unknown; error?: { message: string; data?: unknown } };
      if (j.error) throw Object.assign(new Error(j.error.message), { data: j.error.data });
      return j.result;
    },
  });
}

/** Which window a pass posts for, given chain time at the start of the pass and at posting time. */
export function windowPlan(startSec: number, nowSec: number): { window: number; ok: boolean; reason?: string } {
  const window = Math.floor(startSec / WINDOW_SEC);
  const nowW = Math.floor(nowSec / WINDOW_SEC);
  if (nowW === window) return { window, ok: true };
  if (nowW === window + 1 && nowSec % WINDOW_SEC < GRACE_SEC) return { window, ok: true };
  return { window, ok: false, reason: "the day ended more than an hour before the round was ready" };
}

/** One run at a time: a lock file in the temp dir, removed when stale (2 h). */
function lock(): () => void {
  const p = join(tmpdir(), "quantguard-prober.lock");
  try {
    if (Date.now() - statSync(p).mtimeMs > 2 * 3600_000) unlinkSync(p);
  } catch {
    // no lock yet
  }
  const fd = openSync(p, "wx");
  closeSync(fd);
  return () => {
    try {
      unlinkSync(p);
    } catch {
      // already gone
    }
  };
}

const out = (o: Record<string, unknown>) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));

async function main() {
  const args = process.argv.slice(2);
  const flag = (n: string) => args.includes(n);
  const value = (n: string) => {
    const i = args.indexOf(n);
    return i >= 0 ? args[i + 1] ?? "" : null;
  };
  const env = process.env;
  const status = keysConfigured(env);
  if (!status.ok) {
    out({ ok: false, error: `prober not configured: ${status.reason}` });
    process.exit(2);
  }
  const ledger = (env.QUANTGUARD_LEDGER || CONTRACTS.ledger) as Hex;
  if (!isAddress(ledger)) {
    out({ ok: false, error: "QguardLedger is not deployed yet (src/config/contracts.ts) and QUANTGUARD_LEDGER is not set" });
    process.exit(2);
  }
  const transport = transportFor(env);
  const client = createPublicClient({ transport });
  const account = privateKeyToAccount(loadGasKey(keyPaths(env).gas));
  const wallet = createWalletClient({ account, transport });
  const signer = loadSigner(keyPaths(env).sk);
  const chainId = await client.getChainId();
  const c = { address: ledger, abi } as const;

  const send = async (functionName: string, fnArgs: unknown[], txValue = 0n) => {
    const data = encodeFunctionData({ abi, functionName, args: fnArgs } as never);
    await client.call({ account: account.address, to: ledger, data, value: txValue });
    const gas = await client.estimateGas({ account: account.address, to: ledger, data, value: txValue });
    const block = await client.getBlock();
    const base = block.baseFeePerGas ?? (await client.getGasPrice());
    const maxFeePerGas = base * 2n + 1n;
    const gasLimit = (gas * 12n) / 10n;
    const balance = await client.getBalance({ address: account.address });
    const need = gasLimit * maxFeePerGas + txValue;
    if (balance < need) throw new Error(`not enough ETH on ${account.address}: has ${formatEther(balance)}, needs up to ${formatEther(need)}`);
    const hash = await wallet.sendTransaction({ to: ledger, data, value: txValue, gas: gasLimit, maxFeePerGas, maxPriorityFeePerGas: 0n, chain: null });
    const rc = await client.waitForTransactionReceipt({ hash, timeout: 180_000 });
    return { hash, status: rc.status, gasUsed: rc.gasUsed, block: rc.blockNumber, balanceAfter: formatEther(await client.getBalance({ address: account.address })) };
  };

  const label = value("--register") ?? value("--rotate");
  if (label !== null) {
    const fn = flag("--register") ? "registerProber" : "rotateKey";
    const r = await send(fn, [signer.publicKey, label.slice(0, 64)], fn === "registerProber" ? BOND : 0n);
    out({ ok: r.status === "success", action: fn, prober: account.address, keyHash: signer.keyHash, ...r });
    return;
  }
  if (flag("--retire")) {
    out({ ok: true, action: "retire", ...(await send("retire", [])) });
    return;
  }
  if (flag("--withdraw-bond")) {
    out({ ok: true, action: "withdrawBond", ...(await send("withdrawBond", [])) });
    return;
  }

  // ---------------------------------------------------------------- daily pass
  if (!hybridSupported()) {
    out({ ok: false, error: `this Node (${process.versions.node}, OpenSSL ${process.versions.openssl}) cannot offer X25519MLKEM768; use Node 22.20+/24.5+` });
    process.exit(2);
  }
  const me = (await client.readContract({ ...c, functionName: "prober", args: [account.address] })) as { pkHash: Hex; keyVersion: bigint; retired: boolean };
  if (Number(me.keyVersion) === 0) {
    out({ ok: false, error: `address ${account.address} is not a registered prober; run with --register "<label>" first` });
    process.exit(2);
  }
  if (me.retired) {
    out({ ok: false, error: "this prober has retired" });
    process.exit(2);
  }
  if (me.pkHash.toLowerCase() !== signer.keyHash.toLowerCase()) {
    out({ ok: false, error: "the ML-DSA key in QUANTGUARD_PROBER_SK_PATH is not the key this address published" });
    process.exit(2);
  }
  const start = Number((await client.getBlock()).timestamp);
  const window = Math.floor(start / WINDOW_SEC);
  const existing = (await client.readContract({ ...c, functionName: "roundOf", args: [account.address, BigInt(window)] })) as bigint;
  if (existing !== 0n) {
    out({ ok: true, posted: false, reason: `already posted round ${existing} for this day`, window });
    return;
  }
  const release = lock();
  try {
    const entries: BundleEntry[] = [];
    const skipped: { host: string; reason: string }[] = [];
    for (const h of BOARD_HOSTS) {
      if (OPT_OUT.includes(h.host)) continue;
      const r = await checkHost(h.host);
      if (r.ok) entries.push(r.entry);
      else skipped.push({ host: h.host, reason: r.reason });
      await new Promise((res) => setTimeout(res, 1500));
    }
    // A host that does not resolve is still a fact for the board: record it as "no handshake" with a zero certificate.
    for (const s of skipped) {
      entries.push({
        host: s.host,
        ip: "",
        result: 0,
        modes: 0,
        group: 0,
        tls: 0,
        cipher: "",
        certFp: `0x${"0".repeat(64)}`,
        checkedAt: Math.floor(Date.now() / 1000),
        detail: { hybridOnly: { ok: false, ms: 0, error: s.reason }, classicalOnly: { ok: false, ms: 0, error: s.reason }, browserLike: { ok: false, ms: 0, error: s.reason } },
      });
    }
    const software = `quantguard-prober/1 node ${process.versions.node} openssl ${process.versions.openssl}`;
    const round = await buildRound({ chainId, ledger, prober: account.address, window, vantage: env.QUANTGUARD_PROBER_VANTAGE || "not stated", software, entries, secretKey: signer.secretKey });
    // Check our own round exactly as a visitor's browser will, before spending gas.
    const self = verifyRound({
      chainId,
      ledger,
      round: { id: 0, prober: account.address, window, count: round.count, root: round.root, pkHash: signer.keyHash, bundleHash: keccak256(round.bundleBytes) },
      bundleBytes: round.bundleBytes,
      bundle: await decodeBundle(round.bundleBytes),
      publicKey: signer.publicKey,
    });
    if (!self.ok) throw new Error(`self-check failed: ${self.steps.filter((s) => !s.ok).map((s) => s.id).join(", ")}`);
    const now = Number((await client.getBlock()).timestamp);
    const plan = windowPlan(start, now);
    if (!plan.ok) throw new Error(plan.reason);
    const tally = [0, 0, 0, 0];
    for (const e of entries) tally[e.result]++;
    const summary = { window, count: round.count, root: round.root, bundleBytes: (round.bundleBytes.length - 2) / 2, hybrid: tally[3], classical: tally[2], oldTls: tally[1], noHandshake: tally[0] };
    if (flag("--no-send")) {
      const data = encodeFunctionData({ abi, functionName: "postRound", args: [BigInt(window), round.root, round.count, round.bundleBytes] } as never);
      await client.call({ account: account.address, to: ledger, data });
      out({ ok: true, posted: false, dryRun: true, ethCall: "accepted", ...summary });
      return;
    }
    const r = await send("postRound", [BigInt(window), round.root, round.count, round.bundleBytes]);
    const dir = env.QUANTGUARD_PROBER_STATE_DIR;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `round-${window}.json`), JSON.stringify({ tx: r.hash, ...summary, bundle: round.bundle }, null, 1));
    }
    out({ ok: r.status === "success", posted: true, prober: account.address, ...summary, ...r });
  } finally {
    release();
  }
}

/** The contract's error name for a revert (e.g. "AlreadyRegistered"), else the first line of the message. */
export function describeError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  const sel = m.match(/custom error (0x[0-9a-fA-F]{8})/)?.[1] ?? (e as { data?: unknown })?.data;
  if (typeof sel === "string" && /^0x[0-9a-fA-F]{8}/.test(sel)) {
    try {
      return `QguardLedger refused: ${decodeErrorResult({ abi, data: sel as Hex }).errorName}`;
    } catch {
      // not one of ours
    }
  }
  return m.split("\n")[0].slice(0, 300);
}

if (process.argv[1] && /prober[\\/]run\.ts$/.test(process.argv[1])) {
  main().catch((e) => {
    out({ ok: false, error: describeError(e) });
    process.exit(1);
  });
}

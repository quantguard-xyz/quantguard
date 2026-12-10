import "server-only";
import { decodeEventLog, decodeFunctionData, keccak256, type Hex } from "viem";
import { CONTRACTS, TEAM_PROBERS, ledgerLive } from "@/config/contracts";
import { LEDGER_ABI } from "@/lib/abi";
import { scanBack, blocksMissing } from "@/lib/logscan";
import { decodeBundle, type Bundle } from "@/lib/qg/bundle";
import { headBlock, logReader, memo, rpc, type RawLog } from "@/lib/server/chainread";

/*
 * Everything the site shows about anchored rounds, read from QguardLedger's events and the postRound calldata. The server only
 * indexes; the browser re-reads the same data from the chain when a visitor verifies a round (/round/[id]).
 */

export type ProberInfo = {
  address: Hex;
  pkHash: Hex;
  keyVersion: number;
  label: string;
  tx: Hex;
  block: number;
  team: boolean;
  teamLabel: string | null;
  vantage: string | null;
  retired: boolean;
};
export type RoundInfo = { id: number; prober: Hex; window: number; root: Hex; count: number; pkHash: Hex; bundleHash: Hex; tx: Hex; block: number };
export type DisputeInfo = { roundA: number; roundB: number; hostHash: Hex; window: number; resultA: number; resultB: number; reporter: Hex; tx: Hex; block: number };

export type LedgerState = {
  deployed: boolean;
  ledger: string;
  head: number | null;
  fromBlock: number;
  missingBlocks: number;
  probers: ProberInfo[];
  rounds: RoundInfo[];
  disputes: DisputeInfo[];
  /** pkHash → the full ML-DSA-44 public key, as emitted in ProberRegistered. */
  keys: Record<string, Hex>;
  readAt: number;
  error: string | null;
};

const EMPTY = (error: string | null = null): LedgerState => ({
  deployed: ledgerLive(),
  ledger: CONTRACTS.ledger,
  head: null,
  fromBlock: CONTRACTS.deployBlock,
  missingBlocks: 0,
  probers: [],
  rounds: [],
  disputes: [],
  keys: {},
  readAt: Date.now(),
  error,
});

function decode(log: RawLog) {
  try {
    return decodeEventLog({ abi: LEDGER_ABI, data: log.data as Hex, topics: log.topics as [Hex, ...Hex[]] }) as unknown as { eventName: string; args: Record<string, unknown> };
  } catch {
    return null;
  }
}

const readState = memo(30_000, async (): Promise<LedgerState> => {
  if (!ledgerLive()) return EMPTY();
  const head = await headBlock();
  const scan = await scanBack(logReader({ address: CONTRACTS.ledger, topics: [] }, 8_000_000), CONTRACTS.deployBlock, head, { maxCalls: 40 });
  const probers = new Map<string, ProberInfo>();
  const rounds: RoundInfo[] = [];
  const disputes: DisputeInfo[] = [];
  const keys: Record<string, Hex> = {};
  const logs = [...scan.logs].sort((a, b) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex)));
  for (const log of logs) {
    const d = decode(log);
    if (!d) continue;
    const block = Number(BigInt(log.blockNumber));
    const tx = log.transactionHash as Hex;
    const a = d.args;
    if (d.eventName === "ProberRegistered") {
      const address = (a.prober as string).toLowerCase() as Hex;
      const team = TEAM_PROBERS.find((t) => t.address.toLowerCase() === address);
      const prev = probers.get(address);
      const pk = a.publicKey as Hex;
      if (typeof pk === "string" && keccak256(pk) === (a.pkHash as string).toLowerCase()) keys[(a.pkHash as string).toLowerCase()] = pk;
      probers.set(address, {
        address,
        pkHash: a.pkHash as Hex,
        keyVersion: Number(a.keyVersion),
        label: String(a.label ?? "").slice(0, 64),
        tx,
        block,
        team: !!team,
        teamLabel: team?.label ?? null,
        vantage: team?.vantage ?? null,
        retired: prev?.retired ?? false,
      });
    } else if (d.eventName === "ProberRetired") {
      const p = probers.get((a.prober as string).toLowerCase());
      if (p) p.retired = true;
    } else if (d.eventName === "RoundPosted") {
      rounds.push({
        id: Number(a.roundId),
        prober: (a.prober as string).toLowerCase() as Hex,
        window: Number(a.window),
        root: a.root as Hex,
        count: Number(a.count),
        pkHash: a.pkHash as Hex,
        bundleHash: a.bundleHash as Hex,
        tx,
        block,
      });
    } else if (d.eventName === "RoundDisputed") {
      disputes.push({
        roundA: Number(a.roundA),
        roundB: Number(a.roundB),
        hostHash: a.hostHash as Hex,
        window: Number(a.window),
        resultA: Number(a.resultA),
        resultB: Number(a.resultB),
        reporter: (a.reporter as string).toLowerCase() as Hex,
        tx,
        block,
      });
    }
  }
  return {
    deployed: true,
    ledger: CONTRACTS.ledger,
    head,
    fromBlock: CONTRACTS.deployBlock,
    missingBlocks: blocksMissing(scan.gaps),
    probers: [...probers.values()],
    rounds: rounds.sort((x, y) => y.id - x.id),
    disputes: disputes.reverse(),
    keys,
    readAt: Date.now(),
    error: scan.stopped ? "The chain's RPC stopped answering part way; some blocks were not read." : null,
  };
});

export async function ledgerState(): Promise<LedgerState> {
  try {
    return await readState("state");
  } catch (e) {
    return EMPTY(e instanceof Error ? "The chain could not be reached." : String(e));
  }
}

/** Bundles are immutable once anchored: keep decoded ones (bounded). */
const bundleCache = new Map<string, { bundle: Bundle; bytes: Hex }>();

/** The bundle of one round, read from its postRound calldata and checked against the anchored hash. */
export async function roundBundle(r: RoundInfo): Promise<{ bundle: Bundle; bytes: Hex } | null> {
  const hit = bundleCache.get(r.tx);
  if (hit) return hit;
  const tx = await rpc<{ input: Hex } | null>("eth_getTransactionByHash", [r.tx]);
  if (!tx?.input) return null;
  let bytes: Hex;
  try {
    const call = decodeFunctionData({ abi: LEDGER_ABI, data: tx.input });
    if (call.functionName !== "postRound") return null;
    bytes = (call.args as readonly unknown[])[3] as Hex;
  } catch {
    return null;
  }
  if (keccak256(bytes) !== r.bundleHash.toLowerCase()) return null;
  try {
    const bundle = await decodeBundle(bytes);
    const out = { bundle, bytes };
    if (bundleCache.size > 400) bundleCache.clear();
    bundleCache.set(r.tx, out);
    return out;
  } catch {
    return null;
  }
}

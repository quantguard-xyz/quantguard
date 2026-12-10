import "server-only";
import type { Hex } from "viem";
import { BOARD_HOSTS, boardHost } from "@/config/hosts";
import { hostHash, RESULT } from "@/lib/qg/leaf";
import type { BundleEntry } from "@/lib/qg/bundle";
import { ledgerState, roundBundle, type LedgerState, type ProberInfo, type RoundInfo } from "@/lib/server/ledger";

/*
 * The daily board: for the newest day (UTC) that has anchored rounds, every host's result from every prober that posted
 * that day. Agreement is counted per host ("N of M probers agree"); "disputed" is only ever said of one host, when a
 * RoundDisputed event names it for that day.
 */

export type BoardCell = { round: number; prober: Hex; team: boolean; vantage: string; entry: BundleEntry };
export type BoardRow = {
  host: string;
  category: string | null;
  what: string | null;
  cells: BoardCell[];
  /** Result most probers saw, or null with no rows. */
  consensus: number | null;
  agree: number;
  total: number;
  /** The team-run probers among `total` (the site says so: agreement between two team probers is not independence). */
  teamOnly: boolean;
  disputed: boolean;
};

export type Board = {
  deployed: boolean;
  window: number | null;
  rounds: RoundInfo[];
  probers: ProberInfo[];
  rows: BoardRow[];
  /** Rounds whose bundle could not be read or did not match the anchored hash. */
  unreadable: number[];
  tally: { hybrid: number; classical: number; oldTls: number; unreachable: number };
  state: Pick<LedgerState, "head" | "readAt" | "error" | "missingBlocks" | "ledger">;
};

export async function readBoard(windowWanted?: number): Promise<Board> {
  const s = await ledgerState();
  const base = { deployed: s.deployed, probers: s.probers, state: { head: s.head, readAt: s.readAt, error: s.error, missingBlocks: s.missingBlocks, ledger: s.ledger } };
  const windows = [...new Set(s.rounds.map((r) => r.window))].sort((a, b) => b - a);
  const window = windowWanted !== undefined && windows.includes(windowWanted) ? windowWanted : windows[0] ?? null;
  const empty = { hybrid: 0, classical: 0, oldTls: 0, unreachable: 0 };
  if (window === null) {
    const rows = BOARD_HOSTS.map((h) => ({ host: h.host, category: h.category, what: h.what, cells: [], consensus: null, agree: 0, total: 0, teamOnly: false, disputed: false }));
    return { ...base, window: null, rounds: [], rows, unreadable: [], tally: empty };
  }
  const rounds = s.rounds.filter((r) => r.window === window).sort((a, b) => a.id - b.id);
  const byProber = new Map(s.probers.map((p) => [p.address, p]));
  const cellsByHost = new Map<string, BoardCell[]>();
  const unreadable: number[] = [];
  for (const r of rounds) {
    const b = await roundBundle(r).catch(() => null);
    if (!b) {
      unreadable.push(r.id);
      continue;
    }
    const p = byProber.get(r.prober);
    for (const e of b.bundle.entries) {
      const list = cellsByHost.get(e.host) ?? [];
      list.push({ round: r.id, prober: r.prober, team: !!p?.team, vantage: b.bundle.vantage, entry: e });
      cellsByHost.set(e.host, list);
    }
  }
  const disputedHosts = new Set(s.disputes.filter((d) => d.window === window).map((d) => d.hostHash.toLowerCase()));
  const hosts = [...new Set([...BOARD_HOSTS.map((h) => h.host), ...cellsByHost.keys()])];
  const tally = { ...empty };
  const rows: BoardRow[] = hosts.map((host) => {
    const cells = cellsByHost.get(host) ?? [];
    const counts = new Map<number, number>();
    for (const c of cells) counts.set(c.entry.result, (counts.get(c.entry.result) ?? 0) + 1);
    let consensus: number | null = null;
    let agree = 0;
    for (const [res, n] of counts) if (n > agree) [consensus, agree] = [res, n];
    if (consensus === RESULT.HYBRID) tally.hybrid++;
    else if (consensus === RESULT.CLASSICAL) tally.classical++;
    else if (consensus === RESULT.OLD_TLS) tally.oldTls++;
    else if (consensus === RESULT.UNREACHABLE) tally.unreachable++;
    const meta = boardHost(host);
    return {
      host,
      category: meta?.category ?? null,
      what: meta?.what ?? null,
      cells,
      consensus,
      agree,
      total: cells.length,
      teamOnly: cells.length > 0 && cells.every((c) => c.team),
      disputed: disputedHosts.has(hostHash(host).toLowerCase()),
    };
  });
  return { ...base, window, rounds, rows: rows.filter((r) => r.total > 0 || boardHost(r.host)), unreadable, tally };
}

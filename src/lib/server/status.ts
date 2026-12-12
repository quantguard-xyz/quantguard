import "server-only";
import { ledgerLive } from "@/config/contracts";
import { ledgerState } from "@/lib/server/ledger";
import type { BoardStatus } from "@/lib/statusCopy";

/*
 * Prober and round counts for state-dependent copy, from the same memoized ledger read the board and /api/proof use (one
 * event scan per 30 s per instance). A failed read with nothing found reports known: false, so callers fall back to wording
 * that is true in every state instead of guessing.
 */
const UNKNOWN: BoardStatus = { known: false, deployed: true, probers: 0, teamProbers: 0, rounds: 0, latestRound: null };
/** A page never waits longer than this on the chain; past it the copy uses the wording that is true in every state. */
const WAIT_MS = 2_500;

export async function boardStatus(): Promise<BoardStatus> {
  if (!ledgerLive()) return { known: true, deployed: false, probers: 0, teamProbers: 0, rounds: 0, latestRound: null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((r) => (timer = setTimeout(() => r(null), WAIT_MS)));
  const s = await Promise.race([ledgerState(), late]).finally(() => clearTimeout(timer));
  if (!s) return UNKNOWN;
  const active = s.probers.filter((p) => !p.retired);
  return {
    known: !s.error || s.rounds.length > 0 || s.probers.length > 0,
    deployed: s.deployed,
    probers: active.length,
    teamProbers: active.filter((p) => p.team).length,
    rounds: s.rounds.length,
    latestRound: s.rounds[0]?.id ?? null,
  };
}

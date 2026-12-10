"use client";

import Link from "next/link";
import { useJson } from "@/lib/useJson";

type Health = { ledgerDeployed: boolean; latestRound: number | null; liveCheck: boolean };

/* Header status: whether the ledger is deployed and the newest anchored round, read from /api/health. */
export function LedgerChip() {
  const { data } = useJson<Health>("/api/health", 120_000);
  if (!data) return <span className="qg-chip grey plain">Reading chain…</span>;
  if (!data.ledgerDeployed) return <span className="qg-chip grey" title="QguardLedger is not deployed yet">Ledger not deployed yet</span>;
  if (!data.latestRound) return <span className="qg-chip grey">No round anchored yet</span>;
  return (
    <Link href={`/round/${data.latestRound}`} className="qg-chip green">
      Round #{data.latestRound}
    </Link>
  );
}

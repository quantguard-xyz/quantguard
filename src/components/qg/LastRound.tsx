"use client";

import Link from "next/link";
import { useJson } from "@/lib/useJson";
import { RoundVerifier } from "@/components/qg/RoundVerifier";

type Health = { ledgerDeployed: boolean; latestRound: number | null };

/* Home: one-click verification of the newest anchored round, or a plain status while there is none. */
export function LastRound() {
  const { data, error } = useJson<Health>("/api/health", 300_000);
  if (!data && !error) return <p className="flex items-center gap-3 text-[14px] text-muted"><span className="qg-spinner" /> Reading the chain…</p>;
  if (!data) return <p className="qg-alert">{error}</p>;
  if (!data.ledgerDeployed)
    return (
      <p className="text-[15px] text-muted" data-testid="ledger-not-deployed">
        QguardLedger is <span className="text-ink">not deployed yet</span>, so there is no anchored round to verify. The live check above already works. Once the ledger is live, this card checks the newest round in your browser: it reads the round with eth_call, reads the bundle from the transaction, recomputes the Merkle root, checks the ML-DSA-44 signature and asks the contract to prove one result.
      </p>
    );
  if (!data.latestRound) return <p className="text-[15px] text-muted">The ledger is deployed; no round has been anchored yet.</p>;
  return (
    <div className="grid gap-3">
      <RoundVerifier id={data.latestRound} compact />
      <Link href={`/round/${data.latestRound}`} className="qg-link text-[14px]">
        Every result and step of round #{data.latestRound}
      </Link>
    </div>
  );
}

import "server-only";
import type { Hex } from "viem";
import { CONTRACTS, EVIDENCE_TXS, ledgerLive } from "@/config/contracts";
import { ledgerState } from "@/lib/server/ledger";
import { memo, rpcBatch } from "@/lib/server/chainread";

export type EvidenceRow = { hash: Hex; label: string; reason: string | null; status: "success" | "reverted" | "unknown"; gasUsed: string | null; block: number | null; feeWei: string | null };

/* Real transactions only: the deployment, registrations, the newest rounds, disputes and listed team transactions. Every gas
 * figure is the receipt's gasUsed; nothing is estimated. */
const read = memo(60_000, async (): Promise<EvidenceRow[]> => {
  if (!ledgerLive()) return [];
  const s = await ledgerState();
  const list: { hash: Hex; label: string; reason: string | null }[] = [];
  if (CONTRACTS.ledgerTx) list.push({ hash: CONTRACTS.ledgerTx as Hex, label: "Deploy QguardLedger", reason: null });
  for (const p of s.probers) list.push({ hash: p.tx, label: `registerProber / rotateKey (${p.label || p.address.slice(0, 10)})`, reason: null });
  for (const r of s.rounds.slice(0, 12)) list.push({ hash: r.tx, label: `postRound #${r.id} (${r.count} results)`, reason: null });
  for (const d of s.disputes.slice(0, 6)) list.push({ hash: d.tx, label: `challengeRound #${d.roundA} vs #${d.roundB}`, reason: null });
  for (const e of EVIDENCE_TXS) list.push({ hash: e.hash as Hex, label: e.label, reason: e.reason });
  const seen = new Set<string>();
  const uniq = list.filter((x) => (seen.has(x.hash) ? false : (seen.add(x.hash), true)));
  const receipts = await rpcBatch<{ status: string; gasUsed: string; blockNumber: string; effectiveGasPrice?: string }>(uniq.map((x) => ({ method: "eth_getTransactionReceipt", params: [x.hash] })));
  return uniq.map((x, i) => {
    const r = receipts[i];
    return {
      ...x,
      status: r ? (r.status === "0x1" ? "success" : "reverted") : "unknown",
      gasUsed: r ? BigInt(r.gasUsed).toString() : null,
      block: r ? Number(BigInt(r.blockNumber)) : null,
      feeWei: r?.effectiveGasPrice ? (BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice)).toString() : null,
    };
  });
});

export const evidenceRows = () => read("e").catch(() => [] as EvidenceRow[]);

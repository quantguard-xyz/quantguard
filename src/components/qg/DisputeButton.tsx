"use client";

import { useState } from "react";
import { encodeFunctionData, type Hex } from "viem";
import { explorerTx } from "@/config/brand";
import { LEDGER_ABI } from "@/lib/abi";
import { explain, precheck, waitForReceipt } from "@/lib/client";
import { decodeBundle, entryLeaf, type BundleEntry } from "@/lib/qg/bundle";
import { leafHash } from "@/lib/qg/leaf";
import { merkleProof } from "@/lib/qg/merkle";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

type ApiRound = { round: { id: number; window: number }; bundleBytes: Hex | null; ledger: Hex };

async function leafAndProof(id: number, host: string) {
  const api = (await (await fetch(`/api/round/${id}`, { cache: "no-store" })).json()) as ApiRound & { error?: string };
  if (api.error || !api.bundleBytes) throw new Error(api.error ?? `Round #${id} could not be read.`);
  const b = await decodeBundle(api.bundleBytes);
  const i = b.entries.findIndex((e: BundleEntry) => e.host === host);
  if (i < 0) throw new Error(`Round #${id} has no result for ${host}.`);
  const leaves = b.entries.map((e) => leafHash(b.window, entryLeaf(e)));
  const l = entryLeaf(b.entries[i]);
  return { ledger: api.ledger, leaf: { hostHash: l.hostHash, result: l.result, modes: l.modes, group: l.group, tlsVersion: l.tlsVersion, certFp: l.certFp, checkedAt: BigInt(l.checkedAt) }, proof: merkleProof(leaves, i) };
}

/*
 * Records on chain that two probers anchored different results for one host on one day (challengeRound). Anyone can send
 * it; the contract checks both Merkle proofs against the anchored roots. It only records the disagreement.
 */
export function DisputeButton({ host, roundA, roundB }: { host: string; roundA: number; roundB: number }) {
  const w = useWallet();
  const modal = useWalletModal();
  const [msg, setMsg] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!w.address) return modal.open();
    setBusy(true);
    setMsg(null);
    try {
      const [a, b] = await Promise.all([leafAndProof(roundA, host), leafAndProof(roundB, host)]);
      const data = encodeFunctionData({ abi: LEDGER_ABI, functionName: "challengeRound", args: [BigInt(roundA), a.leaf, a.proof, BigInt(roundB), b.leaf, b.proof] });
      await precheck(w.address, a.ledger, data);
      const hash = await w.sendTransaction({ to: a.ledger, data });
      setTx(hash);
      const r = await waitForReceipt(hash);
      setMsg(r.ok ? "Recorded on chain." : "The transaction was reverted.");
    } catch (e) {
      setMsg(explain(e));
    }
    setBusy(false);
  };
  return (
    <span className="grid gap-1">
      <button type="button" className="qg-pill outline !px-3 !py-1 !text-[12.5px]" onClick={go} disabled={busy} data-testid="dispute-button">
        {busy ? <span className="qg-spinner" /> : null}
        {w.address ? "Record this disagreement" : "Connect to record this disagreement"}
      </button>
      {msg ? <span className="text-[12px] text-muted">{msg}</span> : null}
      {tx ? (
        <a className="qg-link text-[12px]" href={explorerTx(tx)} target="_blank" rel="noreferrer">
          transaction
        </a>
      ) : null}
    </span>
  );
}

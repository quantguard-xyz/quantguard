"use client";

import { useState } from "react";
import { CHAIN, explorerAddress, explorerTx } from "@/config/brand";
import { explain, waitForReceipt } from "@/lib/client";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

export function DeployPanel({ bytecode }: { bytecode: string }) {
  const w = useWallet();
  const modal = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [out, setOut] = useState<{ tx: string; address: string | null; block: number } | null>(null);
  const deploy = async () => {
    if (!w.address) return modal.open();
    setBusy(true);
    setMsg(null);
    try {
      const tx = await w.sendTransaction({ data: bytecode });
      setMsg("Sent. Waiting for the receipt…");
      const r = await waitForReceipt(tx, 300_000);
      if (!r.ok) throw new Error("The deployment was reverted.");
      setOut({ tx, address: r.contractAddress, block: r.blockNumber });
      setMsg(null);
    } catch (e) {
      setMsg(explain(e));
    }
    setBusy(false);
  };
  return (
    <div className="qg-card grid gap-4" data-testid="deploy-panel">
      <p className="text-[14px] text-muted">
        Network: {CHAIN.name} ({CHAIN.id}). {w.address ? `Connected: ${w.address}` : "No wallet connected."}
      </p>
      <button type="button" className="qg-pill solid justify-self-start" onClick={deploy} disabled={busy} data-testid="deploy-button">
        {busy ? <span className="qg-spinner" /> : null}
        {w.address ? "Deploy QguardLedger" : "Connect a wallet"}
      </button>
      {msg ? <p className="text-[14px] text-muted">{msg}</p> : null}
      {out ? (
        <div className="grid gap-2 text-[14px]" data-testid="deploy-result">
          <p>
            Deployed at{" "}
            {out.address ? (
              <a className="qg-link qg-mono" href={explorerAddress(out.address)} target="_blank" rel="noreferrer">
                {out.address}
              </a>
            ) : (
              "?"
            )}{" "}
            in block {out.block} ·{" "}
            <a className="qg-link" href={explorerTx(out.tx)} target="_blank" rel="noreferrer">
              transaction
            </a>
          </p>
          <pre className="qg-pre">{`// src/config/contracts.ts → DEPLOYED
ledger: "${out.address}",
deployBlock: ${out.block},
ledgerTx: "${out.tx}",`}</pre>
        </div>
      ) : null}
    </div>
  );
}

import { BRAND, CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, LEDGER_RULES, ledgerLive } from "@/config/contracts";
import { PageHead, Section } from "@/components/qg/Section";
import { ethFromWei } from "@/lib/format";
import { evidenceRows } from "@/lib/server/evidence";
import { pageMeta } from "@/lib/seo";
import bytecode from "@/lib/contracts/bytecode.json";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  path: "/evidence",
  title: `Evidence: contract, transactions and gas | ${BRAND.name}`,
  description: "QguardLedger's address, creation code hash, fixed rules, and every team transaction with the gas its receipt reports.",
});

export default async function EvidencePage() {
  const live = ledgerLive();
  const rows = await evidenceRows();
  return (
    <>
      <PageHead label="Evidence" title="What runs on chain" lead="The contract, its fixed rules and the real transactions behind the board. Gas figures come from receipts only." />
      <div className="qg-wrap grid gap-6">
        <div className="qg-strip cols-2">
          <div>
            <p className="qg-label">QguardLedger on {CHAIN.name}</p>
            {live ? (
              <a className="qg-link qg-mono mt-2 block text-[14px] [overflow-wrap:anywhere]" href={explorerAddress(CONTRACTS.ledger)} target="_blank" rel="noreferrer">
                {CONTRACTS.ledger}
              </a>
            ) : (
              <p className="mt-2 text-[16px]" data-testid="evidence-not-deployed">
                Not deployed yet.
              </p>
            )}
            <p className="qg-mono mt-3 text-[12px] text-faint [overflow-wrap:anywhere]">creation code sha256 {bytecode.sha256}</p>
          </div>
          <div>
            <p className="qg-label">Fixed in the contract</p>
            <ul className="mt-2 grid gap-1 text-[14px] text-muted">
              <li>No owner, no admin, no pause, no upgrade, no ETH accepted except bonds.</li>
              <li>Bond {LEDGER_RULES.bondEth} ETH per prober, returned {LEDGER_RULES.bondDelayDays} days after retiring.</li>
              <li>One round per prober per UTC day, up to {LEDGER_RULES.maxCount} results, round file up to {LEDGER_RULES.maxBundleBytes / 1024} KB.</li>
              <li>Each ML-DSA-44 key can belong to one address only.</li>
            </ul>
          </div>
        </div>
        <div>
          <h2 className="qg-h3 mb-4">Transactions</h2>
          {rows.length === 0 ? (
            <p className="text-muted" data-testid="evidence-empty">
              {live ? "No transaction has been read yet." : "None yet: the contract is not deployed. This list fills from receipts once it is."}
            </p>
          ) : (
            <table className="qg-table" data-testid="evidence-table">
              <thead>
                <tr>
                  <th>What</th>
                  <th>Status</th>
                  <th>Gas used</th>
                  <th>Fee</th>
                  <th>Transaction</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.hash}>
                    <td data-th="What">
                      {r.label}
                      {r.reason ? <span className="block text-[12.5px] text-faint">{r.reason}</span> : null}
                    </td>
                    <td data-th="Status">
                      <span className={`qg-chip plain ${r.status === "success" ? "green" : r.status === "reverted" ? "red" : "grey"}`}>{r.status}</span>
                    </td>
                    <td data-th="Gas used" className="qg-mono text-[13px]">
                      {r.gasUsed ? Number(r.gasUsed).toLocaleString("en-US") : "—"}
                    </td>
                    <td data-th="Fee" className="qg-mono text-[13px]">
                      {r.feeWei ? `${ethFromWei(r.feeWei, 8)} ETH` : "—"}
                    </td>
                    <td data-th="Transaction">
                      <a className="qg-link qg-mono text-[13px]" href={explorerTx(r.hash)} target="_blank" rel="noreferrer">
                        {shortAddress(r.hash, 10, 6)}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <Section label="Machine-readable" title="Check it with your own tools">
        <div className="qg-prose max-w-[760px]">
          <p>
            <a href="/api/proof">/api/proof</a> lists the contract, the creation code hash, the probers and the rules as JSON.{" "}
            <a href="/api/health">/api/health</a> shows chain reachability and this server&apos;s TLS library. The source code
            includes a verify-deployment script that compares the deployed bytecode with a local build.
          </p>
        </div>
      </Section>
    </>
  );
}

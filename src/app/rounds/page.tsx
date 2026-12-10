import Link from "next/link";
import { BRAND, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { PageHead } from "@/components/qg/Section";
import { windowStart } from "@/lib/qg/leaf";
import { ledgerState } from "@/lib/server/ledger";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  path: "/rounds",
  title: `Anchored rounds and probers | ${BRAND.name}`,
  description: "Every round anchored in QguardLedger, every registered prober and every recorded disagreement, read from the contract's events on Robinhood Chain.",
});

export default async function RoundsPage() {
  const s = await ledgerState();
  return (
    <>
      <PageHead label="Rounds" title="Anchored rounds" lead="Read from QguardLedger's events. A round is one prober's signed results for one day (UTC)." />
      <div className="qg-wrap grid gap-10">
        {!s.deployed ? (
          <div className="qg-card" data-testid="rounds-not-deployed">
            <p className="text-[16px]">QguardLedger is not deployed yet. No prober is registered and no round exists.</p>
          </div>
        ) : null}
        {s.error ? <p className="qg-alert">{s.error}</p> : null}
        {s.deployed ? (
          <>
            <div>
              <h2 className="qg-h3 mb-4">Probers</h2>
              {s.probers.length === 0 ? (
                <p className="text-muted">No prober has registered yet.</p>
              ) : (
                <table className="qg-table" data-testid="probers-table">
                  <thead>
                    <tr>
                      <th>Address</th>
                      <th>Run by</th>
                      <th>Label</th>
                      <th>Key</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.probers.map((p) => (
                      <tr key={p.address}>
                        <td data-th="Address">
                          <a className="qg-link qg-mono text-[13px]" href={explorerAddress(p.address)} target="_blank" rel="noreferrer">
                            {shortAddress(p.address)}
                          </a>
                        </td>
                        <td data-th="Run by">{p.team ? (p.teamLabel ?? "the QuantGuard team") : "not the team"}</td>
                        <td data-th="Label">{p.label || "—"}</td>
                        <td data-th="Key" className="qg-mono text-[12.5px]">
                          v{p.keyVersion} · {shortAddress(p.pkHash, 10, 6)}
                        </td>
                        <td data-th="Status">{p.retired ? <span className="qg-chip grey plain">retired</span> : <span className="qg-chip green plain">active</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div>
              <h2 className="qg-h3 mb-4">Rounds</h2>
              {s.rounds.length === 0 ? (
                <p className="text-muted">No round has been anchored yet.</p>
              ) : (
                <table className="qg-table" data-testid="rounds-table">
                  <thead>
                    <tr>
                      <th>Round</th>
                      <th>Day (UTC)</th>
                      <th>Prober</th>
                      <th>Results</th>
                      <th>Transaction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.rounds.map((r) => {
                      const p = s.probers.find((x) => x.address === r.prober);
                      return (
                        <tr key={r.id}>
                          <td data-th="Round">
                            <Link className="qg-link" href={`/round/${r.id}`}>
                              #{r.id}
                            </Link>
                          </td>
                          <td data-th="Day (UTC)">{windowStart(r.window).toISOString().slice(0, 10)}</td>
                          <td data-th="Prober">
                            <span className="qg-mono text-[13px]">{shortAddress(r.prober)}</span>
                            {p?.team ? <span className="block text-[12px] text-faint">run by the QuantGuard team</span> : null}
                          </td>
                          <td data-th="Results">{r.count}</td>
                          <td data-th="Transaction">
                            <a className="qg-link qg-mono text-[13px]" href={explorerTx(r.tx)} target="_blank" rel="noreferrer">
                              {shortAddress(r.tx, 10, 6)}
                            </a>
                            <span className="block text-[12px] text-faint">block {r.block}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <div>
              <h2 className="qg-h3 mb-4">Disagreements recorded</h2>
              {s.disputes.length === 0 ? (
                <p className="text-muted">None. A disagreement is recorded when two probers anchored different results for the same host on the same day and someone proves both on chain.</p>
              ) : (
                <ul className="grid gap-2">
                  {s.disputes.map((d) => (
                    <li key={`${d.roundA}-${d.roundB}-${d.hostHash}`} className="qg-card !py-3 text-[14px]">
                      Rounds <Link className="qg-link" href={`/round/${d.roundA}`}>#{d.roundA}</Link> and <Link className="qg-link" href={`/round/${d.roundB}`}>#{d.roundB}</Link> disagree on host{" "}
                      <span className="qg-mono text-[12.5px]">{shortAddress(d.hostHash, 10, 6)}</span> ·{" "}
                      <a className="qg-link" href={explorerTx(d.tx)} target="_blank" rel="noreferrer">
                        transaction
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

import Link from "next/link";
import { BRAND, explorerAddress, shortAddress } from "@/config/brand";
import { CATEGORY_LABEL, BOARD_HOSTS, type HostCategory } from "@/config/hosts";
import { PageHead } from "@/components/qg/Section";
import { ResultChip } from "@/components/qg/Result";
import { DisputeButton } from "@/components/qg/DisputeButton";
import { groupName, tlsName, windowStart } from "@/lib/qg/leaf";
import { readBoard } from "@/lib/server/board";
import { pageMeta, siteLd } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { statusCopy } from "@/lib/statusCopy";
import { boardStatus } from "@/lib/server/status";

export const dynamic = "force-dynamic";

const BOARD_TITLE = `Board: post-quantum TLS on Robinhood Chain hosts | ${BRAND.name}`;

// Description follows the prober and round counts on QguardLedger (same memoized read as the board itself).
export async function generateMetadata() {
  const c = statusCopy(await boardStatus(), BOARD_HOSTS.length);
  return pageMeta({ path: "/board", title: BOARD_TITLE, description: c.boardDescription });
}

const time = (s: number) => new Date(s * 1000).toISOString().slice(11, 16) + " UTC";

export default async function BoardPage() {
  const b = await readBoard();
  const copy = statusCopy(await boardStatus(), BOARD_HOSTS.length);
  const day = b.window !== null ? windowStart(b.window).toISOString().slice(0, 10) : null;
  const probersToday = new Set(b.rounds.map((r) => r.prober)).size;
  const teamOnly = b.rounds.length > 0 && b.rounds.every((r) => b.probers.find((p) => p.address === r.prober)?.team);
  return (
    <>
      <JsonLd data={{ ...siteLd, description: copy.homeDescription }} />
      <PageHead label="Daily board" title="Robinhood Chain hosts" lead={copy.boardLead} />
      <div className="qg-wrap grid gap-6">
        {!b.deployed ? (
          <div className="qg-card" data-testid="board-not-deployed">
            <p className="text-[16px]">
              QguardLedger is <span className="font-medium">not deployed yet</span>, so no round has been anchored and the board has no results. The hosts below are the list the
              prober will check; each one can already be checked live.
            </p>
          </div>
        ) : b.window === null ? (
          <div className="qg-card">
            <p className="text-[16px]">The ledger is deployed; no prober has posted a round yet.</p>
          </div>
        ) : (
          <div className="qg-strip cols-4" data-testid="board-summary">
            <div>
              <p className="qg-label">Day (UTC)</p>
              <p className="mt-2 text-[24px] font-medium">{day}</p>
            </div>
            <div>
              <p className="qg-label">Probers that posted</p>
              <p className="mt-2 text-[24px] font-medium">{probersToday}</p>
              <p className="text-[13px] text-faint">{teamOnly ? "all run by the QuantGuard team" : "see the list below"}</p>
            </div>
            <div>
              <p className="qg-label">Hybrid / classical / older</p>
              <p className="mt-2 text-[24px] font-medium">
                {b.tally.hybrid} / {b.tally.classical} / {b.tally.oldTls}
              </p>
              <p className="text-[13px] text-faint">{b.tally.unreachable} with no handshake</p>
            </div>
            <div>
              <p className="qg-label">Rounds</p>
              <p className="mt-2 flex flex-wrap gap-2 text-[15px]">
                {b.rounds.map((r) => (
                  <Link key={r.id} href={`/round/${r.id}`} className="qg-link">
                    #{r.id}
                  </Link>
                ))}
              </p>
            </div>
          </div>
        )}
        {b.unreadable.length ? <p className="qg-alert">Round {b.unreadable.map((n) => `#${n}`).join(", ")} could not be read from the chain right now; its results are missing below.</p> : null}
        {b.state.error ? <p className="qg-alert">{b.state.error}</p> : null}

        <table className="qg-table" data-testid="board-table">
          <thead>
            <tr>
              <th>Host</th>
              <th>Result</th>
              <th>Agreement</th>
              <th>Per prober</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r) => (
              <tr key={r.host} data-host={r.host}>
                <td data-th="Host">
                  <span className="block font-medium">{r.host}</span>
                  <span className="text-[12.5px] text-faint">
                    {r.category ? CATEGORY_LABEL[r.category as HostCategory] : "Host"}
                    {r.what ? ` · ${r.what}` : ""}
                  </span>
                </td>
                <td data-th="Result">{r.consensus === null ? <span className="text-[13px] text-faint">no anchored result</span> : <ResultChip result={r.consensus} />}</td>
                <td data-th="Agreement" className="text-[13.5px]">
                  {r.total === 0 ? (
                    <span className="text-faint">—</span>
                  ) : (
                    <>
                      {r.agree} of {r.total} probers agree
                      {r.teamOnly ? <span className="block text-[12px] text-faint">all run by the team</span> : null}
                      {r.disputed ? <span className="qg-chip red plain mt-1">disputed for this host</span> : null}
                      {!r.disputed && (() => {
                        const a = r.cells[0];
                        const b = r.cells.find((c) => c.entry.result !== a.entry.result && c.prober !== a.prober);
                        return b ? <span className="mt-2 block"><DisputeButton host={r.host} roundA={a.round} roundB={b.round} /></span> : null;
                      })()}
                    </>
                  )}
                </td>
                <td data-th="Per prober" className="text-[12.5px]">
                  {r.cells.length === 0 ? (
                    <span className="text-faint">—</span>
                  ) : (
                    <ul className="grid gap-1.5">
                      {r.cells.map((c) => (
                        <li key={c.round}>
                          <ResultChip result={c.entry.result} /> <span className="text-muted">{time(c.entry.checkedAt)}</span>{" "}
                          <span className="text-faint">
                            from {c.vantage} · {c.team ? "run by the QuantGuard team" : `prober ${shortAddress(c.prober)}`} ·{" "}
                            {c.entry.tls ? `${tlsName(c.entry.tls)}, ${groupName(c.entry.group)}` : "no handshake"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td data-th="">
                  <Link href={`/check?host=${encodeURIComponent(r.host)}`} className="qg-link whitespace-nowrap text-[13px]">
                    Check live
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="qg-prose max-w-[860px]">
          <p>
            Results can differ by region and CDN. Each result shows when it was checked and from where the prober says it ran.
            &ldquo;N of M probers agree&rdquo; counts only probers that posted a round for this day. Two probers run by the same
            operator are not independent: {copy.llmsProbers}
          </p>
          {b.deployed ? (
            <p>
              Read from <a href={explorerAddress(b.state.ledger)} target="_blank" rel="noreferrer">QguardLedger</a> at block {b.state.head ?? "?"}.
              {b.state.missingBlocks ? ` ${b.state.missingBlocks} blocks could not be read.` : ""}
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { LEDGER_RULES } from "@/config/contracts";
import { PageHead } from "@/components/qg/Section";
import { ResultChip } from "@/components/qg/Result";
import { RoundVerifier } from "@/components/qg/RoundVerifier";
import { groupName, tlsName, windowStart } from "@/lib/qg/leaf";
import { ledgerState, roundBundle } from "@/lib/server/ledger";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageMeta({ path: `/round/${id}`, title: `Round #${id} | ${BRAND.name}`, description: `Round #${id} anchored in QguardLedger: every result, its Merkle proof and an ML-DSA-44 check that runs in your browser.`, noindex: true });
}

const time = (s: number) => new Date(s * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";

export default async function RoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  if (!/^\d{1,9}$/.test(raw)) notFound();
  const id = Number(raw);
  const s = await ledgerState();
  if (!s.deployed) {
    return (
      <>
        <PageHead label={`Round #${id}`} title="No such round yet" lead="QguardLedger is not deployed yet, so no round exists." />
      </>
    );
  }
  const r = s.rounds.find((x) => x.id === id);
  if (!r) notFound();
  const p = s.probers.find((x) => x.address === r.prober);
  const b = await roundBundle(r).catch(() => null);
  return (
    <>
      <PageHead label={`Round #${id}`} title={`${windowStart(r.window).toISOString().slice(0, 10)} · ${r.count} results`} lead="Every result below comes from the round file carried in the postRound transaction. Verify it in your browser: nothing in the check depends on this site's server." />
      <div className="qg-wrap grid gap-8">
        <div className="qg-strip cols-2">
          <div>
            <p className="qg-label">Prober (operator address)</p>
            <a className="qg-link qg-mono mt-2 block text-[14px] [overflow-wrap:anywhere]" href={explorerAddress(r.prober)} target="_blank" rel="noreferrer">
              {r.prober}
            </a>
            <p className="mt-2 text-[14px] text-muted">
              {p?.team ? `Run by the QuantGuard team${p.teamLabel ? ` (${p.teamLabel})` : ""}.` : "Not run by the QuantGuard team."} {p?.label ? `Label: “${p.label}”.` : ""}
            </p>
            <p className="mt-2 text-[13px] text-faint">
              Its powers: post one round per day for this address with its published ML-DSA-44 key, rotate that key, retire and reclaim its {LEDGER_RULES.bondEth} ETH bond after {LEDGER_RULES.bondDelayDays} days. It cannot change or remove any round, its own included.
            </p>
          </div>
          <div>
            <p className="qg-label">Anchored</p>
            <p className="qg-mono mt-2 text-[12.5px] text-muted [overflow-wrap:anywhere]">root {r.root}</p>
            <p className="qg-mono text-[12.5px] text-muted [overflow-wrap:anywhere]">bundle keccak256 {r.bundleHash}</p>
            <p className="qg-mono text-[12.5px] text-muted [overflow-wrap:anywhere]">key keccak256 {r.pkHash}</p>
            <p className="mt-2 text-[14px]">
              <a className="qg-link" href={explorerTx(r.tx)} target="_blank" rel="noreferrer">
                postRound transaction
              </a>{" "}
              <span className="text-faint">· block {r.block}</span>
            </p>
          </div>
        </div>

        <div className="qg-beam">
          <div className="inner">
            <RoundVerifier id={id} />
          </div>
        </div>

        {b ? (
          <div>
            <h2 className="qg-h3 mb-2">Results</h2>
            <p className="mb-4 text-[14px] text-faint">
              Checked from &ldquo;{b.bundle.vantage}&rdquo; (the prober&apos;s own statement) with {b.bundle.software}. Results can differ by region and CDN.
            </p>
            <table className="qg-table" data-testid="round-results">
              <thead>
                <tr>
                  <th>Host</th>
                  <th>Result</th>
                  <th>Negotiated</th>
                  <th>Checked at</th>
                </tr>
              </thead>
              <tbody>
                {b.bundle.entries.map((e) => (
                  <tr key={e.host}>
                    <td data-th="Host">
                      <span className="font-medium">{e.host}</span>
                      {e.ip ? <span className="qg-mono block text-[12px] text-faint">{e.ip}</span> : null}
                    </td>
                    <td data-th="Result">
                      <ResultChip result={e.result} />
                    </td>
                    <td data-th="Negotiated" className="text-[13px] text-muted">
                      {e.tls ? `${tlsName(e.tls)} · ${groupName(e.group)}` : (e.detail.browserLike.error ?? "no handshake")}
                    </td>
                    <td data-th="Checked at" className="qg-mono text-[12.5px] text-muted">
                      {time(e.checkedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="qg-alert">The round file could not be read from the chain right now, or it did not match the anchored hash.</p>
        )}
        <p className="text-[14px]">
          <Link className="qg-link" href="/rounds">
            All rounds
          </Link>
        </p>
      </div>
    </>
  );
}

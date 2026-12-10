import { PageHead, Section } from "@/components/qg/Section";
import { LiveCheck } from "@/components/qg/LiveCheck";
import { RESULT_MEANING, ResultChip } from "@/components/qg/Result";
import { BRAND } from "@/config/brand";
import { quickHosts } from "@/lib/quickhosts";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/check",
  title: `Check a host for post-quantum TLS | ${BRAND.name}`,
  description: "Live check of one public host: three TLS handshakes on port 443 from our server show whether it accepts X25519MLKEM768, the hybrid post-quantum key exchange. Not written on chain.",
});

export default async function CheckPage({ searchParams }: { searchParams: Promise<{ host?: string | string[] }> }) {
  const sp = await searchParams;
  const host = typeof sp.host === "string" ? sp.host.slice(0, 260) : "";
  return (
    <>
      <PageHead
        label="Live check"
        title="Check a host"
        lead="Any public host name, port 443. Our server resolves it, refuses private addresses, then runs three TLS handshakes one after another. The result is shown here and is not written on chain."
      />
      <div className="qg-wrap pb-8">
        <div className="qg-card !p-5 md:!p-7">
          <LiveCheck initial={host} oneClick={quickHosts(["rpc.mainnet.chain.robinhood.com", "robinhoodchain.blockscout.com"])} />
        </div>
      </div>
      <Section label="Reading a result" title="What each colour means">
        <div className="qg-strip cols-2">
          {RESULT_MEANING.map((r) => (
            <div key={r.result}>
              <ResultChip result={r.result} />
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{r.body}</p>
            </div>
          ))}
        </div>
        <div className="qg-prose mt-8 max-w-[760px]">
          <p>
            Limits: five checks a minute and forty a day from one network, sixty fresh checks a minute for the whole site, and a
            10-minute cache per host so the site cannot be used to hit one host repeatedly. IP addresses, single-label names,
            local and reserved names are refused before any connection.
          </p>
          <p>
            Results can differ by region and CDN: a host behind a CDN may answer differently elsewhere. Only the key exchange is
            checked; certificates and their signatures on the web are still classical.
          </p>
        </div>
      </Section>
    </>
  );
}

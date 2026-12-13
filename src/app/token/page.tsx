import { CaPill } from "@/components/site/CaPill";
import { PageHead } from "@/components/qg/Section";
import { BRAND, LAUNCHPAD, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol}, the ${BRAND.name} token | ${BRAND.name}`,
  description: `${BRAND.symbol}, the ${BRAND.name} token on Robinhood Chain. Live checks, the board and round verification never need it. Token features are a concept, not live.`,
});

// Content hash of public/brand/mark-tile.webp; bump when the tile changes (make-assets / apply-owner-assets print it).
const TOKEN_LOGO_V = "74a25dbc";

const FEATURES = [
  { h: "More hosts on the daily board", p: `A project could ask for its own hosts to be added to the team prober's daily round, paid in ${BRAND.symbol}.` },
  { h: "Change alerts", p: `A notice when a listed host's result changes from one day to the next, for holders of ${BRAND.symbol}.` },
  { h: "Always free to check", p: "Live checks, the board, every anchored round and the browser verification stay free and need no token." },
];

export default function TokenPage() {
  return (
    <>
      <PageHead label="Token" title={`${BRAND.symbol}, the ${BRAND.name} token`} lead={`${BRAND.name} works without it: live checks, the board and round verification are free. The token is separate.`}>
        <div className="mt-8 grid max-w-[620px] gap-4">
          <div className="flex items-center gap-3" data-testid="token-logo">
            {/* eslint-disable-next-line @next/next/no-img-element -- small logo, plain img keeps it from rendering blank */}
            <img src={`/brand/mark-tile.webp?v=${TOKEN_LOGO_V}`} alt={`${BRAND.symbol} token logo`} width={56} height={56} className="size-14 rounded-2xl border border-line" />
            <div>
              <p className="text-[22px] font-medium leading-none tracking-[-0.02em]">{BRAND.symbol}</p>
              <p className="mt-1 text-[13px] text-faint">{BRAND.name} token, Robinhood Chain</p>
            </div>
          </div>
          <CaPill testid="token-ca" />
          <div className="flex flex-wrap gap-3">
            <a className="qg-pill solid" href={buyUrl()} target="_blank" rel="noreferrer">
              {TOKEN.isLive ? `Trade on ${LAUNCHPAD.name}` : "At launch"}
            </a>
            {chartUrl(BRAND.ca) && (
              <a className="qg-pill" href={chartUrl(BRAND.ca)!} target="_blank" rel="noreferrer">
                Chart on DEXTools
              </a>
            )}
          </div>
          <p className="text-[13.5px] text-faint">
            {TOKEN.isLive
              ? "This is the only address. Check it here before you trade; we never DM first."
              : "Not launched yet. The address will be published here first. Any token using the name before that is not ours."}
          </p>
        </div>
      </PageHead>
      <section className="qg-wrap pt-10">
        <div className="flex flex-wrap items-center gap-3" data-reveal>
          <h2 className="qg-h3">Token features</h2>
          <span className="qg-chip grey plain">Concept</span>
        </div>
        <p className="mt-3 max-w-[700px] text-muted" data-reveal>
          None of these is live. They are on the roadmap as planned and will only be described as features once they run.
        </p>
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div key={f.h} className="qg-card" data-reveal style={{ ["--i" as string]: i }}>
              <span className="qg-chip grey plain">Concept</span>
              <h3 className="mt-4 text-[20px] font-medium tracking-[-0.02em]">{f.h}</h3>
              <p className="mt-2 leading-relaxed text-muted">{f.p}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-[760px] text-[13px] text-faint">{BRAND.symbol} carries no promise of value, income or price. Nothing on this site is financial advice.</p>
      </section>
    </>
  );
}

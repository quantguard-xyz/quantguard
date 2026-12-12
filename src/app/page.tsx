import Link from "next/link";
import { BRAND, CHAIN, LEDGER_ECDSA_NOTE, PROBER_TRUST_NOTE } from "@/config/brand";
import { JsonLd } from "@/components/JsonLd";
import { quickHosts } from "@/lib/quickhosts";
import { BOARD_HOSTS } from "@/config/hosts";
import { LEDGER_RULES } from "@/config/contracts";
import { DotMatrix } from "@/components/qg/DotMatrix";
import { HandshakeTrace } from "@/components/qg/HandshakeTrace";
import { LiveCheck } from "@/components/qg/LiveCheck";
import { LastRound } from "@/components/qg/LastRound";
import { RESULT_MEANING, ResultChip } from "@/components/qg/Result";
import { Section } from "@/components/qg/Section";
import { ArrowRight, GlobeIcon, KeyIcon, LockIcon, ServerIcon, ShieldIcon, ScanIcon } from "@/components/site/Icons";
import { pageMeta, HOME_TITLE, siteLd } from "@/lib/seo";
import { statusCopy } from "@/lib/statusCopy";
import { boardStatus } from "@/lib/server/status";

// Rendered per request: the wording follows the prober and round counts on QguardLedger (memoized 30 s read, see
// lib/server/status.ts), the same way /board reads it.
export const dynamic = "force-dynamic";

const homeCopy = async () => statusCopy(await boardStatus(), BOARD_HOSTS.length);

export async function generateMetadata() {
  const c = await homeCopy();
  return pageMeta({ path: "/", title: HOME_TITLE, description: c.homeDescription });
}

const HEADLINE = BRAND.slogan;

const features = (daily: { title: string; body: string }) => [
  {
    icon: ScanIcon,
    title: "Live check, any public host",
    body: "Type a name. Our server opens three TLS handshakes on port 443 and reports which key exchange the host accepts. Nothing but a ClientHello is sent, and nothing is written on chain.",
  },
  { icon: ServerIcon, ...daily },
  {
    icon: KeyIcon,
    title: "Verify in your browser",
    body: `The round file travels in the transaction itself. Your browser reads it from the chain, recomputes the root and checks the ML-DSA-44 signature, without trusting this site. ${PROBER_TRUST_NOTE}`,
  },
];

const STEPS = [
  { n: "01", t: "Resolve", b: "The name is resolved; every address must be public, and the connection is pinned to the address that was checked." },
  { n: "02", t: "Three handshakes", b: "Hybrid only (X25519MLKEM768), classical only (X25519, P-256, P-384), and browser-like (all four, TLS 1.2 or 1.3). About 5 s each at most." },
  { n: "03", t: "Classify", b: "Green when the hybrid-only handshake succeeds, yellow for TLS 1.3 without it, red for TLS 1.2 or older only, grey when no handshake completes." },
  { n: "04", t: "Sign and anchor", b: "For board rounds: results become Merkle leaves, the root is signed with ML-DSA-44 (FIPS 204) and posted with the compressed round file in calldata." },
];

export default async function Home() {
  const words = HEADLINE.split(" ");
  const copy = await homeCopy();
  const FEATURES = features(copy.dailyFeature);
  return (
    <>
      <JsonLd data={{ ...siteLd, description: copy.homeDescription }} />
      <section className="px-2 pt-2 md:px-3 md:pt-3">
        <div className="qg-hero" data-testid="hero">
          <DotMatrix />
          <span className="qg-glow" aria-hidden="true" />
          <div className="mx-auto grid max-w-[980px] gap-8 px-5 pb-10 pt-16 text-center md:px-10 md:pb-14 md:pt-24">
            <p className="qg-label !text-black/60">Post-quantum TLS checks · {CHAIN.name}</p>
            <h1 className="qg-display mx-auto max-w-[900px]">
              {words.map((w, i) => (
                <span key={i} className="qg-word" style={{ ["--i" as string]: i }}>
                  {w}
                  {i < words.length - 1 ? " " : ""}
                </span>
              ))}
            </h1>
            <p className="qg-lead mx-auto max-w-[680px]" data-testid="tagline" data-phase={copy.phase}>{copy.tagline}</p>
            <div className="mx-auto w-full max-w-[720px] text-left">
              <LiveCheck tone="lime" oneClick={quickHosts(["rpc.mainnet.chain.robinhood.com"], "robinhoodchain.blockscout.com")} />
            </div>
            <div className="mx-auto w-full max-w-[720px]">
              <HandshakeTrace />
            </div>
          </div>
        </div>
      </section>

      <div className="qg-wrap py-14">
        <div className="qg-strip cols-3" data-reveal>
          {FEATURES.map((f, i) => (
            <div key={f.title} data-reveal style={{ ["--i" as string]: i }}>
              <f.icon size={20} />
              <h3 className="mt-4 text-[18px] font-medium tracking-[-0.01em]">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </div>

      <Section label="What the colours mean" title="Four results, each from a real handshake" lead="A result describes what one server negotiated with our client at one moment. It is not a security guarantee, and certificates are still classical everywhere.">
        <div className="qg-strip cols-4">
          {RESULT_MEANING.map((r, i) => (
            <div key={r.result} data-reveal style={{ ["--i" as string]: i }}>
              <ResultChip result={r.result} />
              <h3 className="mt-4 text-[17px] font-medium">{r.title}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{r.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section label="Verify the last round" title="Check an anchored round yourself" lead="One click reads the newest round straight from Robinhood Chain and runs every check in this browser, including two eth_calls to QguardLedger.">
        <div className="qg-beam" data-reveal>
          <div className="inner">
            <LastRound />
          </div>
        </div>
        <p className="mt-6 max-w-[820px] text-[14px] leading-relaxed text-faint" data-reveal>
          {PROBER_TRUST_NOTE} {LEDGER_ECDSA_NOTE}
        </p>
      </Section>

      <Section label="How a check runs" title="From a name to a signed result">
        <div className="qg-strip cols-4">
          {STEPS.map((s, i) => (
            <div key={s.n} data-reveal style={{ ["--i" as string]: i }}>
              <p className="qg-mono text-[13px] text-lime">{s.n}</p>
              <h3 className="mt-3 text-[17px] font-medium">{s.t}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{s.b}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-[14px] text-faint" data-reveal>
          What we send, how often and how an operator can opt out: <Link className="qg-link" href="/about-probe">about our checks</Link>.
        </p>
      </Section>

      <Section label="Who runs it" title={copy.whoRuns.title} lead={copy.whoRuns.lead}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="qg-card" data-reveal>
            <ShieldIcon size={20} />
            <h3 className="mt-4 text-[18px] font-medium">What a prober can do</h3>
            <ul className="mt-3 grid gap-2 text-[14.5px] leading-relaxed text-muted">
              <li>Post one round per day for its own address, signed with the ML-DSA-44 key it published.</li>
              <li>Rotate its own key, or retire and take its {LEDGER_RULES.bondEth} ETH bond back {LEDGER_RULES.bondDelayDays} days later.</li>
              <li>Nothing else: QguardLedger has no owner, no admin, no pause and no upgrade. Nobody can edit or delete a round.</li>
            </ul>
          </div>
          <div className="qg-card" data-reveal style={{ ["--i" as string]: 1 }}>
            <GlobeIcon size={20} />
            <h3 className="mt-4 text-[18px] font-medium">Run a second prober</h3>
            <p className="mt-3 text-[14.5px] leading-relaxed text-muted">
              Anyone can register with a {LEDGER_RULES.bondEth} ETH bond and post rounds from another place. The board then shows, per host, how many probers agree; two probers that disagree on one host can record it on chain. A second prober run by the team is labelled as such.
            </p>
            <Link href="/docs#second-prober" className="qg-pill outline mt-5">
              How to run one <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </Section>

      <section className="px-2 md:px-3">
        <div className="qg-hero py-20 text-center md:py-28" data-reveal>
          <DotMatrix />
          <span className="qg-glow" aria-hidden="true" />
          <span className="qg-tile hidden md:grid" style={{ left: "8%", top: "22%", ["--r" as string]: "-12deg" }} aria-hidden="true">
            <LockIcon size={26} />
          </span>
          <span className="qg-tile hidden md:grid" style={{ right: "9%", top: "18%", ["--r" as string]: "10deg", animationDelay: "1.2s" }} aria-hidden="true">
            <KeyIcon size={26} />
          </span>
          <span className="qg-tile hidden md:grid" style={{ left: "14%", bottom: "16%", ["--r" as string]: "8deg", animationDelay: "2.4s" }} aria-hidden="true">
            <ServerIcon size={26} />
          </span>
          <span className="qg-tile hidden md:grid" style={{ right: "15%", bottom: "14%", ["--r" as string]: "-9deg", animationDelay: "3.6s" }} aria-hidden="true">
            <ScanIcon size={26} />
          </span>
          <div className="relative mx-auto max-w-[680px] px-5">
            <h2 className="qg-h2">See the whole board</h2>
            <p className="qg-lead mt-4">RPCs, explorers, dapps and data sites people use with Robinhood Chain, with each prober&apos;s result, check time and location.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/board" className="qg-pill dark">
                Open the board <ArrowRight size={14} />
              </Link>
              <Link href="/check" className="qg-pill outline-dark">
                Check a host
              </Link>
            </div>
          </div>
        </div>
      </section>
      <div className="qg-marquee mt-3" aria-hidden="true">
        <div className="track">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center gap-10 py-3 pr-10 text-[14px] font-medium">
              {["X25519MLKEM768 = X25519 + ML-KEM-768 (FIPS 203)", "Round files signed with ML-DSA-44 (FIPS 204)", "Port 443, ClientHello only", "One round per prober per day", "No owner, no admin, no upgrade"].map((t) => (
                <span key={t} className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-black" /> {t}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CaPill } from "@/components/site/CaPill";
import { GithubIcon, XIcon } from "@/components/site/Icons";
import { Wordmark } from "@/components/site/Mark";

const COLS = [
  { h: "Check", links: [{ href: "/check", t: "Check a host" }, { href: "/board", t: "Board" }, { href: "/rounds", t: "Rounds" }] },
  { h: "Learn", links: [{ href: "/docs", t: "Docs" }, { href: "/about-probe", t: "About our checks" }, { href: "/evidence", t: "Evidence" }, { href: "/roadmap", t: "Roadmap" }] },
  {
    h: "Proof",
    links: [
      { href: "/api/proof", t: "/api/proof", ext: true },
      { href: "/api/health", t: "/api/health", ext: true },
      { href: "/llms.txt", t: "llms.txt", ext: true },
      { href: CHAIN.explorer, t: "Explorer", ext: true },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-night pb-16" data-testid="footer">
      <div className="qg-wrap grid gap-10 pt-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="grid content-start justify-items-start gap-4">
          <Wordmark />
          <p className="m-0 max-w-[340px] text-[14px] leading-relaxed text-muted">{BRAND.slogan}</p>
          <div className="flex gap-2">
            {BRAND.hasX ? (
              <a className="qg-iconbtn border border-line" href={BRAND.x} target="_blank" rel="noreferrer" aria-label={`${BRAND.name} on X`}>
                <XIcon size={14} />
              </a>
            ) : null}
            {hasGithub ? (
              <a className="qg-iconbtn border border-line" href={BRAND.github} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
                <GithubIcon size={14} />
              </a>
            ) : null}
          </div>
        </div>
        {COLS.map((c) => (
          <div key={c.h}>
            <p className="qg-label mb-3">{c.h}</p>
            <ul className="grid gap-2 text-[14px]">
              {c.links.map((l) => (
                <li key={l.href}>
                  {"ext" in l ? (
                    <a className="text-muted hover:text-ink" href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      {l.t}
                    </a>
                  ) : (
                    <Link className="text-muted hover:text-ink" href={l.href}>
                      {l.t}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="qg-wrap mt-10">
        <div className="max-w-[560px]">
          <CaPill testid="footer-ca" />
        </div>
        <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-line pt-6 text-[12.5px] text-faint">
          <span className="max-w-[800px]">
            Runs on {CHAIN.name} ({CHAIN.id}). Not affiliated with Robinhood or the operators of the hosts we check. A result describes one handshake between one client and one server at one moment; it is not a security guarantee.
          </span>
          <span>© {new Date().getFullYear()} {BRAND.name}</span>
        </div>
      </div>
    </footer>
  );
}

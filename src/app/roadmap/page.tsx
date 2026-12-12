import { PageHead } from "@/components/qg/Section";
import { BRAND } from "@/config/brand";
import { BOARD_HOSTS } from "@/config/hosts";
import { pageMeta } from "@/lib/seo";
import { statusCopy } from "@/lib/statusCopy";
import { boardStatus } from "@/lib/server/status";

// Rendered per request: the wording follows the prober and round counts on QguardLedger (memoized 30 s read, see
// lib/server/status.ts), the same way /board reads it.
export const dynamic = "force-dynamic";

export const metadata = pageMeta({ path: "/roadmap", title: `Roadmap | ${BRAND.name}`, description: `What ${BRAND.name} runs today and what is planned. Planned items are labelled planned.` });

type Item = { stage: string; status: "Running" | "Ready, not started" | "Planned"; items: string[] };

function roadmapItems(c: ReturnType<typeof statusCopy>): Item[] {
  return [
  {
    stage: "Stage 1",
    status: "Running",
    items: [
      "Live check of any public host on port 443: hybrid-only, classical-only and browser-like handshakes from this site's server.",
      "Browser verification of a round: chain reads, Merkle root, ML-DSA-44 signature, contract proveLeaf (works as soon as a round exists).",
      c.roadmapLedger,
      ...(c.roadmapProber.running ? [c.roadmapProber.text] : []),
    ],
  },
  ...(c.roadmapProber.running ? [] : [{ stage: "Stage 1", status: "Ready, not started" as const, items: [c.roadmapProber.text] }]),
  {
    stage: "Stage 2",
    status: "Planned",
    items: [
      "A second prober run outside the team, so the board shows agreement between independent operators.",
      "Checks over QUIC / HTTP/3, where key exchange happens outside TCP TLS.",
      "Post-quantum certificates (ML-DSA signatures in the certificate chain) once public certificate authorities issue them.",
      "Token features listed on the token page (Concept).",
    ],
  },
];
}

export default async function RoadmapPage() {
  const ITEMS = roadmapItems(statusCopy(await boardStatus(), BOARD_HOSTS.length));
  return (
    <>
      <PageHead label="Roadmap" title="Running, ready, planned" lead="Planned means planned: not built, no date promised." />
      <div className="qg-wrap grid gap-4">
        {ITEMS.map((g, i) => (
          <div key={g.stage + g.status} className="qg-card" data-reveal style={{ ["--i" as string]: i }}>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-[20px] font-medium">{g.stage}</h2>
              <span className={`qg-chip plain ${g.status === "Running" ? "green" : g.status === "Planned" ? "grey" : "yellow"}`}>{g.status}</span>
            </div>
            <ul className="mt-4 grid gap-2 text-[15px] leading-relaxed text-muted">
              {g.items.map((t) => (
                <li key={t}>— {t}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}

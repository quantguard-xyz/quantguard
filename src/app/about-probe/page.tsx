import { PageHead } from "@/components/qg/Section";
import { BRAND, hasGithub } from "@/config/brand";
import { BOARD_HOSTS, OPT_OUT } from "@/config/hosts";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/about-probe",
  title: `About our checks: what we send to your host | ${BRAND.name}`,
  description: `What ${BRAND.name} sends to a host it checks (a TLS ClientHello, three times, port 443), how often, from where, and how an operator can opt out.`,
});

const SENT = [
  ["What", "A TLS ClientHello and, when the host answers, the rest of a normal TLS handshake. No HTTP request, no path, no cookie, no payload. The connection is closed as soon as the handshake ends."],
  ["How many", "Three handshakes per check, one after another: hybrid only (X25519MLKEM768), classical only (X25519, P-256, P-384), browser-like (all four groups, TLS 1.2 or 1.3)."],
  ["Port", "443 only. Any other port is refused before a connection is made."],
  ["SNI", "The host name that was asked for, so the host can pick the right certificate. Certificates are validated normally; a host with an invalid certificate gets a grey result."],
  ["Timeouts", "At most about 5 seconds per handshake and 15 seconds per check."],
  ["Addresses", "Every address the name resolves to must be public; private, loopback, link-local and reserved ranges stop the check before any connection. The handshakes go to one of the checked addresses."],
] as const;

export default function AboutProbePage() {
  const contact = hasGithub ? (
    <>
      open an issue on the <a href={BRAND.github}>source repository</a>
    </>
  ) : BRAND.hasX ? (
    <>
      message <a href={BRAND.x}>{BRAND.xHandle}</a> on X
    </>
  ) : null;
  return (
    <>
      <PageHead label="About our checks" title="What we send to a host" lead="For operators who see our handshakes in their logs, and for anyone who wants to know what a check does." />
      <div className="qg-wrap grid gap-10">
        <table className="qg-table" data-testid="probe-facts">
          <tbody>
            {SENT.map(([k, v]) => (
              <tr key={k}>
                <td data-th="" className="w-[160px] font-medium">
                  {k}
                </td>
                <td data-th={k} className="text-muted">
                  {v}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="qg-strip cols-2">
          <div>
            <h2 className="text-[20px] font-medium">Live checks</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Started by a visitor of this site for one host. Each host is checked at most once every 10 minutes no matter how many people ask (the answer is cached),
              the whole site runs at most 60 fresh checks a minute, and one network may ask five times a minute and forty times a day. These counters live in a shared store; if it is not configured, each server instance keeps its own. They run from this site&apos;s
              server; their results are shown to the visitor and are not written on chain.
            </p>
          </div>
          <div>
            <h2 className="text-[20px] font-medium">Daily board rounds</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Once a day each prober checks the {BOARD_HOSTS.length} board hosts, one host after another with a pause between them, and anchors the results in
              QguardLedger. The first prober is the team&apos;s own; the board shows each prober&apos;s stated location, and /rounds shows which probers have posted.
            </p>
          </div>
        </div>
        <div className="qg-card" id="opt-out">
          <h2 className="text-[20px] font-medium">Opting out</h2>
          <div className="qg-prose mt-3">
            <p>
              A host name on the opt-out list is refused by the live checker and skipped by the team&apos;s prober. The list is part of the site&apos;s source code, so
              every change to it is public. {OPT_OUT.length ? `It holds ${OPT_OUT.length} host${OPT_OUT.length === 1 ? "" : "s"} today.` : "It is empty today."}
            </p>
            <p>
              {contact ? (
                <>To ask for a host to be added, {contact}, from an address or account that shows you run that host.</>
              ) : (
                <>
                  A public contact for opt-out requests is not published yet; it will be listed here as soon as the project&apos;s public repository or X account
                  exists. Until then the board covers only the hosts listed on it, and live checks are limited as described above.
                </>
              )}
            </p>
            <p>Probers run by other operators read their own lists; the contract cannot stop anyone from making a TLS handshake to a public host.</p>
          </div>
        </div>
      </div>
    </>
  );
}

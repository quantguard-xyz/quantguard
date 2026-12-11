import { BRAND, CHAIN, LEDGER_ECDSA_NOTE, PROBER_TRUST_NOTE, TOKEN, boardScope, hasGithub } from "@/config/brand";
import { CONTRACTS, LEDGER_RULES, ledgerLive } from "@/config/contracts";
import { BOARD_HOSTS } from "@/config/hosts";

export const dynamic = "force-static";

/* A plain-text summary for language-model crawlers: what the site is, what runs, what does not, where to check. */
export function GET() {
  const body = `# ${BRAND.name}

> ${BRAND.slogan} ${BRAND.tagline}

${BRAND.description}

## Facts
- Chain: ${CHAIN.name} (chain id ${CHAIN.id}). Explorer: ${CHAIN.explorer}
- Contract: QguardLedger ${ledgerLive() ? CONTRACTS.ledger : "(not deployed yet)"}. No owner, no admin, no upgrade.
- Key exchange checked: X25519MLKEM768 (X25519 + ML-KEM-768, NIST FIPS 203), TLS 1.3, port 443. Three handshakes: hybrid only, classical only, browser-like.
- Results: green = hybrid-only handshake succeeded; yellow = TLS 1.3 without it; red = TLS 1.2 or older only; grey = no handshake (never red).
- Live checks run from the site's server and are not written on chain. Board rounds (${boardScope(BOARD_HOSTS.length)}) are anchored once a day after the team's prober starts posting; see /rounds for what exists.
- Round files are signed with ML-DSA-44 (NIST FIPS 204); the signature is checked in the browser from data read on chain. ${PROBER_TRUST_NOTE}
- ${LEDGER_ECDSA_NOTE}
- Probers lock a ${LEDGER_RULES.bondEth} ETH bond, returned ${LEDGER_RULES.bondDelayDays} days after retiring. Today every prober is run by the QuantGuard team.
- A green result is not a security guarantee. Certificates are still classical; only the key exchange is checked.
- Token: ${BRAND.symbol}. ${TOKEN.isLive ? `Address ${BRAND.ca}.` : "Not launched; address TBA."} Never needed for checks or verification. Token features are a concept.

## Pages
- ${BRAND.url}/check : live check of one host
- ${BRAND.url}/board : the daily board with each prober's result, time and location
- ${BRAND.url}/rounds : anchored rounds, probers, recorded disagreements
- ${BRAND.url}/docs : classification, round format, verification, running a prober
- ${BRAND.url}/about-probe : what a check sends, opt-out
- ${BRAND.url}/evidence : contract, real transactions and gas from receipts
- ${BRAND.url}/roadmap : running, ready, planned

## Links
- Site: ${BRAND.url}
${BRAND.hasX ? `- X: ${BRAND.x} (${BRAND.xHandle})\n` : ""}${hasGithub ? `- Source: ${BRAND.github}\n` : ""}
## Machine-readable
- ${BRAND.url}/api/proof
- ${BRAND.url}/api/health
- ${BRAND.url}/api/board
- ${BRAND.url}/api/check?host=<name>
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

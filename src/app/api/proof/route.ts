import { BRAND, CHAIN, explorerAddress, hasGithub } from "@/config/brand";
import { CONTRACT_NAME, CONTRACTS, LEDGER_RULES, TEAM_PROBERS, ledgerLive } from "@/config/contracts";
import { BOARD_HOSTS, OPT_OUT } from "@/config/hosts";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { ledgerState } from "@/lib/server/ledger";
import { runtimeInfo } from "@/lib/server/livecheck";
import { ok } from "@/lib/server/respond";
import bytecode from "@/lib/contracts/bytecode.json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/*
 * GET /api/proof — everything needed to check this site's claims elsewhere: the contract, the sha256 of its creation code
 * (compare with the explorer's verified source), its fixed rules, the probers and rounds read from events, the board list,
 * and what this server can and cannot do.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 400))) return tooMany();
  const s = ledgerLive() ? await ledgerState() : null;
  const rt = runtimeInfo();
  return ok(
    {
      project: BRAND.name,
      chain: { id: CHAIN.id, name: CHAIN.name, explorer: CHAIN.explorer },
      contract: {
        name: CONTRACT_NAME,
        deployed: ledgerLive(),
        address: CONTRACTS.ledger || null,
        explorer: ledgerLive() ? explorerAddress(CONTRACTS.ledger) : null,
        deployBlock: CONTRACTS.deployBlock || null,
        deployTx: CONTRACTS.ledgerTx || null,
        creationCodeSha256: bytecode.sha256,
        owner: "none (no owner, no admin, no upgrade, no pause)",
        rules: {
          bondEth: LEDGER_RULES.bondEth,
          bondReturnDelayDays: LEDGER_RULES.bondDelayDays,
          roundsPerProberPerDay: 1,
          lateGraceSec: LEDGER_RULES.graceSec,
          maxResultsPerRound: LEDGER_RULES.maxCount,
          maxBundleBytes: LEDGER_RULES.maxBundleBytes,
          signature: "ML-DSA-44 (FIPS 204), checked in the browser from the anchored bundle; the contract stores the key hash and binds it to one address",
        },
      },
      probers: s ? s.probers.map((p) => ({ address: p.address, label: p.label, keyVersion: p.keyVersion, pkHash: p.pkHash, runBy: p.team ? "the QuantGuard team" : "not the team (outside operator)", retired: p.retired })) : [],
      teamProbers: TEAM_PROBERS,
      rounds: s ? { count: s.rounds.length, newest: s.rounds[0] ?? null } : { count: 0, newest: null },
      disputes: s ? s.disputes.length : 0,
      board: { hosts: BOARD_HOSTS.length, list: BOARD_HOSTS.map((h) => h.host), optOut: OPT_OUT },
      liveCheck: {
        onChain: false,
        ports: [443],
        sends: "a TLS ClientHello only, three handshakes (hybrid-only, classical-only, browser-like), no HTTP request",
        runtime: { node: rt.node, openssl: rt.openssl, offersX25519MLKEM768: rt.hybrid },
        limits: "5 per minute and 40 per day per network, 60 fresh checks per minute site-wide, 10-minute cache per host",
      },
      notClaimed: [
        "A green result is not a security guarantee: it means one handshake used X25519MLKEM768 from one place at one time.",
        "Certificates and signatures on the web are still classical; only the key exchange is checked.",
        "Every prober running today is run by the QuantGuard team unless the list above says otherwise.",
      ],
      source: hasGithub ? BRAND.github : null,
      readAt: new Date().toISOString(),
    },
    30,
  );
}

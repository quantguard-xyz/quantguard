import { groupName } from "@/lib/qg/leaf";
import type { BundleEntry } from "@/lib/qg/bundle";

/*
 * Copy that depends on what QguardLedger holds right now. Nothing here claims daily rounds run while no prober is registered
 * or no round is anchored; the present-tense wording appears only once a real round exists, and it flips on its own because
 * every caller passes counts read from the chain (lib/server/status.ts).
 */

export type BoardStatus = {
  /** False when the chain could not be read and nothing was found: callers then use wording true in every state. */
  known: boolean;
  deployed: boolean;
  /** Registered probers that have not retired. */
  probers: number;
  /** Of those, the ones listed as run by the QuantGuard team. */
  teamProbers: number;
  rounds: number;
  latestRound: number | null;
};

export type Phase = "unknown" | "not-deployed" | "no-prober" | "no-round" | "running";

export function phaseOf(s: BoardStatus): Phase {
  if (s.rounds > 0) return "running";
  if (!s.known) return "unknown";
  if (!s.deployed) return "not-deployed";
  if (s.probers === 0) return "no-prober";
  return "no-round";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Static wording (layout metadata, share-image alt, JSON-LD): true whether or not a round exists yet. */
export const NEUTRAL_DESCRIPTION =
  "Check whether a host completes a TLS 1.3 handshake with hybrid post-quantum key exchange (X25519MLKEM768). Live checks from our server. Daily board rounds of Robinhood Chain RPCs, explorers and dapps, signed with ML-DSA-44 (FIPS 204), go into the QguardLedger contract as probers post them; /rounds shows how many exist.";

const HOME_LEAD = "Check whether a host completes a TLS 1.3 handshake with hybrid post-quantum key exchange (X25519MLKEM768). Live checks from our server. ";

export function statusCopy(s: BoardStatus, hostCount: number) {
  const p = phaseOf(s);
  const hosts = `${hostCount} public hosts people use with Robinhood Chain`;
  const roundsSoFar = plural(s.rounds, "round");

  const tagline = {
    running: `QuantGuard checks it live, and its daily board rounds are anchored on Robinhood Chain: ${roundsSoFar} in QguardLedger so far.`,
    "no-round": "QuantGuard checks it live. QguardLedger is live on Robinhood Chain and a prober is registered; the daily board rounds start with its first posted round.",
    "no-prober": "QuantGuard checks it live. QguardLedger is live on Robinhood Chain; the daily board rounds start once the team's prober is registered.",
    "not-deployed": "QuantGuard checks it live. The daily board rounds start once QguardLedger is deployed on Robinhood Chain and the team's prober is registered.",
    unknown: "QuantGuard checks it live. Daily board rounds go into QguardLedger on Robinhood Chain as probers post them; /rounds shows how many exist.",
  }[p];

  const homeDescription =
    p === "unknown"
      ? NEUTRAL_DESCRIPTION
      : HOME_LEAD +
        {
          running: `Once a day the board of Robinhood Chain RPCs, explorers and dapps is checked, signed with ML-DSA-44 (FIPS 204) and its Merkle root anchored in the QguardLedger contract (${roundsSoFar} so far).`,
          "no-round": "The QguardLedger contract is live on Robinhood Chain and a prober is registered; daily board rounds signed with ML-DSA-44 (FIPS 204) start with its first posted round.",
          "no-prober": "The QguardLedger contract is live on Robinhood Chain; daily board rounds signed with ML-DSA-44 (FIPS 204) start once the team's prober is registered.",
          "not-deployed": "Daily board rounds signed with ML-DSA-44 (FIPS 204) start once the QguardLedger contract is deployed on Robinhood Chain and the team's prober is registered.",
        }[p];

  const boardDescription = {
    running: `RPCs, explorers, dapps and data sites used with Robinhood Chain, checked once a day for X25519MLKEM768 and anchored in QguardLedger (${roundsSoFar} so far). Each result shows its prober, check time and location.`,
    "no-round": "RPCs, explorers, dapps and data sites used with Robinhood Chain. QguardLedger is live and a prober is registered; results appear here after its first round, each with its prober, check time and location.",
    "no-prober": "RPCs, explorers, dapps and data sites used with Robinhood Chain. QguardLedger is live; results appear here once the team's prober is registered and posts its first round, each with its prober, check time and location.",
    "not-deployed": "RPCs, explorers, dapps and data sites used with Robinhood Chain. Results appear here once QguardLedger is deployed and the team's prober posts its first round. Each host can already be checked live.",
    unknown: "RPCs, explorers, dapps and data sites used with Robinhood Chain, with each anchored result's prober, check time and location, read from QguardLedger.",
  }[p];

  const boardLead =
    p === "running"
      ? `${hostCount} public hosts people use with Robinhood Chain. Once a day each prober checks them all, signs the results with ML-DSA-44 and anchors the Merkle root in QguardLedger.`
      : `${hostCount} public hosts people use with Robinhood Chain. A registered prober checks them all once a day, signs the results with ML-DSA-44 and anchors the Merkle root in QguardLedger; ${p === "unknown" ? "the rounds posted so far are read from the chain below." : "no round has been posted yet."}`;

  const dailyFeature =
    p === "running"
      ? { title: "Daily board, anchored", body: `Once a day the team's prober checks the ${hosts} on the board, signs the results with ML-DSA-44 and anchors their Merkle root in QguardLedger.` }
      : {
          title: "Daily board, on chain",
          body:
            p === "unknown"
              ? `A prober checks the ${hosts} on the board once a day, signs the results with ML-DSA-44 and anchors their Merkle root in QguardLedger; /rounds lists the rounds posted so far.`
              : `QguardLedger ${p === "not-deployed" ? "is not deployed yet" : "is live"}. ${p === "no-round" ? "Once the registered prober posts its first round" : "Once the team's prober is registered"}, it checks the ${hosts} on the board once a day, signs the results with ML-DSA-44 and anchors their Merkle root there. No round has been posted yet.`,
        };

  const whoRuns =
    s.probers === 0
      ? p === "unknown"
        ? { title: "Who runs the probers", lead: "The team runs the first prober; the contract lets anyone register another one. /rounds lists every prober registered so far." }
        : { title: "No prober is registered yet; the first one will be the team's", lead: "Until someone else registers one, the board will depend on the team. The contract lets anyone change that." }
      : s.teamProbers === s.probers
        ? { title: "Today every prober is run by the QuantGuard team", lead: `${plural(s.probers, "prober")} registered, all run by the team, so today the board depends on the team. The contract lets anyone change that.` }
        : { title: `${plural(s.probers, "prober")} registered, ${s.teamProbers} run by the QuantGuard team`, lead: "Probers run by other operators post their own rounds; the board shows how many agree on each host." };

  const llmsRounds = {
    running: `Board rounds (${hosts}) are anchored once a day; ${roundsSoFar} in QguardLedger so far, see /rounds.`,
    "no-round": `Board rounds (${hosts}) start with the registered prober's first posted round; none has been posted yet.`,
    "no-prober": `Board rounds (${hosts}) start once the team's prober is registered on QguardLedger; no prober is registered and no round has been posted yet.`,
    "not-deployed": `Board rounds (${hosts}) start once QguardLedger is deployed and the team's prober is registered.`,
    unknown: `Board rounds (${hosts}) go into QguardLedger as probers post them; see /rounds for what exists.`,
  }[p];

  const llmsProbers =
    s.probers === 0
      ? p === "unknown"
        ? "The team runs the first prober; see /rounds for every prober registered."
        : "No prober is registered yet; the first one will be the team's."
      : s.teamProbers === s.probers
        ? `${plural(s.probers, "prober")} registered; today every prober is run by the QuantGuard team.`
        : `${plural(s.probers, "prober")} registered, ${s.teamProbers} run by the QuantGuard team.`;

  const checkNote =
    p === "running"
      ? "Live check from this server. Not written on chain; board hosts are anchored once a day."
      : "Live check from this server. Not written on chain; board rounds start once the team's prober is registered and posting.";

  const roadmapLedger =
    p === "running"
      ? `QguardLedger on Robinhood Chain: deployed, source verified on the explorer and checked byte for byte with verify-deployment. ${roundsSoFar} anchored so far.`
      : p === "unknown"
        ? "QguardLedger on Robinhood Chain: deployed, source verified on the explorer and checked byte for byte with verify-deployment. /rounds shows the rounds posted so far."
        : "QguardLedger on Robinhood Chain: deployed, source verified on the explorer and checked byte for byte with verify-deployment. No round has been posted yet, so the board has no anchored results.";

  const roadmapProber =
    p === "running"
      ? { running: true, text: "The team's daily prober: checks the board hosts, signs the round with ML-DSA-44 and posts it with its round file in calldata." }
      : {
          running: false,
          text: `The team's daily prober: checks the board hosts, signs the round with ML-DSA-44 and posts it with its round file in calldata. ${p === "unknown" ? "/rounds shows whether it has posted." : s.probers === 0 ? "Not registered on the ledger yet; no round has been posted." : "Registered; no round has been posted yet."}`,
        };

  return { phase: p, tagline, homeDescription, boardDescription, boardLead, dailyFeature, whoRuns, llmsRounds, llmsProbers, checkNote, roadmapLedger, roadmapProber };
}

/**
 * The live-check card's line about the board when no round is known to the browser (health.latestRound null). The ledger's
 * deploy status comes from /api/health, never from a fixed string.
 */
export function noRoundLine(ledgerDeployed: boolean): string {
  return ledgerDeployed
    ? "QguardLedger is deployed; no board round is anchored yet. Daily rounds start once the team's prober is registered and posting."
    : "Board rounds start once QguardLedger is deployed and the team's prober is registered; no round is anchored yet.";
}

/**
 * The key-exchange group for the result card's summary line. The browser-like handshake does not always report its group
 * (Node returns nothing for the hybrid group), so the group of the handshake that proves the result is shown instead.
 */
export function summaryGroup(entry: Pick<BundleEntry, "group" | "detail">): string {
  if (entry.group) return groupName(entry.group);
  const h = entry.detail.hybridOnly;
  if (h.ok && h.group) return `${groupName(h.group)} (hybrid-only handshake)`;
  const c = entry.detail.classicalOnly;
  if (c.ok && c.group) return `${groupName(c.group)} (classical-only handshake)`;
  return "group not reported";
}

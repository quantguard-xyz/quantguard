import assert from "node:assert/strict";
import { test } from "node:test";
import { NEUTRAL_DESCRIPTION, noRoundLine, phaseOf, statusCopy, summaryGroup, type BoardStatus } from "./statusCopy";
import { GROUP } from "./qg/leaf";

const base: BoardStatus = { known: true, deployed: true, probers: 0, teamProbers: 0, rounds: 0, latestRound: null };
const PRESENT = /once a day the board .* is checked|are anchored on Robinhood Chain|board hosts are anchored once a day|Daily board, anchored/i;
const BANNED = /\b(AI|memecoin|meme coin|community token|planned use|safe|secure|guaranteed|quantum-proof|quantum-safe|unbreakable|Q-day|demo|sample|simulation)\b/i;

const texts = (c: ReturnType<typeof statusCopy>) => [
  c.tagline, c.homeDescription, c.boardDescription, c.boardLead, c.dailyFeature.title, c.dailyFeature.body, c.whoRuns.title, c.whoRuns.lead,
  c.llmsRounds, c.llmsProbers, c.checkNote, c.roadmapLedger, c.roadmapProber.text,
];

test("phase follows the on-chain counts", () => {
  assert.equal(phaseOf(base), "no-prober");
  assert.equal(phaseOf({ ...base, probers: 1, teamProbers: 1 }), "no-round");
  assert.equal(phaseOf({ ...base, deployed: false }), "not-deployed");
  assert.equal(phaseOf({ ...base, known: false }), "unknown");
  assert.equal(phaseOf({ ...base, known: false, rounds: 2 }), "running");
  assert.equal(phaseOf({ ...base, probers: 1, teamProbers: 1, rounds: 3, latestRound: 3 }), "running");
});

test("zero rounds: no copy claims daily rounds run today; it says the ledger is live and when rounds start", () => {
  for (const s of [base, { ...base, probers: 1, teamProbers: 1 }, { ...base, deployed: false }, { ...base, known: false }]) {
    const c = statusCopy(s, 22);
    for (const t of texts(c)) assert.doesNotMatch(t, PRESENT, `${c.phase}: ${t}`);
  }
  for (const s of [base, { ...base, known: false }, { ...base, deployed: false }]) {
    for (const t of texts(statusCopy(s, 22))) assert.doesNotMatch(t, /every prober is run/i, t);
  }
  const c = statusCopy(base, 22);
  assert.match(c.tagline, /QguardLedger is live on Robinhood Chain; the daily board rounds start once the team's prober is registered/);
  assert.match(c.homeDescription, /QguardLedger contract is live .* start once the team's prober is registered/);
  assert.equal(c.whoRuns.title, "No prober is registered yet; the first one will be the team's");
  assert.equal(c.dailyFeature.title, "Daily board, on chain");
  assert.match(c.llmsProbers, /No prober is registered yet/);
  assert.equal(c.roadmapProber.running, false);
});

test("with real rounds the present-tense wording returns, with the real count", () => {
  const c = statusCopy({ ...base, probers: 1, teamProbers: 1, rounds: 4, latestRound: 4 }, 22);
  assert.equal(c.phase, "running");
  assert.match(c.tagline, /its daily board rounds are anchored on Robinhood Chain: 4 rounds in QguardLedger so far/);
  assert.match(c.homeDescription, /Once a day the board .* anchored in the QguardLedger contract \(4 rounds so far\)/);
  assert.match(c.boardDescription, /checked once a day .*\(4 rounds so far\)/);
  assert.equal(c.dailyFeature.title, "Daily board, anchored");
  assert.equal(c.whoRuns.title, "Today every prober is run by the QuantGuard team");
  assert.match(c.checkNote, /anchored once a day/);
  assert.equal(c.roadmapProber.running, true);
  assert.match(statusCopy({ ...base, probers: 1, teamProbers: 1, rounds: 1, latestRound: 1 }, 22).tagline, /1 round in QguardLedger/);
});

test("an outside prober is never counted as the team's", () => {
  const c = statusCopy({ ...base, probers: 2, teamProbers: 1, rounds: 5, latestRound: 5 }, 22);
  assert.equal(c.whoRuns.title, "2 probers registered, 1 run by the QuantGuard team");
  assert.doesNotMatch(c.llmsProbers, /every prober/);
});

test("no banned words in any state, and the static fallback never claims rounds exist", () => {
  for (const s of [base, { ...base, probers: 1, teamProbers: 1 }, { ...base, deployed: false }, { ...base, known: false }, { ...base, probers: 2, teamProbers: 1, rounds: 5, latestRound: 5 }]) {
    for (const t of texts(statusCopy(s, 22))) assert.doesNotMatch(t, BANNED, t);
  }
  assert.doesNotMatch(NEUTRAL_DESCRIPTION, PRESENT);
  assert.equal(statusCopy({ ...base, known: false }, 22).homeDescription, NEUTRAL_DESCRIPTION);
});

test("result card: the ledger's deploy status decides the no-round line", () => {
  assert.match(noRoundLine(true), /^QguardLedger is deployed; no board round is anchored yet\./);
  assert.doesNotMatch(noRoundLine(true), /once the ledger is deployed/);
  assert.match(noRoundLine(false), /once QguardLedger is deployed/);
});

test("summary group: shown from the handshake that reported it, never a bare 'no group'", () => {
  const ok = (group?: number) => ({ ok: true, ms: 9, protocol: "TLSv1.3", ...(group ? { group } : {}) });
  const fail = { ok: false, ms: 5, error: "refused" };
  assert.equal(summaryGroup({ group: GROUP.x25519, detail: { hybridOnly: fail, classicalOnly: ok(GROUP.x25519), browserLike: ok(GROUP.x25519) } }), "X25519");
  assert.match(summaryGroup({ group: 0, detail: { hybridOnly: ok(GROUP.X25519MLKEM768), classicalOnly: ok(GROUP.x25519), browserLike: ok() } }), /^X25519MLKEM768 \(hybrid-only handshake\)$/);
  assert.match(summaryGroup({ group: 0, detail: { hybridOnly: fail, classicalOnly: ok(GROUP.secp256r1), browserLike: ok() } }), /classical-only handshake/);
  assert.equal(summaryGroup({ group: 0, detail: { hybridOnly: fail, classicalOnly: fail, browserLike: ok() } }), "group not reported");
});

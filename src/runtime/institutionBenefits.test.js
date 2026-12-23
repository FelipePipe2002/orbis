/*! Open Historia — tests of what belonging to an institution brings © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/institutionBenefits.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { INSTITUTION_BENEFITS, applyInstitutionConsequence, consequencesOf, growthFrom, membershipGrowth, warmFellowMembers } from "./institutionBenefits.js";
import { INSTITUTION_KINDS, normalizeInstitutionRecord } from "./institutions.js";
import { DEFENSIVE_INSTITUTION_KINDS } from "./alliances.js";
import { applyInstitutionGovernanceCommand, institutionBallotSettlement } from "./institutionalGovernance.js";
import { withGrownEconomies } from "./countryStats.js";

const members = ["Argentina", "Chile", "Uruguay"];
const bloc = (extra = {}) => ({ id: "austral", name: "Austral Pact", kind: "regional_bloc", status: "active", foundedDate: "2016-01-01", members: members.map((polity) => ({ polity, status: "member" })), ...extra });
const economy = (gdp) => ({ economy: { gdp, gdpGrowth: 2, inflation: 5, unemployment: 5, publicDebt: 40, budgetBalance: -1 } });
const worldOf = (institution = bloc(), extra = {}) => ({
  institutions: { byId: { [institution.id]: institution } }, countryStats: { Argentina: economy(300e9), Chile: economy(100e9), Uruguay: economy(50e9), Peru: economy(150e9) },
  relations: [{ id: "r1", a: "Argentina", b: "Chile", score: 20 }], wars: [], agreements: [], ...extra,
});
const scoreOf = (world, a, b) => world.relations.find((relation) => [relation.a, relation.b].includes(a) && [relation.a, relation.b].includes(b))?.score;

test("every type has its benefits, and those that bind to defence are the game's own", () => {
  assert.deepEqual(Object.keys(INSTITUTION_BENEFITS).sort(), [...INSTITUTION_KINDS].sort());
  assert.deepEqual(Object.entries(INSTITUTION_BENEFITS).filter(([, brings]) => brings.defence).map(([kind]) => kind).sort(), [...DEFENSIVE_INSTITUTION_KINDS].sort());
});

test("a small economy gains more from a large bloc, and nobody gains twice", () => {
  const world = worldOf();
  assert.deepEqual(members.map((name) => growthFrom(world, bloc(), name)), [0.13, 0.31, 0.36]);
  assert.equal(growthFrom(world, bloc(), "Peru"), 0);
  const both = worldOf(bloc()); both.institutions.byId.union = bloc({ id: "union", kind: "economic_union" });
  assert.equal(membershipGrowth(both, "Chile"), 0.62);
  assert.equal(membershipGrowth(worldOf(bloc({ status: "dissolved" })), "Chile"), 0);
  const grown = withGrownEconomies(world, 365.25, { bonusOf: (name) => membershipGrowth(world, name) }).countryStats;
  assert.deepEqual([grown.Uruguay.economy.gdp / 50e9, grown.Peru.economy.gdp / 150e9].map((ratio) => Math.round(ratio * 1e4) / 1e4), [1.0236, 1.02]);
});

test("what an institution brought before the campaign began is in the figures already", () => {
  const seats = (dates) => bloc({ foundedDate: "1991-01-01", members: members.map((polity, index) => ({ polity, status: "member", sinceDate: dates[index] })) });
  const since = "2016-01-01";
  const old = seats(["1991-03-26", "1996-01-01", ""]);
  assert.deepEqual(members.map((name) => growthFrom(worldOf(old), old, name, { since })), [0, 0, 0]);
  assert.equal(warmFellowMembers(worldOf(old), { days: 30, since }).relations.length, 1);
  // A country that joins in play gains, and the others gain by it alone.
  const grown = seats(["1991-03-26", "1996-01-01", "2016-05-01"]);
  assert.equal(growthFrom(worldOf(grown), grown, "Uruguay", { since }), 0.36);
  assert.equal(growthFrom(worldOf(grown), grown, "Chile", { since }), 0.13);
  const warmed = warmFellowMembers(worldOf(grown), { days: 30, since });
  assert.deepEqual([scoreOf(warmed, "Argentina", "Chile"), scoreOf(warmed, "Chile", "Uruguay")], [20, 3]);
});

test("fellow members grow closer with time, up to what the type brings, but for those at odds", () => {
  const month = warmFellowMembers(worldOf(), { days: 30, date: "2016-02-01", round: 2 });
  assert.deepEqual([scoreOf(month, "Argentina", "Chile"), scoreOf(month, "Chile", "Uruguay")], [23, 3]);
  assert.equal(month.relations.find((relation) => relation.b === "Uruguay").summary, "Fellow members of Austral Pact.");
  assert.equal(scoreOf(warmFellowMembers(worldOf(), { days: 3650 }), "Chile", "Uruguay"), 45);
  const rivals = worldOf(bloc(), { relations: [{ a: "Argentina", b: "Chile", score: -50 }, { a: "Argentina", b: "Uruguay", score: 60 }] });
  const after = warmFellowMembers(rivals, { days: 365 });
  assert.deepEqual([scoreOf(after, "Argentina", "Chile"), scoreOf(after, "Argentina", "Uruguay")], [-50, 60]);
  // A quarrel of this very turn is left to it, and so are two at war.
  assert.equal(scoreOf(warmFellowMembers(worldOf(), { days: 30, before: { relations: [{ a: "Argentina", b: "Chile", score: 40 }] } }), "Argentina", "Chile"), 20);
  assert.equal(scoreOf(warmFellowMembers(worldOf(bloc(), { wars: [{ status: "active", sideA: ["Argentina"], sideB: ["Chile"] }] }), { days: 30 }), "Argentina", "Chile"), 20);
  const world = worldOf();
  assert.equal(warmFellowMembers(world, { days: 0 }), world);
});

test("a trade agreement a council passes is made, through the governance itself", () => {
  const institution = normalizeInstitutionRecord({ ...bloc(), charter: { votingRule: { type: "simple-majority", threshold: 0.5, quorum: 0.5, eligibleStatuses: ["member"] } } }, "austral", {});
  let state = { world: worldOf(institution), chats: [], events: [] };
  const command = (body) => { const result = applyInstitutionGovernanceCommand({ ...state, institutionId: "austral", playerCountry: "Argentina", date: "2016-03-01", command: body }); state = { world: result.world, chats: result.chats, events: result.events }; return result; };
  const { proposal } = command({ type: "lodge-proposal", proposer: "Argentina", proposal: { type: "resolution", title: "Free Trade Act", summary: "No duties between members.", consequences: consequencesOf("trade", { institution, title: "Free Trade Act", summary: "No duties between members." }) } });
  command({ type: "call-vote", proposalId: proposal.id, caller: "Argentina" });
  let last;
  for (const polity of members) if (last?.proposal?.status !== "implementation") last = command({ type: "vote", proposalId: proposal.id, polity, choice: "yes", authority: polity === "Argentina" ? "player" : "npc", finalizeWhenComplete: true, implementWhenPassed: true });
  assert.equal(last.proposal.implementation.status, "complete");
  const [agreement] = state.world.agreements;
  assert.deepEqual([agreement.title, agreement.type, agreement.parties, agreement.status], ["Free Trade Act", "trade_economic", members, "active"]);
});

test("a common project is opened, and sanctions are felt", () => {
  const world = worldOf();
  const apply = (effect, options = {}) => applyInstitutionConsequence({ world, institution: bloc(), proposal: { id: "p", title: "T" }, date: "2016-03-01", playerCountry: "Argentina", consequence: consequencesOf(effect, { institution: bloc(), title: "T", target: "Peru" })[0], ...options });
  let opened;
  apply("project", { openProject: (current, project) => { opened = project; return current; } });
  assert.deepEqual([opened.name, opened.tags], ["T", ["Austral Pact"]]);
  const { world: hit } = apply("sanctions", { patchStats: (current, country, patch) => ({ ...current, countryStats: { ...current.countryStats, [country]: patch } }) });
  assert.deepEqual([scoreOf(hit, "Argentina", "Peru"), scoreOf(hit, "Uruguay", "Peru"), hit.countryStats.Peru.economy.gdpGrowth], [-20, -20, 0.9]);
  assert.match(applyInstitutionConsequence({ world, institution: bloc(), consequence: { kind: "sanctions-authorization", payload: { direct: true, target: "Chile" } } }).error, /no member/);
  assert.equal(applyInstitutionConsequence({ world, institution: bloc(), consequence: { kind: "sanctions-authorization", payload: { target: "Peru" } } }), null, "an authorization for later is left to those who use it");
  assert.deepEqual(consequencesOf("statement", { institution: bloc() }), []);
});

test("the accused cannot hold up a verdict on them by not voting", () => {
  const ballots = Object.fromEntries(["Chile", "Uruguay"].map((polity) => [polity, { polity, choice: "yes" }]));
  const proposal = { id: "s", status: "voting", createdBy: "Uruguay", voting: { rule: { type: "simple-majority", quorum: 0.5 }, eligibleVoters: members, ballots }, consequences: [{ kind: "institution-membership", op: "suspend", polity: "Argentina" }] };
  assert.equal(institutionBallotSettlement({ institution: bloc(), proposal, playerCountry: "Argentina" }).close, true);
  assert.equal(institutionBallotSettlement({ institution: bloc(), proposal: { ...proposal, consequences: [] }, playerCountry: "Argentina" }).close, false, "any other ballot waits for the player");
});

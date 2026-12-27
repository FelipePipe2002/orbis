/*! Open Historia — the data of the 2026 scenario holds together © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/modernDay2026.test.js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import * as data from "../../scripts/presets/modern-day-2026.data.mjs";
import { scenarioPolitics } from "../../scripts/presets/enrich-scenario.mjs";
import { compilePregameBootstrapCandidate, PREGAME_BOOTSTRAP_CONTRACT_VERSION } from "../Game/AI/pregameBootstrapCompiler.js";
import { defendersOf } from "./alliances.js";
import { compareGameDates, parseGameDate } from "./gameDates.js";
import { scenarioFrontWars } from "./fronts/scenarioFronts.js";
import { normalizeWorldState } from "./gameState.js";
import { advanceRotatingSeats, seatEvents } from "./rotatingSeats.js";
import { countElection, governmentStanding } from "./homePolitics.js";
import { INSTITUTION_KINDS } from "./institutions.js";
import { IDEOLOGIES } from "./politics.js";
import { prehistoryProblems } from "./scenarioPrehistory.js";

const seed = JSON.parse(fs.readFileSync(new URL("../../server/seed/default/world.json", import.meta.url), "utf8"));
const world = normalizeWorldState({
  polityOverrides: seed.polityOverrides, relations: data.relations.map((relation, index) => ({ id: `r${index}`, ...relation })),
  institutions: { byId: Object.fromEntries(data.institutions.map((institution) => [institution.id, { status: "active", ...institution }])) }, agreements: data.agreements.map((agreement, index) => ({ id: `t${index}`, ...agreement })),
});

test("the dated presidencies and council seats survive the scenario and a saved game", () => {
  const starting = normalizeWorldState({ ...world, rotatingSeats: data.rotatingSeats });
  const next = advanceRotatingSeats({ world: starting, fromDate: data.startDate, toDate: "2027-01-01" });
  assert.deepEqual(next.skipped, []);
  assert.equal(next.applied.length, 7);
  const events = seatEvents(next.applied, { chair: "Chair", members: "Members" });
  assert.equal(events.length, 3);
  assert.match(events[1].description, /Panama → Trinidad and Tobago/);
  const restored = normalizeWorldState(JSON.parse(JSON.stringify(next.world)));
  const byId = restored.institutions.byId;
  const un = byId["united-nations-security-council"];
  assert.equal(un.members.filter((member) => member.status === "member").length, 15);
  assert.deepEqual(un.charter.votingRule.vetoPolities, starting.institutions.byId[un.id].charter.votingRule.vetoPolities);
  const chair = (institution) => institution.members.filter((member) => member.role === "leader").map((member) => member.polity);
  assert.deepEqual(chair(byId["group-of-twenty"]), ["United Kingdom"]);
  assert.deepEqual(chair(byId["european-union"]), ["Lithuania"]);
  const later = advanceRotatingSeats({ world: restored, fromDate: "2027-01-01", toDate: "2031-12-31" });
  assert.deepEqual(later.skipped, []);
  assert.equal(later.applied.length, 7);
  assert.deepEqual(chair(later.world.institutions.byId["european-union"]), ["Malta"]);
  assert.deepEqual(chair(starting.institutions.byId["european-union"]), ["Ireland"]);
});

test("everybody named is on the Modern Day map, and no pair is told twice", () => {
  const countries = new Set(Object.keys(seed.polityOverrides));
  const named = [...data.institutions.flatMap(({ members, leaders = [] }) => [...members.map(({ polity }) => polity), ...leaders]), ...data.agreements.flatMap(({ parties }) => parties), ...data.relations.flatMap(({ a, b }) => [a, b]), ...data.wars.flatMap(({ sideA, sideB }) => [...sideA, ...sideB]), ...data.crises.flatMap(({ participants }) => participants)];
  assert.deepEqual([...new Set(named)].filter((name) => !countries.has(name)), []);
  const keys = data.relations.map(({ a, b }) => [a, b].sort().join("|"));
  assert.equal(new Set(keys).size, keys.length);
  for (const { name, members, kind } of data.institutions) {
    assert.equal(new Set(members.map(({ polity }) => polity)).size, members.length, name);
    assert.ok(INSTITUTION_KINDS.includes(kind), name);
  }
});

test("the world keeps all of it, and its alliances bind", () => {
  assert.deepEqual([Object.keys(world.institutions.byId).length, world.agreements.length, world.relations.length], [data.institutions.length, data.agreements.length, data.relations.length]);
  const defends = (country) => defendersOf(world, country).map(({ ally }) => ally);
  assert.equal(defends("Poland").length, 31);
  assert.ok(defends("Japan").includes("United States") && !defends("United States").includes("Japan"), "a guarantee runs one way");
  assert.ok(!defends("Russia").includes("Armenia"), "Armenia froze its part");
  assert.deepEqual(defends("Argentina"), []);
});

test("the wars and crises are taken as the facts of the first day, and all of it is past", () => {
  const eventIdsByRef = new Map(data.events.filter(({ ref }) => ref).map(({ ref, id }) => [ref, id]));
  for (const ref of Object.values(data.sources).flat()) assert.ok(eventIdsByRef.has(ref), ref);
  const from = (ref) => (data.sources[ref] ? { sourceEventRefs: data.sources[ref] } : {});
  const facts = [...data.wars.map((war) => ({ kind: "war", ...war, ...from(war.ref) })), ...data.crises.map((crisis) => ({ kind: "storyline", status: "active", ...crisis, ...from(crisis.ref) }))];
  const compiled = compilePregameBootstrapCandidate({ candidate: { contractVersion: PREGAME_BOOTSTRAP_CONTRACT_VERSION, facts }, world, eventIdsByRef, startDate: data.startDate, round: 1 });
  assert.equal(compiled.ok, true, compiled.error);
  assert.deepEqual([compiled.projectedWorld.wars.length, compiled.projectedWorld.storylines.length], [data.wars.length, facts.length]);
  assert.deepEqual(scenarioFrontWars(data.fronts, compiled.projectedWorld.wars, data.startDate), [], "each front is of a war on record");
  assert.deepEqual(prehistoryProblems({ events: data.events }, { startDate: data.startDate }), []);
  const dates = [...data.agreements, ...data.wars, ...data.crises].map(({ startedDate }) => startedDate).concat(data.institutions.flatMap(({ foundedDate, members }) => [foundedDate, ...members.map(({ sinceDate }) => sinceDate)])).filter(Boolean);
  for (const date of dates) assert.ok(parseGameDate(date) && compareGameDates(date, data.startDate) < 0, date);
});

test("the parties of the countries that have them can govern, oppose and be voted for", () => {
  const politics = normalizeWorldState({ polityOverrides: seed.polityOverrides, politicalActors: { byPolity: Object.fromEntries(Object.entries(data.politics).map(([name, actor]) => [name, { polityKey: name, name, ...actor }])) } });
  for (const [name, { parties, government }] of Object.entries(data.politics)) {
    const { voters, seats } = governmentStanding(politics, name);
    assert.ok(voters > 20 && voters < 60 && seats > 30 && seats < 70, `${name}: ${voters}% of the voters, ${seats}% of the seats`);
    assert.ok(parties.reduce((sum, party) => sum + party.seats, 0) <= government.legislatureSeats, name);
    assert.ok(parties.reduce((sum, party) => sum + party.support.percent, 0) <= 100, name);
    for (const party of parties) assert.ok(IDEOLOGIES.find(({ id }) => id === party.ideologyFamily)?.subideologies.includes(party.subideology), `${name}: ${party.name}, ${party.subideology}`);
    const vote = countElection(politics, { player: name, round: 1, date: "2027-01-01" });
    assert.equal(vote.shares.reduce((sum, share) => sum + share.seats, 0), government.legislatureSeats, name);
  }
});

test("dated legislative rosters keep minority governments, supermajorities and unaligned members", () => {
  const profiles = scenarioPolitics(data);
  assert.equal(Object.keys(profiles).length, 13);
  const byPolity = Object.fromEntries(Object.entries(profiles).map(([name, row]) => [name, { name, polityKey: name, ...row }]));
  const politics = normalizeWorldState({ polityOverrides: seed.polityOverrides, politicalActors: { byPolity } });
  const expected = {
    France: [544, 163, 577], Italy: [378, 235, 400], Brazil: [512, 98, 513], India: [475, 280, 543],
    Japan: [460, 352, 465], Mexico: [499, 364, 500], Canada: [338, 172, 343], Poland: [448, 239, 460],
  };
  for (const [name, [named, bloc, total]] of Object.entries(expected)) {
    assert.ok(seed.polityOverrides[name], name);
    const { government, parties } = politics.politicalActors.byPolity[name];
    const allies = [...government.rulingPartyIds, ...government.coalitionPartyIds];
    const seats = (rows) => rows.reduce((sum, party) => sum + party.seats, 0);
    assert.equal(seats(parties), named, name);
    assert.equal(seats(parties.filter((party) => allies.includes(party.id))), bloc, name);
    assert.equal(government.legislatureSeats, total);
    assert.ok(parties.reduce((sum, party) => sum + party.support.percent, 0) <= 100, name);
    for (const party of parties) {
      assert.ok(party.support.basis, name);
      if (party.ideologyFamily) assert.ok(IDEOLOGIES.find(({ id }) => id === party.ideologyFamily)?.subideologies.includes(party.subideology), name);
    }
    assert.equal(seats(countElection(politics, { player: name, round: 1, date: "2027-01-01" }).shares), total, name);
  }
  assert.equal(politics.politicalActors.byPolity.Brazil.parties.filter((row) => !row.role).length, 16);
});

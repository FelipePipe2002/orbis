/*! Open Historia — tests of the forces at home and the elections © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/homePolitics.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { chooseOption, leaveUndecided } from "./decisions.js";
import { addGameDays } from "./gameDates.js";
import { normalizeWorldState } from "./gameState.js";
import { ACTS, countElection, forcesOf, governmentStanding, normalizeHome, operationsOfAct, operationsOfVote, planHome, withHomeTurn } from "./homePolitics.js";
import { applyPoliticalActorOperation } from "./politicalActorOps.js";

const party = (id, percent, seats) => ({ id, name: `Party ${id}`, leader: `Leader ${id}`, support: { percent }, seats });
const worldOf = ({ parties = [party("a", 30, 40), party("b", 12, 14), party("c", 35, 36), party("d", 10, 10)], patience = {}, stability = 50, election = null, ruling = ["a"], coalition = ["b"], ...extra } = {}) => ({
  politicalActors: { byPolity: { Aland: { polityKey: "Aland", parties, government: { rulingPartyIds: ruling, coalitionPartyIds: coalition, legislatureSeats: 100, headOfGovernment: "Leader a" } } } },
  countryStats: { Aland: { stability } },
  home: { country: "Aland", round: 3, election, forces: [["partner", "b"], ["opposition", "c"], ["street"], ["army"]].map(([kind, partyId]) => ({ kind, partyId, name: partyId ? `Party ${partyId}` : kind, patience: patience[kind] ?? 60, warned: patience[`${kind}Warned`] })) },
  ...extra,
});
const period = { player: "Aland", from: "2026-08-01", to: "2026-08-31", days: 30 };
const turn = { player: "Aland", round: 4, date: "2026-08-31", days: 30, addDays: addGameDays };
const actsOver = (options, rounds = 200) => Array.from({ length: rounds }, (_, round) => planHome(worldOf(options), { ...period, round }).acts);
const force = (world, kind) => world.home.forces.find((entry) => entry.kind === kind);

test("a country has its partners, its opposition, its streets and its army, with or without parties", () => {
  assert.deepEqual(forcesOf(worldOf(), "Aland").map(({ id, name }) => [id, name]), [["partner:b", "Party b"], ["opposition", "Party c"], ["street", "The streets"], ["army", "The army"]]);
  assert.deepEqual(forcesOf({}, "Aland").map(({ id, name }) => [id, name]), [["opposition", "The opposition"], ["street", "The streets"], ["army", "The army"]]);
  assert.deepEqual(governmentStanding(worldOf(), "Aland"), { voters: 42, seats: 54 });
  assert.deepEqual(governmentStanding({}, "Aland"), { voters: null, seats: null });
});

test("the content stay quiet, the impatient act, and nobody does before they were ever asked", () => {
  const quiet = { patience: { partner: 80, opposition: 80, street: 90, army: 90 } };
  assert.ok(actsOver(quiet).every((acts) => acts.length === 0));
  const angry = actsOver({ patience: { street: 10 } }).flat();
  assert.ok(angry.length > 120 && angry.every(({ act }) => act === ACTS.strike));
  assert.ok(actsOver({ patience: { street: 35 } }).flat().every(({ act }) => act === ACTS.march || act === ACTS.challenge));
  assert.deepEqual(planHome({ ...worldOf({ patience: { street: 1 } }), home: null }, { ...period, round: 1 }).acts, []);
  assert.ok(actsOver({ patience: { street: 1, partner: 1, army: 1, opposition: 1 }, stability: 10 }).every((acts) => acts.length <= 2));
  assert.deepEqual(actsOver({ patience: { street: 10 } }), actsOver({ patience: { street: 10 } }), "a turn asked again falls the same way");
});

test("a partner warns before it leaves, and then it is out of the government", () => {
  assert.ok(actsOver({ patience: { partner: 20 } }).flat().filter(({ id }) => id === "partner:b").every(({ act }) => act === ACTS.ultimatum));
  const world = worldOf({ patience: { partner: 20, partnerWarned: true, street: 80 } });
  const { acts, forces } = planHome(world, { ...period, round: 5 });
  assert.deepEqual(acts, [{ id: "partner:b", act: ACTS.leaves }]);
  for (const { op, args } of operationsOfAct(world, { act: ACTS.leaves, force: forces[0] })) applyPoliticalActorOperation(world, { op, polityKey: "Aland", ...args });
  const after = withHomeTurn(world, { acts }, turn);
  assert.deepEqual(after.home.forces.map(({ kind }) => kind), ["opposition", "street", "army"]);
  assert.equal(governmentStanding(after, "Aland").seats, 40);
});

test("a government with a majority is not brought down, one without may be, and then there is an early election", () => {
  const strong = [party("a", 52, 60), party("b", 8, 6), party("c", 30, 34)];
  assert.ok(actsOver({ parties: strong, patience: { street: 5 } }).flat().every(({ id }) => id !== "opposition"));
  const weak = actsOver({ patience: { street: 15 }, coalition: [] }, 400).flat().filter(({ id }) => id === "opposition").map(({ act }) => act);
  assert.ok(weak.includes(ACTS.falls) && weak.includes(ACTS.challenge));
  const after = withHomeTurn(worldOf(), { acts: [{ id: "opposition", act: ACTS.falls }] }, turn);
  assert.deepEqual(after.home.election, { date: "2026-10-30", elects: "government", early: true });
});

test("the army moves only against a government that is losing its hold, and after it has warned", () => {
  assert.ok(actsOver({ patience: { army: 5 }, stability: 70 }).flat().every(({ id }) => id !== "army"));
  assert.ok(actsOver({ patience: { army: 5, street: 90 }, stability: 15 }).flat().every(({ act }) => act === ACTS.warning || act === ACTS.challenge));
  const late = actsOver({ patience: { army: 5, armyWarned: true, street: 90 }, stability: 5 }).flat().map(({ act }) => act);
  assert.ok(late.includes(ACTS.coup) && late.includes(ACTS.putsch));
  const after = withHomeTurn(worldOf({ election: { date: "2027-05-01" } }), { acts: [{ id: "army", act: ACTS.coup }] }, turn);
  assert.deepEqual([after.home.election, after.home.noElections], [null, true]);
});

test("an election is counted by the voters: every seat is somebody's, and who has fewer loses", () => {
  const election = { date: "2026-08-20", elects: "government" };
  const { vote } = planHome(worldOf({ election }), { ...period, round: 7 });
  assert.equal(vote.shares.reduce((total, share) => total + share.seats, 0), 100);
  assert.ok(Math.abs(vote.shares.reduce((total, share) => total + share.percent, 0) - 100) < 0.5);
  assert.equal(vote.kept, true, "the government's parties together have more than the largest other");
  const lost = countElection(worldOf({ coalition: [], parties: [party("a", 20, 40), party("b", 12, 14), party("c", 39, 36), party("d", 10, 10)] }), { player: "Aland", round: 1, date: "2026-08-20" });
  assert.deepEqual([lost.kept, lost.winner, lost.partners], [false, "Party c", ["Party b", "Party d"]]);
  const midterm = countElection(worldOf({ coalition: [], parties: [party("a", 20, 40), party("c", 45, 36)] }), { player: "Aland", elects: "legislature", round: 1 });
  assert.equal(midterm.kept, true, "a vote for the legislature leaves the government in office");
  assert.equal(countElection({}, { player: "Aland" }), null, "where no party is on record nobody is counted");
  assert.equal(planHome(worldOf({ election: { date: "2027-01-01" } }), { ...period, round: 1 }).vote, null);
});

test("a lost election changes who governs, and the new government has its first months", () => {
  const world = normalizeWorldState(worldOf({ patience: { street: 10, army: 40 }, coalition: [], parties: [party("a", 20, 40), party("b", 12, 14), party("c", 39, 36), party("d", 10, 10)], election: { date: "2026-08-20" } }));
  const { vote } = planHome(world, { ...period, round: 2 });
  for (const { op, args } of operationsOfVote(world, vote, { player: "Aland", partners: ["Party d", "Party a", "Nobody"], next: "2030-08-20" })) applyPoliticalActorOperation(world, { op, polityKey: "Aland", ...args });
  const { government, parties } = world.politicalActors.byPolity.Aland;
  assert.deepEqual([government.rulingPartyIds, government.coalitionPartyIds, government.headOfGovernment.name, government.nextElection], [["c"], ["d"], "Leader c", "2030-08-20"]);
  assert.equal(parties.reduce((total, entry) => total + entry.seats, 0), 100);
  const after = withHomeTurn(world, { vote, election: { date: "2030-08-20" } }, turn);
  assert.deepEqual([after.home.lastElection.kept, after.home.lastElection.winner, after.home.election.date], [false, "Party c", "2030-08-20"]);
  assert.ok(force(after, "street").patience > 60 && force(after, "street").wants === "");
  assert.deepEqual(after.home.forces.filter(({ kind }) => kind !== "army" && kind !== "street").map(({ name }) => name), ["Party d", "Party a"]);
  assert.deepEqual(normalizeHome(JSON.parse(JSON.stringify(after.home))), after.home, "it is kept as it was written");
});

test("what they said is kept, moves their patience, and time brings it back a little", () => {
  const after = withHomeTurn(worldOf(), { said: { street: { feels: "far worse", wants: "Cheaper bread.", because: "Bread doubled." }, army: { feels: "better" } } }, turn);
  assert.deepEqual([force(after, "street").patience, force(after, "street").wants, force(after, "army").patience], [42, "Cheaper bread.", 68]);
  assert.equal(force(withHomeTurn(worldOf({ patience: { street: 10 } }), {}, turn), "street").patience, 13);
  assert.equal(withHomeTurn(worldOf(), { election: "none" }, turn).home.noElections, true);
  const confirmed = withHomeTurn(worldOf({ patience: { street: 20 } }), { vote: { date: "2026-08-20", elects: "government", kept: true, winner: "Party a", shares: [] } }, turn);
  assert.ok(force(confirmed, "street").patience >= 32 && force(confirmed, "opposition").patience < 61, "a government confirmed is given some time");
});

test("the answer to a partner's demand moves its patience at once, and so does none", () => {
  const option = (meets, label) => ({ label, text: "How it is done.", gain: { what: "stability" }, cost: { what: "debt" }, meets });
  const world = worldOf({ patience: { partner: 22, partnerWarned: true }, decision: { id: "d", round: 3, title: "Party b wants the ministry", force: "partner:b", forceName: "Party b", options: [option("all", "Give it"), option("part", "Share it"), option("nothing", "Refuse")] } });
  const after = (id) => force(chooseOption(world, id, { country: "Aland" }).world, "partner");
  assert.deepEqual(["option-1", "option-2", "option-3"].map((id) => [after(id).patience, after(id).warned === true]), [[52, false], [34, true], [0, true]]);
  assert.equal(force(leaveUndecided(world, { country: "Aland" }), "partner").patience, 7);
});

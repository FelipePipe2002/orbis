/*! Open Historia — tests of how the forces at home are asked for and read © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localHome.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { addGameDays } from "../../runtime/gameDates.js";
import { validateGameplayPayload } from "./gameplaySchemas.js";
import { buildLocalHomeRequest, readLocalHome } from "./localHome.js";

const forces = [{ id: "partner:b", kind: "partner", name: "Party b", partyId: "b", patience: 30, warned: true, wants: "The ministry of works." }, { id: "street", kind: "street", name: "The streets", patience: 15 }, { id: "army", kind: "army", name: "The army", patience: 80 }];
const share = (id, percent, extra) => ({ id, party: `Party ${id}`, percent, seats: percent, ...extra });
const lost = { date: "2026-08-20", elects: "government", kept: false, winner: "Party c", winnerId: "c", leader: "Leader c", shares: [share("c", 45), share("d", 35), share("a", 20, { governed: true, rules: true })], partners: ["Party d"] };
const said = (extra) => ({ because: "The price of power doubled.", feels: "worse", wants: "Cheaper power for homes.", ...extra });
const acting = said({ day: 9, deed: "Two hundred thousand people fill the avenues of the capital and stop the trains", after: "The mint closes for a week.", title: "The Capital Stands Still" });
const read = (answer, plan) => readLocalHome(answer, { forces, acts: [], vote: null, ...plan }, { player: "Aland", to: "2026-08-31", dateOf: (day) => `2026-08-0${day}`, addDays: addGameDays, addYears: (date, years) => `${Number(date.slice(0, 4)) + years}${date.slice(4)}`, isDate: (date) => date > "2026-08-31" });
const valid = (events) => assert.equal(validateGameplayPayload("jumpForward", { events, stopDate: "2026-08-31", summary: "A month." }).error ?? "", "");

test("every force is asked how it stands, and only those that act for what they did", () => {
  const build = (plan, extra) => buildLocalHomeRequest({ forces, acts: [], vote: null, ...plan }, { player: "Aland", orders: ["Double the price of power"], ...extra });
  const { tool, userMessage } = build({ acts: [{ id: "street", act: "strike" }] });
  const fields = (name) => Object.keys(tool.schema.properties[name].properties);
  assert.deepEqual([fields("force1").includes("deed"), fields("force2").includes("deed"), "next_election" in tool.schema.properties], [false, true, false]);
  assert.match(userMessage, /Party b\][^[]*is close to breaking[^[]*It has set the government a demand: The ministry of works/);
  assert.deepEqual(tool.schema.properties.force1.properties.over.enum, ["Double the price of power", "none of them"]);
  assert.match(userMessage, /The streets\][^[]*IT ACTS/);
  assert.match(userMessage, /Double the price of power/);
  assert.ok("next_election" in build({}, { known: false }).tool.schema.properties);
  const night = build({ vote: lost });
  assert.match(night.userMessage, /Party c 45% \(45 seats\)[^]*The government has lost\. Party c, led by Leader c forms the next one/);
  assert.deepEqual(night.tool.schema.properties.election.properties.partners.items.enum, ["Party d"]);
});

test("an act is an event at home, a quiet force is not, and an ultimatum waits for the player", () => {
  const { events, turn, ultimatum } = read({ force1: said({ ...acting, title: "Party b Wants the Ministry" }), force2: acting, force3: said({ feels: "the same" }) }, { acts: [{ id: "street", act: "strike" }, { id: "partner:b", act: "ultimatum" }] });
  assert.deepEqual(events.map((event) => [event.title, event.date, event.importance, event.kind]), [["Party b Wants the Ministry", "2026-08-09", "minor", "domestic"], ["The Capital Stands Still", "2026-08-09", "major", "domestic"]]);
  assert.match(events[1].description, /stop the trains\. The mint closes for a week\.$/);
  assert.deepEqual(turn.acts.map(({ act }) => act), ["ultimatum", "strike"]);
  assert.equal(turn.said.army.feels, "the same");
  const fallen = read({ force2: acting }, { acts: [{ id: "street", act: "falls" }] }).events[0];
  assert.match(fallen.description, /The government has fallen, and stays only until the election of 2026-10-30\.$/);
  assert.equal(JSON.parse(fallen.impacts.politicalActorOps[0].argsJson).patch.nextElection, "2026-10-30");
  assert.deepEqual([ultimatum.force, ultimatum.title], ["partner:b", "Party b Wants the Ministry"]);
  valid(events);
});

test("the story of an election carries the count, and what it changed", () => {
  const { events, turn } = read({ election: { night: "Turnout was the highest in a generation and the north decided it.", why: "The price of power.", partners: ["Party d"], head: "Leader c", next: "It halves the price of power.", years: 4, title: "Party c Sweeps Aland" } }, { vote: lost });
  assert.match(events[0].description, /Party c 45% \(45 seats\), Party d 35% \(35 seats\), Party a 20% \(20 seats\)\.$/);
  const operations = events[0].impacts.politicalActorOps.map(({ op, argsJson }) => [op, JSON.parse(argsJson)]);
  assert.deepEqual(operations.find(([op]) => op === "form-coalition")[1], { rulingPartyIds: ["c"], coalitionPartyIds: ["d"] });
  assert.deepEqual([turn.vote.winner, turn.election], ["Party c", { date: "2030-08-20", elects: "government" }]);
  valid(events);
  // Without a word of the model's the election was held all the same.
  assert.match(read({}, { vote: lost }).events[0].description, /Party c 45%/);
});

test("the day of the next election is asked once, and a country may hold none", () => {
  const answer = (date, people_vote = "yes") => ({ next_election: { people_vote, date, elects: "only the legislature, or part of it" } });
  const next = (...said) => read(answer(...said)).turn.election;
  assert.deepEqual(next("2027-10-24"), { date: "2027-10-24", elects: "legislature" });
  assert.equal(next("2026-01-01"), null);
  assert.equal(next("2026-08-31", "never"), "none");
  const recorded = readLocalHome(answer("2026-08-31", "never"), { forces, acts: [], vote: null }, { player: "Aland", to: "2026-08-31", isDate: (date) => date > "2026-08-31", onRecord: "2027-10-24" });
  assert.equal(recorded.turn.election.date, "2027-10-24", "a day on record is not the model's to say");
  assert.deepEqual(read(null), { events: [], turn: { acts: [], said: {}, election: null, vote: null }, ultimatum: null });
});

test("a headline that gives the victory to a loser is not told, nor its story", () => {
  const kept = { ...lost, kept: true, winner: "Party a", winnerId: "a", partners: [], shares: [share("c", 37), share("a", 30, { governed: true, rules: true }), share("d", 9, { governed: true })] };
  const { userMessage } = buildLocalHomeRequest({ forces, acts: [], vote: kept }, { player: "Aland" });
  assert.match(userMessage, /The government has WON/);
  assert.match(userMessage, /have 39% against 37% for Party c\. Party c has LOST/);
  const told = (title) => read({ election: { night: "Party c conquers the capital in the largest turnout of a generation.", why: "Prices.", next: "It begins.", years: 4, title } }, { vote: kept }).events[0];
  assert.equal(told("Party c Wins the Presidency, Ending the Rule of Party a").title, "Party a wins the election in Aland");
  assert.doesNotMatch(told("Party c Wins the Presidency, Ending the Rule of Party a").description, /conquers the capital/);
  assert.match(told("Party a Holds On Against Party c").description, /conquers the capital/);
});

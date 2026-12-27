/*! Orbis — results, interruptions and replay, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { afterMatches, competitionFor, standingsOf } from "./standings.js";
import { normalizePerson, withDaysLived, withHangSettled, withSceneBeat, withSceneClosed, worldWithPerson } from "./person.js";
import { buildNeedsRequest, readNeeds } from "../Game/AI/personSkills.js";
import { buildPlansRequest, readPlans } from "../Game/AI/personRequest.js";
import { buildEndRequest, readEnd } from "../Game/AI/personScene.js";
import { roundStatChanges } from "../Game/GameUI/roundStats.js";

const cup = { id: "series", name: "River Cup", skill: "Rowing", rival: "Jo Park", side: "Swifts", other: "Kites", from: "2026-06-01", until: "2026-07-15" };
const skill = { name: cup.skill, value: 36 };
const turn = { from: cup.from, days: 7, to: "2026-06-08", round: 2 };
const start = worldWithPerson({ life: { standings: [{ ...cup, won: 100 }] } }, { name: "Luz", skills: [skill] }, { date: cup.from }).person;
const person = normalizePerson({ ...start, ready: true, age: 26, people: [{ name: cup.rival, is: "neighbour", skills: [skill] }],
  plans: [{ id: "race", text: "I race Jo Park across the river." }] });
const assess = (p = person, kind = 0) => {
  const field = buildNeedsRequest(p, p.plans).tool.schema.properties.plan1.properties;
  return readNeeds({ plan1: { kind: field.kind.enum[kind], uses: cup.skill } }, p, p.plans, turn)[0];
};
const judged = { ...person, plans: [{ ...person.plans[0], ...assess() }] };
const outcome = more => readPlans({ plan1: { went: "done", winner: "side", comes: "You reach the bridge first.", day: "Wednesday 3 June", ...more } }, judged, turn);
const total = state => [state.standings[0].won, state.standings[0].lost];
const played = more => withDaysLived(person, outcome(more), turn);
const round = p => ({ game: { country: "East", gameDate: turn.to }, world: { person: p } });

test("the scenario can define a series without a cast, only matching contests qualify", () => {
  assert.deepEqual(total(start), [0, 0]);
  assert.equal(assess().cup.id, cup.id);
  assert.equal(assess(person, 1).cup, undefined);
  assert.equal(assess({ ...person, plans: [{ text: "I race Jo Park. {I win.}" }] }).cup, undefined);
  const question = buildPlansRequest(judged, turn).tool.schema.properties.plan1.properties.winner;
  assert.match(question.description, /Swifts/);
  assert.equal(buildPlansRequest(person, turn).tool.schema.properties.plan1.properties.winner, undefined);
  assert.equal(competitionFor(person, skill, { name: "Jo" }, turn.from, turn.to), null);
  assert.equal(competitionFor(person, skill, person.people[0], cup.until, "2026-07-31"), null);
  assert.equal(competitionFor({ standings: [cup, { ...cup, id: "duplicate" }] }, skill, person.people[0], turn.from, turn.to), null);
  for (const change of [{ hidden: true }, { id: "" }, { from: "2030-01-01" }, { until: "never" }, { rival: null }]) {
    assert.deepEqual(standingsOf([{ ...cup, ...change }]), {});
  }
  assert.equal(normalizePerson({ name: "Old" }).standings, undefined);
});

test("one match adds one visible point, no result on a refusal, a tie or an inconsistent outcome", () => {
  const won = played();
  assert.deepEqual(total(normalizePerson(won)), [1, 0]);
  assert.equal(won.diary[0].match.team, cup.side);
  assert.deepEqual(total(played({ went: "done in part", winner: "other" })), [0, 1]);
  for (const invalid of [{ winner: "other" }, { winner: "neither" }, { others: "refuse", winner: "other" }, { went: "impossible" }, { times: 2 }, { went: "under way" }]) {
    assert.deepEqual(total(played(invalid)), [0, 0]);
  }
  const next = withDaysLived(won, {}, { from: turn.to, to: cup.until, round: 3 });
  assert.equal(next.standings[0].final, true);
  assert.deepEqual(total(next), [1, 0]);
  assert.ok(roundStatChanges(round(person), round(won)).some(change => change.label === cup.name && change.after === "Swifts 1 – 0 Kites"));
});

test("a pending race has no public result until settled, with the played outcome taking precedence", () => {
  const pending = outcome();
  pending.plans[0].hangs = true;
  const waiting = withDaysLived(person, pending, turn);
  const entry = waiting.diary[0];
  assert.deepEqual(total(waiting), [0, 0]);
  assert.deepEqual(entry.match, { id: cup.id });
  const closed = withSceneClosed(waiting, entry.id);
  assert.deepEqual(total(closed), [0, 0]);
  const settled = withHangSettled(closed, entry.id);
  assert.deepEqual(total(withHangSettled(settled, entry.id)), [1, 0]);
  const question = buildEndRequest(waiting, entry);
  assert.ok(question.tool.schema.properties.winner);
  const finish = readEnd({ winner: "other", told: "Jo gets over the line first.", stands: "it ends badly for them" }, waiting);
  assert.deepEqual(total(withHangSettled(waiting, entry.id, finish)), [0, 1]);
  assert.deepEqual(total(withHangSettled(waiting, entry.id, { ...finish, winner: "side" })), [0, 0]);
  const beat = { winner: "other", ends: "ill", lines: [{ who: cup.rival, says: "That was close." }], changed: "Jo wins by a length." };
  const lost = withSceneBeat(waiting, { entryId: entry.id, said: "I pull hard.", beat }, { date: turn.to });
  assert.deepEqual(total(lost), [0, 1]);
  assert.equal(lost.diary[0].match.team, cup.other);
  assert.deepEqual(total(afterMatches(person, lost.diary, turn.to)), [0, 1]);
  assert.deepEqual(total(afterMatches(person, [], turn.to)), [0, 0]);
  assert.deepEqual(total(person), [0, 0]);
});

test("a contest on a story page is counted once and a cut before it loses its point", () => {
  const plan = { ...outcome().plans[0], at: "river" };
  const point = { id: "river", date: plan.date, title: "The finish" };
  const after = withDaysLived(person, { plans: [plan], story: [{ plan, point, title: point.title, story: plan.comes }] }, turn);
  assert.deepEqual(total(after), [1, 0]);
  assert.equal(after.diary.find(entry => entry.match).kind, "story");
  assert.deepEqual(total(afterMatches(person, after.diary, turn.from)), [0, 0]);
});

/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { canContinuePage, canStepIn, hangingPages, normalizePerson, sceneClosed, stepsBack, withHangSettled, withSceneBeat, withSceneClosed } from "./person.js";

const date = "2005-04-10";
const result = { went: "part", comes: "The judges split the prize." };
const life = (more = {}) => normalizePerson({
  name: "Lee", mood: 45, ready: true,
  diary: [
    { id: "contest", date, round: 2, kind: "plan", who: "Erin", title: "The contest", could: ["Wait here."], alone: true, ...more },
    { id: "walk", date, round: 2, kind: "people", who: "Sam", title: "The walk home" },
  ],
  asks: [{ who: "Erin", date, text: "Wait for me?" }, { who: "Sam", date, text: "Walk with me?" }],
});
const reply = { entryId: "contest", said: "Wait!", beat: { lines: [{ says: "The judges agree." }], ends: "well", changed: "You win.", money: "gets", sum: 20 } };
const reload = (person) => normalizePerson(JSON.parse(JSON.stringify(person)));

test("leaving an undecided event closes both ways back in across a save without settling it", () => {
  const before = life({ hangs: result });
  const entry = before.diary[0];
  assert.equal(canStepIn(before, entry, date), true);
  assert.equal(canContinuePage(before, entry), true);
  assert.equal(stepsBack(before, entry, true), true);
  const left = reload(withSceneClosed(before, entry.id));
  const [closed, other] = left.diary;
  assert.equal(sceneClosed(closed), true);
  assert.equal(canStepIn(left, closed, date), false);
  assert.equal(canContinuePage(left, closed), false);
  assert.equal(stepsBack(left, closed, true), false);
  assert.deepEqual([closed.over, closed.turned, closed.could, closed.alone], [undefined, undefined, undefined, undefined]);
  assert.deepEqual(hangingPages(left), [closed]);
  assert.deepEqual(entry.hangs, result);
  assert.equal(left.mood, before.mood);
  assert.deepEqual(left.asks, [before.asks[1]]);
  assert.deepEqual(other, before.diary[1]);
  assert.equal(canStepIn(left, other, date), true);
  assert.equal(withSceneClosed(left, closed.id), left);
  assert.equal(withSceneBeat(left, reply, { date }), left);
  const after = reload(withHangSettled(left, closed.id));
  const done = after.diary[0];
  assert.deepEqual([done.over, done.went, done.turned, after.mood], [true, result.went, result.comes, before.mood + 1]);
  assert.equal(sceneClosed(done), true);
  assert.deepEqual(hangingPages(after), []);
  assert.equal(withHangSettled(after, done.id), after);
  assert.equal(withSceneBeat(after, reply, { date }), after);
});

test("an event left after acting keeps the player's lines for the eventual verdict", () => {
  const acted = withSceneBeat(life({ hangs: result }), { ...reply, beat: { lines: [{ says: "The judges listen." }], changed: "They reconsider." } }, { date });
  const left = reload(withSceneClosed(acted, "contest"));
  assert.equal(left.diary[0].now, "They reconsider.");
  assert.deepEqual(left.diary[0].lines, acted.diary[0].lines);
  const done = withHangSettled(left, "contest", { went: "done", told: "You win." }).diary[0];
  assert.deepEqual([done.turned, done.went, done.now, done.hangs], ["You win.", "done", undefined, undefined]);
});

test("stale replies cannot change a closed scene or a scene from an earlier round", () => {
  const closed = reload(withSceneClosed(life(), "contest"));
  assert.equal(closed.diary[0].over, true);
  assert.equal(sceneClosed(closed.diary[0]), true);
  assert.deepEqual(hangingPages(closed), []);
  assert.equal(withSceneBeat(closed, reply, { date }), closed);
  const past = life({ round: 1 });
  assert.equal(withSceneBeat(past, reply, { date }), past);
  assert.equal(canContinuePage(past, past.diary[0]), false);
  assert.equal(canContinuePage(closed, closed.diary[0]), false);
  assert.equal(canContinuePage(null, undefined), false);
});

/*! Orbis — a character's starting facts and progress, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePerson, publicProfile, withSceneBeat } from "./person.js";
import { withChanges } from "./lifeChanges.js";
import { keepBack, withTakenBack } from "./lifeBack.js";
import { seemsOf } from "./lore.js";

const date = "2024-01-01";
const page = "lost";
const before = normalizePerson({
  name: "Rio", age: 16, ready: true, mood: 55, health: 75, trouble: "My friend went missing.",
  setupFacts: { isolated: true, occupation: "Climber", inventory: ["rope"], knowledge: ["First aid"] },
  about: "Lives in a hidden place.", diary: [{ id: page, title: "The trail", kind: "opening", date, text: "A shout." }],
});
const play = (ends, concern) => withSceneBeat(before, {
  entryId: page, said: "Where is she?", beat: { lines: [{ says: "You see her." }], ends, concern },
}, { date });
const reload = raw => normalizePerson(JSON.parse(JSON.stringify(raw)));

test("private setup survives a save without leaking a biography", () => {
  const person = reload(before);
  assert.deepEqual(person.setupFacts, before.setupFacts);
  assert.equal(publicProfile(person), "");
  assert.equal(seemsOf(person), "");
  assert.equal(publicProfile({ ...person, seems: "A climber." }), "A climber.");
});

test("a partial ending grants no mood boost, and only an explicit change replaces a concern", () => {
  const after = reload(play("part", "unchanged"));
  assert.equal(after.mood, before.mood);
  assert.equal(after.changes, undefined);
  assert.equal(after.trouble, before.trouble);
  assert.equal(reload(play("", "Bring supplies.")).trouble, "Bring supplies.");
});

test("progress and the current concern rewind along with the conversation", () => {
  const after = reload(play("well", "resolved"));
  assert.equal(after.trouble, "");
  assert.deepEqual(after.changes, [{ date, label: "Mood", before: 55, after: 63, reason: "The trail" }]);
  const point = { page, line: 1 };
  const world = keepBack({ person: before }, { person: after }, point);
  assert.deepEqual(withTakenBack(world, point).person, before);
});

test("only actual public changes survive, bounded to the latest forty", () => {
  const start = { gauges: { Stamina: 73 }, skills: [{ name: "Navigation", value: 12 }, { name: "Hidden", value: 4, private: true }] };
  const next = { gauges: { Stamina: 64 }, skills: [{ name: "Navigation", value: 16 }, { name: "Hidden", value: 5 }],
    diary: [{ title: "Secret", skill: "Navigation", private: true }] };
  const { changes } = withChanges(start, next, date, "Practice");
  assert.deepEqual(changes.map(item => [item.label, item.reason]), [["Stamina", "Practice"], ["Navigation", "Practice"]]);
  const entries = Array.from({ length: 48 }, (_, i) => ({ ...changes[0], label: String(i) }));
  entries.push({ ...changes[0], private: true }, { ...changes[0], after: undefined });
  const result = reload({ ...before, changes: entries });
  assert.equal(result.changes.length, 40);
  assert.equal(result.changes[0].label, "8");
});

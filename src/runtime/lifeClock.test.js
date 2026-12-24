/*! Open Historia — tests for the hours of a day in somebody's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { hasCome, partAfter, partNow } from "./lifeClock.js";
import { describePerson, normalizePerson } from "./person.js";

test("a day has five parts, and the night ends in the next morning", () => {
  let person = {}; const seen = [];
  for (let step = 0; step < 5; step += 1) { const { part, nextDay } = partAfter(person); seen.push(`${part}${nextDay ? "!" : ""}`); person = { clock: part }; }
  assert.deepEqual(seen, ["midday", "afternoon", "evening", "night", "morning!"]);
  assert.deepEqual([partNow({}), partNow({ clock: "noonish" }), hasCome("", "afternoon"), hasCome("", "evening"), hasCome("morning", "midday")], ["morning", "morning", false, true, true]);
});

test("whoever writes is told what time it is, only where the day is lived in parts", () => {
  const base = { name: "Mara", ready: true, money: { unit: "$", usual: 1 } };
  assert.match(describePerson(normalizePerson({ ...base, clock: "evening" })), /It is evening now\./);
  assert.doesNotMatch(describePerson(normalizePerson({ ...base, clock: "tea" })), /It is .* now\./);
});

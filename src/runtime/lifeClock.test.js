/*! Open Historia — tests for the hours of a day in somebody's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { hasCome, pageInterval, partAfter, partNow } from "./lifeClock.js";
import { visitsFor } from "./initiative.js";
import { layDays } from "../Game/AI/personChain.js";
import { describePerson, normalizePerson } from "./person.js";

test("a stop today leaves no room for tomorrow's visits, news or free pages", async () => {
  const from = "2026-06-30";
  const person = normalizePerson({ name: "Jean", ready: true });
  for (const since of [from, "2026-06-29"]) {
    const interval = pageInterval({ from, since, to: from });
    assert.equal(interval.partial, true);
    assert.equal(interval.dateAfter(2), from);
    const visits = await visitsFor(person, { from, hours: interval.partial, days: 1, roll: () => 0 }, assert.fail);
    assert.deepEqual(visits.coming, []);
    assert.equal(visits.fallback, false);
    const pages = layDays(person, [], { ...interval, count: 2 });
    assert.equal(pages.length, 2);
    assert.ok(pages.every((page) => page.date === from));
  }
  const later = pageInterval({ from, since: from, to: "2026-07-02" });
  assert.equal(later.partial, false);
  assert.equal(later.days, 2);
  assert.equal(later.dateAfter(1), "2026-07-01");
  assert.equal(later.dateAfter(5), "2026-07-02");
  assert.equal(pageInterval({ from, since: from, to: "2026-07-01", hours: true }).partial, true);
});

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

/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { FACTS_MOST, factLines, sameOf, withFacts } from "./facts.js";
import { normalizePerson } from "./person.js";

const mara = (facts = []) => normalizePerson({ name: "Mara Lund", ready: true, people: [{ name: "Pim Holt", is: "a neighbour", feels: 50 }], facts });

test("one thing under two names is one thing", () => {
  assert.equal(sameOf("the silver key", "Flitwick's silver key"), true);
  assert.equal(sameOf("the silver key", "the silver chalice"), false);
  assert.equal(sameOf("You", "you"), true);
  assert.equal(sameOf("Pim Holt", "Pim's ladder"), false);
});

test("what has changed is put in the place of what was, and what is over goes", () => {
  const person = mara([{ id: "a", of: "the ladder", is: "in your shed", since: "2001-02-01" }, { id: "b", of: "the lamp", is: "broken", since: "2001-02-02" }, { id: "c", of: "Pim Holt", is: "he owes the bank a boat", since: "2001-02-03" }]);
  const next = normalizePerson(withFacts(person, { old: { a: { is: "back with Pim" }, b: { gone: true } }, fresh: [{ of: "the red door", is: "painted, and still wet" }] }, { round: 4, date: "2001-02-08" }));
  assert.deepEqual(factLines(next), ["Pim Holt: he owes the bank a boat", "the ladder: back with Pim", "the red door: painted, and still wet"]);
  assert.deepEqual(factLines(next, { about: ["Pim Holt"] }), ["Pim Holt: he owes the bank a boat", "the ladder: back with Pim"]);
  assert.equal(withFacts(person, null, { round: 4, date: "2001-02-08" }), person);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(next))).facts, next.facts);
});

test("the oldest go where there are too many", () => {
  const person = mara(Array.from({ length: FACTS_MOST }, (_, index) => ({ id: `x${index}`, of: `thing number${index}`, is: "in the shed", since: `2001-${String(1 + Math.floor(index / 28)).padStart(2, "0")}-${String((index % 28) + 1).padStart(2, "0")}` })));
  const next = withFacts(person, { old: {}, fresh: [{ of: "the red door", is: "painted" }] }, { round: 2, date: "2001-06-08" });
  assert.deepEqual([next.facts.length, next.facts[0].id, next.facts.at(-1).of], [FACTS_MOST, "x1", "the red door"]);
});

test("what was won long ago is there when it is needed", () => {
  const person = mara([{ id: "k", of: "the key of the boathouse", is: "in your drawer", since: "2001-01-01" }, ...Array.from({ length: 30 }, (_, index) => ({ id: `x${index}`, of: `thing number${index}`, is: "in the shed", since: `2001-02-${String((index % 28) + 1).padStart(2, "0")}` }))]);
  assert.equal(factLines(person).length, 14);
  assert.ok(!factLines(person).some((line) => /boathouse/.test(line)));
  assert.ok(factLines(person, { to: "I open the boathouse and take the boat" }).some((line) => /key of the boathouse: in your drawer/.test(line)));
});

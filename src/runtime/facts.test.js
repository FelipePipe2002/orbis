/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { FACTS_MOST, clearMeetingFacts, factLines, sameOf, withFacts } from "./facts.js";
import { normalizePerson } from "./person.js";

const mara = (facts = []) => normalizePerson({ name: "Mara Lund", ready: true, people: [{ name: "Pim Holt", is: "a neighbour", feels: 50 }], facts });

test("one thing under two names is one thing", () => {
  assert.equal(sameOf("the silver key", "Flitwick's silver key"), true);
  assert.equal(sameOf("the silver key", "the silver chalice"), false);
  assert.equal(sameOf("You", "you"), true);
  assert.equal(sameOf("Pim Holt", "Pim's ladder"), false);
});

test("one item keeps one owner through aliases, save reloads and later transfers", () => {
  const first = { kind: "owner", of: "Mara’s brass key", by: "Mara Lund", is: "In the drawer." };
  const last = { ...first, of: "the brass key", by: "Pim Holt", is: "A gift." };
  const person = mara([first, last, { ...first, of: "the iron key" }]);
  assert.deepEqual(person.facts.map((one) => one.by), ["Pim Holt", "Mara Lund"]);
  const next = withFacts(person, { fresh: [{ ...first, of: "BRASS KEY." }] }, { round: 5, date: "2001-02-03" });
  assert.deepEqual(next.facts.map((one) => one.by), ["Mara Lund", "Mara Lund"]);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(next))).facts, next.facts);
  const two = mara([first, { ...last, of: "Pim's brass key" }]);
  assert.equal(two.facts.length, 2);
});

test("an old page reviewed again cannot restore a returned loan or remove a later record", () => {
  const origin = { page: "return", date: "2001-02-08" };
  const person = mara([{ id: "l", of: "club jacket", by: "Pim Holt", to: "Pim Holt",
    is: "Returned to Pim.", kind: "owner", since: "2001-02-12", origin }]);
  assert.equal(person.facts[0].to, "", "an owner cannot owe an item to himself");
  const apply = (change, date) => withFacts(person, { old: { l: { ...change, origin: { date, page: "other" } } } },
    { round: 4, date: "2001-02-20" }).facts;
  const loan = { to: "Mara Lund", is: "On loan again." };
  assert.deepEqual(apply(loan, "2001-02-07"), person.facts);
  assert.deepEqual(apply({ gone: true }, "2001-02-07"), person.facts);
  assert.equal(apply(loan, "2001-02-09")[0].to, "Mara Lund");
});

test("the timetable replaces stale times and places without touching unrelated dates or similarly named things", () => {
  const hour = { meeting: "The Bay Club", days: [1], with: "Pim Holt", what: "read aloud", where: "the quay", part: "morning" };
  const stale = { kind: "promise", of: "attend Bay-Club each Friday", by: "Mara Lund", to: "Pim Holt", is: "In the evening at the park." };
  const person = normalizePerson({ ...mara(), week: { hours: [hour] }, facts: [
    stale, { of: "Bay Club", is: "Fridays at the park" }, { ...stale, of: "meet at Greybay Club every Tuesday" },
    { ...stale, of: "bring a book by Friday" }, { ...stale, to: "Ria" },
    { of: "Bay Club", kind: "name", is: "The name of our reading group" },
  ] });
  const lines = factLines(person);
  for (const line of lines.slice(0, 2)) {
    assert.match(line, /Monday morning.*the quay/);
    assert.doesNotMatch(line, /Friday|park/);
  }
  assert.match(lines[2], /Tuesday/);
  assert.match(lines[3], /by Friday/);
  assert.match(lines[4], /Ria.*Friday/);
  const cleared = clearMeetingFacts(person, hour);
  assert.deepEqual(cleared.facts, person.facts.slice(2));
  assert.equal(clearMeetingFacts(cleared, hour), cleared);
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

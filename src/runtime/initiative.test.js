/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { ideasDue, normalizeIdeas, visitsFor, whoComes } from "./initiative.js";
import { normalizePerson, withDaysLived } from "./person.js";

const idea = (who, spirit = "warm", more = {}) => ({ who, why: "", does: `${who} asks you to a picnic by the river on Sunday`, along: "", spirit, part: "morning", ...more });
const aldith = (more = {}) => normalizePerson({ name: "Aldith", ready: true, people: [{ name: "Godiva", is: "her neighbour", feels: 70 }, { name: "Edgar", is: "the reeve", feels: 30 }], ideas: { since: "1200-10-12", all: ["Godiva", "Osric", "Hild", "Wat"].map((who) => idea(who)) }, ...more });
const dice = (seed) => (of) => { let n = seed; for (const letter of of) n = (n * 31 + letter.charCodeAt(0)) % 9973; return n / 9973; };

test("visits are proposed for the real skip once, with no forecast for a future turn", async () => {
  const requests = [];
  const plan = async (person, interval) => {
    requests.push(interval);
    return { ...person, ideas: { since: interval.date, all: [idea("Godiva")] } };
  };
  const options = { from: "1200-10-12", days: 14, roll: () => 0.5 };
  const old = aldith();
  const partial = await visitsFor(old, { ...options, hours: true }, plan);
  assert.equal(partial.person, old);
  const saved = await visitsFor(old, options, plan);
  assert.equal(requests.length, 0);
  assert.ok(saved.coming.length);
  assert.equal(saved.person.ideas, undefined);
  const now = await visitsFor(saved.person, options, plan);
  assert.deepEqual(requests, [{ date: options.from, days: 14 }]);
  assert.equal(now.coming[0].who, "Godiva");
  assert.equal(now.person.ideas, undefined);
  const quiet = await visitsFor(now.person, { ...options, days: 1, roll: () => 0.99 }, plan);
  assert.equal(requests.length, 1);
  assert.deepEqual(quiet.coming, []);
  assert.equal(quiet.fallback, false);
  const missing = await visitsFor(now.person, options, async (person) => person);
  assert.equal(missing.fallback, true);
});

test("ideas are kept for some days, and through a save", () => {
  const person = aldith();
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(person))).ideas, person.ideas);
  assert.deepEqual([ideasDue(person, "1200-10-15"), ideasDue(person, "1200-11-15"), ideasDue(aldith({ ideas: undefined }), "1200-10-12")], [false, true, true]);
  assert.equal(normalizeIdeas(undefined), null);
});

test("a school visit stays inside the term that supplied its people, including its companions", async () => {
  const life = { stages: { day: "03-01", names: ["an apprentice"], place: { town: "Bay", from: "03-01", to: "11-30" } },
    cast: { tutor: { name: "Ms Finch", school: [{ from: "03-01", to: "11-30" }] } } };
  const actor = aldith({ entered: "2024-03-01", ideas: undefined, people: [
    { name: "Godiva", is: "her classmate", at: "school" }, { name: "Edgar", is: "her father" },
  ] });
  const ask = (from, proposals, person = actor) => visitsFor(person, { from, days: 45, roll: () => 0.5, life }, async (player, interval) => {
    requests.push(interval);
    return { ...player, ideas: { since: interval.date, all: proposals } };
  });
  const requests = [];
  const people = [idea("Godiva"), idea("Ms Finch"), idea("Edgar")];
  const during = await ask("2024-11-04", people);
  assert.deepEqual(requests[0], { date: "2024-11-04", days: 26 });
  assert.deepEqual(during.coming.map(one => one.who), ["Godiva", "Ms Finch"]);
  assert.ok(during.coming.every(visit => visit.date <= "2024-11-30"));
  const saved = { ...actor, ideas: { since: "2024-11-29", all: [idea("Godiva")] } };
  const holiday = await ask("2024-11-30", people, saved);
  assert.deepEqual(requests[1], { date: "2024-12-01", days: 44 });
  assert.deepEqual(holiday.coming.map(one => one.who), ["Edgar"]);
  assert.equal(holiday.person.ideas, undefined);
  const wrongCompany = await ask("2024-11-30", [idea("Edgar", "warm", { along: "Ms Finch and Godiva" })]);
  assert.deepEqual(wrongCompany.coming, []);
  const back = await ask("2024-02-29", people);
  assert.deepEqual(back.coming.map(one => one.who), ["Godiva", "Ms Finch"]);
  assert.equal(requests.at(-1).date, "2024-03-01");
});

test("chance says how many come, and a week in which nobody does is one, too", () => {
  const counts = Array.from({ length: 200 }, (_, seed) => whoComes(aldith(), { from: "1200-10-12", days: 5, roll: dice(seed * 37 + 5) }).length);
  assert.deepEqual([Math.min(...counts), Math.max(...counts)], [0, 2]);
  assert.deepEqual(whoComes(aldith(), { from: "1200-10-12", days: 0.2, roll: dice(3) }), []);
  for (let seed = 0; seed < 40; seed += 1) {
    const all = whoComes(aldith(), { from: "1200-10-12", days: 20, roll: dice(seed), busy: ["Godiva"] });
    assert.equal(all.length, 3);
    assert.ok(all.every((one) => one.who !== "Godiva" && one.date > "1200-10-12" && one.date <= "1200-11-01"));
    assert.equal(new Set(all.map((one) => one.who)).size, 3);
  }
});

test("unkindness comes once at most, and not from the same one again", () => {
  const nasty = aldith({ ideas: { since: "1200-10-12", all: [idea("Edgar", "spite"), idea("Osric", "spite"), idea("Hild")] }, approached: [{ who: "Edgar", what: "He mocks your cow", spirit: "spite", date: "1200-10-10" }] });
  for (let seed = 0; seed < 40; seed += 1) {
    const all = whoComes(nasty, { from: "1200-10-12", days: 20, roll: dice(seed) });
    assert.deepEqual(all.map((one) => one.who).sort(), ["Hild", "Osric"]);
  }
});

test("what somebody came with is remembered", () => {
  const lived = withDaysLived(aldith(), { acts: [{ who: "Godiva", date: "1200-10-13", idea: idea("Godiva"), about: "a picnic", title: "The Basket", story: "Godiva has a basket.", feels: "closer", nth: 0 }] }, { from: "1200-10-12", to: "1200-10-14", round: 3 });
  assert.deepEqual(lived.approached.map((one) => [one.who, one.spirit, one.date]), [["Godiva", "warm", "1200-10-13"]]);
  assert.equal(lived.diary.at(-1).title, "The Basket");
});

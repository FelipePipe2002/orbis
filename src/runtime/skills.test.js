/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { FAR_BELOW, GENERAL, TALENTS, describeSkills, gapOf, hasSkills, leanOfGap, levelOf, normalizeSkills, practised, valueOf, withPractice } from "./skills.js";

const general = Object.keys(GENERAL).map((name) => ({ name, value: 50 }));
const after = (talent, days, value = 0) => practised({ value, talent }, days);

test("a number has a word, and a word a number", () => {
  assert.deepEqual([0, 12, 30, 50, 70, 80, 95, 100].map((value) => levelOf(value).word), ["none", "beginner", "trained", "skilled", "professional", "expert", "world class", "legend"]);
  assert.equal(levelOf(50, true).word, "average");
  for (const word of ["beginner", "expert", "legend"]) assert.equal(levelOf(valueOf(word, false, 0.99)).word, word);
  assert.equal(levelOf(valueOf("low", true, 0), true).word, "low");
});

test("a week changes little, years much, and talent says how far", () => {
  assert.ok(after("ordinary", 7) < 2, "no champion in a week");
  assert.ok(after("a prodigy", 7 * 1.3) < 6, "nor by genius and obsession");
  assert.ok(after("ordinary", 365) > 30 && after("ordinary", 365) < 45);
  assert.ok(after("ordinary", 20000) < TALENTS.ordinary.most);
  assert.ok(after("a prodigy", 3650) > 90);
  assert.ok(after("ordinary", 30, 60) - 60 < after("ordinary", 30, 10) - 10, "the higher, the slower");
  const week = Array.from({ length: 7 }).reduce((value) => practised({ value, talent: "gifted" }, 1), 20);
  assert.ok(Math.abs(week - after("gifted", 7, 20)) < 0.1, "seven days are a week");
});

test("the days leave their practice, by themselves and by plans, and not twice", () => {
  const skills = normalizeSkills([...general, { name: "Boxing", value: 19.5, practice: "daily" }, { name: "Cooking", value: 30 }]);
  const alone = withPractice(skills, { days: 7 });
  const both = withPractice(skills, { days: 7, learned: [{ name: "boxing", hours: "every day", id: "a" }] });
  const boxing = ({ skills: all }) => all.find((skill) => skill.name === "Boxing").value;
  assert.equal(boxing(alone), boxing(both));
  assert.deepEqual(both.grew.map((one) => [one.name, one.rose, one.word, one.id]), [["Boxing", true, "trained", "a"]]);
  const started = withPractice(skills, { days: 7, learned: [{ name: "German", hours: "every day", talent: "gifted" }] }).skills.at(-1);
  assert.deepEqual([started.name, started.talent, started.practice], ["German", "gifted", ""]);
  const kept = withPractice(skills, { days: 3, learned: [{ name: "Chess", hours: "every day", keeps: true }, { name: "Boxing", hours: "now and then", keeps: true }] }).skills;
  assert.deepEqual([kept.at(-1).practice, kept.find((skill) => skill.name === "Boxing").practice], ["daily", "daily"], "what they mean to keep up goes on, and what the player has set stands");
  assert.ok(started.value > 1 && started.value < 3);
});

test("what a thing asks for weighs on luck", () => {
  const boxing = (value) => ({ name: "Boxing", value });
  assert.ok(gapOf(boxing(12), "one of the best of the country") <= FAR_BELOW);
  assert.equal(gapOf(boxing(12), "nothing special: anybody can do it"), null);
  assert.ok(leanOfGap(gapOf(boxing(95), "a professional")) > 0 && leanOfGap(gapOf(boxing(50), "a professional")) < 0 && leanOfGap(null) === 0);
});

test("the record keeps every general one, the player's own, and says only what stands out", () => {
  const kept = normalizeSkills([{ name: "charisma", value: 140 }, { name: "Boxing", value: 95 }, { name: "boxing", value: 3 }, { name: "" }]);
  assert.deepEqual(kept.map((one) => [one.name, one.value, one.talent]), [["Charisma", 100, "a prodigy"], ["Boxing", 95, "a prodigy"]]);
  assert.deepEqual([hasSkills(kept), hasSkills(general)], [false, true]);
  assert.match(describeSkills(normalizeSkills([...general, { name: "Boxing", value: 95, talent: "a prodigy" }])).join(), /^- Boxing: world class \(is among the best alive, and a prodigy\)\.$/);
});

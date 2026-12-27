/*! Orbis — school lessons and deliberate practice, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { asTaught, lessonDays } from "./lifeWorld.js";
import { normalizeSkills, withPractice } from "./skills.js";
import { normalizePerson, withDaysLived } from "./person.js";

const school = {
  roles: [{ stage: true, tags: ["pupil"] }],
  stages: { day: "09-01", names: ["First", "Last"], place: { from: "09-01", to: "06-30" } },
  subjects: [{ name: "Drawing" }, { name: "Music" }],
};
const skills = normalizeSkills(["Music", "Drawing", "Climbing"].map(name => ({ name, value: 30, talent: "ordinary" })));
const pupil = normalizePerson({ name: "Alex", age: 15, entered: "2025-09-01", skills: asTaught(school, skills, ["pupil"]) });
const plan = (hours, id = "solo") => ({ id, date: "2026-02-05", text: "Practise the violin", title: "The concert", went: "done", story: "An afternoon at the studio.", learned: { name: "Music", hours } });
const turn = { round: 1, from: "2026-01-15", to: "2026-03-16" };
const value = (person, name) => person.skills.find(one => one.name === name).value;

test("pupils choose different subjects for two months, and lessons leave the third skill alone", () => {
  const specialise = name => withPractice(pupil.skills, { days: 60, learned: [{ name, hours: "every day" }] });
  const artist = specialise("Drawing"), musician = specialise("Music");
  assert.equal(value(artist, "Drawing"), value(musician, "Music"));
  assert.equal(value(artist, "Music"), value(musician, "Drawing"));
  assert.ok(value(artist, "Drawing") > value(musician, "Drawing") + 3);
  assert.equal(value(artist, "Climbing"), 30);
  assert.deepEqual(asTaught(school, skills, ["resident"]), skills);
  assert.ok(pupil.skills.every(one => !one.practice));
});

test("a cut round stops on its own date, with no lessons over summer or after the last year", () => {
  const days = (from, to) => lessonDays(school, pupil, from, to);
  assert.equal(days("2026-06-28", "2026-09-03"), 5);
  assert.equal(days("2026-06-28", "2026-07-04"), 2);
  assert.equal(days("2026-06-30", "2026-08-31"), 0);
  assert.equal(days("2027-06-30", "2027-10-31"), 0);
  assert.equal(days("2025-08-10", "2025-09-02"), 2);
  assert.equal(lessonDays({}, pupil, turn.from, turn.to), 60);
  const holiday = withDaysLived(pupil, { plans: [plan("once")] }, { ...turn, lessonDays: 0 });
  assert.equal(value(holiday, "Drawing"), 30);
  assert.ok(value(holiday, "Music") > 30);
});

test("the diary credits only the extra gain once, even after another normalization", () => {
  const baseline = withDaysLived(pupil, {}, turn);
  const lived = withDaysLived(pupil, { plans: [plan("once"), plan("now and then", "regular")] }, turn);
  const pages = normalizePerson(lived).diary.filter(one => one.kind === "plan");
  assert.equal(pages[0].skill, undefined);
  assert.ok(pages[1].grew > 0);
  assert.equal(pages[1].grew, Math.round(100 * (value(lived, "Music") - value(baseline, "Music"))) / 100);
  const daily = normalizePerson({ ...pupil, skills: pupil.skills.map(skill => ({ ...skill, practice: "daily" })) });
  const repeated = withDaysLived(daily, { plans: [plan("every day")] }, turn);
  assert.equal(repeated.diary.find(one => one.kind === "plan").grew, undefined);
  assert.equal(value(repeated, "Music"), value(repeated, "Drawing"));
  for (const grew of [0.02, 0.05]) {
    const small = normalizePerson({ ...pupil, diary: [{ title: "Morning", skill: "Music", grew }] });
    assert.equal(normalizePerson(small).diary[0].grew, grew);
  }
});

test("a pupil can keep a new routine, and an old save keeps an explicit choice", () => {
  const old = normalizePerson({ name: "Alex", skills: [{ name: "Music", value: 30, practice: "some" }] });
  assert.equal(old.skills[0].lesson, undefined);
  assert.equal(old.skills[0].practice, "some");
  const learned = [{ name: "Music", hours: "every day", keeps: true }];
  const music = withPractice(pupil.skills, { days: 2, learned }).skills.find(one => one.name === "Music");
  assert.equal(music.practice, "daily");
  assert.equal(music.lesson, true);
});

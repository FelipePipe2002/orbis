/*! Orbis — recurring activities in a person's life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { keepFieldEdits } from "./characterEditor.js";
import { cutDays, keepBack, withTakenBack } from "./lifeBack.js";
import { ROUTINE_MOST, describePerson, normalizePerson, pageTold, publicProfile, withDaysLived, withRoutine } from "./person.js";
import { PRACTICE, practised } from "./skills.js";

const base = normalizePerson({ name: "Ari", ready: true, goal: "Finish my first concert",
  plans: [{ id: "p", text: "Attend an interview." }],
  skills: [{ name: "Violin", value: 25 }, { name: "Singing", value: 22, private: true }],
});
const routine = "I rehearse after class.\nI run before school.";
const person = withRoutine(base, routine);
const date = "2026-04-07";
const turn = { round: 2, from: "2026-04-06", to: date };
const scene = { date, title: "One more scale", story: "You adjust the bow and try a slower scale.", dayKind: "routine", routineKey: "r:93ab", routineSkill: "Violin" };
const saved = value => normalizePerson(JSON.parse(JSON.stringify(value)));
const violin = p => p.skills.find(skill => skill.name === "Violin");

test("a routine is private, optional, pausable and independent of goals and queued plans", () => {
  assert.equal(ROUTINE_MOST, 1200);
  const paused = saved(withRoutine(base, " I  rehearse after class.  \r\n I run before school. ", true));
  assert.deepEqual(paused, { ...base, routine, routinePaused: true });
  assert.deepEqual(withRoutine(paused, routine), person);
  assert.deepEqual(saved({ ...person, routinePaused: "true" }), person);
  assert.deepEqual(saved({ ...person, routine: "x".repeat(1250) }).routine, "x".repeat(1200));
  assert.ok(withRoutine(base, "x".repeat(1199) + "🎻").routine.isWellFormed());
  for (const value of ["", "   ", null, { text: "I practise." }, 2]) {
    assert.deepEqual(withRoutine(paused, value, true), base);
    assert.deepEqual(saved({ ...paused, routine: value }), base);
  }
  assert.equal(publicProfile(person), publicProfile(base));
  assert.equal(describePerson(person), describePerson(base));
  assert.deepEqual(base, saved(base));
});

test("the diary remembers only the written incident and its rotation key", () => {
  for (const lived of [{ between: [scene] }, { days: scene }]) {
    const after = saved(withDaysLived(person, lived, turn));
    const [page] = after.diary;
    assert.equal(page.dayKind, "routine");
    assert.equal(page.routineKey, scene.routineKey);
    assert.equal(page.routineSkill, undefined);
    assert.ok(pageTold(page).includes(scene.story));
    assert.ok(!pageTold(page).includes(scene.routineKey));
    assert.ok(!JSON.stringify(after.diary).includes("after class"));
    assert.deepEqual(after.plans, base.plans);
    assert.equal(after.routine, routine);
    for (const extra of [{ dayKind: "goal" }, { kind: "plan" }, { routineKey: routine }, { routineKey: "x".repeat(65) }]) {
      assert.equal(saved({ ...after, diary: [{ ...page, ...extra }] }).diary[0].routineKey, undefined);
    }
  }
});

test("one real session counts once even on a long skip and cannot start automatic practice", () => {
  const expected = practised(violin(person), PRACTICE.some);
  assert.ok(expected > violin(person).value);
  for (const lived of [{ between: [scene] }, { days: scene }, { between: [scene, scene], days: scene }]) {
    const after = withDaysLived(person, lived, { ...turn, to: "2026-05-17" });
    assert.equal(violin(after).value, expected);
    assert.equal(violin(after).practice, "");
    assert.equal(violin(withDaysLived(after, {}, { round: 3, from: "2026-05-17", to: "2026-05-18" })).value, expected);
  }
  const baseline = withDaysLived(base, {}, turn).skills;
  for (const extra of [{ story: "" }, { title: "" }, { dayKind: "goal" }, { hidden: true },
    { routineSkill: "violin" }, { routineSkill: "Singing" }, { routineSkill: "Unknown" }]) {
    assert.deepEqual(withDaysLived(person, { between: [{ ...scene, ...extra }] }, turn).skills, baseline);
  }
  for (const absent of [base, withRoutine(person, routine, true)]) {
    assert.deepEqual(withDaysLived(absent, { days: scene }, turn).skills, baseline);
  }
  assert.deepEqual(withDaysLived(person, {}, turn).skills, baseline);
});

test("every distinct performed date earns a session except during the interruption", () => {
  const between = [scene, scene, { ...scene, date: "2026-04-09" }, { ...scene, date: "2026-04-10" }];
  const week = { ...turn, to: "2026-04-13" };
  const lived = { between, interruptedFrom: "2026-04-08", interruptedDays: 2 };
  const skill = violin(person);
  assert.equal(violin(withDaysLived(person, { between }, week)).value, practised(skill, PRACTICE.some * 3));
  assert.equal(violin(withDaysLived(person, lived, week)).value, practised(skill, PRACTICE.some * 2));
});

const plan = { id: "music", text: "I rehearse one piece.", title: "The new piece", story: "You play an étude.",
  date, went: "done", learned: { name: "Violin", hours: "once" } };
const student = extra => saved({ ...person, skills: [{ ...violin(person), ...extra }] });
test("a narrated practice session cannot double an ordinary lesson, skill schedule or explicit plan", () => {
  for (const p of [student({ lesson: true }), student({ practice: "some" }), student({ practice: "daily" })]) {
    const normal = withDaysLived(p, {}, turn);
    assert.ok(violin(normal).value > violin(p).value);
    assert.deepEqual(withDaysLived(p, { days: scene }, turn).skills, normal.skills);
  }
  const planned = withDaysLived(person, { plans: [plan] }, turn);
  const both = withDaysLived(person, { plans: [plan], between: [scene] }, turn);
  assert.deepEqual(both.skills, planned.skills);
  assert.deepEqual(both.diary.find(p => p.kind === "plan"), planned.diary[0]);
});

test("a crisis interrupts background lessons and training without erasing an explicit plan or charging for missed practice", () => {
  const busy = student({ practice: "all", lesson: true });
  const week = { ...turn, to: "2026-04-13" };
  const ordinary = withDaysLived(busy, {}, week);
  const blocked = withDaysLived(busy, { interruptedDays: 7, days: scene }, week);
  const baseline = withDaysLived(person, {}, week);
  assert.equal(violin(blocked).value, violin(busy).value);
  assert.equal(violin(blocked).practice, "all");
  assert.equal(blocked.health, baseline.health);
  assert.equal(blocked.mood, baseline.mood);
  assert.ok(blocked.health > ordinary.health);
  assert.equal(violin(withDaysLived(busy, { interruptedDays: 6 }, week)).value, violin(withDaysLived(busy, {}, turn)).value);
  assert.equal(violin(withDaysLived(busy, { interruptedDays: 7, plans: [plan] }, week)).value, violin(withDaysLived(person, { plans: [plan] }, week)).value);
  assert.deepEqual(withDaysLived(busy, { interruptedDays: -1 }, week), ordinary);
});

test("blocked holidays cost no lessons, and a shorter replay keeps only the elapsed interruption", () => {
  const pupil = student({ lesson: true });
  const week = { ...turn, to: "2026-04-13", lessonDays: 3 };
  const interruption = { interruptedFrom: "2026-04-09", interruptedDays: 4, interruptedLessons: 0 };
  const value = lived => violin(withDaysLived(pupil, lived, week)).value;
  assert.equal(value(interruption), value({}));
  assert.equal(value({ ...interruption, interruptedLessons: 2 }), violin(withDaysLived(pupil, {}, turn)).value);
  const pages = [date, "2026-04-09", "2026-04-10", "2026-04-13"].map(date => ({ date, id: date }));
  const days = { ...week, lived: { ...interruption, interruptedLessons: 2 } };
  const cut = upTo => cutDays(days, pages, { upTo }).days.lived;
  assert.deepEqual(pages.map(p => cut(p.id).interruptedDays), [0, 1, 2, 4]);
  assert.deepEqual(pages.map(p => cut(p.id).interruptedLessons), [0, 1, 2, 2]);
});

test("a takeback keeps current settings while cutting away the practice page and its gain", () => {
  const before = withRoutine(base, "Old routine.", true);
  const page = { id: "added", date, kind: "next", title: "A reply", text: "A word." };
  const record = keepBack({ person: before }, { person: { ...base, diary: [page] } }, { page: page.id });
  for (const current of [base, person, withRoutine(person, routine, true)]) {
    const undone = withTakenBack({ ...record, person: { ...current, diary: [page] } }, { page: page.id });
    assert.deepEqual(undone.person, current);
    assert.deepEqual(keepFieldEdits(before, current), current);
  }
  const lived = { between: [{ date, title: "A quiet morning", story: "You take a break." }, scene] };
  const after = withDaysLived(person, lived, turn);
  const ids = { between: after.diary.map(p => p.id) };
  const cut = cutDays({ ...turn, lived, ids }, after.diary, { upTo: ids.between[0] });
  const shorter = withDaysLived(person, cut.days.lived, turn);
  assert.equal(violin(shorter).value, violin(person).value);
  assert.deepEqual(shorter.diary, [after.diary[0]]);
});

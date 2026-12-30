/*! Orbis — signed course selections, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { courseChoices, courseConflict, courseGuide, enrolledAt, lessonBySubject, withCourseChoices } from "./courseChoices.js";
import { lessonDays, livesInWorld, nearness, personFromCast, scenesFor } from "./lifeWorld.js";
import { withDaysLived, normalizePerson, withSceneBeat } from "./person.js";
import { studiedThrough } from "./studies.js";
import { withPractice } from "./skills.js";
import { withUndone, undoOf } from "./lifeBack.js";
import { buildWeekRequest, readWeek } from "../Game/AI/personWeek.js";

const signed = "2026-04-10", start = "2026-09-01";
const life = {
  stages: { day: "09-01", names: ["First year", "Second year", "Third year"], place: { town: "Dockyard", from: "09-01", to: "06-28" } },
  roles: [{ stage: true, tags: ["trainee"] }],
  subjects: [
    { name: "Safety" },
    { name: "Drawing", throughStage: 2 },
    { name: "Marine Wiring", elective: true, fromStage: 3, supplies: "Multimeter", permission: "Lead fitter" },
    { name: "Sailmaking", elective: true, fromStage: 3, supplies: "Canvas and needles" },
    { name: "Rigging", elective: true, fromStage: 3, supplies: "Rope" },
  ],
};
const student = normalizePerson({
  name: "Ari Reed", ready: true, tags: ["trainee"], entered: "2024-09-01", work: "An apprentice",
  people: [{ name: "Sam", is: "Lead fitter and supervisor" }, { name: "Mia", is: "Fellow trainee" }],
  skills: [{ name: "Rigging", value: 72, lesson: true }, { name: "Sailmaking", value: 35 }, { name: "Drawing", value: 20, lesson: true }],
});
const choice = "*I tick Marine Wiring and Sailmaking, then sign my name.* Which do you prefer, Mia? Are you taking Rigging?";
const page = { date: signed, id: "form", kind: "story", title: "The form", at: { name: "Dockyard" }, text: "Three options. Pick two and sign below." };
const dialogue = (said, reply = {}, date = signed) => ({ ...page, date, lines: [{ me: true, says: said }, reply] });
const applied = (person, ...forms) => withCourseChoices(person, life, forms);
const signedUp = applied(student, dialogue(choice, { who: "Mia", says: "I chose Rigging myself." }));
const skill = (p, name) => p.skills.find(one => one.name === name);

test("a signed form belongs to the player, independently of earlier skills or a classmate's choice", () => {
  assert.deepEqual(signedUp.courseChoices, [{ date: signed, source: "form", subjects: ["Marine Wiring", "Sailmaking"] }]);
  assert.equal(skill(signedUp, "Rigging").lesson, undefined);
  assert.equal(skill(signedUp, "Rigging").value, 72);
  assert.equal(enrolledAt(life, signedUp, "Marine Wiring", signed), false);
  assert.equal(enrolledAt(life, signedUp, "Marine Wiring", start), true);
  assert.equal(enrolledAt(life, signedUp, "Rigging", start), false);
  assert.equal(enrolledAt(life, signedUp, "Drawing", start), false);
  assert.equal(enrolledAt(life, signedUp, "Marine Wiring", "2027-09-01"), false);
  assert.equal(enrolledAt(life, { ...signedUp, setupFacts: { enrollment: "none" } }, "Marine Wiring", start), false);
  const restored = normalizePerson(JSON.parse(JSON.stringify(signedUp)));
  assert.deepEqual(restored.courseChoices, signedUp.courseChoices);
  assert.deepEqual(courseChoices([null, { ...signedUp.courseChoices[0], private: true }, { date: "yesterday", subjects: [] }]), []);
  for (const form of [dialogue("Should I sign up for Rigging?"), dialogue("I think I will register for Rigging."),
    dialogue("I tick Rigging but do not sign."), dialogue("I ask about Rigging."), dialogue("I tick Rigging."),
    dialogue("I take Rigging books from the shelf. I sign a postcard."),
    dialogue("I forge a signed form for Rigging."), { ...dialogue(choice), hidden: true }, { ...page, text: "You sign for Rigging." },
    { ...page, lines: [{ ...dialogue(choice).lines[0], private: true }] },
    { ...page, lines: [{ who: "Mia", says: choice }] }]) assert.equal(applied(student, form).courseChoices, undefined);
});

test("a stepped-in decision can be recovered on an older save and undone, without another registration on submission", () => {
  const before = normalizePerson({ ...student, diary: [page] });
  const stepped = withSceneBeat(before, { entryId: page.id, said: choice, beat: {
    lines: [{ who: "Mia", says: "I prefer Rigging. My teacher says all three are fine." }], who: "Mia", feels: "the same",
  } }, { date: signed });
  const old = { ...stepped, diary: [...stepped.diary, { ...page, id: "submit", date: "2026-04-11", kind: "plan", went: "done",
    plan: "I hand my instructor my signed choices of Marine Wiring and Sailmaking. I ask if Rigging is mandatory." }] };
  const restored = studiedThrough(old, life);
  assert.deepEqual(restored.courseChoices, signedUp.courseChoices);
  assert.deepEqual(studiedThrough(restored, life), restored);
  assert.deepEqual(withUndone(restored, undoOf(before, restored)), before);
  assert.equal(studiedThrough(old, life, old.diary, "2026-04-09").courseChoices, undefined);
  const plan = { date: signed, id: "enrol", text: "I register for Sailmaking.", title: "My courses", story: "The registrar stamps the form." };
  const land = went => withDaysLived(student, { plans: [{ ...plan, went }] }, { from: "2026-04-09", to: signed, profile: life, round: 4 });
  assert.deepEqual(land("done").courseChoices[0].subjects, ["Sailmaking"]);
  assert.equal(land("impossible").courseChoices, undefined);
});

test("an approved on-site change replaces a course, respecting date, prior skill and the required authority", () => {
  const said = "I switch from Marine Wiring to Rigging.";
  const approval = { who: "Sam", says: "I approve the change." };
  const move = (patch = {}, line = approval) => applied(signedUp, { ...dialogue(said, line, "2026-09-08"), id: "change", ...patch });
  for (const changed of [move({ at: { name: "Home" } }), move({ date: "2026-08-01" }),
    move({}, { ...approval, who: "Mia" }), move({}, { ...approval, who: "Another instructor" }),
    move({}, { ...approval, says: "I approve Mia's transfer." }), move({}, { ...approval, says: "I will approve later." }),
    move({}, { ...approval, says: "I cannot approve that." }), move({}, { ...approval, private: true }),
    move({}, { ...approval, says: "I will think about it." }), move({}, { me: true, says: "The lead fitter approves my change." })]) {
    assert.deepEqual(changed.courseChoices, signedUp.courseChoices);
  }
  const changed = move();
  const prior = [approval, { me: true, says: said }];
  assert.deepEqual(move({ lines: prior }).courseChoices, changed.courseChoices);
  assert.deepEqual(move({ lines: [...prior, { ...approval, says: "I cannot approve this." }] }).courseChoices, signedUp.courseChoices);
  assert.equal(enrolledAt(life, changed, "Marine Wiring", "2026-09-07"), true);
  assert.equal(enrolledAt(life, changed, "Marine Wiring", "2026-09-08"), false);
  assert.equal(enrolledAt(life, changed, "Sailmaking", "2026-09-08"), true);
  assert.equal(enrolledAt(life, changed, "Rigging", "2026-09-08"), true);
  assert.equal(skill(changed, "Rigging").value, 72);
  const lessons = lessonBySubject(life, changed, "2026-06-27", "2026-09-10", { interruptedFrom: "2026-09-07", interruptedDays: 2 });
  assert.deepEqual(Object.fromEntries(lessons), { drawing: 1, "marine wiring": 6, sailmaking: 8, rigging: 2 });
});

test("the new timetable, materials, school scene and exam recognize only chosen courses", () => {
  const opts = { date: start, life };
  const hours = [{ what: "Rigging practical", where: "The pier" }, { what: "Marine Wiring lesson", where: "The shop" }];
  const text = buildWeekRequest(signedUp, { ...opts, was: { hours } }).systemPrompt;
  assert.match(text, /Marine Wiring lesson/u);
  assert.doesNotMatch(text, /Rigging practical|Rope/u);
  const supplyList = courseGuide(life, signedUp, "2026-08-07");
  assert.match(supplyList, /Multimeter/u);
  assert.match(supplyList, /Canvas and needles/u);
  assert.doesNotMatch(supplyList, /Rope/u);
  const hoursRead = readWeek({ hour1: hours[0], hour2: hours[1] }, signedUp, opts);
  assert.deepEqual(hoursRead.map(one => one.what), ["Marine Wiring lesson", "Sailmaking"]);
  assert.deepEqual(readWeek({}, signedUp, { life, date: "2026-08-10" }), []);
  const busy = { ...signedUp, week: { hours: [{ meeting: "Running", days: [1], part: "morning" }] } };
  const overlap = readWeek({ hour4: { what: "Sailmaking lesson" }, hour5: { what: "Unselected Rigging practice" } }, busy, opts);
  assert.deepEqual(overlap.map(one => one.what), ["Sailmaking lesson", "Marine Wiring"]);
  assert.equal(overlap.some(hour => hour.days.includes(1) && hour.part === "morning"), false);
  assert.match(courseConflict(life, signedUp, start, "You attend the Rigging class."), /Rigging/u);
  assert.match(courseConflict(life, signedUp, start, "You sit the Rigging exam."), /Rigging/u);
  assert.match(courseConflict(life, signedUp, start, "Ari Reed attends her Rigging exam."), /Rigging/u);
  assert.match(courseConflict(life, signedUp, start, "Your textbooks for Rigging are required."), /Rigging/u);
  assert.equal(courseConflict(life, signedUp, "2026-08-07", "You buy textbooks for Marine Wiring."), "");
  assert.equal(courseConflict(life, signedUp, start, "You practise Rigging on your own."), "");
  assert.equal(courseConflict(life, signedUp, start, "Mia takes the Rigging exam."), "");
  assert.equal(courseConflict(life, signedUp, start, "I teach the Rigging class.", { advice: true }), "");
  assert.equal(courseConflict(life, signedUp, start, "“I'm on my way to the Rigging exam,” Mia says."), "");
  const exam = { date: start, subject: "Rigging", for: ["trainee"], own: true };
  assert.equal(nearness(exam, signedUp, life), "far");
  assert.equal(nearness({ ...exam, subject: "Marine Wiring" }, signedUp, life), "mine");
  const scenes = [{ id: "closed", subject: "Rigging" }, { id: "generic", seen: "You sit the Rigging practical." },
    { id: "open", subject: "Sailmaking" }];
  assert.deepEqual(scenesFor({ ...life, scenes }, null, signedUp, { from: "2026-08-31", to: "2026-09-04" }).map(one => one.scene), ["open"]);
});

test("a long advance counts only enrolled instruction and preserves independent practice", () => {
  const from = "2026-06-27", to = "2026-09-10";
  const before = normalizePerson({ ...signedUp, skills: signedUp.skills.map(one => one.name === "Rigging" ? { ...one, value: 31 } : one) });
  const after = withDaysLived(before, {}, { from, to, round: 2, profile: life, lessonDays: lessonDays(life, before, from, to) });
  assert.equal(skill(after, "Rigging").value, 31);
  assert.equal(skill(after, "Drawing").lesson, undefined);
  assert.ok(skill(after, "Drawing").value > 20);
  assert.equal(skill(after, "Marine Wiring").lesson, true);
  assert.ok(skill(after, "Marine Wiring").value > 0);
  const study = withPractice(before.skills, { days: 10, lessonBySubject: lessonBySubject(life, before, "2026-08-31", to),
    learned: [{ name: "Rigging", hours: "every day" }] });
  assert.ok(skill(study, "Rigging").value > 31);
});

test("continuous courses and authored cast choices work without an academic calendar", () => {
  const program = { subjects: [{ name: "Metalwork", elective: true }] };
  assert.equal(livesInWorld({ life: program }), program);
  const play = { from: "1930-01-02", courseChoices: [{ subjects: ["Metalwork"] }],
    learning: [{ subject: "Metalwork", name: "Cold forming", state: "attempted" }] };
  const apprentice = personFromCast({ ...program, cast: { one: { name: "Bela", play } } }, "one");
  assert.equal(enrolledAt(program, apprentice, "Metalwork", play.from), true);
  assert.equal(apprentice.learning[0].state, "attempted");
  assert.equal(skill(apprentice, "Metalwork").value, 0);
  assert.equal(enrolledAt(program, student, "Metalwork", play.from), false);
});

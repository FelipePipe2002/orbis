/*! Orbis — teaching across the plan, page, conversation and diary, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, withDaysLived } from "../../runtime/person.js";
import { distinctDiaryTitles } from "../../runtime/diaryTitles.js";
import { readPages, buildPagesRequest } from "./personChain.js";
import { readTalk, buildSaidRequest } from "./personTalk.js";
import { readPlans, readStories, buildPlansRequest } from "./personRequest.js";
import { lessonOutline, studyConflict, wrongLessonDate } from "./lessonScenes.js";

const who = "Taylor Chen";
const life = {
  stages: { day: "09-01", names: ["Apprentice", "Journeyman"], place: { from: "09-01", to: "06-30" } },
  subjects: [
    { name: "Printmaking", lessons: [
      { name: "Colour proof", teacher: who, assessment: "Individually supervised" },
      { name: "Plate etching", fromStage: 2, equipment: "power press" },
    ] },
    { name: "Ceramics", fromStage: 2, elective: true, supplies: "red clay", permission: who },
  ],
};
const entered = "2025-09-01", date = "2025-09-03";
const starter = normalizePerson({ name: "Rory Smith", entered, ready: true, work: "apprentice",
  people: [{ name: who, is: "instructor" }, { name: "Kim Hall", is: "neighbour" }],
  skills: [{ name: "Printmaking", value: 92 }, { name: "Ceramics", value: 55 }],
});
const result = "You attempt the colour proof. It holds for three seconds before fading. You note the red edge in your workbook.";
const first = { date, title: "A red edge", story: result };
const learned = withDaysLived(starter, { between: [first] }, { from: entered, to: date, round: 1, profile: life });
const person = normalizePerson(JSON.parse(JSON.stringify(learned)));
const later = "2025-09-11";
const event = { date: later, of: "p0", told: "A supervised individual practical exam.", nr: 0, happens: "A table is ready." };

test("a trade assessment and a teacher's reply use the student's own imperfect work after a reload", () => {
  assert.equal(person.learning.length, 1);
  assert.equal(person.learning[0].state, "attempted");
  assert.equal(person.learning[0].result, "partial");
  assert.equal(person.courseChoices, undefined);
  const said = "What happened in my first colour proof lesson?";
  const opts = { life, date: later };
  const ask = name => JSON.stringify(buildSaidRequest(person, name, said, opts));
  assert.match(ask(who), /Wednesday 2025-09-03 partial/u);
  assert.doesNotMatch(ask("Kim Hall"), /Wednesday 2025-09-03 partial/u);
  assert.equal(readTalk({ says: "Last Thursday, your print faded." }, person, who, said, opts), null);
  assert.ok(readTalk({ says: "Last Wednesday, your print faded." }, person, who, said, opts));
  assert.equal(wrongLessonDate(life, person, later, said, who, "We can try again on Monday."), false);
  const attention = JSON.stringify(buildPagesRequest(person, [event], { life, from: later }));
  assert.match(attention, /red edge/u);
  assert.match(attention, /Individually supervised/u);
  assert.match(attention, /power press unavailable/u);
});

test("an earlier accepted page can be used for revision inside a jump, a future draft cannot", () => {
  const show = day => buildPagesRequest(starter, [event], { life, from: entered, soFar: [
    { ...first, text: result, date: day },
  ] }).systemPrompt;
  assert.match(show(date), /attempted.*partial/u);
  assert.doesNotMatch(show("2025-09-12"), /attempted.*partial/u);
});

test("a fabricated qualification is blocked at judgment, outline and both page readers", () => {
  const text = "Try plate etching before the advanced course starts.";
  const plan = { id: "attempt", text, learned: { name: "Printmaking", hours: "once" } };
  const before = { ...person, plans: [plan] };
  const opts = { life, from: date, days: 8 };
  assert.match(buildPlansRequest(before, opts).systemPrompt, /power press unavailable/u);
  const bad = "You use the power press to etch the plate. The print is perfect. You take it to the desk for your instructor to sign.";
  const ruled = readPlans({ plan1: { comes: bad, went: "done", who, learnt: "Plate etching mastered." } }, before, opts);
  assert.equal(ruled.plans[0].went, "impossible");
  assert.equal(ruled.plans[0].learned, undefined);
  assert.equal(ruled.plans[0].learnt, undefined);
  assert.doesNotMatch(lessonOutline(person, life, { ...event, happens: bad }).happens, /perfect/u);
  const draft = "# 1. An unearned pass\n" + bad;
  for (const again of [true, false]) {
    let problem = "";
    const pages = readPages(draft, [event], { you: person, life, minimum: 20, again, onIssue: why => { problem = why; } });
    assert.deepEqual(pages, []);
    assert.match(problem, /power press/u);
  }
  const backup = readStories({ days: { title: "A pass", story: bad } }, { life, ordinary: { date: later } }, person);
  assert.equal(backup.days, undefined);
  assert.equal(studyConflict(life, person, event, "You watch a journeyman use the power press."), "");
});

test("the headline refers to the completed exercise and cannot turn a failure into a pass", () => {
  const page = { kind: "days", title: "The rusty hinge on the door", text: "You start the workshop exercise. The paper curls at the edges and the red ink runs. You try a lighter coat." };
  const failed = { ...page, title: "A perfect workshop print", text: page.text + " The print failed." };
  const titles = [page, failed].map(one => distinctDiaryTitles([], [one], life)[0].title);
  assert.deepEqual(titles, ["You start the workshop exercise", "You start the workshop exercise"]);
  assert.equal(distinctDiaryTitles([], [{ ...page, title: "The red ink runs" }], life)[0].title, "The red ink runs");
  assert.equal(distinctDiaryTitles([], [page])[0].title, page.title);
});

test("individual safeguards survive the outline and a student can honestly try to write", () => {
  const point = { ...event, told: "An individual test. The pens prevent cheating. I write my own answers.",
    happens: "You take the cheating pen, so you use a classmate’s empty workbook." };
  assert.doesNotMatch(lessonOutline(person, {}, point).happens, /cheating pen/u);
  assert.match(buildPagesRequest(person, [point], { from: later }).systemPrompt, /safeguards/u);
  assert.equal(studyConflict({}, person, point, "You try to write your own answers."), "");
  assert.ok(studyConflict({}, person, point, "You try to copy a previous answer."));
  assert.ok(studyConflict({}, person, point, "You watch the printer write the answer for you."));
  assert.equal(studyConflict({}, person, { ...point, told: "An individual test. I try to cheat." }, "You try to cheat."), "");
});

test("a protected exam belongs on its own date even when two ideas trade places", () => {
  const testDay = { of: "s0", date: later, told: "A supervised individual exam. The paper prevents cheating.", happens: "You walk by the lake." };
  const prior = { of: "d1", date, told: "Someone wants an old loan repaid.", happens: "You take a proctored exam. The pen twists your answer." };
  const events = [prior, testDay];
  assert.equal(lessonOutline(person, {}, prior, events).happens, "");
  assert.doesNotMatch(lessonOutline(person, {}, testDay, events).happens, /lake/u);
  assert.ok(studyConflict({}, person, testDay, "You leave the lake for lunch."));
  assert.ok(studyConflict({}, person, testDay, "The device rewrites your answer."));
  assert.equal(studyConflict({}, person, testDay, "You correct your answer."), "");
});

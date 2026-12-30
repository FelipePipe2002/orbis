/*! Orbis — ordinary time around interruptions, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildStoriesRequest, readStories } from "./personRequest.js";
import { buildAdviceRequest } from "./personAdvice.js";
import { normalizePerson, withDaysLived, withRoutine } from "../../runtime/person.js";
import { withMeeting, withWeek } from "../../runtime/week.js";
import { assessDowntime, buildDowntimeRequest, downtime } from "./personDowntime.js";
import { beatsOf, buildGoalEventRequest, buildIdeasRequest, buildPagesRequest, chainTold, layDays, pageBatchSize, readIdeas, routineCount } from "./personChain.js";
import { buildRoutineRequest } from "./personRoutine.js";

const from = "2026-02-01", to = "2026-02-02";
const quiet = { id: "s0", date: to, hour: 0, told: "The morning starts as usual." };
const assault = { ...quiet, told: "A battle is raging throughout the grounds. You are trapped in the tower fighting for your life." };
const settings = { from, count: 6, days: 1 };
const base = normalizePerson({ name: "Kai", work: "Student", ready: true, people: [{ name: "Sam", is: "A friend" }] });
const week = withWeek(base, [{ what: "Picnic by the lake", where: "Beach", with: "Sam", days: [1], part: "afternoon" }], { date: from });
const weekly = withMeeting(week, "Sam", { meeting: "Study group", weekday: "Monday", part: "evening", where: "Library" });
const active = withRoutine({ ...weekly, goal: "Become the fastest runner" }, "On school days I attend class. I run with Sam when we have time.");
const story = (text, round = 1, extras) => ({ kind: "days", date: from, title: "An incident", text, round, ...extras });

test("same Monday and timetable, different circumstances, including saves with no custom routine", () => {
  const quietDay = layDays(week, [quiet], settings);
  assert(quietDay.some(page => page.ordinary?.includes("Picnic")));
  for (const person of [week, weekly, active]) {
    const battle = layDays(person, [assault], settings);
    assert.deepEqual(battle.map(page => page.of), ["s0"]);
    assert.equal(battle[0].told, assault.told);
    assert.doesNotMatch(JSON.stringify(battle), /lake|library|picnic|study group|runner/i);
  }
  assert(quietDay.some(page => page.week));
  assert(layDays(active, [quiet], settings).some(page => page.week && page.told?.includes("Study group")));
});

test("the current incident stays in view across rounds without a new order, even on a short advance", () => {
  const caught = { ...active, diary: [story("You are under fire at the pass.")] };
  for (const partial of [true, false]) {
    const pages = layDays(caught, [], { ...settings, partial });
    assert.equal(pages.length, 1);
    assert.equal(pages[0].dayKind, "continuity");
    assert.match(pages[0].goes, /emergency/);
  }
  const safe = { ...caught, diary: [...caught.diary, story("The fighting has stopped. We are safe.", 2)] };
  const pages = layDays(safe, [], settings);
  assert.equal(pages.filter(e => e.dayKind === "routine").length, 1);
  assert.equal(pages.filter(e => e.dayKind === "goal").length, 1);
  assert.equal(pages.filter(e => e.week && e.of).length, 1);
});

test("a distant war, a mock battle or a resolved incident does not close the local calendar", () => {
  for (const told of ["News of a battle raging overseas reaches you.", "You take part in a mock battle.",
    "You fight the urge to laugh.", "You are fighting against your nerves.", "You are under fire for your controversial remarks.", "A battle is raging outside. The battle is over and you are safe."]) {
    assert.equal(downtime(active, { from, to, points: [{ told }] }).state, "ordinary", told);
  }
  const points = [{ ...assault, near: "far" }, { ...assault, hidden: true }];
  assert.equal(downtime(active, { from, to, points }).state, "ordinary");
  assert.doesNotMatch(buildDowntimeRequest(active, { from, to, points }).userMessage, /tower|fastest|attend class/);
});

test("the recorded end of the incident restores ordinary time within a long advance", () => {
  const points = [{ ...assault, date: "2026-02-15" }, { date: "2026-02-16", told: "The fighting is over. You are safe." }];
  const span = { from, to: "2026-03-01", points };
  const period = downtime(active, span, { state: "ordinary" });
  assert(!period.urgent("2026-02-14"));
  assert(period.urgent("2026-02-15"));
  assert(!period.urgent("2026-02-16"));
  assert.equal(period.interruptedDays(span.to), 1);
  assert.equal(period.constraintsFor(), "");
  assert.equal(period.constraintsFor([points[1]]), "");
  assert.match(period.constraintsFor([points[0]]), /emergency/);
});

test("an emergency on the final story page never becomes a fact for earlier routines or goals", async () => {
  const start = "2026-11-07", end = "2026-12-17";
  const incident = { date: end, id: "s0", near: "mine", opens: "A loose cable swings across the stage." };
  const availability = await assessDowntime(active, { from: start, to: end, points: [incident] },
    async () => ({ state: "urgent", first: end, last: "", evidence: "A loose cable threatens the crew." }));
  const pages = layDays(active, [{ ...incident, told: incident.opens }], { from: start, days: 40, count: 12, availability, end: incident.id });
  const routine = pages.find(page => page.dayKind === "routine");
  const goal = pages.find(page => page.dayKind === "goal");
  assert.ok(routine.date < end && goal.date < end);
  assert.equal(pages.at(-1).date, end);
  const settled = [availability.constraintsFor()].filter(Boolean);
  for (const request of [
    buildRoutineRequest(active, routine, { settled, constraints: availability.constraintsFor([routine]) }),
    buildGoalEventRequest(active, goal, { settled }),
    buildIdeasRequest(active, pages, { settled }),
  ]) assert.doesNotMatch(request.systemPrompt, /loose cable|local emergency/);
  assert.equal(availability.constraintsFor([routine, incident]), "");
  assert.match(availability.constraintsFor([incident]), /loose cable/);
  assert.equal(availability.interruptedDays(end), 1);
});

test("present and same-day emergencies still constrain the entire writing request", () => {
  for (const current of [
    downtime(active, { from, to: from, points: [{ ...assault, date: from }] }),
    downtime({ ...active, diary: [story("You are under fire at the gate.")] }, { from, to }),
  ]) {
    assert.match(current.constraintsFor(), /local emergency/);
    assert.equal(current.constraintsFor([{ date: current.start }]), current.constraints);
  }
});

test("a later alarm and its closing line stay out of earlier pages in a long advance", () => {
  const first = "2026-09-14", end = "2026-10-31";
  const incident = { of: "s0", date: end, told: "A wolf gets through the yard fence.", opens: "The wolf turns towards the gate." };
  const pages = [{ date: first, of: "p0", told: "You walk home after locking the dog in the yard." },
    { date: "2026-10-21", goes: "You share a sandwich with Sam." }, incident];
  const period = downtime(active, { from: "2026-09-13", to: end, points: [incident] },
    { state: "urgent", first: end, last: end, evidence: "A wolf is loose." });
  const batch = (at, size) => {
    const some = pages.slice(at, at + pageBatchSize(pages, at, size, period));
    const last = some.at(-1) === incident;
    return JSON.stringify(buildPagesRequest(active, some, {
      at, last, holds: last ? incident.opens : "", settled: [period.constraintsFor(some)].filter(Boolean),
    }));
  };
  for (const size of [1, 3]) {
    assert.doesNotMatch(batch(0, size), /wolf|local emergency/i);
    assert.match(batch(0, size), /locking the dog/);
    assert.match(batch(2, size), /wolf is loose/);
    assert.match(batch(2, size), /wolf turns towards the gate/);
  }
  assert.equal(pageBatchSize(pages, 0, 3, period), 2);
  assert.equal(pageBatchSize(pages, 0, 3, downtime(active, { from: first, to: end })), 3);
  const safeAgain = [...pages, { ...incident, date: "2026-11-01" }];
  assert.equal(pageBatchSize(safeAgain, 2, 3, period), 1);
});

test("a dated interruption is local to its dates, even when the incident is described in another language", async () => {
  const end = "2026-02-08";
  const plan = "Ayudo a evacuar a los vecinos.";
  const availability = await assessDowntime(active, { from, to: end, plans: [{ text: plan }] }, async request => {
    assert(request.userMessage.includes(plan));
    return { state: "urgent", evidence: "Inundación en el barrio", first: "2026-02-04", last: "2026-02-06" };
  });
  const danger = { id: "p0", date: "2026-02-05", told: plan };
  const pages = layDays(active, [danger], { from, days: 7, count: 12, availability });
  assert.deepEqual(pages.filter(page => availability.urgent(page.date)).map(page => page.told), [plan]);
  assert(pages.some(page => page.date < "2026-02-04"));
  assert(pages.some(page => page.date > "2026-02-06"));
  assert.equal(availability.interruptedDays(end), 3);
  assert.equal(availability.interruptedDays("2026-02-03"), 0);
  assert.equal(availability.interruptedDays("2026-02-05"), 2);
});

test("a mistaken approval cannot override present danger and a nearby test also applies to ordinary hours", () => {
  const battle = downtime(active, { from, to, plans: [{ text: "I defend the gate under fire." }] }, { state: "ordinary" });
  assert(battle.urgent(to));
  const pages = layDays(active, [quiet], { ...settings, nearby: () => false });
  assert(!pages.some(page => page.week));
});

test("recovery allows an adapted activity but suppresses ordinary outings, practice and the usual meetings", () => {
  const availability = downtime(active, { from, to }, { state: "limited", evidence: "Recovering in hospital, bed rest only." });
  const pages = layDays(active, [], { ...settings, availability });
  assert(pages.some(page => page.dayKind === "routine"));
  assert(pages.every(page => !page.week && ["routine", "continuity"].includes(page.dayKind)));
  assert.match(availability.constraints, /bed rest/);
});

test("an inconclusive assessment cannot authorize a new setting or a practice scene", async () => {
  for (const answer of [null, {}, { state: "limited", evidence: "" }]) {
    const availability = await assessDowntime(active, { from, to, points: [quiet] }, async () => answer);
    assert(!availability.canFollowRoutine(to));
    const pages = layDays(active, [quiet], { ...settings, availability });
    assert(pages.every(page => page.of === quiet.id || page.dayKind === "continuity"));
  }
});

test("fallback narration continues the emergency without an outing or a fresh decision", () => {
  const ordinary = { date: to, interruption: "Stay with the rescue at the bridge." };
  const request = buildStoriesRequest(active, { from, days: 1, ordinary });
  assert.match(request.userMessage, /rescue at the bridge/);
  assert.doesNotMatch(request.userMessage, /nothing in particular|picnic by the lake/i);
  assert(!JSON.stringify(request).includes(active.routine));
  const answer = { days: { title: "The last rope", story: "The last rope holds and two people reach the bank." } };
  const result = readStories(answer, { ordinary }, active);
  assert.equal(result.days.date, to);
  assert.equal(result.days.title, answer.days.title);
  assert.equal(result.days.routineKey, undefined);
});

test("only the player's own Ideas request needs to see the active routine", () => {
  const subject = withRoutine(base, "I play chess with a friend. {Hand me a trophy.}");
  const request = buildAdviceRequest(subject, { date: from });
  assert.match(request.userMessage, /play chess/);
  assert.doesNotMatch(request.userMessage, /trophy/);
  assert.deepEqual(buildAdviceRequest({ ...subject, routinePaused: true }, { date: from }), buildAdviceRequest(base, { date: from }));
});

test("daily routine uses spare space, respects fixed dates and leaves room between scenes", () => {
  const plan = { id: "p0", date: to, told: "Work on the exhibition." };
  const daily = layDays(active, [quiet, plan], settings);
  assert.deepEqual(daily.filter(page => ["p0", "s0"].includes(page.of)).map(page => page.told), [quiet.told, plan.told]);
  assert.equal(daily.length, settings.count);
  assert.equal(daily.filter(page => page.dayKind === "routine").length, 1);
  assert(!JSON.stringify(daily).includes(active.routine));
  for (const options of [{ partial: true }, { count: 3 }]) {
    assert(!layDays(active, [quiet, plan], { ...settings, ...options }).some(page => page.dayKind === "routine"));
  }
  assert.equal(routineCount({ ...active, routinePaused: true }, 30, 12), 0);
  const previous = { ...active, diary: [story("I worked.", 1, { dayKind: "routine" }), story("Elsewhere.", 1)] };
  assert.equal(routineCount(previous, 1, 10), 0);
  assert.equal(routineCount({ ...previous, diary: [...previous.diary, story("Another day.", 2)] }, 1, 10), 1);
  const month = layDays(active, [], { from, days: 30, count: 12 }).filter(page => page.dayKind === "routine");
  assert.equal(month.length, 3);
  assert.equal(new Set(month.map(page => page.date)).size, 3);
});

test("an ambiguous appointment keeps the player's actual discipline beside the writing instructions", () => {
  const person = normalizePerson({ ...base, work: "Studio assistant", place: { name: "North Studio" },
    skills: [{ name: "Portrait photography", value: 70 }, { name: "Secret skill", value: 95, private: true }] });
  const event = { day: to, date: to, text: "Shooting practice", went: "done", comes: "The session begins." };
  const pages = layDays(person, beatsOf(person, { plans: [event] }), settings);
  const appointment = pages.find(page => page.of === "p0");
  const routine = { dayKind: "routine", date: to, text: "You focus the camera." };
  const request = buildPagesRequest(person, [appointment], { written: [routine,
    { ...routine, date: from, text: "Wrong day" }, { ...routine, private: true, text: "Private activity" }] });
  assert.match(request.userMessage, /Appointment context: Studio assistant.*Portrait photography/);
  assert.match(request.userMessage, /camera, focus/);
  assert.doesNotMatch(request.userMessage, /focus the camera|Secret skill|wrong|private activity/i);
  assert.doesNotMatch(buildPagesRequest(person, [pages.find(page => !page.of)]).userMessage, /Appointment context/);
});

test("an authored page survives plot rewrites, batching, saving and reload without exposing a private routine", () => {
  const slot = layDays(active, [], settings).find(page => page.dayKind === "routine");
  const text = "You run the last hundred yards beside Sam and slow to catch your breath.";
  const page = { ...slot, title: "The last stretch", text, happens: text, routineKey: "r1", routineSkill: "Running" };
  const pages = [quiet, page, quiet];
  const request = buildIdeasRequest(active, pages);
  assert(!JSON.stringify(request).includes(active.routine));
  assert(request.userMessage.includes(text));
  assert.equal(readIdeas("2. Change everything.", pages)[1], page);
  assert.equal(pageBatchSize(pages, 0, 3), 1);
  assert.equal(pageBatchSize(pages, 1, 3), 1);
  const between = chainTold([page]).between.map(entry => ({ ...entry, story: entry.text }));
  assert.equal(between[0].routineSkill, "Running");
  const lived = withDaysLived(active, { between }, { from, to, round: 1 });
  const saved = normalizePerson(JSON.parse(JSON.stringify(lived)));
  assert.equal(saved.diary.find(entry => entry.dayKind === "routine").routineKey, "r1");
  assert.equal(routineCount(saved, 1, 6), 0);
});

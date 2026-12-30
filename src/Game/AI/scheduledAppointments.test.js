/*! Orbis — one-off appointments, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { cutDays } from "../../runtime/lifeBack.js";
import { normalizePerson, stoppedAt, withDaysLived } from "../../runtime/person.js";
import { scheduledAppointments } from "./scheduledAppointments.js";
import { buildPlansRequest, buildStoriesRequest, readPlans } from "./personRequest.js";
import { beatsOf, layDays } from "./personChain.js";

const from = "2026-01-30", to = "2026-02-08", day = "2026-01-31";
const who = "Sam Patel";
const person = (more = {}) => normalizePerson({
  name: "Ari Liu", ready: true, work: "Student", people: [{ name: who, is: "classmate" }, { name: "Ada Lee", is: "friend" }],
  ...more,
});
const meeting = (more = {}) => ({ id: "ok", date: from, day, who, text: "Study the volcano maps together.", where: "the library", ...more });
const offer = { date: from, title: "Interrupted", story: 'Sam looks toward the library door. “Meet me there tomorrow,” he says. “I’ll bring the maps.”' };
const book = (p, own = [], more = {}) => scheduledAppointments(p, p.agreed, own, { from, to, ...more });

test("a dated holiday visit cannot become a meeting on the first day of the break", () => {
  const life = { calendar: { holidays: [{ name: "Lantern Day", date: "02-03" }],
    breaks: [{ name: "Lantern break", from: "01-31", to: "02-05" }] } };
  const before = person({ agreed: [meeting(), meeting({ id: "later", day: "2026-02-03" })] });
  const visits = time => book(before, [{ id: "visit", text: time + " I meet Sam at the library." }], { life });
  assert.equal(visits("On Lantern Day")[0].appointment.id, "later");
  assert.equal(visits("During the Lantern break")[0].appointment.id, "ok");
  assert.equal(visits("Before Lantern Day")[0].appointment.id, "ok");
  const first = { life, from: "2026-02-03", since: "2026-02-02" };
  const today = book(before, [{ id: "visit", text: "On Lantern Day I meet Sam at the library." }], first);
  assert.equal(today.length, 1);
  assert.equal(today[0].appointment.id, "later");
  assert.equal(book(before, [{ id: "visit", text: "Tomorrow I meet Sam at the library." }], first).length, 2);
});

test("a long advance crossing tomorrow leaves one unanswered invitation, without accepting or staging a meeting", () => {
  const before = person();
  const after = withDaysLived(before, { between: [offer, { date: to, title: "Saturday", story: "It is raining." }] },
    { from: "2025-12-25", to, round: 7 });
  assert.deepEqual(after.diary.map(page => page.date), [from, day, to]);
  const page = after.diary[1];
  assert.equal(page.title, "An unanswered invitation");
  assert.equal(page.who, who);
  assert.match(page.text, /Sam Patel · the library/);
  assert.deepEqual(after.agreed, []);
  assert.equal(after.people[0].feels, before.people[0].feels);
  const again = withDaysLived(after, {}, { from: to, to: "2026-02-09", round: 8 });
  assert.equal(again.diary.length, 3);
});

test("a surviving invitation on the last page remains open until the next advance", () => {
  const today = withDaysLived(person(), { between: [offer] }, { from: "2026-01-29", to: from, round: 1 });
  assert.equal(today.diary.length, 1);
  const advance = between => withDaysLived(today, { between }, { from, to, round: 2 });
  assert.equal(advance([]).diary.at(-1).dayKind, "appointment");
  assert.equal(advance([{ date: day, title: "Maps", story: "You find Sam in the library as agreed." }]).diary.length, 2);
  assert.equal(advance([{ date: day, title: "Outside", story: "Sam greets you across the street." }]).diary.length, 3);
  const removed = withDaysLived(person(), {}, { from, to, round: 2 });
  assert.equal(removed.diary.length, 0);
});

test("a same-day invitation remains open for a player answer on the last page, including in a saved opening", () => {
  const page = { id: "one", kind: "opening", title: "At the desk", date: from, text: 'Sam asks, “Meet me in the library tonight?”' };
  const during = withDaysLived(person({ diary: [page] }), {}, { from, to: from, hours: "afternoon", round: 1 });
  assert.equal(during.diary.length, 1);
  const later = withDaysLived(during, {}, { from, to, round: 2 });
  assert.equal(later.diary.at(-1).dayKind, "appointment");
  assert.match(later.diary.at(-1).text, /evening/);
  const tonight = { title: page.title, date: from, story: page.text, nth: 1 };
  const laterScene = { title: "Lights out", date: from, story: "The street lights go out.", nth: 2 };
  const landing = between => withDaysLived(person(), { between }, { from: "2026-01-01", to: from, round: 1 });
  assert.equal(landing([tonight]).diary.length, 1);
  assert.equal(landing([laterScene, tonight]).diary.at(-1).dayKind, "appointment");
});

test("a fixed agreement keeps its partner, place, hour and actual day through judgment, writing and delivery", () => {
  const appointment = meeting({ part: "evening", time: "Half an hour", day: from, others: "Ada Lee" });
  const before = person({ agreed: [appointment], clock: "evening" });
  const setOut = { ...before, plans: book(before) };
  const opts = { from, days: 9, attend: [{ id: "eve", date: from, title: "Dinner", seen: "Dinner arrives." }] };
  const request = buildPlansRequest(setOut, opts);
  const fields = request.tool.schema.properties.plan1.properties;
  assert.deepEqual(fields.who.enum, [who]);
  assert.equal(fields.is_at, undefined);
  assert.match(request.userMessage, /Sam Patel, Ada Lee · the library · evening · Half an hour/);
  const { plans } = readPlans({ plan1: { day: "Sunday 8 February", is_at: "Dinner", who: "Ada Lee", feels: "closer",
    comes: "Sam Patel and Ada Lee trace the route on a map.", went: "done", times: 3 } }, setOut, opts);
  assert.deepEqual([plans[0].date, plans[0].who, plans[0].times, plans[0].at, plans[0].feels], [from, who, 1, undefined, "the same"]);
  const beats = beatsOf(before, { plans });
  const laid = layDays(before, beats, { from, days: 9 });
  const event = laid.find(one => one.of === "p0");
  assert.equal(event.date, from);
  assert.equal(event.hour, "in the evening");
  assert.match(event.told, /Sam Patel, Ada Lee · the library · evening · Half an hour/);
  const fallback = buildStoriesRequest(before, { plans, ...opts });
  assert.match(fallback.userMessage, /Sam Patel, Ada Lee · the library · evening · Half an hour/);
  const after = withDaysLived(before, { plans }, { from, to, round: 1 });
  assert.equal(after.diary.length, 1);
  assert.equal(after.diary[0].who, who);
  assert.match(after.diary[0].plan, /Ada Lee · the library · evening · Half an hour/);
  assert.equal(after.agreed.length, 0);
});

test("a loose page between two fixed morning appointments cannot displace either", () => {
  const before = person();
  const plans = [who, "Ada Lee"].map(who => ({ day, date: day, who, text: "Meet for work.", appointment: meeting({ who, part: "morning" }) }));
  const pages = layDays(before, beatsOf(before, { plans }), { from, days: 1, count: 3 });
  assert.deepEqual(pages.filter(one => one.of).map(one => one.hour), ["in the morning", "in the morning"]);
});

test("an interrupted advance or a broken agreement already addressed in person does not add a second outcome", () => {
  const one = meeting({ broken: true });
  const before = person({ agreed: [one] });
  assert.deepEqual(book(before), []);
  const after = withDaysLived(before, { acts: [{ date: day, who, because: "They had agreed: " + one.text, title: "Waiting", story: "Sam tells you he waited." }] }, { from, to, round: 7 });
  assert.equal(after.diary.length, 1);
  assert.equal(after.agreed.length, 0);
});

test("a later explicit agreement in dialogue is retained once, while a declined one gets no meeting page", () => {
  const exchange = answer => ({ date: from, title: "Study", story: "You sit down.", lines: [
    { who, says: "Meet me in the library tomorrow evening?" }, { me: true, says: answer },
  ] });
  const after = withDaysLived(person(), { acts: [{ ...exchange("Yes, I'll be there."), who }] }, { from: "2026-01-29", to: from, round: 8 });
  assert.equal(after.agreed.length, 1);
  assert.deepEqual([after.agreed[0].who, after.agreed[0].where, after.agreed[0].day, after.agreed[0].part], [who, "the library", day, "evening"]);
  const declined = withDaysLived(person(), { acts: [{ ...exchange("No, I can't."), who }] }, { from: "2026-01-29", to, round: 8 });
  assert.equal(declined.diary.length, 1);
  assert.equal(declined.agreed.length, 0);
});

test("a meeting cannot be brought forward or sent back in time, including when an advance stops early", () => {
  const due = person({ agreed: [meeting({ day: from, part: "evening" })] });
  const afternoon = { from, to: from, hours: "afternoon", round: 1 };
  assert.equal(book(due, [], afternoon).length, 0);
  const later = withDaysLived(due, {}, afternoon);
  assert.equal(later.agreed.length, 1);
  assert.equal(later.diary.length, 0);
  assert.equal(book(later, [], { to: from, hours: "evening" }).length, 1);
  assert.equal(book({ ...later, clock: "night" }).length, 0);
  const next = person({ agreed: [meeting({ day: to })] });
  const stop = stoppedAt({ plans: [...book(next).map(plan => ({ ...plan, date: to })), { date: day, hangs: true, text: "Swim", story: "At the pool." }] }, { from, to });
  assert.equal(stop.to, day);
  assert.equal(withDaysLived(next, stop.lived, { from, to: stop.to, round: 2 }).agreed.length, 1);
});

test("rewinding to breakfast restores a later same-day meeting, even if the removed page was a missed outcome", () => {
  const before = person({ agreed: [meeting({ part: "evening" })] });
  const breakfast = { date: day, title: "Toast", story: "The toaster pops.", nth: 0 };
  const appointment = { ...book(before)[0], date: day, title: "Together", comes: "Sam brings his maps.", went: "done", who, nth: 1 };
  for (const plans of [[], [appointment]]) {
    const lived = { plans, between: [breakfast] };
    const days = { from, to, round: 3, lived, ids: { plans: ["life-3-p1"], between: ["life-3-b1"] } };
    const after = withDaysLived(before, lived, days);
    assert.equal(after.diary.length, 2);
    const cut = upTo => {
      const { days: replay, kept } = cutDays(days, after.diary, { upTo });
      return withDaysLived(before, replay.lived, { ...replay, kept });
    };
    const morning = cut(after.diary[0].id);
    assert.deepEqual(morning.diary.map(page => page.title), ["Toast"]);
    assert.deepEqual(morning.agreed, before.agreed);
    const evening = cut(after.diary[1].id);
    assert.deepEqual(evening.diary.map(page => page.id), after.diary.map(page => page.id));
    assert.deepEqual(evening.agreed, []);
  }
});

test("a crisis, absent guest or distance can prevent attendance, but remote meetings and explicit travel are possible", () => {
  const before = person({ agreed: [meeting({ others: "Ada Lee" })] });
  assert.deepEqual(book(before, [], { availability: { urgent: date => date === day } }), []);
  assert.deepEqual(book(before, [], { available: name => name !== "Ada Lee" }), []);
  assert.deepEqual(book(before, [], { nearby: () => false }), []);
  const local = person({ agreed: [meeting({ text: "Visit the library to collect a forgotten phone." })] });
  assert.deepEqual(book(local, [], { nearby: () => false }), []);
  for (const text of ["Study on a video call.", "Visit Sam to study the maps."]) {
    const travel = person({ agreed: [meeting({ text })] });
    assert.equal(book(travel, [], { nearby: () => false }).length, 1);
    assert.equal(book(travel, [], { available: () => false }).length, 0);
  }
  const after = withDaysLived(before, {}, { from, to, round: 1 });
  assert.equal(after.diary[0].title, "A missed appointment");
  assert.equal(after.diary[0].date, day);
  assert.equal(after.agreed.length, 0);
});

test("preserve an explicit matching order once, keeping different days, people and ambiguous first names separate", () => {
  const before = person({ agreed: [meeting()] });
  const own = { id: "own", text: "Meet Sam at the library to study volcano maps tomorrow.", luck: "even" };
  const plans = book(before, [own]);
  assert.equal(plans.length, 1);
  assert.deepEqual(plans[0], { ...own, day, appointment: before.agreed[0] });
  assert.equal(book(before, [{ ...own, day: to }]).length, 2);
  assert.equal(book(before, [{ ...own, text: own.text.replace("library", "museum") }]).length, 2);
  const evening = person({ agreed: [meeting({ part: "evening" })] });
  assert.equal(book(evening, [{ ...own, text: own.text + " In the morning." }]).length, 2);
  assert.equal(book(before, [{ ...own, text: "Meet Ada at the library to study volcano maps." }]).length, 2);
  const shared = person({ agreed: [meeting()], people: [...before.people, { name: "Sam Jones", is: "classmate" }] });
  assert.equal(book(shared, [own]).length, 2);
  assert.equal(book(shared, [{ ...own, text: own.text.replace("Sam", who) }]).length, 1);
});

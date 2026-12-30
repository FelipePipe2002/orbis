/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, pageTold } from "../../runtime/person.js";
import { dueThreads, quietThread, threadLines, unreadOf, withDayTold, withThreadsRead } from "../../runtime/threads.js";
import { buildDueRequest, buildThreadsRequest, readDue, readThreads, separateAppointments, threadBeats } from "./personThreads.js";

const mara = normalizePerson({
  name: "Mara Lund", ready: true, people: [{ name: "Pim Holt", is: "a neighbour", feels: 50 }, { name: "Ida Lund", is: "her sister", feels: 70 }],
  threads: [{ id: "a", what: "Pim's ladder is still in your shed", who: "Pim Holt" }, { id: "b", what: "You promised Ida Lund a painted door", who: "Ida Lund", due: "2001-02-08", else: "She paints it herself, in brown." }],
  diary: [{ id: "x", round: 1, date: "2001-02-05", kind: "days", title: "The Ladder", text: "You carry the ladder back over the fence. “At last,” says Pim." }],
});
const [untouched, moved, over] = buildThreadsRequest(mara, unreadOf(mara), { date: "2001-02-05" }).tool.schema.properties.open1.properties.now.enum;

test("a long conversation still carries its last answer into the next round", () => {
  const page = { id: "meeting", date: "2001-02-05", kind: "opening", title: "The delivery",
    text: "An offer.", lines: [
      { who: "Pim", says: "Can you bring it round tomorrow?" },
      { says: "They discuss the journey. ".repeat(160) },
      { who: "Mara", says: "No. I will bring it back right now." },
      { who: "Pim", says: "Thanks for returning it. Goodbye." },
      { private: true, says: "Secret intention" },
    ], turned: "The delivery is complete." };
  for (const budget of [600, 1200, 1400, 2400]) {
    const excerpt = pageTold(page, budget);
    assert.ok(excerpt.length <= budget);
    assert.match(excerpt, /The delivery.*bring it round.*….*Thanks for returning it. Goodbye.*The delivery is complete\.$/);
    assert.doesNotMatch(excerpt, /Secret intention/);
  }
  const { userMessage } = buildThreadsRequest(mara, { pages: [page], played: [], talks: [] }, { date: page.date });
  assert.match(userMessage, /Thanks for returning it. Goodbye.*The delivery is complete/);
  assert.equal(pageTold({ text: "A short page." }), "A short page.");
});

test("each thing that is open is asked of by itself, and first what was done with it", () => {
  const { tool, userMessage } = buildThreadsRequest(mara, unreadOf(mara), { date: "2001-02-05" });
  assert.deepEqual(Object.keys(tool.schema.properties), ["open1", "open2", "new1", "new2", "new3", "new4", "new5"]);
  const only = (what) => buildThreadsRequest(mara, unreadOf(mara), { date: "2001-02-05", only: what });
  assert.deepEqual([Object.keys(only("old").tool.schema.properties).length, Object.keys(only("new").tool.schema.properties).length], [2, 5]);
  assert.doesNotMatch(only("new").userMessage, /Open before/);
  assert.equal(Object.keys(tool.schema.properties.open1.properties)[0], "did");
  assert.match(userMessage, /1\. Pim's ladder[\s\S]*2\. You promised Ida Lund a painted door \(Ida Lund\), by Thursday 8 February[\s\S]*You carry the ladder back/);
  assert.doesNotMatch(userMessage, /in brown/, "what would happen is not told to whoever judges");
});

test("the answer: what is over, what has moved, and what is new and not there already", () => {
  const { old, fresh } = readThreads({
    open1: { did: "You carry it back.", now: over, stands: "Pim has it.", day: "no day" },
    open2: { did: "Nothing", now: untouched, stands: "Nothing", day: "no day" },
    new1: { what: "You promised a painted door to Ida Lund.", who: "Ida Lund", day: "no day", else: "She is cross." },
    new2: { what: "Pim wants you to help him with the roof on Friday.", who: "Pim Holt", day: "Friday 9 February (in 4 days)", else: "He asks somebody else, and says so." },
    new3: { what: "Nothing", who: "", day: "no day", else: "Nothing" },
  }, mara, { date: "2001-02-05" });
  assert.deepEqual([old.a.over, old.b.over, old.b.moved, old.b.stands], [true, false, false, ""]);
  const key = { ...mara, threads: [{ id: "k", what: "the silver key of the narrow room by the forest", who: "", due: "", else: "", stands: "" }] };
  const again = readThreads({ open1: { did: "x", now: moved, stands: "You have it in your pocket.", day: "Tuesday 6 February (tomorrow)" }, new1: { what: "You must bring the silver key to the office by noon.", who: "Pim Holt", day: "Tuesday 6 February (tomorrow)", else: "He looks for it all over the house." } }, key, { date: "2001-02-05" });
  assert.deepEqual([again.fresh, again.old.k.else, again.old.k.due], [[], "He looks for it all over the house.", "2001-02-06"]);
  assert.deepEqual(fresh, [{ what: "Pim wants you to help him with the roof on Friday.", who: "Pim Holt", due: "2001-02-09", else: "He asks somebody else, and says so." }]);
  assert.equal(readThreads(null, mara, {}), null);
  assert.ok(moved);
});

test("one appointment cannot both take place and be judged missed as a second obligation", () => {
  const person = normalizePerson({ ...mara, threads: [],
    agreed: [{ id: "m", who: "Ida Lund", day: "2001-02-06", text: "Pottery class" }],
  });
  const options = { date: "2001-02-05", round: 1 };
  const day = "Tuesday 6 February (tomorrow)";
  const found = readThreads({
    new1: { what: "You have pottery class with Ida Lund on Tuesday 6 February.", who: "Ida Lund", day, else: "The teacher gives up." },
  }, person, options);
  assert.deepEqual(found.fresh, []);
  // An older save may already have the duplicated obligation.
  const before = withThreadsRead(person, { fresh: [{
    what: "You have pottery class with Ida Lund on Tuesday 6 February.", who: "Ida Lund", due: "2001-02-06",
  }] }, options);
  const when = { from: options.date, to: "2001-02-06" };
  assert.equal(dueThreads(before, when).length, 1);
  const after = separateAppointments(before);
  assert.deepEqual(dueThreads(after, when), []);
  assert.deepEqual(after.agreed, person.agreed);
  assert.equal(before.threads.length, 1);
  assert.equal(separateAppointments(after), after);
  for (const what of [
    "Ida Lund expects you to attend pottery class on Tuesday 6 February.",
    "Ida Lund has arranged pottery class for you on Tuesday 6 February.",
  ]) {
    const [thread] = before.threads;
    const changed = { ...before, threads: [{ ...thread, what }] };
    assert.deepEqual(dueThreads(separateAppointments(changed), when), []);
  }
});

test("a booking cannot invent an extra duty or put a deadline on an unrelated remark", () => {
  const person = normalizePerson({ ...mara, threads: [],
    agreed: [{ id: "m", who: "Ida Lund", day: "2001-02-06", text: "Pottery class" }],
  });
  const due = { who: "Ida Lund", day: "Tuesday 6 February (tomorrow)" };
  const task = "Ida Lund expects you to bring your apron to pottery class.";
  const found = text => readThreads({
    new1: { ...due, what: task },
    new2: { ...due, what: "Ida Lund's instruction to keep it low is pending." },
    new3: { ...due, what: "You owe Ida Lund a borrowed book." },
  }, { ...person, diary: [{ ...person.diary[0], text }] }, { date: "2001-02-05" }).fresh;
  assert.deepEqual(found("Keep it low."), []);
  assert.deepEqual(found("Keep it low. [Internal] Bring an apron to pottery class."), []);
  assert.deepEqual(found("Bring the blue apron to pottery class.").map(item => item.what), [task]);
  assert.deepEqual(found("Return the borrowed book on Tuesday 6 February.").map(item => item.what), ["You owe Ida Lund a borrowed book."]);
  const evidence = "Bring the blue apron to pottery class.";
  const status = buildThreadsRequest(person, unreadOf(person), { date: "2001-02-05" }).tool.schema.properties.new1.properties.status.enum[0];
  const direct = readThreads({ new1: { ...due, evidence, status, what: task } },
    { ...person, diary: [{ ...person.diary[0], text: evidence }] }, { date: "2001-02-05" });
  assert.equal(direct.fresh[0].due, "2001-02-06");
});

test("the same person can have other tasks due at a meeting, or meet again another day", () => {
  const session = { who: "Ida Lund", day: "2001-02-06", text: "Réunion" };
  const attends = { what: "RÉUNION.", due: session.day, who: session.who };
  const other = [
    { ...attends, what: "Take the key to the réunion with Ida Lund." },
    { ...attends, what: "Ida Lund expects you to bring tea to the réunion." },
    { ...attends, what: "Return a borrowed book." },
    { ...attends, due: "2001-02-07" }, { ...attends, who: "Pim Holt" },
    { ...attends, hidden: true },
  ];
  const person = { agreed: [session], threads: [attends, ...other] };
  assert.deepEqual(separateAppointments(person).threads, other);
  for (const extra of [{ hidden: true }, { broken: true }]) {
    const changed = { ...person, agreed: [{ ...session, ...extra }] };
    assert.equal(separateAppointments(changed), changed);
  }
});

test("when its day has come: what was seen to comes to pass, what was not has its price, and a plan tells it itself", () => {
  const due = [{ ...mara.threads[1], on: "2001-02-08" }];
  const [done, planned, not] = buildDueRequest(mara, due, { plans: [{ text: "I paint the door" }], date: "2001-02-06" }).tool.schema.properties.due1.properties.is.enum;
  const told = (is) => threadBeats(mara, { due: readDue({ due1: { by: "x", is } }, due) });
  assert.deepEqual(told(planned), []);
  assert.match(told(done)[0].told, /You have seen to it/);
  assert.match(told(not)[0].told, /You have not done it. So this happens now: She paints it herself, in brown\./);
  assert.deepEqual([told(not)[0].id, told(not)[0].date], ["t0", "2001-02-08"]);
  const far = normalizePerson(mara); far.people[1].far = true;
  assert.match(threadBeats(far, { quiet: far.threads[1], on: "2001-02-07" })[0].told, /comes up again[\s\S]*Ida Lund is somewhere else/);
});

test("tomorrow is a day with a name, or it would be tomorrow every time it is read", () => {
  const { old, fresh } = readThreads({ open1: { did: "x", now: moved, stands: "Pim waits for you tomorrow at four.", day: "no day" }, open2: { now: untouched }, new1: { what: "You promised Pim to come over tonight.", who: "Pim Holt", day: "no day", else: "He eats alone." } }, mara, { date: "2001-02-05" });
  assert.equal(old.a.stands, "Pim waits for you on Tuesday 6 February at four.");
  assert.equal(fresh[0].what, "You promised Pim to come over on the evening of Monday 5 February.");
});

test("a dead contact's unfinished errand cannot order a replay of an old rescue", () => {
  const request = { id: "a", who: "Pim Holt", what: "Pim expects you to retrieve a coat.",
    stands: "A climber is still injured and pinned under the rock.", opened: "2001-02-01", touched: "2001-02-01" };
  const memorial = { ...request, id: "b", opened: "2001-03-11", what: "Find the inscription for Pim's memorial." };
  const other = { ...request, id: "c", who: "Ida Lund", what: "Ida asks you to collect Pim's coat.", stands: "" };
  const person = normalizePerson({ ...mara, people: [mara.people[1]], lost: [{ name: "Pim Holt", date: "2001-03-10" }],
    threads: [request, memorial, other] });
  const date = "2001-03-20";
  assert.deepEqual(threadLines(person).filter(line => line.includes("pinned")), []);
  assert.equal(quietThread(person, { date }).id, other.id);
  assert.deepEqual(threadBeats(person, { quiet: request, on: date, due: [{ ...request, on: date, is: "done" }] }), []);
  const next = separateAppointments(person);
  assert.deepEqual(next.threads.map(t => t.id), ["b", "c"]);
  assert.equal(person.threads.length, 3);
});

test("a long jump checks the day of a lesson, permits a letter and keeps dated consequences remote", () => {
  const life = { stages: { day: "09-01", names: ["One", "Two"], place: { from: "09-01", to: "06-27", town: "Hill" } } };
  const lesson = { ...mara.threads[0], what: "Pim wants you to try the rowing lesson again.", touched: "2001-05-01" };
  const mail = { ...lesson, id: "m", what: "Pim expects a letter about the rowing lesson.", touched: "2001-05-02" };
  const person = { ...mara, entered: "2000-09-01", people: [{ ...mara.people[0], at: "school" }], threads: [lesson, mail] };
  const date = "2001-06-25", on = "2001-08-14";
  assert.equal(quietThread(person, { life, date, on: () => on }), mail);
  assert.deepEqual(threadBeats(person, { life, quiet: lesson, on }), []);
  const [line] = threadLines(person, { life, date, on });
  assert.match(line, /letter about the rowing lesson.*somewhere else/);
  const due = [{ ...lesson, is: "not", on, else: "You lose your turn." }];
  const pages = threadBeats(person, { life, quiet: mail, on, due });
  assert.equal(pages.length, 2);
  for (const page of pages) assert.match(page.told, /Pim Holt is somewhere else.*No visit/);
  assert.match(pages[0].told, /You lose your turn/);
  const before = { ...person, people: [{ ...person.people[0], far: true }] };
  assert.equal(quietThread(before, { life, date, on: () => "2001-06-26" }), lesson);
  assert.equal(quietThread(person, { life, date: on, on: () => "2001-09-03" }), lesson);
});

test("an unchanged deadline stays put even when the same thread comes back among the new ones", () => {
  const day = "Thursday 15 February (in 6 days)";
  const read = readThreads({ open2: { did: "Nothing", now: untouched, day }, new1: { what: mara.threads[1].what, who: "Ida Lund", day } }, mara, { date: "2001-02-09" });
  assert.deepEqual(read.fresh, []);
  assert.equal(read.old.b.due, "");
});

test("relative deadlines and reminders agree and count from the day the words were spoken", () => {
  const date = "2001-02-06";
  const source = "2001-02-05";
  const status = buildThreadsRequest(mara, unreadOf(mara), { date }).tool.schema.properties.new1.properties.status.enum[0];
  const read = (when, day = "Wednesday 7 February (tomorrow)") => {
    const evidence = "You must return the gloves " + when + ".";
    const p = { ...mara, threads: [], diary: [{ ...mara.diary[0], date: source, text: evidence }] };
    const [one] = readThreads({ new1: { status, source, evidence, what: evidence, day } }, p, { date }).fresh;
    return [one.due, one.what];
  };
  for (const when of ["the day after tomorrow", "in two days", "in 2 days"]) {
    assert.deepEqual(read(when), ["2001-02-07", "You must return the gloves on Wednesday 7 February."]);
  }
  assert.deepEqual(read("by the day after tomorrow", "no day"), ["2001-02-07", "You must return the gloves by Wednesday 7 February."]);
  assert.deepEqual(read("in four days"), ["2001-02-09", "You must return the gloves on Friday 9 February."]);
});

test("a parent's own plans do not become a promise by the player", () => {
  const date = "2001-02-05";
  const status = buildThreadsRequest(mara, unreadOf(mara), { date }).tool.schema.properties.new1.properties.status.enum[0];
  const read = speaker => readThreads({ new1: { status, source: date, who: "Dad", what: "You have promised your parents you will stay at school next year.",
    evidence: "Next year I am staying at school", day: "no day" } },
  { ...mara, threads: [], diary: [{ ...mara.diary[0], text: "“Next year I am staying at school,” " + speaker + "." }] }, { date }).fresh;
  assert.deepEqual(read("he says"), []);
  assert.equal(read("you promise").length, 1);
});

test("a fragment of a refusal or another speaker's plans cannot bind the player", () => {
  const date = "2001-02-05";
  const status = buildThreadsRequest(mara, unreadOf(mara), { date }).tool.schema.properties.new1.properties.status.enum[0];
  const read = (says, me = true) => {
    const lines = [{ says, me }];
    const p = { ...mara, threads: [], diary: [{ ...mara.diary[0], lines }] };
    return readThreads({ new1: { status, what: "You promised to paint the door tomorrow.",
      evidence: "paint the door tomorrow", day: "Tuesday 6 February (tomorrow)" } }, p, { date }).fresh;
  };
  assert.deepEqual(read("I won’t paint the door tomorrow."), []);
  assert.deepEqual(read("I will not paint the door tomorrow."), []);
  assert.deepEqual(read("I'll paint the door tomorrow.", false), []);
  assert.equal(read("I'll paint the door tomorrow.")[0].due, "2001-02-06");
});

test("a missed deadline cannot be renewed by a title, old reminder, second mention, or unrelated date", () => {
  const date = "2001-02-12";
  const expired = { ...mara.threads[1], due: "", pastDue: "2001-02-08", opened: "2001-02-09" };
  const renewal = "Bring the painted door by Friday.";
  const day = "Friday 16 February (in 4 days)";
  const person = body => ({ ...mara, threads: [expired], diary: [{ ...mara.diary[0], title: renewal, date, text: body }] });
  const read = (body, quote = renewal, when = day) => readThreads({
    open1: { did: "Ida waits.", now: moved, stands: "Ida is waiting.", day: when, renewal: quote },
    new1: { what: expired.what, who: expired.who, source: date, day },
  }, person(body), { date });
  const p = person("The painted door needs more work.");
  const request = buildThreadsRequest(p, unreadOf(p), { date });
  assert.match(request.userMessage, /Deadline passed on Thursday 8 February/);
  assert.ok(request.tool.schema.properties.open1.properties.renewal);
  assert.equal(read(p.diary[0].text).old.b.due, "");
  assert.deepEqual(read(p.diary[0].text).fresh, []);
  assert.equal(read(renewal, "").old.b.due, "");
  assert.equal(read(renewal, renewal, "Thursday 15 February (in 3 days)").old.b.due, "");
  const other = "The ferry sails by Friday.";
  assert.equal(read(other, other).old.b.due, "");
  assert.equal(read(renewal).old.b.due, "2001-02-16");
  assert.equal(read('Ida says, “Bring the painted door by Friday.”', 'Ida says, "Bring the painted door by Friday."').old.b.due, "2001-02-16");
  const summary = body => readThreads({ open1: { now: moved, stands: "Ida says to bring the painted door by Friday.", day } },
    person(body), { date }).old.b.due;
  assert.equal(summary("Ida stops. “Bring the painted door by Friday.”"), "2001-02-16");
  assert.equal(summary("Bring the painted door by Friday?"), "");
  assert.equal(summary("Do not bring the painted door by Friday."), "");
  const named = "Deliver the painted door on 16 February.";
  assert.equal(read(named, named).old.b.due, "2001-02-16");
});

test("editing the consequence of a missed deadline cannot put the player's task back on the calendar", () => {
  const before = withDayTold({ ...mara, threads: [mara.threads[1]] }, ["b"], "2001-02-08");
  const date = "2001-02-12";
  const day = "Friday 16 February (in 4 days)";
  const read = (text, renewal, stands = text) => {
    const diary = [{ ...mara.diary[0], round: 2, date, text }];
    const person = { ...before, diary };
    const found = readThreads({ open1: { now: moved, stands, day, renewal } }, person, { date });
    const saved = normalizePerson(JSON.parse(JSON.stringify(withThreadsRead(person, found, { round: 2, date }))));
    const [thread] = saved.threads;
    return [thread.pastDue, thread.due, dueThreads(saved, { from: date, to: "2001-02-17" }).length];
  };
  const missed = ["2001-02-08", "", 0];
  const instruction = "Bring the painted door by Friday.";
  const cancelled = "Do not bring the painted door by Friday.";
  assert.deepEqual(read(cancelled, instruction, "Ida takes over the work."), missed);
  assert.deepEqual(read(cancelled, cancelled), missed);
  assert.deepEqual(read("Bring the painted door by Friday?", instruction), missed);
  const consequence = "Ida will take the painted door to the fair by Friday.";
  assert.deepEqual(read(consequence, consequence), missed);
  assert.deepEqual(read(consequence, ""), missed, "the summary cannot bypass the check");
  const favour = "Ida will take the painted door to the fair for you by Friday.";
  assert.deepEqual(read(favour, favour), missed);
  const renewed = [undefined, "2001-02-16", 1];
  assert.deepEqual(read(instruction, instruction), renewed);
  assert.deepEqual(read('Ida says, “Bring the painted door by Friday.” Then she leaves.', instruction), renewed);
  assert.deepEqual(read("Ida asks you to finish the painted door by Friday.", "Ida asks you to finish the painted door by Friday."), renewed);
});

test("renewing a player's deadline in a talk depends on which person made the commitment", () => {
  const date = "2001-02-12";
  const day = "Friday 16 February (in 4 days)";
  const before = withDayTold({ ...mara, threads: [mara.threads[1]] }, ["b"], "2001-02-08");
  const read = (me, renewal) => {
    const talk = [{ me: true, date, text: "What about the door?" }, { me, date, text: renewal }];
    const person = { ...before, threadsRead: { round: 1, date }, people: [{ ...mara.people[1], talk }] };
    return readThreads({ open1: { now: moved, day, renewal } }, person, { date, language: "English" }).old.b.due;
  };
  const promise = "I'll bring the painted door by Friday.";
  assert.equal(read(false, promise), "");
  assert.equal(read(true, promise), "2001-02-16");
  assert.equal(read(false, "I'll give you until Friday to finish the painted door."), "2001-02-16");
});

test("a missed date is not a resolution, but a witnessed outcome is", () => {
  const date = "2001-02-12";
  const resolution = "Ida hangs the painted door herself.";
  const person = { ...mara, threads: [mara.threads[1]], diary: [{ ...mara.diary[0], date, text: resolution }] };
  const ended = quote => readThreads({ open1: { now: over, resolution: quote } }, person, { date }).old.b.over;
  assert.equal(ended(""), false);
  assert.equal(ended("The painted door was due on Thursday."), false);
  assert.equal(ended(resolution), true);
});

test("a rescheduled weekday belongs to the speaker's week in their language", () => {
  const date = "2001-02-12";
  const renewal = "Te doy hasta el viernes para pintar la puerta.";
  const p = { ...mara, threads: [{ ...mara.threads[1], what: "Pintar la puerta", due: "", pastDue: "2001-02-08" }],
    diary: [{ ...mara.diary[0], text: renewal, date }] };
  const read = (day, language) => readThreads({ open1: { now: moved, day, renewal } }, p, { date, language }).old.b.due;
  for (const language of ["es", "Spanish", "Español"]) {
    assert.equal(read("Friday 16 February (in 4 days)", language), "2001-02-16");
    assert.equal(read("Friday 23 February (in 11 days)", language), "");
  }
});

test("a weekday quoted on an earlier page belongs to that week", () => {
  const date = "2001-02-12";
  const page = { ...mara.diary[0], text: "Pim asks you to finish the roof by Friday." };
  const person = { ...mara, diary: [page] };
  const request = buildThreadsRequest(person, unreadOf(person), { date });
  assert.ok(request.tool.schema.properties.new1.properties.source.enum.includes(page.date));
  const read = readThreads({ new1: { what: page.text, who: "Pim Holt", source: page.date, day: "Friday 16 February (in 4 days)" } }, person, { date });
  assert.equal(read.fresh[0].due, "2001-02-09");
});

test("stepping in can finish tomorrow's task now, without turning advice or a question into new duties", () => {
  const date = "2001-02-05";
  const day = "Tuesday 6 February (tomorrow)";
  const lines = [
    { says: "You promise to retrieve the medal tomorrow morning." },
    { who: "Mara", me: true, says: "*I fetch a pole.* Can I catch the ferry tomorrow?" },
    { says: "You pull the medal out of the water." },
    { who: "Ida", says: "Walk carefully on the steps." },
    { who: "Ida", says: "The harbour light is still flashing." },
    { who: "Ida", private: true, says: "Take the secret route tomorrow." },
  ];
  const p = { ...mara, threads: [], diary: [{ ...mara.diary[0], lines, text: "Earlier account" }] };
  const request = buildThreadsRequest(p, unreadOf(p), { date });
  const [open, unsettled, settled, advice] = request.tool.schema.properties.new1.properties.status.enum;
  assert.match(request.userMessage, /retrieve the medal[\s\S]*after the player stepped in[\s\S]*I fetch a pole[\s\S]*pull the medal out/);
  assert.doesNotMatch(request.userMessage, /secret route|Earlier account/);
  const row = (i, status, what) => ({ what, status, day, who: "Ida", evidence: lines[i].says });
  const fetch = row(0, settled, "You must retrieve the medal tomorrow morning.");
  const found = readThreads({
    new1: fetch,
    new2: row(3, advice, "You must walk carefully on the steps."),
    new3: { ...row(1, open, "You must catch the ferry tomorrow."), evidence: "catch the ferry tomorrow" },
    new4: row(5, open, "You must take the secret route tomorrow."),
    new5: row(4, unsettled, "The harbour light is still flashing."),
  }, p, { date });
  assert.deepEqual(found.fresh.map(one => [one.what, one.due]), [["The harbour light is still flashing.", ""]]);
  assert.deepEqual(readThreads({ new1: { what: fetch.what, day } }, p, { date }).fresh, []);
  const stale = { ...fetch, status: open };
  for (const after of [undefined, "", "You failed to retrieve the medal.", lines[3].says]) {
    assert.deepEqual(readThreads({ new1: { ...stale, after } }, p, { date }).fresh, []);
  }
  assert.deepEqual(dueThreads(withThreadsRead(p, found, { date, round: 1 }), { from: date, to: "2001-02-06" }), []);
});

test("a failed attempt, an untouched debt and a separate new promise survive an intervention", () => {
  const date = "2001-02-05";
  const lines = [
    { says: "You must repair the window tomorrow. You owe the tailor ten coins by Friday." },
    { me: true, says: "*I try to fit the window pane.*" },
    { says: "The window frame splits before you can fix it." },
    { me: true, says: "I will take the window measurements to the glazier on Wednesday." },
  ];
  const p = { ...mara, threads: [], diary: [{ ...mara.diary[0], lines }] };
  const fields = buildThreadsRequest(p, unreadOf(p), { date }).tool.schema.properties.new1.properties;
  assert.ok(fields.after);
  const [status] = fields.status.enum;
  const read = readThreads({
    new1: { status, what: "You have to repair the window.", evidence: "You must repair the window tomorrow.", after: lines[2].says, day: "Tuesday 6 February (tomorrow)" },
    new2: { status, what: "You owe the tailor ten coins.", evidence: "You owe the tailor ten coins by Friday.", after: "", day: "Friday 9 February (in 4 days)" },
    new3: { status, what: "You must take measurements to the glazier.", evidence: lines[3].says, after: "", day: "Wednesday 7 February (in 2 days)" },
  }, p, { date });
  assert.deepEqual(read.fresh.map(one => one.due), ["2001-02-06", "2001-02-09", "2001-02-07"]);
});

test("a still-open task takes its day from the visible commitment even when a later conversation has another date", () => {
  const date = "2001-02-06";
  const day = "Wednesday 7 February (tomorrow)";
  const promise = "I will return the book tomorrow.";
  const other = "I will finish the sketches.";
  const talk = [
    { date: "2001-02-05", me: true, text: promise },
    { date, me: false, declined: true, text: "I will bring the frame tomorrow." },
    { date, me: true, text: other },
    { date, me: false, text: "Entregue la llave el viernes." },
  ];
  const p = { ...mara, threads: [], threadsRead: { date: "2001-02-05", round: 1 }, people: [{ ...mara.people[0], talk }] };
  const request = buildThreadsRequest(p, unreadOf(p), { date });
  assert.match(request.userMessage, /Pim Holt \(declined\)/);
  const status = request.tool.schema.properties.new1.properties.status.enum[0];
  const found = readThreads({
    new1: { status, what: "You owe Pim the book tomorrow.", evidence: promise, day },
    new2: { status, what: "Pim will bring the frame.", evidence: talk[1].text, day },
    new3: { status, what: "You will finish the sketches.", evidence: other, day },
    new4: { status, what: "Entregue la llave el viernes.", evidence: talk[3].text, day: "Friday 9 February (in 3 days)" },
  }, p, { date, language: "Spanish" });
  assert.deepEqual(found.fresh.map(one => one.due), ["2001-02-06", "", "2001-02-09"]);
});

test("a long turn cannot add expired offers, deliveries or past choices to tomorrow's tasks", () => {
  const source = "2001-02-05", date = "2001-02-19";
  const [status, unsettled] = buildThreadsRequest(mara, unreadOf(mara), { date }).tool.schema.properties.new1.properties.status.enum;
  const row = (evidence, what, day = "no day") => ({ status, source, evidence, what, day });
  const tuesday = "Tuesday 20 February (tomorrow)";
  const rows = [
    row("You can borrow it again, but bring it back by Tuesday.", "You must return the drill by Tuesday.", tuesday),
    row("I’ll bring you the blueprints tomorrow.", "Pim will bring you the blueprints tomorrow.", tuesday),
    row("You must choose one.", "You must choose your workshop today."),
    row("The papers are due tonight.", "You must deliver the papers."),
    { ...row("The wheels keep spinning.", "The wheels are spinning on their own."), status: unsettled },
  ];
  for (const new1 of rows) {
    const p = { ...mara, threads: [], diary: [{ ...mara.diary[0], date: source, text: new1.evidence }] };
    assert.deepEqual(readThreads({ new1 }, p, { date }).fresh, [], new1.what);
  }
  const evidence = "Please come, and tell nobody.";
  const person = { ...mara, threads: [], diary: [{ ...mara.diary[0], date: source, text: "The courier gives you a letter. " + evidence }] };
  const new1 = { ...row(evidence, "The courier brought you a secret invitation."), status: unsettled };
  assert.equal(readThreads({ new1 }, person, { date }).fresh[0].what, new1.what);
});

test("a debt discovered after its deadline keeps the original day, including after a reload", () => {
  const source = "2001-02-05", date = "2001-02-19";
  const [open, , , , debt] = buildThreadsRequest(mara, unreadOf(mara), { date }).tool.schema.properties.new1.properties.status.enum;
  const day = "Tuesday 20 February (tomorrow)";
  for (const status of [open, debt]) {
    const evidence = "You owe Pim fifty coins by Tuesday.";
    const p = { ...mara, diary: [{ ...mara.diary[0], date: source, text: evidence }] };
    const answer = { new1: { status, evidence, what: evidence, source, day } };
    const found = readThreads(answer, p, { date });
    const saved = normalizePerson(JSON.parse(JSON.stringify(withThreadsRead(p, found, { date, round: 1 }))));
    assert.equal(saved.threads.find(t => t.what === evidence).due, "2001-02-06");
    assert.equal(saved.threads.find(t => t.id === "b").due, "2001-02-08");
  }
  const offered = "You can borrow this again, but bring it back by Tuesday.";
  const p = { ...mara, diary: [{ ...mara.diary[0], date: source, text: offered }] };
  assert.deepEqual(readThreads({ new1: { status: debt, evidence: offered, what: "You owe Pim a drill.", source, day } }, p, { date }).fresh, []);
  const spanish = "Debes cincuenta monedas a Pim.";
  const given = { ...mara, diary: [{ ...mara.diary[0], date: source, text: spanish }] };
  const read = readThreads({ new1: { status: debt, evidence: spanish, what: spanish, source } }, given, { date, language: "es" });
  assert.equal(read.fresh[0].what, spanish);
});

test("an open scene owns its immediate orders and threats while lasting matters can carry forward", () => {
  const date = "2001-02-05";
  const [open, unsettled] = buildThreadsRequest(mara, unreadOf(mara), { date }).tool.schema.properties.new1.properties.status.enum;
  const read = (status, evidence, what) => {
    const person = { ...mara, threads: [], diary: [{ ...mara.diary[0], hangs: { went: "part" }, text: evidence }] };
    return readThreads({ new1: { status, evidence, what, day: "no day" } }, person, { date }).fresh;
  };
  assert.deepEqual(read(open, "“Stay here,” says the guard.", "You must stay by the gate until the ferry arrives."), []);
  assert.deepEqual(read(unsettled, "The dog is poised to attack.", "The dog remains loose at the docks."), []);
  assert.deepEqual(read(unsettled, "I’ll keep it safe.", "The foreman has stolen your tools."), []);
  assert.deepEqual(read(unsettled, "I’ll get it next time!", "The foreman intends to get your drill next time."), []);
  assert.equal(read(unsettled, "The dog is still missing.", "The dog has gone missing.")[0].due, "");
  assert.equal(read(open, "Wait here tomorrow.", "You promised to wait here tomorrow.")[0].due, "2001-02-06");
});

test("a common object in a chat cannot acquire a preset item's name in a thread", () => {
  const date = "2001-02-05";
  const life = { things: ["Harbourmaster's Lantern", "Ship", "bus stop"] };
  const evidence = "I will return the lantern after work.";
  const talk = [{ date, me: true, text: "You can borrow my lantern." }, { date, text: evidence }];
  const p = { ...mara, threadsRead: { date, round: 1 }, people: [{ ...mara.people[0], talk }] };
  const request = buildThreadsRequest(p, unreadOf(p), { date, life });
  assert.doesNotMatch(request.systemPrompt, /Harbourmaster/);
  const status = request.tool.schema.properties.new1.properties.status.enum[0];
  const what = "Pim Holt will return the Harbourmaster’s Lantern after work.";
  const row = { what, status, evidence, who: "Pim Holt", day: "no day" };
  const read = (person, new1 = row) => readThreads({ new1 }, person, { date, life }).fresh;
  assert.deepEqual(read(p), []);
  const ordinary = "Pim Holt will return your lantern after work.";
  assert.deepEqual(read(p, { ...row, what: ordinary, else: what }).map(x => [x.what, x.else]), [[ordinary, ""]]);
  assert.equal(read(p, { ...row, what: "Pim will meet you by the bus stop." }).length, 1);
  const earlier = { date, me: true, text: "This is the Harbourmaster's Lantern." };
  const withLine = line => ({ ...p, people: [{ ...p.people[0], talk: [line, ...talk] }] });
  assert.deepEqual(read(withLine({ ...earlier, private: true })), []);
  assert.equal(read(withLine(earlier))[0].what, what);
  assert.equal(read({ ...p, facts: [{ kind: "owner", of: "Harbourmaster's Lantern", by: p.name }] })[0].what, what);
  const update = readThreads({ open1: { now: moved, stands: what } }, p, { date, life });
  assert.equal(update.old.a.stands, "");
});

test("the due check sees the latest played outcome even after it was read, and only explicit failures have consequences", () => {
  const date = "2001-02-05";
  const person = { ...mara, threadsRead: { date, round: 1, played: true },
    diary: [{ ...mara.diary[0], lines: [
      { me: true, who: "Mara", says: "*I take the handle off.*" },
      { says: "The latch comes free." }, { private: true, says: "Hidden decision" },
    ] }],
    people: [{ name: "Ida", talk: [
      { date, me: true, text: "The latch is off." }, { date, text: "Leave it alone. [Internal] Hidden note" },
      { date: "2001-02-06", text: "Tomorrow's response" },
    ] }],
  };
  const due = [{ ...mara.threads[1], on: "2001-02-08", opened: date }];
  const request = buildDueRequest(person, due, { date });
  assert.match(request.userMessage, /take the handle off[\s\S]*latch comes free[\s\S]*Leave it alone/);
  assert.doesNotMatch(request.userMessage, /Hidden|Tomorrow's response|Nothing has been told/);
  const [, , missed, over] = request.tool.schema.properties.due1.properties.is.enum;
  const beats = answer => threadBeats(person, { due: readDue(answer, due) });
  for (const answer of [null, {}, { due1: { is: "unclear" } }, { due1: { is: over } }]) assert.deepEqual(beats(answer), []);
  assert.equal(beats({ due1: { is: missed } }).length, 1);
});

test("the due verdict that nothing remains removes the thread even after a save and weeks of quiet", () => {
  const date = "2001-02-08";
  const p = { ...mara, threads: [mara.threads[1], { ...mara.threads[0], due: "2001-02-12" }] };
  const due = dueThreads(p, { from: "2001-02-07", to: date });
  const over = buildDueRequest(p, due, { date }).tool.schema.properties.due1.properties.is.enum[3];
  const seen = readDue({ due1: { is: over } }, due);
  const next = normalizePerson(JSON.parse(JSON.stringify(withDayTold(p, seen.map(one => one.id), date, seen))));
  assert.deepEqual(next.threads, [p.threads[1]]);
  assert.doesNotMatch(threadLines(next).join(" "), /painted door/);
  assert.equal(quietThread(next, { date: "2001-04-01" }), null);
  assert.deepEqual(withDayTold(p, [], date, readDue({}, due)).threads, p.threads);
});

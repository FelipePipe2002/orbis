/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, pageTold } from "../../runtime/person.js";
import { dueThreads, unreadOf, withDayTold, withThreadsRead } from "../../runtime/threads.js";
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

test("an unchanged deadline stays put even when the same thread comes back among the new ones", () => {
  const day = "Thursday 15 February (in 6 days)";
  const read = readThreads({ open2: { did: "Nothing", now: untouched, day }, new1: { what: mara.threads[1].what, who: "Ida Lund", day } }, mara, { date: "2001-02-09" });
  assert.deepEqual(read.fresh, []);
  assert.equal(read.old.b.due, "");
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

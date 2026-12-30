/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "./person.js";
import { THREADS_MOST, dueThreads, hasUnread, quietThread, threadLines, threadsWith, unreadOf, withDayTold, withThreadsRead } from "./threads.js";

const page = (round, date, more = {}) => ({ id: `life-${round}-${date}`, round, date, kind: "days", title: "A Page", text: "You walk to the shed.", ...more });
const mara = (more = {}) => normalizePerson({ name: "Mara Lund", ready: true, people: [{ name: "Pim", is: "a neighbour", feels: 50, talk: [] }], diary: [page(1, "2001-02-01"), page(2, "2001-02-05")], ...more });

test("an older save's lines become threads, and are kept through a save", () => {
  const person = mara({ loose: ["Pim's ladder is still in the shed"] });
  assert.deepEqual(person.threads.map((one) => [one.id, one.what, one.due]), [["t0-1", "Pim's ladder is still in the shed", ""]]);
  assert.equal("loose" in person, false);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(person))).threads, person.threads);
});

test("what was lived since is read once: the pages, then what was said and played after them", () => {
  const person = mara();
  assert.deepEqual(unreadOf(person).pages.map((one) => one.round), [2], "without a mark, the last days");
  const read = withThreadsRead(person, { old: {}, fresh: [] }, { round: 2, date: "2001-02-05" });
  assert.equal(hasUnread(read), false);
  const talked = { ...read, people: [{ ...read.people[0], talk: [{ me: true, text: "You get it back on Friday.", date: "2001-02-05" }, { me: false, text: "I hope so.", date: "2001-02-05" }] }], diary: read.diary.map((one) => (one.round === 2 ? { ...one, lines: [{ who: "Mara Lund", says: "I paint it.", me: true }] } : one)) };
  const since = unreadOf(talked);
  assert.deepEqual([since.pages.length, since.played.length, since.talks.map((one) => one.who)], [0, 1, ["Pim"]]);
  const before = withThreadsRead(talked, { old: {}, fresh: [] }, { round: 2, date: "2001-02-05", played: true });
  assert.equal(hasUnread(before), false);
  assert.deepEqual(unreadOf({ ...before, diary: [...before.diary, page(3, "2001-02-08")] }).pages.map((one) => one.round), [3]);
});

test("what is over goes, what has moved says how it stands, and a day that has gone by is no day any more", () => {
  const thread = (id, more) => ({ id, what: `Something open between you and ${id}`, opened: "2001-01-01", touched: "2001-01-01", ...more });
  const person = mara({ threads: [thread("Pim"), thread("Ida", { due: "2001-02-04" }), thread("Tom", { due: "2001-02-20" })] });
  const next = withThreadsRead(person, { old: { Pim: { over: true }, Ida: { moved: true, stands: "She waits.", due: "" }, Tom: {} }, fresh: [{ what: "You owe Ida a new door", who: "Ida", due: "2001-02-09", else: "She asks Pim." }] }, { round: 2, date: "2001-02-05" });
  assert.deepEqual(next.threads.map((one) => [one.what.split(" ").at(-1), one.due, one.stands, one.touched]), [["Ida", "", "She waits.", "2001-02-05"], ["Tom", "2001-02-20", "", "2001-01-01"], ["door", "2001-02-09", "", "2001-02-05"]]);
  assert.equal(withThreadsRead(person, null, { round: 2, date: "2001-02-05" }), person, "where nothing was read, they wait");
  const young = { ...next, threads: next.threads.map((one) => ({ ...one, opened: "2001-02-01" })) };
  assert.equal(quietThread(young, { date: "2001-02-25" }).id, "Ida");
  assert.equal(quietThread(young, { date: "2001-02-10" }), null);
  assert.equal(quietThread(next, { date: "2001-02-10" }).id, "Ida", "moved on and on for weeks, it is brought to an end as well");
  const told = withDayTold(next, ["Tom", "Ida"], "2001-02-10");
  assert.deepEqual([told.threads.map((one) => one.due), quietThread(told, { date: "2001-02-10" })], [["", "", "2001-02-09"], null]);
  assert.deepEqual(threadsWith(next, ["Tom Boot"]).map((one) => one.id), ["Tom"]);
  assert.deepEqual(dueThreads(next, { from: "2001-02-05", to: "2001-02-10" }).map((one) => one.on), ["2001-02-09"]);
  assert.deepEqual(dueThreads(next, { from: "2001-02-12", to: "2001-02-15" }).map((one) => one.on), ["2001-02-13"], "one that was passed by comes on the next day");
  assert.deepEqual(threadLines(next).slice(0, 2), ["Something open between you and Ida. So far: She waits.", "Something open between you and Tom, by 2001-02-20."]);
});

test("where there are too many, the one without a day that was left alone longest goes", () => {
  const threads = Array.from({ length: THREADS_MOST }, (_, index) => ({ id: `t${index}`, what: `The number ${index} is still open`, touched: `2001-01-0${index + 1}`, ...(index === 0 ? { due: "2001-03-01" } : {}) }));
  const next = withThreadsRead(mara({ threads }), { old: {}, fresh: [{ what: "Something new has opened today" }] }, { round: 2, date: "2001-02-05" });
  assert.equal(next.threads.length, THREADS_MOST);
  assert.deepEqual([next.threads.some((one) => one.id === "t0"), next.threads.some((one) => one.id === "t1"), next.threads.at(-1).what], [true, false, "Something new has opened today"]);
});

test("one whose day nobody told of keeps it, and comes with the next days", () => {
  const person = mara({ threads: [{ id: "a", what: "The match on Saturday at six", due: "2001-02-04", touched: "2001-02-01" }] });
  const next = withThreadsRead(person, { old: { a: { moved: false } }, fresh: [] }, { round: 2, date: "2001-02-05" });
  assert.deepEqual(dueThreads(next, { from: "2001-02-05", to: "2001-02-08" }).map((one) => [one.id, one.on]), [["a", "2001-02-06"]]);
});

test("a story alias follows the actual outcome, and someone out of reach can come back", () => {
  const life = { cast: { pilot: { name: "Pim Holt", aliases: ["Captain Holt"], dies: "2001-02-08", diesIn: "storm" },
    other: { name: "Ida", gone: [{ from: "2001-02-01", to: "2001-02-28" }] } } };
  const request = { id: "x", who: "Captain Holt", what: "Find the pilot's compass.", touched: "2001-01-01" };
  const person = mara({ threads: [request, { ...request, id: "y", due: "2001-02-09" },
    { ...request, id: "z", what: "Ida is waiting for a message.", who: "Ida" }] });
  const from = "2001-02-05", to = "2001-02-11";
  const storyNow = { points: { storm: { standing: "off" } } };
  assert.equal(quietThread(person, { life, date: from }).id, "x");
  assert.equal(quietThread(person, { life, date: from, on: () => to }), null);
  assert.deepEqual(threadLines(person, { life, date: to }), []);
  assert.deepEqual(dueThreads(person, { life, from, to }), []);
  assert.equal(dueThreads(person, { life, storyNow, from, to })[0].id, "y");
  assert.equal(quietThread(person, { life, storyNow, date: to }).id, "x");
  assert.equal(quietThread(person, { life, date: "2001-03-01" }).id, "z");
});

test("a unique first name can still refer to a distant friend in an older save", () => {
  const request = { id: "x", who: "Pim", what: "Visit the workshop with Pim.", touched: "2001-01-01" };
  const friend = { name: "Pim Holt", away: true };
  const person = { threads: [request], people: [], archive: [friend] };
  const date = "2001-02-01";
  assert.equal(quietThread(person, { date }), null);
  assert.equal(quietThread({ ...person, people: [{ name: "Pim Lee" }] }, { date }), request);
});

test("a passed deadline never renews itself and later progress can set a real new date", () => {
  const person = mara({ threads: [{ id: "a", what: "Finish the garden work by Saturday", who: "Pim", due: "2001-02-03" }] });
  const now = { round: 3, date: "2001-02-06" };
  const untouched = withThreadsRead(person, { old: { a: { moved: false, due: "2001-02-10" } } }, now);
  assert.equal(untouched.threads[0].due, "2001-02-03");
  assert.match(threadLines(untouched, now)[0], /deadline of 2001-02-03 has passed/);
  const after = normalizePerson(withDayTold(untouched, ["a"], now.date));
  assert.match(threadLines(after, now)[0], /deadline of 2001-02-03 has passed/);
  assert.deepEqual(dueThreads(after, { from: now.date, to: "2001-03-01" }), []);
  const revised = withThreadsRead(after, { old: { a: { moved: true, due: "2001-02-12" } } }, now);
  assert.match(threadLines(revised, now)[0], /by 2001-02-12/);
  assert.equal(revised.threads[0].pastDue, undefined);
});

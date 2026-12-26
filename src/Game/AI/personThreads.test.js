/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { unreadOf } from "../../runtime/threads.js";
import { buildDueRequest, buildThreadsRequest, readDue, readThreads, threadBeats } from "./personThreads.js";

const mara = normalizePerson({
  name: "Mara Lund", ready: true, people: [{ name: "Pim Holt", is: "a neighbour", feels: 50 }, { name: "Ida Lund", is: "her sister", feels: 70 }],
  threads: [{ id: "a", what: "Pim's ladder is still in your shed", who: "Pim Holt" }, { id: "b", what: "You promised Ida Lund a painted door", who: "Ida Lund", due: "2001-02-08", else: "She paints it herself, in brown." }],
  diary: [{ id: "x", round: 1, date: "2001-02-05", kind: "days", title: "The Ladder", text: "You carry the ladder back over the fence. “At last,” says Pim." }],
});
const [untouched, moved, over] = buildThreadsRequest(mara, unreadOf(mara), { date: "2001-02-05" }).tool.schema.properties.open1.properties.now.enum;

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

test("a weekday quoted on an earlier page belongs to that week", () => {
  const date = "2001-02-12";
  const page = { ...mara.diary[0], text: "Pim asks you to finish the roof by Friday." };
  const person = { ...mara, diary: [page] };
  const request = buildThreadsRequest(person, unreadOf(person), { date });
  assert.ok(request.tool.schema.properties.new1.properties.source.enum.includes(page.date));
  const read = readThreads({ new1: { what: page.text, who: "Pim Holt", source: page.date, day: "Friday 16 February (in 4 days)" } }, person, { date });
  assert.equal(read.fresh[0].due, "2001-02-09");
});

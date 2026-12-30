/*! Orbis — concerns and short-lived tasks, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { currentConcern, lastingConcern, passingTask } from "./lifeConcerns.js";
import { withChanges } from "./lifeChanges.js";
import { keepBack, withTakenBack } from "./lifeBack.js";
import { normalizePerson, withDaysLived, withSceneBeat } from "./person.js";
import { dueThreads, quietThread, threadLines, threadsWith, withDayTold, withThreadsRead } from "./threads.js";

const start = "2031-01-01", end = "2031-05-12";
const trouble = "Worried about Jae Park's safety after he left the station.";
const page = (text, extra) => ({ id: "hall", date: end, title: "The station", text, ...extra });
const atRisk = { name: "Ida", trouble, people: [{ name: "Jae Park" }], troubleSource: { date: start, page: "gate", line: 1 },
  diary: [page("Jae leaves.", { id: "gate", date: start })] };
const review = (person, ...items) => currentConcern(person, { ...person, diary: [...person.diary, ...items] }, end, items);

test("a short immediate concern can settle in an ordinary scene anywhere after its source", () => {
  for (const text of ["You play chess with Jae.", "Jae Park sits beside you.", "Jae comes back.", "Jae hands the package to you.",
    "You and Jae study in the common room.", "Jae returns safely to the station.", "Jae and you train together."]) {
    assert.equal(review(atRisk, page(text)).trouble, "", text);
  }
  const skip = Array.from({ length: 35 }, (_, n) => page("A busy morning.", { id: "p" + n }));
  const reunion = page("Jae takes your hand.", { date: "2031-02-01" });
  const resumed = { ...atRisk, archive: atRisk.people, people: [], diary: [...atRisk.diary, reunion, ...skip] };
  const next = review(resumed);
  assert.equal(next.trouble, "");
  assert.equal(next.troubleSource, undefined);
  const replaced = withChanges(resumed, { ...next, trouble: "Find somewhere to live." }, end, "");
  assert.equal(replaced.trouble, "Find somewhere to live.");
  assert.deepEqual(replaced.troubleSource, { date: end, page: "", line: 0 });
  const point = { page: "hall" };
  assert.deepEqual(withTakenBack(keepBack({ person: atRisk }, { person: next }, point), point).person, atRisk);
});

test("a threat needs real evidence, a single person and no newer danger", () => {
  for (const text of ["A train whistles.", "You meet Jae tomorrow.", "Jae is not safe.", "Jae returns home injured.",
    "Is Jae safe?", "Jae is back?", "“Jae comes back,” Mara says.", "A letter says Jae is safe.", "You hope Jae comes back.",
    "You and Jae fought last year.", "You remember Jae sitting beside you.", "You meet Mara. Jae is still missing."]) {
    assert.equal(review(atRisk, page(text)).trouble, trouble, text);
  }
  const contact = "Jae sits beside you.";
  for (const extra of [{ hidden: true }, { kind: "letter" }, { of: "n1" }, { lines: [{ me: true, says: contact }] },
    { lines: [{ who: "Mara", says: contact }] }, { lines: [{ private: true, says: contact }] }, { date: "2032-01-01" }]) {
    assert.equal(review(atRisk, page(contact, extra)).trouble, trouble);
  }
  assert.equal(review(atRisk, page(contact), page("Jae disappears.", { id: "door" })).trouble, trouble);
  const ambiguous = { ...atRisk, archive: [{ name: "Jae Kim" }] };
  assert.equal(review(ambiguous, page(contact)).trouble, trouble);
  assert.equal(review(ambiguous, page("Jae Park sits beside you.")).trouble, "");
  for (const lasting of ["Her grief over Jae Park's safety.", "A lasting fear for Jae Park's safety.", "Fear for Jae Park's safety should it happen again."]) {
    assert.equal(lastingConcern(lasting), true);
    assert.equal(review({ ...atRisk, trouble: lasting }, page(contact)).trouble, lasting);
  }
  const compound = "Jae Park is missing and the station is on fire.";
  assert.equal(review({ ...atRisk, trouble: compound }, page(contact)).trouble, compound);
});

test("legacy concerns use a witnessed disappearance as the lower boundary", () => {
  const legacy = { ...atRisk, troubleSource: undefined };
  const earlier = page("Jae joins you.", { id: "bar" });
  const lost = page("Jae Park disappears into the forest.", { id: "wood" });
  assert.equal(review(legacy, earlier).trouble, trouble);
  assert.equal(review(legacy, earlier, lost).trouble, trouble);
  assert.equal(review(legacy, earlier, lost, page("Jae hugs you.")).trouble, "");
});

test("new work, an imagined meeting and a review overtaken by events leave the search open", () => {
  const person = normalizePerson({ ...atRisk, ready: true });
  const quote = "Jae Park comes back.";
  const resolvedConcern = { concern: trouble, date: end, quote };
  const advance = (who, stories, after) => withDaysLived(who, { after, resolvedConcern,
    between: stories.map((story, nth) => ({ date: end, title: "The platform " + nth, story, nth })) },
  { from: start, to: end, round: 2 });
  assert.equal(advance(person, [quote, "Jae Park disappears again."]).trouble, trouble);
  const job = { work: "new", workNow: "A porter" };
  assert.equal(advance(person, ["A manager offers you a job."], job).trouble, trouble);
  assert.equal(advance({ ...person, trouble: "You are out of work." }, [], job).trouble, "");
  assert.equal(advance(person, ["You sit with Jae in a painting."]).trouble, trouble);
  assert.equal(advance(person, [quote]).trouble, "");
});

test("a scene review cannot end a search on hearsay or resolve grief with an incidental meeting", () => {
  const person = normalizePerson({ ...atRisk, ready: true, diary: [page("The train is late.", { kind: "opening" })] });
  const step = (who, says) => withSceneBeat(who, { entryId: "hall", said: "Is anyone there?",
    beat: { lines: [{ says }], concern: "resolved" } }, { date: end });
  assert.equal(step(person, "The radio says Jae might come home.").trouble, trouble);
  assert.equal(step(person, "Jae sits beside you.").trouble, "");
  const grief = "Grief after losing a close friend.";
  assert.equal(step({ ...person, trouble: grief }, "Jae sits beside you.").trouble, grief);
});

test("a stepped reply records the line that raised a worry, which survives reload and skips", () => {
  const initial = normalizePerson({ ...atRisk, ready: true, trouble: "", troubleSource: undefined,
    diary: [page("Jae takes your hand.", { id: "gate", date: start, kind: "opening" })] });
  const reply = (person, says, concern) => withSceneBeat(person, {
    entryId: "gate", said: "Where are we?", beat: { lines: [{ says }], concern },
  }, { date: start });
  const before = normalizePerson(JSON.parse(JSON.stringify(reply(initial, "The smoke closes in.", trouble))));
  assert.deepEqual(before.troubleSource, { date: start, page: "gate", line: 3 });
  assert.equal(reply(before, "The hall is empty.", "unchanged").trouble, trouble);
  assert.equal(reply(before, "Jae takes your hand.", "unchanged").trouble, "");
  const advance = story => withDaysLived(before, { between: [{ date: end, title: "The return", story }] }, { from: start, to: end, round: 2 });
  assert.equal(advance("The station is silent.").trouble, trouble);
  assert.equal(advance("Jae Park comes back.").trouble, "");
});

test("a five-minute threat cannot survive into a later round, even with a failed review", () => {
  const what = "The sentry has been watching the group for five minutes, posing an immediate threat.";
  const task = { id: "s", what, who: "Frank", opened: start, touched: start };
  const person = { threads: [task], diary: [page("The boat arrives.")] };
  assert.equal(passingTask(what), true);
  assert.equal(passingTask("Keep an eye on the door for another ten minutes."), true);
  for (const lasting of ["Guard the door for five minutes every day.", "She went missing for five minutes.",
    "You promised to stand guard for five minutes tomorrow.", "Watch the loan office for five minutes.", "Meet Frank next week."]) {
    assert.equal(passingTask(lasting), false, lasting);
  }
  assert.equal(threadLines(person, { date: start }).length, 1);
  assert.deepEqual(threadLines(person, { date: end }), []);
  assert.deepEqual(threadsWith(person, ["Frank"]), []);
  assert.deepEqual(dueThreads({ threads: [{ ...task, due: start }] }, { from: start, to: end }), []);
  assert.equal(quietThread(person, { date: end }), null);
  assert.deepEqual(withDayTold(person, [], end).threads, []);
  assert.deepEqual(withThreadsRead(person, null, { round: 3, date: end }).threads, []);
  const kept = withThreadsRead(person, { fresh: [task, { what: "Meet Frank next week." }] }, { round: 3, date: end });
  assert.deepEqual(kept.threads.map(t => t.what), ["Meet Frank next week."]);
});

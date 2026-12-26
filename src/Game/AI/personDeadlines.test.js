/*! Open Historia — tests of which obligations still have a day © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { deadlineOf, talkFacts, talkTiming } from "./personDeadlines.js";
import { buildSaidRequest, buildTalkRequest } from "./personTalk.js";

const person = normalizePerson({
  name: "Mai", ready: true,
  people: [{ name: "Pia", is: "a friend", feels: 70, wants: "to put on a play" }],
  threads: [
    { who: "Pia", what: "You owe Pia a programme.", due: "2018-05-07", else: "Pia prints one." },
    { who: "Pia", what: "Pia is waiting for a lamp.", pastDue: "2018-05-01" },
    { who: "Pia", what: "Pia still needs actors.", due: "2018-05-18" },
    { who: "Lou", what: "Lou is moving home.", due: "2018-05-21" },
  ],
  facts: [
    { kind: "promise", of: "send the programme by Monday", is: "for the play", by: "Mai", to: "Pia", saidOn: "2018-05-03", since: "2018-05-14" },
    { kind: "promise", of: "meet every Monday", is: "with the Society", by: "Mai", to: "Pia", saidOn: "2018-05-03", since: "2018-05-14" },
    { kind: "promise", of: "pay the bill by Monday", is: "for the stage", by: "Pia", to: "Mai", since: "2018-05-04" },
  ],
});
const [friend] = person.people;
const date = "2018-05-14";

test("an ordinary earlier exchange keeps both speakers, a dated refusal stays in the past", () => {
  const yesterday = "2018-05-13";
  const ask = (declined) => buildSaidRequest({ ...person, people: [{ ...friend, talk: [
    { me: true, text: "Meet for lunch?", date: yesterday },
    { me: false, text: declined ? "I can't." : "At noon.", date: yesterday, declined },
    { me: true, text: "Any news?", date }, { me: false, text: "Just in.", date },
  ] }] }, friend.name, "What is it?", { date }).turns;
  assert.deepEqual(ask(false).map((line) => line.me), [true, false, true, false, true]);
  assert.match(ask(false)[0].text, /Sunday 13 May/);
  assert.match(ask(false)[2].text, /Today, Monday 14 May/);
  assert.deepEqual(ask(true).map((line) => line.me), [true, true, false, true]);
  assert.match(ask(true)[0].text, /Pia: I can't/);
});

test("yesterday's refusals are history, even without a source date on old notes", () => {
  const earlier = "2018-05-03";
  const one = { ...friend, memory: [{ date: earlier, text: "They talked: Pia needed a programme." }],
    talk: [{ me: true, text: "A walk?", date: earlier }, { me: false, text: "I need a programme by Monday.", date: earlier }] };
  const ask = (other) => buildSaidRequest({ ...person, people: [other] }, one.name, "What about now?", { date }).turns;
  const turns = ask(one);
  assert.ok(turns.every((line) => line.me));
  assert.match(turns[0].text, /Monday 7 May.*passed/);
  assert.doesNotMatch(turns[0].text, /I need a programme/);
  assert.match(turns[1].text, /Today, Monday 14 May/);
  assert.match(ask({ ...one, memory: [] })[0].text, /Pia: I need a programme/);
  assert.equal(ask({ ...one, talk: [...one.talk, { me: false, text: "Today I can.", date }] })[1].me, false);
});

test("a one-time deadline is anchored to the promise, even when collected much later", () => {
  const notes = talkFacts(person, friend, date);
  assert.match(notes[0], /Past deadline \(2018-05-07\).*send the programme by Monday 7 May/);
  assert.doesNotMatch(talkFacts(person, friend, "2018-05-07")[0], /Past deadline/);
  assert.match(notes[1], /meet every Monday/);
  assert.match(notes[2], /Recorded 2018-05-04/);
  assert.equal(person.facts[0].of, "send the programme by Monday");
  assert.equal(deadlineOf("by Monday 28 May", "2018-05-03"), "");
  assert.equal(deadlineOf("until Monday", "2018-05-07"), "");
  assert.equal(deadlineOf("by Monday", "2017-12-30"), "2018-01-01");
});

test("talk separates overdue and current work, respects the speaker and keeps consequences hidden", () => {
  const timing = talkTiming(person, friend, date);
  assert.match(timing, /Deadline already passed on Monday 7 May/);
  assert.match(timing, /Deadline already passed on Tuesday 1 May/);
  assert.match(timing, /One deadline on Friday 18 May/);
  assert.match(timing, /suggest an exception/);
  assert.doesNotMatch(timing, /Lou|Pia prints/);
  assert.doesNotMatch(talkTiming(person, { ...friend, feels: 30 }, date), /suggest an exception/);
  assert.equal(talkTiming(person, { ...friend, animal: true }, date), "");
});

test("the speaker and the reader of the agreement both see the elapsed date", () => {
  for (const ask of [buildSaidRequest, buildTalkRequest]) {
    const { systemPrompt } = ask(person, friend.name, "How about another day?", { date });
    assert.match(systemPrompt, /Past deadline \(2018-05-07\)/);
    assert.match(systemPrompt, /A wish alone reserves no time/);
    assert.match(systemPrompt, /to put on a play/);
    assert.doesNotMatch(systemPrompt, /Lou is moving/);
  }
});

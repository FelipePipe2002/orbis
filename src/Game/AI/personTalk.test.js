/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildLinesRequest, buildTalkRequest, readLines, readTalk, talkedSum } from "./personTalk.js";
import { agreedDue, agreedPlan, normalizePerson, withDaysLived, withTalk } from "../../runtime/person.js";

const date = "2026-07-19";
const carlos = (more = {}) => normalizePerson({
  name: "Carlos Gomez", about: "Secretly in debt to a loan shark.", ready: true, work: "Electrician", lives: "A flat with Ana", money: { unit: "pesos", inHand: 900000, pay: 1450000 },
  people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home", feels: 85 }, { name: "Lucho Benitez", is: "his oldest friend", wants: "him as a partner", feels: 70, memory: [{ date: "2026-07-01", text: "They fished together." }] }],
  asks: [{ who: "Lucho Benitez", text: "Are you in?", date }],
  diary: [{ id: "a", date: "2026-07-17", kind: "plan", title: "Tools", text: "He bought tools in secret.", who: "Ana Ruiz" }], ...more,
});
const answer = (more) => ({ thinks: "Good.", answer: "says yes", settled: "they will meet or do something on a day both named", says: "Lucho Benitez: \"Saturday it is.\"", feels: "closer", remembers: "Carlos wants to see the place.", agreed: "They look at the workshop together.", day: "Saturday 25 July", ...more });

test("the other is told what they can know, and nothing of what they cannot", () => {
  const { systemPrompt, userMessage, tool } = buildTalkRequest(carlos(), "Lucho Benitez", "Are you free on Saturday?", { country: "Argentina", date });
  assert.match(systemPrompt, /They fished together/);
  assert.doesNotMatch(systemPrompt, /loan shark|bought tools in secret|900000|900,000/);
  assert.match(userMessage, /Carlos Gomez: Are you free on Saturday\?/);
  assert.ok(tool.schema.properties.day.enum.includes("Saturday 25 July") && tool.schema.properties.day.enum[1].startsWith("today"));
  assert.equal("money" in tool.schema.properties, false);
});

test("what both agreed on is kept with its day, and comes to pass on it", () => {
  const reply = readTalk(answer(), carlos(), "Lucho Benitez", "Saturday?", { date });
  assert.deepEqual([reply.says, reply.agreed.day], ["Saturday it is.", "2026-07-25"]);
  const after = withTalk(carlos(), { who: "Lucho Benitez", said: "Saturday?", reply, id: "x" }, { date });
  assert.deepEqual([after.asks.length, after.agreed.length, after.people[1].feels, after.people[1].talk.length], [0, 1, 73, 2]);
  assert.equal(agreedDue(after, "2026-07-24").length, 0);
  assert.match(agreedPlan(agreedDue(after, "2026-07-25")[0], "25 July").text, /on 25 July, as agreed with Lucho Benitez: They look/);
  assert.equal(withDaysLived(after, {}, { from: date, to: "2026-07-26" }).agreed.length, 0);
  assert.equal(readTalk(answer({ answer: "says no" }), carlos(), "Lucho Benitez", "Saturday?", { date }).agreed, undefined, "nothing is agreed where one says no");
  assert.equal(readTalk(answer({ settled: "nothing is settled yet" }), carlos(), "Lucho Benitez", "Saturday?", { date }).agreed, undefined);
  const deed = { settled: "one of them will do or bring something", agreed: "Carlos must tell the truth first." };
  assert.equal(readTalk(answer({ ...deed, answer: "says yes on a condition" }), carlos(), "Lucho Benitez", "x", { date }).agreed, undefined, "a condition is not agreed on yet");
  assert.ok(readTalk(answer({ ...deed, answer: "says yes" }), carlos(), "Lucho Benitez", "x", { date }).agreed);
});

test("a sum changes hands only where it was named, and not beyond what they have", () => {
  const said = "Can you lend me 300,000 pesos?";
  assert.equal(talkedSum(carlos(), carlos().people[1], said), 300000);
  const money = (words, more) => { const reply = readTalk(answer({ money: words, ...more }), carlos(), "Lucho Benitez", said, { date }); return withTalk(carlos(), { who: "Lucho Benitez", said, reply, sum: reply.sum }, { date }).money.inHand; };
  assert.equal(money("Lucho Benitez hands it to Carlos Gomez now"), 1200000);
  assert.equal(money("Carlos Gomez hands it to Lucho Benitez now"), 600000);
  assert.equal(money("nothing changes hands now"), 900000);
  assert.equal(money("Lucho Benitez hands it to Carlos Gomez now", { answer: "says no" }), 900000);
  const reply = { says: "Thanks.", feels: "closer", money: "gives" };
  assert.equal(withTalk(carlos(), { who: "Ana Ruiz", said: "x", reply, sum: 5000000 }, { date }).money.inHand, 900000);
});

test("one afternoon of kind words wins nobody over, and leaves one memory", () => {
  let person = carlos();
  for (let turn = 0; turn < 8; turn += 1) person = withTalk(person, { who: "Lucho Benitez", said: "You are great.", reply: { says: "Stop it.", feels: "closer", remembers: `Praise ${turn}.` } }, { date });
  assert.equal(person.people[1].feels, 76);
  assert.deepEqual(person.people[1].memory.map((entry) => entry.text), ["They fished together.", "They talked: Praise 7."]);
  person = withTalk(person, { who: "Lucho Benitez", said: "x", reply: { says: "Hm.", feels: "closer", remembers: "More." } }, { date: "2026-07-20" });
  assert.deepEqual([person.people[1].feels, person.people[1].memory.length], [79, 3]);
});

test("the ideas are three ways to go, each once", () => {
  assert.deepEqual(Object.keys(buildLinesRequest(carlos(), "Ana Ruiz", { date }).tool.schema.properties), ["warm", "curious", "firm"]);
  assert.deepEqual(readLines({ warm: "Carlos Gomez: How are you?", curious: "Why?", firm: "Why?" }, carlos()), ["How are you?", "Why?"]);
});

test("who was shown what they asked for wants something else", () => {
  const reply = readTalk(answer({ wants: "Him to start on Monday" }), carlos(), "Lucho Benitez", "*shows him the plans*", { date });
  assert.equal(withTalk(carlos(), { who: "Lucho Benitez", said: "x", reply }, { date }).people[1].wants, "Him to start on Monday");
  assert.match(buildTalkRequest(carlos(), "Lucho Benitez", "*shows him the plans*", { date }).userMessage, /has really happened before their eyes: shows him the plans/);
});

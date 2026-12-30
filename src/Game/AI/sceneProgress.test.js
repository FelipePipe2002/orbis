/*! Orbis — exchanges and witnessed endings, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePerson } from "../../runtime/person.js";
import { readPlay } from "./personScene.js";
import { readNext } from "./personNext.js";
import { stalledExchange, opposesResult } from "./sceneProgress.js";
import { contradictsEnding } from "./personStory.js";

const person = normalizePerson({
  name: "Alex Kane", ready: true,
  people: [{ name: "Terry Lynch", is: "runner" }, { name: "Morgan Choi", is: "coach" }],
});
const entry = { date: "2035-08-01", title: "A relay", id: "relay", kind: "story",
  lines: [{ me: true, says: "Give me the baton." },
    { who: "Terry Lynch", says: "*raises the baton high* You will have to catch me first." },
    { who: "Morgan Choi", says: "He is trying to provoke you. Just leave it alone." },
    { who: "", says: "The runner holds the baton higher." }] };
const said = "*I hold a basket underneath instead.* I'll catch it here.";
const exchange = "Terry Lynch: *raises the baton higher* Try to catch me now.\nMorgan Choi: Don't take the bait.";

test("a new tactic cannot draw the same warning and the same taunt around a minor movement", () => {
  assert.equal(readPlay(exchange, person, entry, { said }), null);
  assert.ok(readPlay(exchange.replace("raises the baton higher", "throws the baton into your basket"), person, entry, { said }));
  const renewal = [{ who: "Terry Lynch", says: "You will have to catch me first." }];
  assert.ok(stalledExchange(entry, renewal));
  assert.ok(!stalledExchange(entry, [{ ...renewal[0], who: "Morgan Choi" }]));
});

test("a firm refusal or a different price can be a real answer in a negotiation", () => {
  const offer = (says) => ({ who: "Morgan Choi", says });
  for (const [before, after] of [
    ["No.", "No."], ["I will not sell it.", "I will not sell it."],
    ["I want 25 credits for the machine.", "I want 22 credits for the machine."],
  ]) {
    const sale = { ...entry, lines: [entry.lines[0], offer(before)] };
    assert.ok(readPlay("Morgan Choi: " + after, person, sale, { said: "How about a different price?" }), after);
  }
});

test("after an observed recovery, distinguish the object, a mistaken witness and a second loss", () => {
  const finished = JSON.parse(JSON.stringify({ ...entry,
    turned: "A runner grabs the baton. Morgan dives after it and catches it in midair." }));
  const answer = { title: "At the fence", opens: "The crowd cheers at the finish line.",
    talk: [{ who: "Terry Lynch", says: "I think the baton is lost." }, { who: "Morgan Choi", says: "Here it is!" }],
    closes: "The baton is gone, but Morgan has retrieved it." };
  assert.equal(readNext(answer, person, finished), null);
  assert.ok(readNext({ ...answer, closes: "Morgan hands you the baton." }, person, finished));
  for (const says of ["The baton is still missing.", "The baton is lost."]) assert.ok(opposesResult(finished, [{ says }]));
  for (const says of ["The runner's cap is lost.", "“The baton is lost,” a runner says.", "The baton is gone from its old place.", "After a collision the baton is lost again."]) {
    assert.ok(!opposesResult(finished, [{ says }]), says);
  }
  assert.ok(contradictsEnding("A diver retrieved the blue case.", "The blue case is still missing."));
  assert.ok(!contradictsEnding("A diver hoped to retrieve the blue case.", "The blue case is still missing."));
  assert.ok(contradictsEnding("", "The medal is gone, but the coach has retrieved it."));
  assert.ok(contradictsEnding("The seal is destroyed.", "The seal is intact."));
});

test("the last confirmed holder survives the cut from a pursuit to its aftermath", () => {
  const finish = { ...entry, turned: "Morgan Choi caught the baton." };
  const answer = { title: "After the relay", opens: "Terry Lynch holds the baton in his fist.",
    talk: [{ who: "Terry Lynch", says: "What a chase!" }, { who: "Morgan Choi", says: "Glad it is over!" }], closes: "The crowd applauds." };
  assert.equal(readNext(answer, person, finish), null);
  const opens = "Morgan Choi hands the baton to Terry Lynch. Terry Lynch holds the baton in his fist.";
  assert.ok(readNext({ ...answer, opens }, person, finish));
});

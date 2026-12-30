/*! Orbis — recaps follow their speakers, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { checkedRecap } from "./sceneRecaps.js";
import { buildSettleRequest, missingConsequence, readPaper, readSettled } from "./personStory.js";

const person = { name: "Ria Lee", people: [] };
const me = says => ({ me: true, says });
const sam = says => ({ who: "Sam Frost", says });
const kim = says => ({ who: "Kim Cole", says });
const point = { id: "contest", title: "The finals", truth: "Sam's shot goes out at the wrong end of his broken launcher, and he burns his arm." };

test("the target of an insult does not become its speaker, even after other speakers weigh in", () => {
  const lines = [me("*I step forward.* What did you just call him?"), sam("You’re a rotten cheat, Lee!"), kim("Play fair.")];
  const page = { lines };
  const right = "Frost insulted Ria. The match continued.";
  assert.equal(checkedRecap("Ria insulted Sam. " + right, person, page), right);
  assert.equal(checkedRecap("Ria was insulted by Sam.", person, page), "Ria was insulted by Sam.");
  assert.equal(checkedRecap("Sam was insulted by Ria.", person, page), "");
  const read = text => readSettled({ told: text }, point, { person, page }).told;
  assert.equal(read("You insulted Frost. " + right), right);
  assert.equal(read("Kim said “You’re a rotten cheat, Lee!” " + right), right);
  assert.equal(read(right), right);
  lines.push(me("You are a rotten cheat yourself, Sam!"));
  assert.equal(read("Ria insulted Sam. " + right), "Ria insulted Sam. " + right);
});

test("apologies and promises stay with the person who actually made them, including the addressee", () => {
  for (const [words, verb] of [["I promise to return it.", "promised"], ["I'm so sorry.", "apologised to"]]) {
    const read = (lines, text) => checkedRecap(text, person, { lines });
    const yours = "You " + verb + " Sam.";
    const theirs = "Sam " + verb + " Ria.";
    const sent = [me("Sam, " + words), sam("Thank you."), kim("I'll wait.")];
    const heard = [me("Thank you."), sam("Ria, " + words), kim("I'll wait.")];
    assert.equal(read(sent, yours), yours);
    assert.equal(read(sent, theirs), "");
    assert.equal(read(sent, "You " + verb + " Kim."), "");
    assert.equal(read(heard, theirs), theirs);
    assert.equal(read(heard, yours), "");
    assert.equal(read(heard, "Sam " + verb + " Kim."), "");
    assert.equal(read([me("Wait."), { ...sam(words), secret: true }], yours), yours);
  }
});

test("a visible malfunction may need another ending, without printing a private cause", () => {
  const page = { lines: [me("Wait!"), sam("Play!")] };
  assert.equal(missingConsequence(point, { told: "The match ended." }, page), true);
  assert.equal(missingConsequence(point, { told: "Sam's launcher backfired and burned his arm." }, page), false);
  assert.equal(missingConsequence({ ...point, truth: "Elsewhere, " + point.truth }, { told: "The match ended." }, page), false);
  assert.match(buildSettleRequest(person, point, page).systemPrompt, /visible consequences of using/);
});

test("today's paper suppresses repetitions inside and between headlines", () => {
  const news = readPaper({ item1: { title: "The Red Boat and The Red Boat", text: "It washed up." },
    item2: { title: "The Red Boat", text: "It sank." }, item3: { title: "Cedar Falls – Cedar Falls", text: "Water rises." } },
  { from: "2004-06-08", told: ["Cedar Falls"] });
  assert.deepEqual(news.map(row => row.title), ["The Red Boat"]);
});

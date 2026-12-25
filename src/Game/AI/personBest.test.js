/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { bestOf, copied, plainness, buildEditorRequest, buildMarksRequest, readEditor, readMarks, withNotes } from "./personBest.js";

const marks = (value) => ({ answers: value, own_voice: value, between_them: value, gives: value });

test("marks are read in the order of the tries, whichever came first", () => {
  assert.deepEqual(readMarks({ try1: marks(3), try2: marks(9) }, 2), [12, 36]);
  assert.deepEqual(readMarks({ try1: marks(3), try2: marks(9) }, 2, { flip: true }), [36, 12]);
  assert.equal(readMarks({ try1: marks(3) }, 2), null);
  const { userMessage } = buildMarksRequest("talk", ["the traffic", "the tarts"], { flip: true });
  assert.ok(userMessage.indexOf("the tarts") < userMessage.indexOf("the traffic"));
});

test("the best is the one with most marks both ways round, and without marks the first", async () => {
  // Whatever stands first gets two marks more for it.
  const ask = async ({ userMessage }) => { const [one, two] = [/try1: (.*)/.exec(userMessage)[1], /try2: (.*)/.exec(userMessage)[1]]; const worth = { tarts: 8, traffic: 7 }; return { try1: marks(worth[one] + 2), try2: marks(worth[two]) }; };
  assert.equal(await bestOf("talk", ["traffic", "tarts"], { ask }), 1);
  assert.equal(await bestOf("talk", ["tarts", "traffic"], { ask }), 0);
  assert.equal(await bestOf("page", ["a", "b"], { ask: async () => null }), 0);
  assert.equal(await bestOf("page", ["only"], { ask: async () => { throw new Error("not asked"); } }), 0);
});

test("the editor sees what is certain and what is open, and his notes go with the draft", () => {
  const person = { name: "Mara", people: [{ name: "Pim", is: "a neighbour", feels: 50 }] };
  const events = [{ of: "p0", date: "2001-02-01", hour: "in the morning", told: "You paint the door.", happens: "Pim wants it green, but there is only blue." }, { of: "", date: "2001-02-02", hour: "in the evening", happens: "Pim comes with soup." }];
  const { systemPrompt, userMessage } = buildEditorRequest(person, events, { loose: ["Pim owes you a ladder."], before: [{ date: "2001-01-30", title: "The Fence", text: "It fell." }] });
  assert.match(systemPrompt, /Pim owes you a ladder[\s\S]*|The Fence: It fell/);
  assert.match(userMessage, /1\. 2001-02-01, in the morning\. \(Certain, and it stays as it is: You paint the door\.\)/);
  assert.equal(readEditor("I love it."), "");
  const notes = readEditor(`1. **Good.**\n2. Soup again. ${"He brings the ladder back, and it is not the same ladder. ".repeat(4)}`);
  assert.match(withNotes({ userMessage: "The list." }, events, notes).userMessage, /The list\.[\s\S]*2\. Pim comes with soup\.[\s\S]*not the same ladder/);
});

test("between two pages with the same marks the plainer one is kept", async () => {
  const plain = "“You owe me a ladder,” says Pim. You say you never had it. “Then who painted the roof?” he asks, and holds up a brush that is still wet.";
  const ornate = "The air is heavy with the smell of paint, and Pim's eyes gleam in the shadow of the porch like a cat. His voice is a whisper. “The ladder,” he breathes softly.";
  assert.ok(plainness(plain) > plainness(ornate) + 20);
  assert.equal(await bestOf("page", [ornate, plain], { ask: async () => ({ try1: marks(7), try2: marks(7) }) }), 1);
});

test("a page that says its note over again loses to one that tells it", async () => {
  const note = "Filch comes to you of their own accord, in the middle of something else. He wants the shelves dusted.";
  const over = "Filch comes to you of their own accord, in the middle of something else, and points at the shelves. “Dust them,” he says.";
  const told = "You are looking for your left shoe when Filch holds it up by the lace. “Shelves first,” he says, and drops it into his bucket.";
  assert.ok(copied(over, note) > 0.4 && copied(told, note) === 0);
  assert.equal(await bestOf("page", [over, told], { note, ask: async () => ({ try1: marks(7), try2: marks(7) }) }), 1);
});

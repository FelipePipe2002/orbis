/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { bestOf, copied, firstGoodPage, forOnePage, plainness, buildEditorRequest, buildMarksRequest, readEditor, readMarks, withNotes } from "./personBest.js";
import { buildPagesRequest } from "./personChain.js";
import { readChanges } from "./personRequest.js";

test("a conversation with shared evidence rewards supported memories in both orders", async () => {
  const tries = ["I saw the chase.", "We shared a pear."];
  const about = "On Tuesday the two ate a pear by the back door.";
  const seen = [];
  const winner = await bestOf("recall", tries, { about, ask: ({ userMessage, systemPrompt, tool }) => {
    assert.ok(userMessage.includes(about));
    assert.match(systemPrompt, /admits uncertainty/);
    const keys = tool.schema.properties.try1.required;
    assert.ok(keys.includes("supported") && !keys.includes("gives"));
    const first = userMessage.includes("try1: " + tries[0]);
    seen.push(first);
    const marks = value => Object.fromEntries(keys.map(key => [key, value]));
    return { try1: marks(first ? 1 : 9), try2: marks(first ? 9 : 1) };
  } });
  assert.deepEqual(seen, [true, false]);
  assert.equal(winner, 1);
});

test("the three page requests offer different help without changing the event or language", () => {
  const options = { number: 7, language: "Spanish", meeting: "Bailes", where: "Café" };
  const drafts = [0, 1, 2].map((attempt) => forOnePage({ userMessage: "An invitation." }, { ...options, attempt }).userMessage);
  assert.equal(new Set(drafts).size, 3);
  for (const draft of drafts) {
    for (const detail of ["An invitation.", "Bailes", "Café", "Spanish", "# 7.", "double quotes"]) assert.ok(draft.includes(detail));
  }
});

test("two readings start together and merge in form order even when the second returns first", async () => {
  const first = Promise.withResolvers();
  const calls = [];
  const ask = async (which) => {
    calls.push(which);
    return which === "old" ? first.promise : { fresh: 1, label: "new" };
  };
  const result = readChanges(ask, true);
  assert.deepEqual(calls, ["old", "new"]);
  first.resolve({ revised: 2, label: "old" });
  assert.deepEqual(await result, { revised: 2, label: "new", fresh: 1 });
  assert.deepEqual(await readChanges(ask, false), { fresh: 1, label: "new" });
  assert.deepEqual(calls, ["old", "new", "new"]);
});

test("a failed read waits for its partner and propagates cancellation without a partial update", async () => {
  const pending = Promise.withResolvers();
  const error = new DOMException("Cancelled", "AbortError");
  let finished = false;
  const result = readChanges(async (which) => {
    if (which === "new") throw error;
    return pending.promise;
  }, true).finally(() => { finished = true; });
  const rejected = assert.rejects(result, (reason) => reason === error);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finished, false);
  pending.resolve({ revised: 2 });
  await rejected;
});

test("both ranking orders start before either answer and a reversed vote still goes to the right page", async () => {
  const first = Promise.withResolvers();
  const requests = [];
  const choice = bestOf("page", ["a", "b"], { ask: async ({ userMessage }) => {
    requests.push(userMessage);
    return requests.length === 1 ? first.promise : { try1: { holds: 9 }, try2: { holds: 2 } };
  } });
  assert.equal(requests.length, 2);
  assert.match(requests[0], /try1: a/);
  assert.match(requests[1], /try1: b/);
  first.resolve({ try1: { holds: 6 }, try2: { holds: 6 } });
  assert.equal(await choice, 1);
});

test("non-English pages and retries finish in the chosen language without a competing English sample", () => {
  const draft = (language) => buildPagesRequest({ name: "Alba", people: [], skills: [] },
    [{ date: "2001-02-01", hour: "in the morning", goes: "A repaired lock." }], { language });
  assert.ok(draft("English").shown.length);
  for (const language of ["Spanish", "Thai", "Arabic"]) {
    const request = draft(language);
    assert.equal(request.shown.length, 0);
    const retry = forOnePage(request, { attempt: 1, number: 3, language });
    assert.ok(retry.userMessage.includes("# 3."));
    assert.ok(retry.userMessage.split("\n").at(-1).includes("entirely in " + language));
    assert.doesNotMatch(request.userMessage, /“you” in every sentence/);
  }
});

const marks = (value) => ({ answers: value, own_voice: value, between_them: value, gives: value });

test("the first clean page ends the search, without another generation or a vote", async () => {
  const good = { title: "The roof", text: "“Which of us is going up first?” Pim props the ladder against the wall of the West Club." };
  const options = { pages: [{ title: "The gate" }], elsewhere: ["Ida Moss"], meeting: "West Club" };
  for (const first of [good, null, { ...good, title: "the GATE" }, { ...good, text: "“Look at the West Club,” says Ida." },
    { ...good, text: "Heavy shadows and silence descend upon the West Club." }]) {
    let calls = 0;
    const got = await firstGoodPage(async () => [calls++ ? good : first].filter(Boolean), options);
    assert.deepEqual(got, [good]);
    assert.equal(calls, first === good ? 1 : 2);
  }
  let calls = 0;
  const note = "The west club has lent you another ladder and this time you brought it back.";
  const got = await firstGoodPage(async () => [calls++ ? good : { title: "One", text: note }], { ...options, note });
  assert.deepEqual([got, calls], [[good], 2]);
});

test("a barely positive draft still competes with later ones and can be kept as a fallback", async () => {
  const quiet = { title: "A choice", text: "“Why?” You look at her and she hands you the last ticket to the fair." };
  const lively = { title: "The queue", text: "“There's only one ticket left. Are we going to share it?” Pia laughs." };
  const options = { pages: [], elsewhere: [] };
  assert.ok(plainness(quiet.text) > 0 && plainness(quiet.text) < 8);
  let calls = 0;
  assert.deepEqual(await firstGoodPage(async () => [calls++ ? lively : quiet], options), [lively]);
  assert.equal(calls, 2);
  assert.deepEqual(await firstGoodPage(async () => [quiet], options), [quiet], "identical drafts need no judging requests");
});

test("a weekly visit can start with the activity, without announcing the club again", async () => {
  const prior = { title: "Two maps", text: "“Welcome to the Maps Club. Which street shall we draw first?”" };
  const options = { meeting: "Maps Club", where: "the bakery entrance", part: "afternoon", pages: [prior], elsewhere: [] };
  const prompt = forOnePage({ userMessage: "They draw." }, options).userMessage;
  assert.equal(prompt.split(options.meeting).length, 2);
  assert.match(prompt, /bakery entrance/);
  assert.doesNotMatch(prompt, /must stand|inside a line somebody speaks/);
  const accepted = { title: "A shortcut", text: "“Look, the lane continues past the bakery!” Pia joins two lines in pencil." };
  for (const repeated of [null, { title: "A hill", text: "“Should we bring this to the Maps Club?” Pia asks." },
    { title: "A gate", text: prior.text }]) {
    const requests = [];
    const attempt = (_, feedback) => {
      requests.push(feedback);
      return [repeated && requests.length === 1 ? repeated : accepted];
    };
    assert.deepEqual(await firstGoodPage(attempt, options), [accepted]);
    assert.equal(requests.length, repeated ? 2 : 1);
    if (repeated) assert.match(requests[1], /earlier conversation/);
  }
});

test("a weekly scene keeps its day and time without censoring speech about a different day", async () => {
  const good = { date: "2026-07-12", title: "Sunday lunch", text: "“It is morning in Tokyo,” says Pia at the Book Circle." };
  const options = { pages: [], elsewhere: [], meeting: "Book Circle", part: "midday" };
  const drafts = [{ ...good, title: "Monday lunch" }, { ...good, text: "It is evening at the Book Circle." }, good];
  const got = await firstGoodPage(async () => [drafts.shift()], options);
  assert.deepEqual(got, [good]);
  const request = forOnePage({ userMessage: "Write one page." }, { ...options, hour: "at midday", number: 8 });
  assert.match(request.userMessage, /at midday/);
  assert.match(request.userMessage, /who holds each thing/);
  assert.match(request.userMessage, /# 8\./);
  const other = { ...good, text: "It’s still Monday in the reading room." };
  const quoted = { ...good, text: "“It’s already Monday in Tokyo,” says Pia at the Book Circle." };
  const retry = [{ ...good, title: "monday lunch" }, other, quoted];
  assert.deepEqual(await firstGoodPage(async () => [retry.shift()], options), [quoted]);
  assert.deepEqual(await firstGoodPage(async () => [other], { ...options, reread: () => [other] }), []);
});

test("only failed strict reads use the relaxed reader, and aborts propagate", async () => {
  const page = { title: "Tea", text: "“Another cup?”" };
  const options = { pages: [], elsewhere: [] };
  const calls = [];
  assert.deepEqual(await firstGoodPage(async (again = false) => { calls.push(again); return again ? [page] : []; }, options), [page]);
  assert.deepEqual(calls, [false, false, false, true]);
  await assert.rejects(firstGoodPage(async () => { throw new Error("cancelled"); }, options), /cancelled/);
  assert.deepEqual(await firstGoodPage(async () => [], options), []);
});

test("recovery can reuse a draft after strict reads fail, and checks it just as carefully", async () => {
  const page = { title: "A spill", text: "“Was that the last clean copy?” says Pia at the Book Circle." };
  const request = { userMessage: "Write page 7", systemPrompt: "A life" };
  assert.match(forOnePage(request, { meeting: "Book Circle" }).userMessage, /Book Circle/);
  assert.match(forOnePage(request, { attempt: 1 }).userMessage, /different opening/);
  const options = { pages: [], elsewhere: [], meeting: "Book Circle" };
  let asks = 0;
  const reread = () => {
    assert.equal(asks, 3);
    return [{ ...page, title: "", text: "“Where is it?”" }, page];
  };
  const got = await firstGoodPage(async () => { asks += 1; return []; }, { ...options, reread });
  assert.deepEqual(got, [page]);
  assert.equal(asks, 3);
});

test("compact marks keep every criterion and score range on both readings", () => {
  for (const [kind, names] of Object.entries({
    page: ["holds", "wants", "line", "told"], talk: ["answers", "own_voice", "between_them", "gives"],
  })) {
    for (const flip of [false, true]) {
      const { systemPrompt, tool } = buildMarksRequest(kind, ["A", "B", "C"], { flip });
      assert.match(systemPrompt, /compact JSON on one line/);
      assert.deepEqual(tool.schema.required, ["try1", "try2", "try3"]);
      for (const item of Object.values(tool.schema.properties)) {
        assert.deepEqual(item.required, names);
        for (const name of names) {
          assert.ok(systemPrompt.includes(name + ": "));
          assert.deepEqual(item.properties[name], { type: "integer", minimum: 1, maximum: 10 });
        }
      }
    }
  }
});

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

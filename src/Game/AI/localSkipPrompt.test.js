/*! Open Historia — tests of a small model's skip prompt © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localSkipPrompt.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { LOCAL_RECORDS, leanLocalSchema, localSkipPrompt, shareOutEvents } from "./localSkipPrompt.js";
import { JUMP_FORWARD_TOOL } from "./gameplaySchemas.js";

const bar = "=".repeat(60);
const prompt = [
  "[Your Role]", "You simulate.", "", bar, "HOW THE ANSWER IS RECORDED", bar, "", "[Levers]", "Every change rides in impacts.", "", "[How Wars Are Recorded]", "warId~op", "", "[Taking Ground]", "An army may take a region.", "",
  "[Diplomacy So Far]", "The player's chats:", "Chat 1: Chile", "Durable diplomatic memory: a treaty.", "[7 February 2016] Chile: One.", "", "More of one.", "[8 March 2016] Argentina: Two.", "[9 March 2016] [Chile]: Three.", "Chat 2: Peru", "[9 March 2016] Peru: Alone.", "",
  "[Structures Built During Play] Each: name", "- A road", "", "[What Is in Motion — 2016-11-16 to 2016-12-16]", "A story.", "", "[Player Focus — Balanced, chosen by the player]", "4 in 10",
].join("\n");

test("what is asked elsewhere is not taught, and one short section stands for it", () => {
  const short = localSkipPrompt(prompt);
  assert.equal(short.split(LOCAL_RECORDS).length, 2);
  for (const gone of ["[Levers]", "warId~op", "A road", "[Taking Ground]", "4 in 10"]) assert.equal(short.includes(gone), false, gone);
  for (const kept of ["[Your Role]\nYou simulate.", "HOW THE ANSWER IS RECORDED", "A story."]) assert.ok(short.includes(kept), kept);
  assert.ok(localSkipPrompt(prompt, { war: true }).includes("An army may take a region."), "at war the rules of taking ground stay");
});

test("an order nobody abroad knows of is not shown", () => {
  const round = "[This Round]\n- [a1] (action) Build a port\n- [a2] (action) Plant a spy in Chile";
  assert.equal(localSkipPrompt(round, { covert: ["a2"] }), "[This Round]\n- [a1] (action) Build a port");
});

test("a chat is kept as what it came to and its last words", () => {
  const short = localSkipPrompt(prompt);
  assert.ok(short.includes("Durable diplomatic memory: a treaty.\n[8 March 2016] Argentina: Two.\n[9 March 2016] [Chile]: Three.\nChat 2: Peru\n[9 March 2016] Peru: Alone."));
  assert.equal(short.includes("More of one."), false);
});

test("the contract asks only for what is still read from it", () => {
  const schema = leanLocalSchema(JUMP_FORWARD_TOOL.schema);
  assert.deepEqual(Object.keys(schema.properties.events.items.properties.impacts.properties).sort(), ["regionControlOps", "regionTransfers", "unitOps"]);
  assert.equal(["agentReports", "warUpdates", "socialPosts"].some((name) => name in schema.properties), false);
  assert.ok(schema.required.every((name) => name in schema.properties));
  assert.ok(schema.properties.events.items.required.every((name) => name in schema.properties.events.items.properties));
});

test("a period is shared out between those who write it", () => {
  assert.deepEqual(shareOutEvents({ total: 11, orders: 1, share: 40, days: 30 }), { news: 3, home: 3, chapters: 0, skip: 4 });
  assert.deepEqual(shareOutEvents({ total: 11, orders: 8, share: 40, days: 30 }), { news: 3, home: 0, chapters: 0, skip: 4 });
  assert.deepEqual(shareOutEvents({ total: 3, orders: 0, share: 40, days: 5 }), { news: 0, home: 1, chapters: 0, skip: 2 });
  assert.deepEqual(shareOutEvents({ total: 11, orders: 1, share: 40, days: 30, chapters: 3 }), { news: 2, home: 3, chapters: 3, skip: 3 });
  assert.equal(shareOutEvents({ total: 11, orders: 2, share: 0, days: 30 }).home, 0, "nobody asked for more of their own");
});

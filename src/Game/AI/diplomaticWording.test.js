/*! Open Historia — tests of the player's words put diplomatically © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/diplomaticWording.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { answersLeft, buildReplyRequest, buildWordingRequest, readReply, readWording } from "./diplomaticWording.js";

test("the note is asked back in the leader's voice, with whom it goes to and what was said", () => {
  const draft = "Hi, we are interested in the proposal";
  const { systemPrompt, userMessage, tool } = buildWordingRequest({ draft, speaker: "Argentina", leader: "Javier Milei", listeners: ["United States"], said: [{ speaker: "United States", text: "We propose a framework." }], date: "2026-07-30" });
  assert.match(systemPrompt, /Javier Milei of Argentina[^]*for United States[^]*You do not answer it[^]*United States: We propose a framework\./);
  assert.doesNotMatch(systemPrompt, /demand made of/);
  assert.equal(userMessage, `The leader's note:\n${draft}\n\nReword it in the language it is written in.`);
  assert.deepEqual(tool.schema.required, ["language", "points"], "it is understood before it is worded");
  assert.match(buildWordingRequest({ draft, demand: true }).systemPrompt, /demand made of a dependent state/);
});

test("a proposal is the words alone, and the note given back is none", () => {
  assert.equal(readWording({ points: [{ sentence: " \"We welcome it\" " }, { sentence: "Let us talk." }, { sentence: "Let us talk." }, {}] }, "ok"), "We welcome it. Let us talk.");
  assert.equal(readWording({ points: [{ sentence: "We  agree." }] }, "We agree."), "");
  assert.equal(readWording(null, "x"), "");
});

test("the chat only offers it: nothing but the player's own button sends", () => {
  const chat = readFileSync(new URL("../GameUI/chat.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const own = chat.slice(chat.indexOf("const proposeWording = "), chat.indexOf("const handlePlayerSubmit = "));
  assert.ok(own.length > 200);
  assert.doesNotMatch(own, /submitPlayerText|handlePlayerSubmit|pushMessages/);
});

test("with nothing typed a reply is suggested, and another one does something else", () => {
  const request = (extra = {}) => buildReplyRequest({ speaker: "Argentina", leader: "Javier Milei", listeners: ["Brazil"], said: [{ speaker: "Brazil", text: "Pause your nuclear research." }], government: ["Governed by La Libertad Avanza"], pursuing: ["Build nuclear plants"], ...extra });
  const { systemPrompt, userMessage, tool } = request();
  assert.match(systemPrompt, /adviser of Javier Milei of Argentina[^]*Governed by La Libertad Avanza[^]*- Build nuclear plants/);
  assert.match(userMessage, /Brazil: Pause your nuclear research\.[^]*What does Argentina say now\?/);
  assert.equal(tool.schema.properties.answer.enum.length, 6);
  assert.deepEqual(request({ tried: ["refuses firmly"] }).tool.schema.properties.answer.enum.filter((answer) => /declin|refus/.test(answer)), [], "after a no, no other no");
  assert.equal(answersLeft(["agrees", "makes an offer of its own", "refuses firmly"]).length, 3);
  assert.equal(answersLeft(answersLeft()).length, 6);
  assert.match(request({ said: [] }).userMessage, /How does Argentina open the conversation with Brazil\?/);
  assert.deepEqual([readReply({ answer: "agrees", reply: "\"We accept your proposal gladly.\"" }), readReply({ reply: "No." }), readReply(null)], [{ text: "We accept your proposal gladly.", answer: "agrees" }, null, null]);
});

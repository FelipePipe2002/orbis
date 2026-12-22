/*! Open Historia — tests of the local model's chat turn © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localChatTool.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { getGameplayTool } from "./gameplaySchemas.js";
import { localChatTool, repeatedSpeakers } from "./localChatTool.js";

const tool = getGameplayTool("chatActions");

test("a message has its words, and only the governments at the table act", () => {
  const { actions, lifecycleResponsesJson } = localChatTool(tool, { speakers: ["Uruguay", "Chile"], mustAnswer: true }).schema.properties;
  const [message, other] = actions.items.anyOf;
  assert.deepEqual(message.required, ["type", "actorName", "content"]);
  assert.deepEqual(message.properties.actorName.enum, ["Uruguay", "Chile"]);
  assert.equal(other.properties.type.enum.includes("send_message"), false);
  assert.ok(other.properties.type.enum.includes("poll_vote"));
  assert.equal(actions.minItems, 1);
  assert.equal(lifecycleResponsesJson, undefined, "nobody has been invited anywhere");
});

test("an invited government decides on its own case, as an object", () => {
  const { properties, required } = localChatTool(tool, { speakers: ["Chile"], caseIds: ["case-chile"] }).schema;
  assert.deepEqual(properties.lifecycleResponsesJson.items.properties.caseId.enum, ["case-chile"]);
  assert.ok(required.includes("lifecycleResponsesJson"));
  assert.equal(properties.actions.minItems, undefined, "silence is an answer when nobody has just spoken");
  assert.equal(tool.schema.properties.lifecycleResponsesJson.type, "string", "the shared contract is not touched");
});

test("a government that sends its last message again is caught, a new one or a short one is not", () => {
  const before = "We cannot accept a membership that requires us to cede control of our rivers or our customs without ironclad guarantees.";
  const messages = [{ speaker: "Paraguay", text: before }, { speaker: "Chile", text: "Agreed." }];
  const say = (actorName, content) => ({ type: "send_message", actorName, content });
  assert.deepEqual(repeatedSpeakers([say("Paraguay", before), say("Chile", "Agreed.")], messages), ["Paraguay"]);
  assert.deepEqual(repeatedSpeakers([say("Uruguay", before)], messages), [], "the words were Paraguay's, not its own");
  assert.deepEqual(repeatedSpeakers([say("Paraguay", "Unanimous consent answers our first concern. We will join the drafting if the charter names an arbiter for the river.")], messages), []);
  assert.deepEqual(repeatedSpeakers(undefined, undefined), []);
});

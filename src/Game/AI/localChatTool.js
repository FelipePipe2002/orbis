/*! Open Historia — a table's turn, as a small model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localChatTool.test.js
//
// One turn of a group chat is a list of actions, thirteen kinds of them in one
// shape whose fields are all optional: a kind takes the ones it needs. A small
// model on the player's own machine leaves out the one that mattered. It sent
// three messages with no words in them, all three were refused, and a player's
// proposal of a pact went unanswered.
//
// So a local model is given the same turn with nothing left to guess: a message
// has its words, whoever acts is one of the governments it may act for, and a
// government's decision on an invitation is written as an object and not as JSON
// inside a string. chatActions.js reads the answer as it reads any other.
// Import-free, so it is tested.

const DECISIONS = ["accept", "reject", "seek-observer", "request-terms", "delay"];

export const localChatTool = (tool, { speakers = [], caseIds = [], mustAnswer = false } = {}) => {
  const actions = tool?.schema?.properties?.actions;
  const action = actions?.items;
  if (!action?.properties?.content || !speakers.length) return tool;
  const actorName = { ...action.properties.actorName, enum: [...speakers] };
  const { lifecycleResponsesJson: _asText, ...properties } = tool.schema.properties;
  const invited = caseIds.length > 0;
  return {
    ...tool,
    schema: {
      ...tool.schema,
      properties: {
        ...properties,
        actions: {
          ...actions,
          ...(mustAnswer ? { minItems: 1, description: "The actions, in order. The player has just spoken: at least one government answers with send_message." } : {}),
          maxItems: 8,
          items: {
            anyOf: [
              {
                type: "object", description: "A government speaks.",
                properties: { type: { type: "string", enum: ["send_message"] }, actorName, content: { ...action.properties.content, minLength: 2 } },
                required: ["type", "actorName", "content"], additionalProperties: false,
              },
              {
                ...action,
                properties: { ...action.properties, type: { ...action.properties.type, enum: action.properties.type.enum.filter((kind) => kind !== "send_message") }, actorName },
              },
            ],
          },
        },
        ...(invited ? {
          lifecycleResponsesJson: {
            type: "array", maxItems: caseIds.length,
            description: "What each invited government decides now, beside what it says: one entry for each that has made up its mind or has a condition to state.",
            items: {
              type: "object",
              properties: {
                actorName, caseId: { type: "string", enum: [...caseIds], description: "That government's own case." },
                decision: { type: "string", enum: DECISIONS },
                reason: { type: "string" }, terms: { type: "string", description: "request-terms: what it asks for." },
              },
              required: ["actorName", "caseId", "decision", "reason"], additionalProperties: false,
            },
          },
        } : {}),
      },
      required: [...new Set([...(tool.schema.required ?? []), ...(invited ? ["lifecycleResponsesJson"] : [])])],
    },
  };
};

const words = (value) => String(value ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);

// The speakers whose message is one they have already sent in this chat, word
// for word or nearly: asked twice, a small model copies its last answer out of
// the transcript. A short line ("Agreed.") may well be said twice.
export const repeatedSpeakers = (actions, messages) => {
  const said = new Map();
  for (const message of Array.isArray(messages) ? messages : []) {
    const speaker = String(message?.speaker ?? "").trim().toLowerCase();
    said.set(speaker, [...(said.get(speaker) ?? []), new Set(words(message?.text))]);
  }
  const repeats = (action) => {
    const now = new Set(words(action?.content));
    if (now.size < 12) return false;
    return (said.get(String(action?.actorName ?? "").trim().toLowerCase()) ?? []).some((before) => {
      const shared = [...now].filter((word) => before.has(word)).length;
      return shared / Math.max(now.size, before.size) >= 0.9;
    });
  };
  return [...new Set((Array.isArray(actions) ? actions : []).filter((action) => action?.type === "send_message" && repeats(action)).map((action) => action.actorName))];
};

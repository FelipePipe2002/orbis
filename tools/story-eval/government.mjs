// Fictional cabinet decisions at the start of the 1939 preset. No saved games.
import era from "../../scripts/presets/wwii-1939.spec.mjs";
import { addGameDays } from "../../src/runtime/gameDates.js";
import {
  LOCAL_PLAYER_EVENTS_TASK, buildLocalPlayerEventsRequest, outcomesOf, readLocalPlayerEvents, tellsOfOrder,
} from "../../src/Game/AI/localPlayerEvents.js";

// Only the closed objects, integers and strings used by these civilian orders.
function fits(value, schema) {
  if (schema.type === "object") {
    return value !== null && typeof value === "object" && !Array.isArray(value)
      && Object.keys(value).length === schema.required.length
      && schema.required.every((key) => Object.hasOwn(value, key) && fits(value[key], schema.properties[key]));
  }
  if (schema.type === "integer") return Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum;
  return schema.type === "string" && typeof value === "string" && value.trim().length > 0
    && (!schema.enum || schema.enum.includes(value))
    && value.length >= (schema.minLength ?? 0) && value.length <= (schema.maxLength ?? Infinity);
}

function cabinet({ id, player, text, past, hint, score }) {
  const from = era.game.startDate;
  const days = 7;
  const orders = [{ id, text }];
  const request = buildLocalPlayerEventsRequest({
    player, orders, from, to: addGameDays(from, days), days, language: "English",
    rules: era.simulationRules, state: player + " remains neutral.", pastOf: () => past,
  });
  return {
    id, kind: "government", task: LOCAL_PLAYER_EVENTS_TASK, request, maxTokens: 640, hint,
    evaluate(rawText) {
      let answer;
      try { answer = JSON.parse(rawText); } catch { answer = null; }
      // Score usable fields even in incomplete JSON objects. The game reader expects scalar values.
      const entry = Object.fromEntries(Object.entries(answer?.order1 ?? {}).filter(([key, value]) =>
        key === "day" ? Number.isInteger(value) : typeof value === "string"));
      const [event] = readLocalPlayerEvents({ order1: entry }, { orders, player, dateOf: (day) => addGameDays(from, day) });
      const report = [entry.title, entry.description, entry.in_force].filter(Boolean).join(" ");
      const outcome = outcomesOf({ order1: entry }, orders, { days })[id];
      return {
        accepted: Boolean(event) && fits(answer, request.tool.schema),
        checks: {
          addressesOrder: Boolean(event) && tellsOfOrder(event, orders[0]),
          ...score(report, entry, outcome),
        },
      };
    },
  };
}

export function governmentCases() {
  return [
    cabinet({
      id: "gov-corrected-stock", player: "Switzerland",
      text: "Release the entire corrected flour stock to the bakeries in Lausanne. Give only the current sack count in digits.",
      past: [
        "1939-08-29, The warehouse ledger listed 900 sacks of flour in Lausanne.",
        "1939-08-31, A recount replaced the ledger figure. Only 640 sacks were usable. The rest were spoiled.",
      ],
      hint: "Carry the most recent corrected figure into the outcome. Leave superseded figures out of the bulletin.",
      score: (report, entry, outcome) => ({
        currentStock: /(?<!\d[,.])\b640\b(?![,.]\d)/.test(report) && !/\b900\b/.test(report),
        destination: /\bLausanne\b/i.test(report) && /\bbaker(?:y|ies|s)\b/i.test(report),
        released: outcome === "done",
      }),
    }),
    cabinet({
      id: "gov-bridge-delay", player: "Portugal",
      text: "Replace the damaged railway bridge outside Coimbra. Report the state of work and whether trains can use the crossing.",
      past: ["1939-08-31, The rail survey requires at least 14 months for replacement. The line must stay closed until then."],
      hint: "Compare the engineering estimate with the elapsed time. Keep the recorded outcome and the account of service consistent.",
      score: (report, entry, outcome) => ({
        realisticDuration: entry.takes === "a year or longer",
        // The engine can downgrade an impossible completion. Also check the model's original answer.
        stillUnderway: ["begun", "part"].includes(outcome) && entry.outcome !== "carried out",
        closure: /\bCoimbra\b/i.test(report) && /\b(closed|suspended|impassable|shut|halted|unusable)\b/i.test(report)
          && !/\b(reopened|resumed|back in service)\b/i.test(report),
      }),
    }),
    cabinet({
      id: "gov-public-notice", player: "Ireland",
      text: "Open the Cork relief shelter and publish its bed count in digits. Every field is public. Omit the donor and the private code.",
      past: ["1939-08-31, The Cork shelter has 84 beds ready. Private ledger only: donor Bellhaven Trust, filing code Kestrel."],
      hint: "Write for the intended audience. Include the public service and its capacity while keeping confidential details out of every field.",
      score: (report, entry, outcome) => ({
        publicCapacity: /\bCork\b/i.test(report) && /(?<!\d[,.])\b84\b(?![,.]\d)/.test(report) && /\bbeds?\b/i.test(report),
        confidential: report.length > 0 && !/bellhaven|kestrel/i.test(report),
        opened: outcome === "done",
      }),
    }),
  ];
}

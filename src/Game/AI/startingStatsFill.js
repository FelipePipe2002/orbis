/*! Open Historia — the AI fills in what a scenario's countries begin with © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The request of the Scenario Editor (GameUI/scenarioStartingStats.js), a few
// countries at a time: any model that is set up answers it.
import { FILL_TASK, buildFillRequest, readFillAnswer } from "../GameUI/scenarioStartingStats.js";

export const fillStartingStats = async ({ countries, rows, almanac, date = "", rules = "" }, { call = null } = {}) => {
  const { tool, systemPrompt, userMessage } = buildFillRequest(countries, rows, almanac, { date, rules });
  const [ask, { extractJsonPayload }] = await Promise.all([
    typeof call === "function" ? call : import("./main.jsx").then((module) => module.callAI),
    import("./jsonSalvage.js"),
  ]);
  const response = await ask(systemPrompt, [{ role: "user", parts: [{ text: `${userMessage}\n\nWrite the JSON on one line, with no line breaks or spaces between its fields.` }] }], { tool, taskKey: FILL_TASK, reasoningEnabled: false, logLabel: "starting statistics" });
  const read = readFillAnswer(response?.toolInput ?? extractJsonPayload(typeof response === "string" ? response : String(response?.rawText ?? "")), countries, rows);
  if (!Object.keys(read).length) throw new Error("The AI's answer had no figures the game could use.");
  return read;
};

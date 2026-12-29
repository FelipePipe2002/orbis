import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { buildAnswerFormatBlock } from "../../src/Game/AI/schemaOutline.js";
import { temperatureBody } from "../../src/Game/AI/sampling.js";
import { scenarios } from "./scenes.mjs";
import { transferCases } from "./transfer.mjs";
import { pageCases } from "./pages.mjs";
import { directed } from "./direction.mjs";

export function messages({ systemPrompt, turns, shown = [], userMessage, tool }) {
  const system = tool ? systemPrompt + "\n\n" + buildAnswerFormatBlock(tool.schema) : systemPrompt;
  const question = tool ? userMessage + "\n\nWrite the JSON on one line, with no line breaks or spaces between its fields." : userMessage;
  const result = [{ role: "system", content: system }];
  for (const { me, text } of turns ?? [...shown, { me: true, text: question }]) {
    const role = me ? "user" : "assistant";
    if (result.length === 1 && !me) result.push({ role: "user", content: "…" });
    if (result.at(-1).role === role) result.at(-1).content += "\n" + text;
    else result.push({ role, content: text });
  }
  return result;
}

export function payload(scene, model, seed) {
  const { request, maxTokens, task } = scene;
  const { tool } = request;
  return {
    model, messages: messages(request), max_tokens: maxTokens, stream: false,
    think: false, chat_template_kwargs: { enable_thinking: false }, seed,
    temperature: 0.6, ...temperatureBody(task),
    ...(tool && { response_format: { type: "json_schema", json_schema: { name: tool.name, schema: tool.schema } } }),
  };
}

// Explicit model IDs. Local AI Studio can switch models when a completion is requested.
async function main() {
  const { values: { model, out, seeds, port, only, guide, repeat, transfer, instruct, omitDemo, pages } } = parseArgs({ options: {
    pages: { type: "boolean", default: false },
    omitDemo: { type: "boolean", default: false },
    instruct: { type: "boolean", default: false },
    transfer: { type: "boolean", default: false },
    repeat: { type: "string" },
    guide: { type: "boolean", default: false },
    model: { type: "string" }, out: { type: "string" }, seeds: { type: "string", default: "107,503" },
    port: { type: "string", default: "8808" }, only: { type: "string" },
  } });
  if (!model || !out || !/^\d{1,5}$/.test(port) || !/^\d+(,\d+)*$/.test(seeds)) throw Error("Specify --model NAME --out FILE [--seeds 107,503] [--only page,talk]");
  const key = process.env.OH_PLAYTEST_KEY;
  const headers = { "Content-Type": "application/json", ...(key && { Authorization: "Bearer " + key }) };
  const endpoint = "http://127.0.0.1:" + port + "/v1/";
  const get = async (path, body) => {
    const response = await fetch(endpoint + path, {
      headers, method: body ? "POST" : "GET", body: JSON.stringify(body),
      redirect: "error", signal: AbortSignal.timeout(240_000),
    });
    const answer = await response.json();
    if (!response.ok || answer.error) throw Error(response.status + " " + (answer.error?.message ?? answer.detail ?? "Local API failure"));
    return answer;
  };
  if (!(await get("models")).data.some(entry => entry.id === model)) throw Error("Model unavailable: " + model);
  if (transfer && pages) throw Error("Choose one scene set");
  const cases = (pages ? pageCases() : transfer ? transferCases() : scenarios()).filter(c => !only || only.split(",").includes(c.kind));
  if (!cases.length) throw Error("No selected scenes");
  const prior = existsSync(out) ? readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)) : [];
  if (repeat && !(Number(repeat) >= 1 && Number(repeat) <= 2)) throw Error("Check --repeat");
  if (prior.some(row => row.model !== model || !!row.guide !== guide || !!row.instruct !== instruct || !!row.omitDemo !== omitDemo || row.repeat !== repeat)) throw Error("Use a separate file per model and configuration");
  for (const seed of new Set(seeds.split(",").map(Number))) {
    for (const scene of cases) {
      const { id, kind } = scene;
      if (prior.some(row => row.seed === seed && row.id === id)) continue;
      const start = performance.now();
      const body = payload(scene, model, seed);
      if (omitDemo && scene.kind === "page") body.messages = messages({ ...scene.request, shown: [] });
      if (guide) body.messages = directed(body.messages);
      if (instruct) Object.assign(body, { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, presence_penalty: 1.5, repeat_penalty: 1 }, temperatureBody(scene.task));
      if (repeat) body.repeat_penalty = Number(repeat);
      const answer = await get("chat/completions", body);
      const elapsedMs = Math.round(performance.now() - start);
      const { message, finish_reason: finish } = answer.choices[0];
      const raw = message.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      const score = scene.evaluate(raw);
      const row = { model, seed, id, kind, guide, instruct, omitDemo, repeat, ...score, finish, elapsedMs, tokens: answer.usage?.completion_tokens, raw };
      appendFileSync(out, JSON.stringify(row) + "\n");
      console.log(model, seed, id, score.accepted ? "ok" : "rejected", Object.keys(score.checks).filter(k => !score.checks[k]).join(","), finish, elapsedMs);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

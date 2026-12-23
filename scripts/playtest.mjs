#!/usr/bin/env node
/*! Open Historia — a scripted campaign played by a real model, and its score © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Usage:
//   node scripts/playtest.mjs <out-folder> [--turns 4] [--days 30] [--endpoint http://127.0.0.1:8808/v1] [--model qwen3.5:9b]
//        [--from <data-folder> [--first-turn 2]]   go on from the game in a run's data folder, which is copied
//   OH_PLAYTEST_KEY=<key> when the model server needs one
//
// Plays the same new game with the same orders every time, so that a change to
// what the model is asked can be judged by numbers. The game's own server runs
// on a spare port with a data folder of its own inside <out-folder>: no saved
// game is read or written. The skips are the engine's own
// (simulateTimelineJump), run under Node as scripts/prompt-size.mjs runs them.
//
// Writes <out-folder>/report.json: every turn's events with what each recorded,
// and the score. The score is counted from what was recorded, never judged from
// the prose, except `claims`: events whose text says something material happened
// (CLAIMS below), the ones that ought to have recorded it.

import { spawn } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const out = args[0] && !args[0].startsWith("--") ? path.resolve(args[0]) : "";
if (!out) { console.error("Usage: node scripts/playtest.mjs <out-folder> [--turns 4] [--days 30] [--endpoint url] [--model name]"); process.exit(2); }
if (fs.existsSync(path.join(out, "data"))) { console.error(`${out} already holds a run: name a new folder.`); process.exit(2); }
const turns = Number(flag("turns", 4));
const days = Number(flag("days", 30));
const endpoint = flag("endpoint", "http://127.0.0.1:8808/v1");
const model = flag("model", "qwen3.5:9b");
const port = Number(flag("port", 3177));
const from = flag("from", "");
const firstTurn = Number(flag("first-turn", 1));
const ORIGIN = `http://127.0.0.1:${port}`;

// Orders whose outcome belongs on the map or in a ledger, two a turn.
const ORDERS = [
  ["Build a new naval base in Ushuaia", "Negotiate and sign a trade agreement with Chile"],
  ["Move an infantry brigade to Bahia Blanca", "Improve relations with Brazil through a presidential visit"],
  ["Open a nuclear research centre in Bariloche", "Sign a mutual defence treaty with Uruguay"],
  ["Replace the head of the central bank and announce a new economic strategy", "Protest British drilling near the Falkland Islands"],
];

const CLAIMS = /\b(sign(?:s|ed) (?:a|an|the)|treaty|agreement|pact|ratif|inaugurat|open(?:s|ed) (?:a|an|the|its)|construct|build(?:s|ing)?|built|deploy|redeploy|moves? (?:troops|forces|an?)|station(?:s|ed)|mobili[sz]|captur|seiz|annex|occup|resign|appoint|replac|sworn in|elected|impeach|sever(?:s|ed)|sanction|alliance|declares? war|ceasefire)/i;

// ---- The game's source under Node, as prompt-size.mjs runs it ----------------
const srcUrl = pathToFileURL(path.join(root, "src") + path.sep).href;
globalThis.__OH_PLAYTEST_ENV__ = { MODE: "production", DEV: false, PROD: true };
registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    if (result.url.startsWith(srcUrl) && result.url.endsWith(".json")) result.importAttributes = { ...result.importAttributes, type: "json" };
    return result;
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(srcUrl) || url.endsWith(".json")) return nextLoad(url, context);
    const result = nextLoad(url, { ...context, format: "module" });
    return { ...result, format: "module", source: String(result.source).replaceAll("import.meta.env", "globalThis.__OH_PLAYTEST_ENV__") };
  },
});
const stored = new Map();
const storage = {
  getItem: (key) => stored.get(String(key)) ?? null,
  setItem: (key, value) => { stored.set(String(key), String(value)); },
  removeItem: (key) => { stored.delete(String(key)); },
  clear: () => stored.clear(),
  key: (index) => [...stored.keys()][index] ?? null,
  get length() { return stored.size; },
};

const calls = [];
const realFetch = globalThis.fetch;
const gameFetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : input?.url ?? String(input), ORIGIN);
  if (url.origin === ORIGIN) return realFetch(url, init);
  if (!url.href.startsWith(endpoint)) throw new TypeError(`playtest: no network (${url.host})`);
  const call = { at: Date.now(), chars: String(init?.body ?? "").length };
  calls.push(call);
  const response = await realFetch(url, init);
  if (url.pathname.endsWith("/chat/completions")) {
    const copy = response.clone();
    call.done = copy.text().then((text) => { call.seconds = (Date.now() - call.at) / 1000; call.request = JSON.parse(init.body); call.answer = text; }, () => {});
  }
  return response;
};
globalThis.window = Object.assign(new EventTarget(), {
  location: { origin: ORIGIN, href: `${ORIGIN}/`, protocol: "http:", host: `127.0.0.1:${port}`, hostname: "127.0.0.1", port: String(port), pathname: "/", search: "", hash: "", toString: () => `${ORIGIN}/` },
  localStorage: storage, fetch: gameFetch, URL, Blob: globalThis.Blob,
});
URL.createObjectURL ??= () => "blob:playtest/none";
globalThis.self = globalThis.window;
globalThis.localStorage = storage;
globalThis.fetch = gameFetch;
const say = (text) => process.stdout.write(`${text}\n`);
if (!process.env.PLAYTEST_VERBOSE) for (const level of ["log", "info", "warn", "debug"]) console[level] = () => {};

// ---- A server and a new game of its own ---------------------------------------
fs.mkdirSync(path.join(out, "data"), { recursive: true });
if (from) fs.cpSync(path.resolve(from), path.join(out, "data"), { recursive: true });
const server = spawn(process.execPath, [path.join(root, "server/server.js")], {
  env: { ...process.env, PORT: String(port), OH_DATA_DIR: path.join(out, "data"), OH_PLAYTEST_KEY: "" }, stdio: "ignore",
});
process.on("exit", () => server.kill());
const api = async (route, method = "GET", body) => {
  const response = await realFetch(`${ORIGIN}${route}`, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response.json();
};
for (let tries = 0; ; tries += 1) {
  try { await api("/api/scenarios"); break; } catch (error) { if (tries > 60) throw error; await new Promise((done) => setTimeout(done, 500)); }
}
if (!from) {
  const created = await api("/api/games", "POST", { scenarioId: "default", name: "Playtest", setActive: true, gamePatch: { country: "Argentina", difficulty: "medium", language: "English" } });
  await api("/api/games/active", "PUT", { gameId: created.id ?? created.game?.id });
}

const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const { LOCAL_AI_STUDIO_TEMPLATE, addConnection, addEntry, getFallbackList, removeEntry } = await load("src/Game/AI/providerConfig.js");
storage.setItem("ai_gemini_default_chain_v3", "1");
const connectionId = addConnection({ ...LOCAL_AI_STUDIO_TEMPLATE, endpoint, apiKey: process.env.OH_PLAYTEST_KEY ?? "" });
for (const entry of getFallbackList()) removeEntry(entry.id);
addEntry({ connectionId, model });
const { simulateTimelineJump } = await load("src/Game/AI/gameplay.js");

// ---- Play ---------------------------------------------------------------------
const LEDGERS = ["relations", "agreements", "wars", "projects", "markers"];
const sizes = (world) => Object.fromEntries(LEDGERS.map((key) => [key, Array.isArray(world?.[key]) ? world[key].length : Object.keys(world?.[key] ?? {}).length]));
const opsOf = (event) => Object.entries(event.impacts ?? {}).filter(([key, value]) => key !== "actionIds" && Array.isArray(value) && value.length).map(([key, value]) => `${key}:${value.length}`);
const seen = new Set();
const played = [];
let before = sizes(await api("/api/runtime/json/world"));
const listAt = async (route) => { const value = await api(route).catch(() => []); return Array.isArray(value) ? value : []; };
for (const event of await listAt("/api/runtime/json/events")) seen.add(event.id);
for (let turn = firstTurn - 1; turn < firstTurn - 1 + turns; turn += 1) {
  const actions = await listAt("/api/runtime/json/actions");
  const orders = (ORDERS[turn % ORDERS.length]).map((text, index) => ({ id: `action-playtest-${turn}-${index}`, kind: "action", source: "manual", status: "planned", title: text, text, rawInput: text, createdAt: new Date().toISOString(), invitees: [], participants: [], chatStarter: "", suggestionTopic: "" }));
  await api("/api/runtime/json/actions", "PUT", [...actions, ...orders]);
  const firstCall = calls.length;
  const at = Date.now();
  let failure = "";
  let result = null;
  try { result = await simulateTimelineJump({ days }); } catch (error) { failure = String(error?.message ?? error); }
  const seconds = Math.round((Date.now() - at) / 1000);
  await Promise.all(calls.map((call) => call.done));
  const events = (result?.events ?? []).filter((event) => event.source === "ai" && !seen.has(event.id));
  for (const event of events) seen.add(event.id);
  const world = result?.world ?? {};
  const after = sizes(world);
  const after_actions = await listAt("/api/runtime/json/actions");
  played.push({
    turn: turn + 1, seconds, failure, fallback: result?.generation?.source === "fallback" ? result.generation.fallbackReason : "",
    date: result?.game?.gameDate, requests: calls.length - firstCall, ledgers: Object.fromEntries(LEDGERS.map((key) => [key, after[key] - before[key]])),
    ordersResolved: orders.filter((order) => after_actions.find((entry) => entry.id === order.id)?.status === "resolved").length,
    events: events.map((event) => ({ date: event.date, title: event.title, description: event.description, importance: event.importance, places: event.places ?? [], ops: opsOf(event), claims: CLAIMS.test(`${event.title} ${event.description}`) })),
  });
  before = after;
  // Written as the run goes, so that one cut short still shows what it was sent.
  fs.writeFileSync(path.join(out, "calls.json"), JSON.stringify(calls.map(({ done, ...call }) => call), null, 1));
  say(`turn ${turn + 1}: ${seconds}s, ${events.length} events, ops ${events.filter((event) => opsOf(event).length).length}, ledgers ${JSON.stringify(played.at(-1).ledgers)}, orders ${played.at(-1).ordersResolved}/2 ${failure || played.at(-1).fallback}`);
}

// ---- Score --------------------------------------------------------------------
const all = played.flatMap((turn) => turn.events);
const claiming = all.filter((event) => event.claims);
const share = (part, whole) => (whole ? Math.round((100 * part) / whole) : 0);
const score = {
  model, turns, days, events: all.length,
  recordedShare: share(all.filter((event) => event.ops.length).length, all.length),
  claimsRecordedShare: share(claiming.filter((event) => event.ops.length).length, claiming.length),
  claims: claiming.length,
  ledgerChanges: played.reduce((sum, turn) => sum + Object.values(turn.ledgers).reduce((total, value) => total + Math.max(0, value), 0), 0),
  ops: all.flatMap((event) => event.ops).reduce((counts, op) => { const [key, n] = op.split(":"); return { ...counts, [key]: (counts[key] ?? 0) + Number(n) }; }, {}),
  ordersResolved: `${played.reduce((sum, turn) => sum + turn.ordersResolved, 0)}/${turns * 2}`,
  cutOff: calls.filter((call) => /"finish_reason": ?"(?:length|error)"/.test(call.answer ?? "")).length,
  notMinorShare: share(all.filter((event) => event.importance !== "minor").length, all.length),
  withPlacesShare: share(all.filter((event) => event.places.length).length, all.length),
  fallbacks: played.filter((turn) => turn.fallback || turn.failure).length,
  secondsPerTurn: Math.round(played.reduce((sum, turn) => sum + turn.seconds, 0) / turns),
};
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ score, played }, null, 1));
say(JSON.stringify(score, null, 1));
process.exit(0);

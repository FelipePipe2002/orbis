// End-to-end up to fetch. All settings, requests and answers are synthetic.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { relayTargetAllowed, sanitizeRelayHeaders } from "../../../server/security.js";

const require = createRequire(import.meta.url);
const { createElement: h } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { outputFiles } = require("esbuild").buildSync({
  stdin: {
    contents: [
      'export * from "./src/Game/AI/providerConfig.js";',
      'export { callAI, listServerChatModels } from "./src/Game/AI/main.jsx";',
      'export { ApiSetupPrompt, saveSetupChoice } from "./src/Game/GameUI/apiSetupPrompt.jsx";',
      'export { ServerModelPicker, ZaiKeyHelp } from "./src/Game/GameUI/ServerModelPicker.jsx";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL("../../..", import.meta.url)),
  },
  bundle: true, platform: "node", format: "cjs", write: false,
  loader: { ".js": "jsx", ".jsx": "jsx", ".css": "empty" },
  jsx: "automatic", external: ["react", "react-dom"], logLevel: "error",
  define: { "import.meta.env": "testEnv" },
});
const start = new Function("require", "module", "exports", "testEnv", outputFiles[0].text);
const base = "https://api.z.ai/api/paas/v4";
const key = "dummy-standard-test-only";
const other = "https://other.invalid/v1";
const history = [{ role: "user", parts: [{ text: "Who arrived?" }] }];
const tool = { name: "report", description: "Report the arrival.", schema: {
  type: "object", properties: { name: { type: "string" } }, required: ["name"],
} };
const answer = (content) => Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] });
const stream = (...deltas) => new Response(deltas.map(delta =>
  'data: ' + JSON.stringify({ choices: [{ index: 0, delta }] }) + '\n\n').join("") + 'data: [DONE]\n\n',
{ headers: { "content-type": "text/event-stream" } });

// The engine caches the availability of the local relay at module load.
function fixture(host = "https://game.invalid", web = host !== "http://localhost", native = false) {
  const store = new Map([["ai_gemini_default_chain_v3", "1"]]);
  const calls = [];
  const results = [];
  globalThis.localStorage = {
    getItem: name => store.get(name) ?? null,
    setItem: (name, value) => store.set(name, String(value)),
    removeItem: name => store.delete(name),
    key: index => [...store.keys()][index] ?? null,
    get length() { return store.size; },
  };
  globalThis.window = {
    location: new URL(host), addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  const pluginCalls = [];
  if (native) window.Capacitor = { Plugins: { CapacitorHttp: { request: req => pluginCalls.push(req) } } };
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).startsWith("/") && !String(url).includes("/ai/relay") && !init.headers?.Authorization) return Response.json({});
    calls.push({ url, ...init, body: init.body ? JSON.parse(init.body) : null });
    const value = results.shift();
    assert.ok(value, "Unexpected request to " + url);
    if (value instanceof Error) throw value;
    return value;
  };
  const module = { exports: {} };
  start(require, module, module.exports, { BASE_URL: "/", MODE: "test", VITE_OH_WEB: web, VITE_OH_NATIVE: native });
  const api = module.exports;
  return {
    api, calls, results, store, pluginCalls,
    setup: opts => api.saveSetupChoice("custom", { provider: "zai", endpoint: other, apiKey: key, ...opts }),
    run: opts => api.callAI("Write a report.", history, { retries: 1, ...opts }),
  };
}

test("a new connection cannot show Ready while a required field is missing", () => {
  const { api } = fixture();
  assert.equal(api.entrySetupHint({ provider: "zai", apiKey: " " }), "Paste an API key first");
  assert.equal(api.entrySetupHint({ provider: "zai", apiKey: key }), "");
  assert.equal(api.entrySetupHint({ provider: "openai-compatible" }), "Enter the server endpoint first");
  assert.equal(api.entrySetupHint({ provider: "openai-compatible", endpoint: "http://localhost" }), "");
  assert.equal(api.entrySetupHint({ provider: "agent" }), "");
});

test("Z.ai setup is easy to reach but never the default, and discovery requires a deliberate click", () => {
  const { api, calls, setup } = fixture();
  const first = api.getResolvedFallbackList()[0];
  assert.equal(first.provider, "gemini");
  assert.match(render(h(api.ApiSetupPrompt)), /data-setup-action="zai"[^>]*>Set up Z.ai with GLM-5.3-Flash/);
  assert.match(render(h(api.ApiSetupPrompt, { initialChoice: "custom" })), /option value="zai"/);
  assert.match(render(h(api.ZaiKeyHelp)), /https:\/\/z.ai\/manage-apikey\/apikey-list/);
  const picker = apiKey => render(h(api.ServerModelPicker, { provider: "zai", endpoint: other, apiKey }));
  assert.match(picker(""), /disabled=""[^>]*>Load models from Z.ai/);
  assert.doesNotMatch(picker(key), /disabled|dummy-standard/);
  assert.throws(() => setup({ apiKey: "" }), /Paste an API key/);
  setup();
  const [chosen, previous] = api.getResolvedFallbackList();
  assert.equal(chosen.provider, "zai");
  assert.equal(chosen.model, "glm-5.3-flash");
  assert.equal(chosen.endpoint, "");
  assert.deepEqual(previous, first);
  setup();
  assert.equal(api.getResolvedFallbackList().filter(entry => entry.provider === "zai").length, 1);
  assert.deepEqual(calls, []);
});

test("moving between providers keeps each service's key and clears another service's model and overrides", () => {
  const { api, setup } = fixture();
  const custom = setup({ provider: "openai-compatible", model: "custom/model", apiKey: "dummy-custom" });
  const sibling = api.addEntry({ connectionId: custom.connectionId, model: "sibling-model" });
  const zai = setup({ model: "glm-other" });
  const get = id => api.getResolvedFallbackList().find(entry => entry.id === id);
  const old = get(sibling);
  api.updateEntry(custom.entryId, { customParamsOverride: '{"private":true}', structuredMode: "json_schema" });
  api.chooseConnectionProvider(custom.connectionId, "zai", custom.entryId);
  const moved = get(custom.entryId);
  assert.equal(moved.connectionId, zai.connectionId);
  assert.equal(moved.apiKey, key);
  assert.equal(moved.model, "glm-5.3-flash");
  assert.equal(moved.structuredMode, "auto");
  assert.equal(moved.customParams, "");
  assert.deepEqual(get(sibling), old);
  api.updateEntry(custom.entryId, { connectionId: custom.connectionId });
  assert.equal(get(custom.entryId).apiKey, "dummy-custom");
  assert.equal(get(custom.entryId).endpoint, other);
  assert.equal(get(custom.entryId).model, "");
  assert.equal(get(zai.entryId).model, "glm-other");
  api.chooseConnectionProvider(zai.connectionId, "openai-compatible");
  assert.equal(get(zai.entryId).apiKey, "");
  assert.equal(get(zai.entryId).endpoint, "");
});

// Check the outer destination as well as the request the provider receives.
function wire(call, desktop) {
  assert.equal(call.redirect, "error");
  if (!desktop) {
    assert.equal(call.credentials, "omit");
    return call;
  }
  assert.equal(call.url, "/api/ai/relay");
  assert.equal(call.method, "POST");
  assert.equal(call.headers.Authorization, undefined);
  const { url, method, headers, payload } = call.body;
  assert.equal(relayTargetAllowed(new URL(url)).allowed, true);
  return { url, method, headers: sanitizeRelayHeaders(headers), body: payload };
}

for (const host of ["https://game.invalid", "http://localhost"]) {
  const desktop = host === "http://localhost";
  test(host + " lists chat models only on the fixed HTTPS endpoint with a key", async () => {
    const { api, calls, results } = fixture(host);
    const list = apiKey => api.listServerChatModels({ provider: "zai", endpoint: other, apiKey });
    await assert.rejects(list(""), /API key/);
    await assert.rejects(list("bad\nkey"), /API key/);
    assert.equal(calls.length, 0);
    results.push(Response.json({ data: [{ id: "glm-5.3-flash" }, { id: "paint", type: "image" }, { id: other }] }));
    assert.deepEqual((await list(key)).map(model => model.id), ["glm-5.3-flash"]);
    assert.equal(calls.length, 1);
    const listed = wire(calls[0], desktop);
    assert.equal(listed.url, base + "/models");
    assert.equal(listed.method, "GET");
    assert.equal(listed.headers.Authorization, "Bearer " + key);
    results.push(Response.json({ error: { message: key } }, { status: 401 }));
    await assert.rejects(list(key), error => error.status === 401 && !error.message.includes(key));
  });

  test(host + " streams chat without reasoning and accepts both buffered and streamed JSON", async () => {
    const { api, calls, results, setup, run } = fixture(host);
    setup();
    const report = '{"name":"Ada"}';
    results.push(stream({ reasoning_content: "hidden" }, { content: "A" }, { content: "da" }),
      answer(report), stream({ reasoning_content: "hidden" }, { content: report }));
    const parts = [];
    assert.equal(await run({ onChunk: text => parts.push(text) }), "Ada");
    assert.equal(parts.join(""), "Ada");
    const chat = wire(calls[0], desktop).body;
    assert.equal(chat.max_tokens, 16384);
    assert.equal(chat.reasoning_effort, "high");
    assert.equal(chat.response_format, undefined);
    api.setReasoningEnabled(false);
    for (const maxTokens of [2048, 20000]) {
      const result = await run({ tool, maxTokens, promptCacheKey: "ignored" });
      assert.deepEqual(JSON.parse(result.rawText), { name: "Ada" });
      const { body } = wire(calls.at(-1), desktop);
      assert.equal(body.max_tokens, maxTokens + 8192);
      assert.equal(body.reasoning_effort, "low");
      assert.deepEqual(body.response_format, { type: "json_object" });
      assert.equal(body.tools, undefined);
      assert.match(body.messages[0].content, /\[Answer Format\][\s\S]*"name": string/);
      assert.doesNotMatch(body.messages[0].content, /<<<JSON>>>/);
    }
    assert.equal(calls.length, 3);
    for (const call of calls.map(request => wire(request, desktop))) {
      assert.equal(call.url, base + "/chat/completions");
      assert.equal(call.method, "POST");
      assert.equal(call.headers.Authorization, "Bearer " + key);
      assert.equal(call.body.model, "glm-5.3-flash");
      assert.equal(call.body.stream, true);
      assert.equal(call.body.thinking.type, "enabled");
      assert.doesNotMatch(JSON.stringify(call.body), /dummy-standard|prompt_cache_key|enable_thinking|other.invalid/);
    }
  });
}

test("custom limits and model are respected while unsupported fields cannot replace the conversation", async () => {
  const { api, calls, results, setup, run } = fixture();
  const { entryId } = setup({ model: "glm-other" });
  api.updateEntry(entryId, { structuredMode: "json_schema", customParamsOverride: JSON.stringify({
    max_tokens: 1200, model: "hijacked", temperature: 1.6, top_p: 0, reasoning_effort: "medium",
    stream: false, endpoint: other, messages: [], response_format: { type: "text" },
  }) });
  results.push(answer('{"name":"Ada"}'));
  await run({ tool, maxTokens: 8192 });
  const { body } = calls[0];
  assert.equal(body.model, "glm-other");
  assert.equal(body.max_tokens, 1200);
  assert.equal(body.temperature, 1);
  assert.equal(body.top_p, 0.01);
  assert.equal(body.reasoning_effort, "high");
  assert.equal(body.stream, true);
  assert.equal(body.endpoint, undefined);
  assert.equal(body.messages.at(-1).content, "Who arrived?");
  assert.equal(body.response_format.type, "json_object");
});

test("a function request uses auto choice and falls directly back to JSON if refused", async () => {
  const { api, calls, results, setup, run } = fixture();
  const { entryId } = setup();
  api.updateEntry(entryId, { structuredMode: "tool" });
  results.push(Response.json({ error: { message: "unsupported tools" } }, { status: 400 }), answer('{"name":"Ada"}'));
  assert.equal((await run({ tool })).rawText, '{"name":"Ada"}');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.tool_choice, "auto");
  assert.equal(calls[0].body.tool_stream, true);
  assert.equal(calls[1].body.response_format.type, "json_object");
  assert.equal(calls[1].body.tool_stream, undefined);
});

test("a simulation lookup carries its answer to the final JSON round without repeating the lookup", async () => {
  const { calls, results, setup, run } = fixture();
  setup();
  const fn = { name: "arrivals", arguments: "{}" };
  results.push(stream({ tool_calls: [{ index: 0, id: "arr1", type: "function", function: fn }] }),
    answer('{"name":"Ada"}'));
  const lookedUp = [];
  const response = await run({
    tool,
    lookups: {
      tools: [{ name: "arrivals", description: "List arrivals.", schema: { type: "object", properties: {} } }],
      maxRounds: 1,
      execute(name) { lookedUp.push(name); return { people: ["Ada"] }; },
    },
  });
  assert.deepEqual(lookedUp, ["arrivals"]);
  assert.deepEqual(JSON.parse(response.rawText), { name: "Ada" });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].body.tools.map(item => item.function.name), ["report", "arrivals"]);
  assert.equal(calls[0].body.tool_stream, true);
  const final = calls[1].body;
  assert.equal(final.max_tokens, 16384);
  assert.equal(final.response_format.type, "json_object");
  assert.equal(final.tools, undefined);
  assert.equal(final.messages.at(-1).tool_call_id, "arr1");
  assert.match(final.messages.at(-1).content, /Ada/);
});

test("a local model path and a third-party model prefix are rejected before any remote request", async () => {
  for (const model of ["models/private.gguf", "z-ai/glm-5.3-flash"]) {
    const { api, calls, setup, run } = fixture();
    api.clearFallbackList();
    setup({ model });
    await assert.rejects(run());
    assert.deepEqual(calls, []);
  }
});

test("a reasoning-only chat is never displayed as the reply or retried without a cap", async () => {
  for (const streaming of [false, true]) {
    const { api, calls, results, setup, run } = fixture();
    api.clearFallbackList();
    setup();
    const message = { reasoning_content: "Unfinished private thought", reasoning: "Unfinished private thought" };
    results.push(streaming ? stream(message) : Response.json({ choices: [{ message, finish_reason: "length" }] }));
    const shown = [];
    await assert.rejects(run(streaming ? { onChunk: text => shown.push(text) } : {}), error =>
      !error.message.includes(message.reasoning_content));
    assert.equal(calls.length, 1);
    assert.deepEqual(shown, []);
  }
});

test("a browser refusal gives actionable help and never forwards the key to a public, LAN, localhost web or native proxy", async () => {
  for (const [host, web, native] of [
    ["https://game.invalid", true], ["http://localhost", true], ["https://localhost", true, true],
    ["http://192.168.1.25", false], ["https://game.invalid", false],
  ]) {
    const { api, calls, results, setup, run, pluginCalls } = fixture(host, web, native);
    setup();
    results.push(new TypeError("Failed to fetch"), new TypeError("Failed to fetch"));
    await assert.rejects(run(), /browser could not reach Z.ai.*Orbis desktop app/);
    assert.equal(calls.length, 1);
    assert.equal(wire(calls[0], false).url, base + "/chat/completions");
    await assert.rejects(api.listServerChatModels({ provider: "zai", apiKey: key }), /Orbis desktop app/);
    assert.equal(calls.length, 2);
    assert.equal(wire(calls[1], false).url, base + "/models");
    assert.deepEqual(pluginCalls, []);
  }
});

test("the desktop makes one local request and does not replay a failed relay request directly", async () => {
  const { api, calls, results, setup, run } = fixture("http://127.0.0.1:3000", false);
  api.clearFallbackList();
  setup();
  results.push(new TypeError("Failed to fetch"), answer("Should not be retried"));
  await assert.rejects(run());
  assert.equal(calls.length, 1);
  assert.equal(wire(calls[0], true).url, base + "/chat/completions");
});

test("a key echoed by an HTTP refusal stays out of the visible failure and fallback state", async () => {
  const { api, results, setup, run } = fixture();
  api.clearFallbackList();
  const { entryId } = setup();
  results.push(Response.json({ error: { message: "Bad API key " + key } }, { status: 401 }));
  await assert.rejects(run(), error => !error.message.includes(key) && !JSON.stringify(error).includes(key));
  assert.ok(!JSON.stringify(api.getEntryStatus(entryId)).includes(key));
});

/*! Orbis — model choices at the request boundary, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/roleRequests.test.js
// Exercise the same browser code as the game with a fresh, synthetic world
// and storage per test. Every request ends at the in-memory fetch below.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { outputFiles } = require("esbuild").buildSync({
  stdin: {
    contents: [
      'export * from "./src/Game/AI/providerConfig.js";',
      'export { callAI, embedWithServer, listServerChatModels, listServerModels, providerSupportsBatch } from "./src/Game/AI/main.jsx";',
      'export { createEmbeddingEngine, embeddingModelFrom } from "./src/Game/AI/vectorReader.js";',
      'export { isCharacterGameCached, JSON_URLS, primeJson } from "./src/runtime/assets.js";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL("../../..", import.meta.url)),
  },
  bundle: true, platform: "node", format: "cjs", write: false,
  loader: { ".js": "jsx", ".jsx": "jsx", ".css": "empty" },
  jsx: "automatic", external: ["react", "react-dom"], logLevel: "error",
  define: { "import.meta.env": "testEnv" },
});
const start = new Function("require", "module", "exports", "testEnv", "globalThis", "window", "localStorage", "fetch", outputFiles[0].text);

function fixture() {
  const store = new Map();
  const localStorage = {
    getItem: name => store.get(name) ?? null,
    setItem: (name, value) => store.set(name, String(value)),
    removeItem: name => store.delete(name),
    key: index => [...store.keys()][index] ?? null,
    get length() { return store.size; },
  };
  const window = {
    location: new URL("https://game.invalid"), localStorage,
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  const calls = [];
  const fetch = async (url, init = {}) => {
    const body = init.body && JSON.parse(init.body);
    calls.push({ url, method: init.method, key: init.headers?.Authorization, body });
    if (url.endsWith("/models")) return Response.json({ data: [
      { id: "base-chat", type: "chat", loaded: true }, { id: "portrait", type: "image" },
      { id: "qwen3-embedding", type: "embedding", loaded: true }, { id: "extra-embed", type: "embedding" },
    ] });
    if (body?.model === "retired") {
      return Response.json({ detail: "No text/vision model called 'retired'. Available: base-chat" }, { status: 404 });
    }
    if (body?.model === "missing") {
      return Response.json({ error: { message: "Model not found", code: "model_not_found" } }, { status: 404 });
    }
    if (url.endsWith("/chat/completions")) return Response.json({
      choices: [{ message: { content: "Reply from " + body.model }, finish_reason: "stop" }],
    });
    if (url.endsWith("/embeddings")) return Response.json({
      model: body.model, data: body.input.map((_, index) => ({ index, embedding: [1, index] })).reverse(),
    });
    assert.fail("Unexpected request to " + url);
  };
  const module = { exports: {} };
  const scope = Object.create(globalThis, { localStorage: { value: localStorage }, window: { value: window }, fetch: { value: fetch } });
  start(require, module, module.exports, { BASE_URL: "/", MODE: "test", VITE_OH_WEB: true }, scope, window, localStorage, fetch);
  const api = module.exports;
  api.primeJson(api.JSON_URLS.game, { country: "Aland" });
  const world = person => api.primeJson(api.JSON_URLS.world, person ? { person: { name: "Ada" } } : {});
  world(false);
  api.clearFallbackList();
  const studio = { ...api.LOCAL_AI_STUDIO_TEMPLATE, apiKey: "fake-studio" };
  const connectionId = api.addConnection(studio);
  api.addEntry({ connectionId, model: "base-chat" });
  const run = taskKey => api.callAI("Answer briefly.", [{ role: "user", parts: [{ text: "Who arrived?" }] }], { taskKey, retries: 1 });
  return { api, calls, connectionId, run, studio, world };
}

test("chat roles select the model on the wire, including shared tasks when the player changes games", async () => {
  const { api, calls, connectionId, run, studio, world } = fixture();
  for (const role of ["character", "government", "advisor", "diplomacy", "scenes", "gameMaster", "translation"]) {
    api.setRoleModel(role, "chat", { connectionId, model: role + "-chat" });
  }
  const expectModel = async (task, model) => {
    assert.equal(api.firstModelForTask(task, api.isCharacterGameCached()).model, model);
    assert.equal(await run(task), "Reply from " + model);
    const { body, key, url } = calls.at(-1);
    assert.equal(url, studio.endpoint + "/chat/completions");
    assert.equal(key, "Bearer fake-studio");
    assert.equal(body.model, model);
    assert.equal(body.think, false);
  };
  await expectModel("jumpForward", "government-chat");
  await expectModel("advisor", "advisor-chat");
  await expectModel("chatActions", "diplomacy-chat");
  world(true);
  await expectModel("jumpForward", "character-chat");
  await expectModel("autoJumpForward", "character-chat");
  await expectModel("personTalk", "character-chat");
  await expectModel("countryBriefing", "advisor-chat");
  await expectModel("interactiveExecutor", "scenes-chat");
  await expectModel("gameMaster", "gameMaster-chat");
  await expectModel("scenarioTranslation", "translation-chat");
  world(false);
  await expectModel("jumpForward", "government-chat");
  api.setRoleModel("default", "chat", { connectionId, model: "shared-chat" });
  api.setRoleModel("government", "chat", null);
  await expectModel("jumpForward", "shared-chat");
  await expectModel("advisor", "advisor-chat");
  assert.deepEqual(api.getFallbackList().map(entry => entry.model), ["base-chat"]);
});

test("individual task overrides and batch preflight agree with the role, and a missing model falls back once", async () => {
  const { api, calls, connectionId, run, world } = fixture();
  const other = api.addConnection({ provider: "anthropic", apiKey: "fake-batch" });
  const entryId = api.addEntry({ connectionId: other, model: "batch-model" });
  api.setRoleModel("government", "chat", { entryId });
  api.setRoleModel("character", "chat", { connectionId, model: "missing" });
  assert.equal(api.providerSupportsBatch("jumpForward"), true);
  world(true);
  assert.equal(api.providerSupportsBatch("jumpForward"), false);
  world(false);
  api.setTaskPick("jumpForward", api.getFallbackList()[0].id);
  assert.equal(api.providerSupportsBatch("jumpForward"), false);
  assert.equal(await run("jumpForward"), "Reply from base-chat");
  assert.equal(await run("personPages"), "Reply from base-chat");
  assert.deepEqual(calls.map(call => call.body.model), ["base-chat", "missing", "base-chat"]);
  assert.equal(api.getRoleModels().character.chat.model, "missing");
});

test("Studio discovery keeps chat and embedding models separate, and a named model overrides automatic discovery", async () => {
  const { api, calls, connectionId, studio } = fixture();
  const models = await api.listServerModels(studio);
  assert.deepEqual(models.chat, [{ id: "base-chat", loaded: true }]);
  assert.deepEqual(models.embeddings, [{ id: "qwen3-embedding", loaded: true }, { id: "extra-embed", loaded: false }]);
  assert.deepEqual(await api.listServerChatModels(studio), models.chat);
  assert.equal(calls[0].url, studio.endpoint + "/models");
  assert.equal(calls[0].key, "Bearer fake-studio");
  const input = ["First event", "Second event"];
  const embed = () => api.embedWithServer(input, { route: api.getEmbeddingRoute("advisor"), choose: api.embeddingModelFrom });
  assert.equal((await embed()).model.id, "qwen3-embedding");
  api.setRoleModel("advisor", "embedding", { connectionId, model: "extra-embed" });
  const result = await embed();
  assert.deepEqual(result.vectors.map(vector => [...vector]), [[1, 0], [1, 1]]);
  const posts = calls.filter(call => call.method === "POST");
  assert.deepEqual(posts.map(call => call.body.model), ["qwen3-embedding", "extra-embed"]);
  for (const post of posts) {
    assert.equal(post.url, studio.endpoint + "/embeddings");
    assert.equal(post.key, "Bearer fake-studio");
    assert.deepEqual(post.body.input, input);
  }
  api.setRoleModel("advisor", "embedding", "builtin");
  const count = calls.length;
  assert.equal(await embed(), null);
  assert.equal(calls.length, count);
});

test("a separate local embedding server uses its own key and a failed request stays on device", async () => {
  const { api, calls } = fixture();
  const endpoint = "http://127.0.0.1:9090/v1";
  const connectionId = api.addConnection({ provider: "openai-compatible", endpoint, apiKey: "fake-vectors" });
  api.setRoleModel("character", "embedding", { connectionId, model: "missing" });
  const engine = api.createEmbeddingEngine({
    getEmbeddingRoute: api.getEmbeddingRoute, embedWithServer: api.embedWithServer,
    carried: async texts => texts.map(() => new Float32Array([0, 1])),
  });
  const model = await engine.reader.read(["A short diary entry"], { role: "character" });
  assert.equal(model.id, "carried");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, endpoint + "/embeddings");
  assert.equal(calls[0].key, "Bearer fake-vectors");
  assert.equal(calls[0].body.model, "missing");
});

test("changing a local connection to a remote endpoint cannot send it an embedding request", async () => {
  const { api, connectionId, calls } = fixture();
  api.setRoleModel("government", "embedding", { connectionId, model: "extra-embed" });
  const route = api.getEmbeddingRoute("government");
  assert.equal(route.mode, "server");
  const endpoint = "https://remote.invalid/v1";
  api.updateConnection(connectionId, { endpoint });
  assert.equal(api.getEmbeddingRoute("government").mode, "builtin");
  // The transport protects the text even if a caller supplies the remote
  // address directly, bypassing the settings resolver.
  const remote = { ...route, connection: { ...route.connection, endpoint } };
  assert.equal(await api.embedWithServer(["A government record"], { route: remote }), null);
  assert.deepEqual(calls, []);
});

test("a removed Studio model points to the model choice and replacing it clears Unusable", async () => {
  const { api, run, calls } = fixture();
  const [{ id }] = api.getFallbackList();
  api.updateEntry(id, { model: "retired" });
  await assert.rejects(run("jumpForward"));
  const { status, reason } = api.getEntryStatus(id);
  assert.equal(status, "unusable");
  assert.equal(reason, "model not found (404)");
  api.updateEntry(id, { model: "base-chat" });
  assert.equal(api.getEntryStatus(id).status, "ready");
  assert.equal(await run("jumpForward"), "Reply from base-chat");
  assert.deepEqual(calls.map(call => call.body.model), ["retired", "base-chat"]);
});

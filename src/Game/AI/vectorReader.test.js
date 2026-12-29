/*! Open Historia — embedding routes and session caches © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { CARRIED, createEmbeddingEngine, embeddingModelFor, nearestTo } from "./vectorReader.js";

const route = (id, model = "my-embedder") => ({ mode: "server", id, model });

test("changing roles or editing a route never reuses another server's vectors, even on a full cache hit", async () => {
  const routes = { character: route("a"), advisor: route("b"), government: { id: "builtin", mode: "builtin" } };
  const calls = [];
  const { reader } = createEmbeddingEngine({
    getEmbeddingRoute: role => routes[role],
    embedWithServer: async (texts, { route }) => {
      calls.push([route.id, texts]);
      return { model: { id: route.model }, vectors: texts.map(() => route.id === "a" ? [0, 10] : [3, 4]) };
    },
    carried: async texts => texts.map(() => [-1, 0]),
  });
  const first = await reader.read(["same"], { role: "character" });
  const other = await reader.read(["same"], { role: "advisor" });
  assert.notEqual(first.id, other.id);
  assert.deepEqual([...reader.vectorOf(first, "same")], [0, 1]);
  assert.deepEqual(reader.vectorOf(other, "same"), Float32Array.from([0.6, 0.8]));
  assert.equal(await reader.read(["same"], { role: "government" }), CARRIED);
  assert.equal(await reader.read(["same"], { role: "character" }), first);
  routes.character = route("c", "another-embedder");
  assert.notEqual((await reader.read(["same"], { role: "character" })).id, first.id);
  assert.deepEqual(calls, [["a", ["same"]], ["b", ["same"]], ["c", ["same"]]]);
});

test("the page and its question use the same role, with Qwen's question format only for Qwen", async () => {
  const calls = [];
  const { reader, indexFor } = createEmbeddingEngine({
    getEmbeddingRoute: role => role === "character"
      ? route("local", "Qwen3-Embedding-0.6B")
      : { mode: "auto", id: "auto" },
    embedWithServer: async (texts, { route, choose }) => {
      calls.push([route.id, ...texts]);
      if (route.mode === "auto") {
        assert.equal(choose([{ id: "my-embedder", type: "embedding" }]), null);
        return null;
      }
      return { model: { id: route.model }, vectors: texts.map(() => [0, 1]) };
    },
    carried: async texts => texts.map(() => [1, 0]),
  });
  const docs = [{ text: "A promise" }];
  assert.equal((await nearestTo(reader, "Where?", docs, { role: "character", what: "Find the scene" }))[0].text, docs[0].text);
  assert.deepEqual(calls, [["local", "A promise"], ["local", "Instruct: Find the scene\nQuery: Where?"]]);
  assert.equal(await reader.read(["A promise"], { role: "advisor" }), CARRIED);
  assert.equal(indexFor("advisor"), null, "automatic indexing stays on this device");
  assert.equal(embeddingModelFor("my-embedder").asks("Find the scene"), "");
  assert.equal(embeddingModelFor("my-embedder").same, CARRIED.same);
});

test("a missing, malformed or wrong-model reply falls back without caching a bad vector", async () => {
  const selected = route("local");
  for (const answer of [
    null,
    { model: { id: "other" }, vectors: [[1], [1]] },
    ...[[[1]], [[0], [1]], [[NaN], [1]], [[1], [0, 1]]].map(vectors => ({ model: { id: selected.model }, vectors })),
  ]) {
    let broken = true;
    const { reader } = createEmbeddingEngine({
      getEmbeddingRoute: () => selected,
      embedWithServer: async () => broken ? answer : { model: { id: selected.model }, vectors: [[1], [1]] },
      carried: async texts => texts.map(() => [1, 0]),
    });
    assert.equal(await reader.read(["one", "two"]), CARRIED);
    broken = false;
    assert.notEqual(await reader.read(["one", "two"]), CARRIED);
  }
});

test("a server failing on the query never mixes its document vectors with the bundled question", async () => {
  const seen = [];
  const { reader } = createEmbeddingEngine({
    getEmbeddingRoute: () => route("local", "Qwen3-Embedding"),
    embedWithServer: async (texts, { route }) => {
      if (texts[0].startsWith("Instruct:")) throw new Error("server stopped");
      return { model: { id: route.model }, vectors: [[1, 0]] };
    },
    carried: async texts => {
      seen.push(...texts);
      return texts.map(() => [0, 1]);
    },
  });
  const found = await nearestTo(reader, "Where?", [{ text: "A promise" }]);
  assert.equal(found[0].text, "A promise");
  assert.deepEqual(seen, ["A promise", "Where?"]);
});

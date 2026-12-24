/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { createTales, earlierOf, embeddingModelFrom } from "./retoldEvents.js";
import { withoutRetold } from "./localConsequences.js";

const event = (title, date, extra = {}) => ({ title, date, description: "", ...extra });
const G20 = event("G20 Leaders Meet at Doral Near Miami", "2026-11-05");
const AGAIN = event("The World's Richest Gather in Florida", "2026-12-14");
const COLUMNS = event("Egyptian Columns Cross the Border", "2026-10-16");
const DEEPER = event("Egyptian Columns Advance Deep", "2026-11-23");
// A fake model: what an event is about, as an angle.
const ANGLES = new Map([[G20.title, 0], [AGAIN.title, 0.3], [COLUMNS.title, 2], [DEEPER.title, 2.5]]);
const vectorOf = (text) => { const angle = ANGLES.get(text) ?? 4; return Float32Array.from([Math.cos(angle), Math.sin(angle)]); };
const QWEN = { id: "qwen3-embedding:0.6b", same: 0.905 };
const server = (calls = []) => async (texts) => { calls.push(texts); return { model: QWEN, vectors: texts.map(vectorOf) }; };

test("only a model whose figures were measured is asked", () => {
  const found = embeddingModelFrom([{ id: "qwen3.5:9b", type: "chat" }, { id: "nomic-embed-text:latest", type: "embedding" }, { id: "qwen3-embedding:0.6b", type: "embedding" }]);
  assert.deepEqual([found.id, found.same], [QWEN.id, QWEN.same]);
  assert.equal(embeddingModelFrom([{ id: "nomic-embed-text:latest", type: "embedding" }]), null);
  assert.equal(embeddingModelFrom(undefined), null);
});

test("one story in other words is one story, its next step another, and what comes round every year is news", async () => {
  const sameTale = await createTales({ ask: server(), carried: () => assert.fail("not needed") }).compare([G20, AGAIN, COLUMNS, DEEPER]);
  assert.deepEqual([sameTale(AGAIN, G20), sameTale(DEEPER, COLUMNS), sameTale(G20, COLUMNS)], [true, false, false]);
  assert.equal(sameTale({ ...AGAIN, date: "2027-11-05" }, G20), false);
  assert.equal(sameTale(event("Unread", "2026-12-01"), G20), false);
  assert.deepEqual(withoutRetold([AGAIN, DEEPER], [G20, COLUMNS], { least: 0, sameTale }).retold, [AGAIN.title]);
  assert.deepEqual(withoutRetold([{ ...AGAIN, impacts: { actionIds: ["order-1"] } }], [G20], { least: 0, sameTale }).retold, [], "an order is owed its outcome");
});

test("an event is read once", async () => {
  const calls = [];
  const tales = createTales({ ask: server(calls), carried: () => [] });
  await tales.compare([G20, COLUMNS]);
  await tales.compare([G20, COLUMNS, AGAIN]);
  assert.deepEqual(calls, [[G20.title, COLUMNS.title], [AGAIN.title]]);
});

test("without a server's model the game's own is asked, and is held to more", async () => {
  for (const ask of [async () => null, async () => { throw new Error("404"); }]) {
    const sameTale = await createTales({ ask, carried: async (texts) => texts.map(vectorOf) }).compare([G20, AGAIN, { ...G20, title: AGAIN.title }]);
    assert.equal(sameTale(AGAIN, G20), false, "0.955 is not enough for it");
  }
  // A server that stops answering: its vectors are not held against the other model's.
  let up = true;
  const tales = createTales({ ask: async (texts) => { if (!up) throw new Error("gone"); return { model: QWEN, vectors: texts.map(vectorOf) }; }, carried: async (texts) => texts.map(() => Float32Array.from([1, 0])) });
  await tales.compare([G20, AGAIN]);
  up = false;
  assert.equal((await tales.compare([G20, AGAIN, COLUMNS]))(COLUMNS, G20), true, "all three were read by the one that is left");
});

test("nothing it does fails a turn", async () => {
  const broken = createTales({ ask: async () => { throw new Error("no"); }, carried: async () => { throw new Error("no worker"); } });
  assert.equal((await broken.compare([G20, AGAIN]))(AGAIN, G20), false);
  const slow = createTales({ ask: () => new Promise(() => {}), carried: async () => [], waitMs: 20 });
  assert.equal((await slow.compare([G20, AGAIN]))(AGAIN, G20), false);
  const half = createTales({ ask: async (texts) => ({ model: QWEN, vectors: [vectorOf(texts[0])] }), carried: async () => [] });
  assert.equal((await half.compare([G20, AGAIN]))(AGAIN, G20), false);
});

test("the latest are what a new one could be telling again", () => {
  assert.deepEqual(earlierOf([event("Old", "2025-01-01"), G20, { title: "" }, AGAIN]).map(({ title }) => title), [G20.title, AGAIN.title]);
  assert.deepEqual(earlierOf(undefined), []);
});

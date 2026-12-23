/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildCabinetRequest, ordersWanted, readCabinet } from "./localCabinet.js";

test("a government gives a few orders, about what lies on its table", () => {
  assert.deepEqual([1, 7, 30].map(ordersWanted), [1, 2, 3]);
  const { tool, systemPrompt, userMessage } = buildCabinetRequest({ country: "Argentina", leader: "Javier Milei", matters: ["The streets want bread", "The streets want bread", "Port strike"], lately: ["Cut a tax"], count: 2, from: "2026-07-15", to: "2026-07-22" });
  assert.deepEqual(Object.keys(tool.schema.properties), ["order1", "order2"]);
  assert.equal(tool.schema.properties.order1.properties.about.enum.length, 3, "each matter once, and one of its own");
  assert.match(systemPrompt, /led by Javier Milei/);
  assert.match(systemPrompt, /Ordered lately, and not again:\n- Cut a tax/);
  assert.match(userMessage, /Port strike/);
});

test("an order given before, given twice or without a measure is none", () => {
  const order = "Pay the port workers a bonus of 40,000 pesos out of the customs fund.";
  const read = readCabinet({ order1: { title: "Pay the port workers", order }, order2: { title: "pay the port workers", order }, order3: { title: "Cut a tax", order }, order4: { title: "Think", order: "Think." } }, { toldBefore: (title) => title === "Cut a tax" });
  assert.deepEqual(read, [{ title: "Pay the port workers", text: order }]);
  assert.deepEqual(readCabinet(null), []);
});

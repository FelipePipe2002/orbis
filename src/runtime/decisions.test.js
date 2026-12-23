/*! Open Historia — tests of the decisions put to the player © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/decisions.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { chooseOption, decisionDue, leaveUndecided, normalizeDecision } from "./decisions.js";
import { normalizeActions, normalizeWorldState } from "./gameState.js";

const option = (label, gain, cost, extra) => ({ label, text: `${label} at once.`, gain, cost, ...extra });
const decision = {
  round: 4, date: "2016-11-20", eventId: "e1", title: "Rail Workers Strike Over the Wage Freeze", text: "They demand a rise.",
  options: [
    option("Give in", { what: "stability", large: true }, { what: "inflation" }, { abroad: { country: "Chile", better: false } }),
    option("Hold firm", { what: "balance" }, { what: "support", large: true }),
    option("Broken", { what: "navy" }, { what: "navy" }),
  ],
};
const world = () => ({ decision, relations: [{ id: "r", a: "Chile", b: "Argentina", score: 20, status: "neutral" }], countryStats: { Argentina: { stability: 60, economy: { inflation: 28, budgetBalance: -3 } } } });

test("a choice pays its gain and its price at once, and goes to the next skip as an order", () => {
  const { world: after, order, record } = chooseOption(world(), "option-1", { country: "Argentina", date: "2016-12-01", round: 5, orderId: "o1" });
  assert.deepEqual([after.countryStats.Argentina.stability, after.countryStats.Argentina.economy.inflation, after.decision], [65, 29.4, null]);
  assert.deepEqual([after.relations.length, after.relations[0].score], [1, 8]);
  assert.deepEqual(record.changes.map((change) => [change.what, change.from, change.to]), [["stability", 60, 65], ["inflation", 28, 29.4], ["Chile", 20, 8]]);
  const [queued] = normalizeActions([order]);
  assert.deepEqual([queued.status, queued.source, queued.title], ["planned", "decision", "Give in: Rail Workers Strike Over the Wage Freeze"]);
  assert.match(queued.text, /The government's decision: Give in\. Give in at once\./);
  assert.equal(chooseOption(world(), "option-9"), null);
});

test("support goes by the parties that govern, and is left where there are none", () => {
  const moved = chooseOption(world(), "option-2", { country: "Argentina", moveSupport: (value, points) => ({ ...value, moved: points }) });
  assert.equal(moved.world.moved, -4);
  assert.deepEqual(chooseOption(world(), "option-2", { country: "Argentina" }).record.changes.map((change) => change.what), ["balance"]);
});

test("one nobody takes costs some stability", () => {
  const after = leaveUndecided(world(), { country: "Argentina", date: "2017-01-01" });
  assert.deepEqual([after.countryStats.Argentina.stability, after.decision, after.decisions[0].chosen], [58, null, ""]);
  const none = { a: 1 };
  assert.equal(leaveUndecided(none), none);
});

test("they come some turns apart, and the save keeps them", () => {
  assert.equal(decisionDue({}, 2), true);
  assert.equal(decisionDue({ decisions: [{ round: 4 }] }, 5), false);
  assert.equal(decisionDue({ decisions: [{ round: 4 }] }, 6), true);
  const kept = normalizeWorldState({ decision, decisions: [{ title: "Before", round: 2, chosen: "Wait" }] });
  assert.equal(kept.decision.options.length, 2, "an option that gives what it takes is none");
  assert.equal(kept.decisions[0].chosen, "Wait");
  assert.equal(normalizeWorldState({ decision: { title: "Nothing to choose" } }).decision, null);
  assert.equal(normalizeDecision(null), null);
});

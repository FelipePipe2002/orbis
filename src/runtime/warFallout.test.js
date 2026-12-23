/*! Open Historia — tests of what a war does to its sides' terms © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/warFallout.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { withWarFallout } from "./warFallout.js";

const war = (extra) => ({ id: "w", title: "The War", status: "active", sideA: ["Argentina"], sideB: ["Paraguay"], ...extra });
const world = (wars) => ({
  wars, relations: [{ id: "r1", a: "Paraguay", b: "Argentina", score: 25, status: "cordial" }, { id: "r2", a: "Argentina", b: "Chile", score: 55 }],
  agreements: [
    { id: "t", type: "trade_economic", status: "active", parties: ["Argentina", "Chile", "Paraguay"] }, { id: "c", type: "alliance", status: "active", parties: ["Argentina", "Chile"] },
    { id: "p", type: "peace_settlement", status: "active", parties: ["Argentina", "Paraguay"] },
  ],
});

test("those who go to war are enemies, and what they had signed together is over", () => {
  const after = withWarFallout(world([war()]), { before: {}, date: "2016-11-18", round: 10 });
  assert.deepEqual(after.relations.map((relation) => [relation.id, relation.score, relation.status]), [["r1", -80, undefined], ["r2", 55, undefined]]);
  assert.deepEqual(after.agreements.map((agreement) => agreement.status), ["ended", "active", "active"]);
});

test("a war that was under way already, or is over, changes nothing", () => {
  const same = world([war()]);
  assert.equal(withWarFallout(same, { before: same }), same);
  const over = world([war({ status: "ended" })]);
  assert.equal(withWarFallout(over, { before: {} }), over);
});

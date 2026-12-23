/*! Open Historia — tests of what holding another's land costs © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/occupation.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { occupiedBy, withOccupationCosts } from "./occupation.js";

const world = {
  wars: [{ status: "ended", sideA: ["Argentina"], sideB: ["Paraguay"] }],
  regionSovereigntyOverrides: { p1: "Paraguay", p2: "Paraguay", p3: "Paraguay", c1: "Ukraine" }, regionOwnershipOverrides: { p1: "Argentina", p2: "Argentina", p3: "Argentina", c1: "Russia" },
  countryStats: { Argentina: { economy: { budgetBalance: -3 }, indices: { internalSecurity: 60 } }, Russia: { economy: { budgetBalance: -2 }, indices: { internalSecurity: 70 } } },
};

test("land taken in a war of this game weighs on whoever holds it, by the month", () => {
  assert.deepEqual([...occupiedBy(world)], [["argentina", { name: "Argentina", regions: 3 }]]);
  const { Argentina, Russia } = withOccupationCosts(world, { days: 60 }).countryStats;
  assert.deepEqual([Argentina.economy.budgetBalance, Argentina.indices.internalSecurity, Russia], [-3.3, 58, world.countryStats.Russia]);
});

test("with nothing held, or no time passed, nothing changes", () => {
  assert.equal(withOccupationCosts(world, { days: 0 }), world);
  const calm = { ...world, wars: [] };
  assert.equal(withOccupationCosts(calm, { days: 30 }), calm);
});

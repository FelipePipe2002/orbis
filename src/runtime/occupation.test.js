/*! Open Historia — tests of what holding another's land costs © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/occupation.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { occupiedBy, occupationDispatch, withOccupationCosts } from "./occupation.js";

const world = {
  wars: [{ status: "ended", sideA: ["Argentina"], sideB: ["Paraguay"] }],
  regionSovereigntyOverrides: { p1: "Paraguay", p2: "Paraguay", p3: "Paraguay", c1: "Ukraine" }, regionOwnershipOverrides: { p1: "Argentina", p2: "Argentina", p3: "Argentina", c1: "Russia" },
  countryStats: { Argentina: { economy: { budgetBalance: -3 }, indices: { internalSecurity: 60 } }, Russia: { economy: { budgetBalance: -2 }, indices: { internalSecurity: 70 } } },
};

test("occupied regions report displacement and resistance once, while the war lasts", () => {
  const held = { ...world, wars: [{ ...world.wars[0], id: "w", status: "active" }], regionSovereigntyOverrides: { p1: "Paraguay", c1: "Ukraine" } };
  const opts = { before: held, from: "2000-01-28", date: "2000-02-02", players: ["Paraguay"] };
  const first = occupationDispatch(held, opts);
  assert.deepEqual([first.topic, first.warId, first.playerRelated, first.region], ["refugees", "w", true, "p1"]);
  const second = occupationDispatch(held, { ...opts, from: opts.date, date: "2000-03-01", previous: [first] });
  assert.equal(second.topic, "partisans");
  assert.equal(occupationDispatch(held, { ...opts, previous: [first, second] }), null);
  assert.deepEqual(occupationDispatch(held, opts), first);
  assert.equal(occupationDispatch(held, { ...opts, date: "2000-01-31" }), null);
  assert.equal(occupationDispatch(held, { ...opts, before: {} }), null);
  assert.equal(occupationDispatch({ ...held, regionSovereigntyOverrides: {} }, opts), null);
  assert.equal(occupationDispatch({ ...held, wars: [{ ...held.wars[0], status: "ended" }] }, opts), null);
});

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

/*! Open Historia — what it costs to hold another country's land © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/occupation.test.js
//
// A region taken in a war cost whoever took it nothing from then on. Garrisons
// are paid, and people who did not ask for them hide weapons, strike and leave.
// So each region a country holds that is lawfully another's
// (world.regionSovereigntyOverrides lists exactly those) weighs on its budget
// and its internal security, by the month, up to a limit; giving the land back,
// or a treaty that makes it lawful, ends it. Land that was so when the game
// began is not counted: that is how that world is. Plain data.

import { gameDateDayNumber } from "./gameDates.js";

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const fold = (value) => clean(value).toLowerCase();
const finite = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

const BUDGET_EACH = 0.05;
const BUDGET_MOST = 0.6;
const SECURITY_EACH = 0.4;
const SECURITY_MOST = 3;

// One dispatch at a month boundary, only for a continuing occupation.
// The public events themselves are the record, so a rollback restores eligibility.
export const occupationDispatch = (world, { before, from, date, previous = [], players = [] } = {}) => {
  const start = gameDateDayNumber(from);
  const end = gameDateDayNumber(date);
  if (start == null || end == null || start >= end || from.slice(0, -3) === date.slice(0, -3)) return null;
  const wars = (Array.isArray(world?.wars) ? world.wars : []).filter((war) => war?.id && ["active", ""].includes(fold(war.status)));
  if (!wars.length) return null;
  const seen = new Set(previous.map((event) => event.id));
  const side = (names, country) => Array.isArray(names) && names.some((name) => fold(name) === fold(country));
  for (const [region, owner] of Object.entries(world.regionSovereigntyOverrides ?? {})) {
    const holder = clean(world.regionOwnershipOverrides?.[region]);
    if (!holder || !clean(owner) || fold(owner) === fold(holder)
        || fold(before?.regionOwnershipOverrides?.[region]) !== fold(holder)
        || fold(before?.regionSovereigntyOverrides?.[region]) !== fold(owner)) continue;
    const war = wars.find(({ sideA, sideB }) => (side(sideA, holder) && side(sideB, owner)) || (side(sideB, holder) && side(sideA, owner)));
    if (!war) continue;
    for (const topic of ["refugees", "partisans"]) {
      const id = `occupation-${topic}-${war.id}-${region}-${holder}`;
      if (seen.has(id)) continue;
      return { id, warId: war.id, date, region, holder, owner, topic, playerRelated: side(players, owner) || side(players, holder) };
    }
  }
  return null;
};

// Map of a country's folded name to { name, regions } it holds of others', taken in one of `wars` of this game.
export const occupiedBy = (world) => {
  const lawful = world?.regionSovereigntyOverrides ?? {};
  const holders = world?.regionOwnershipOverrides ?? {};
  const wars = (Array.isArray(world?.wars) ? world.wars : []).map((war) => [war?.sideA, war?.sideB].map((side) => new Set((Array.isArray(side) ? side : []).map(fold))));
  const fought = (one, other) => wars.some(([a, b]) => (a.has(one) && b.has(other)) || (b.has(one) && a.has(other)));
  const held = new Map();
  for (const [regionId, owner] of Object.entries(lawful)) {
    const holder = clean(holders[regionId]);
    if (!holder || !clean(owner) || fold(holder) === fold(owner) || !fought(fold(holder), fold(owner))) continue;
    const entry = held.get(fold(holder)) ?? { name: holder, regions: 0 };
    held.set(fold(holder), { ...entry, regions: entry.regions + 1 });
  }
  return held;
};

export const withOccupationCosts = (world, { days = 0 } = {}) => {
  const months = Math.max(0, Number(days) || 0) / 30;
  const held = months ? occupiedBy(world) : new Map();
  if (!held.size) return world;
  const countryStats = { ...world.countryStats };
  let changed = false;
  for (const [name, sheet] of Object.entries(countryStats)) {
    const regions = held.get(fold(name))?.regions ?? 0;
    if (!regions || !sheet) continue;
    const next = { ...sheet };
    if (finite(sheet.economy?.budgetBalance)) next.economy = { ...sheet.economy, budgetBalance: Math.round((Number(sheet.economy.budgetBalance) - Math.min(BUDGET_MOST, regions * BUDGET_EACH) * months) * 100) / 100 };
    if (finite(sheet.indices?.internalSecurity)) next.indices = { ...sheet.indices, internalSecurity: Math.max(0, Math.round(Number(sheet.indices.internalSecurity) - Math.min(SECURITY_MOST, regions * SECURITY_EACH) * months)) };
    countryStats[name] = next;
    changed = true;
  }
  return changed ? { ...world, countryStats } : world;
};

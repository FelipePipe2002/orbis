/*! Open Historia — a few figures of every country, for the rankings © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/almanac.test.js
//
// A ranking by people, wealth or stability listed the countries whose sheet of
// statistics had been worked out: the player's own, and each one they had
// opened, at a request apiece. Eight of two hundred ("i have to open them to
// generate, hmmm, what could we do", a player, 2026-12-23).
//
// So a world can hold an almanac: of every country the five figures a ranking
// goes by, no more. A scenario may bring one (world.almanac); a game without is
// given one, twenty-five countries to a request, when its rankings are opened
// (AI/almanacRequest.js). An economy grows on by its own rate from the day it was
// noted. A country's own sheet, where it has one, always comes first.
//
// world.almanac: { [country]: { population, gdp, growth, stability, reputation, date } }

import { diffGameDays } from "./gameDates.js";

const clean = (value, max = 120) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value).toLowerCase();
const number = (value, low, high) => {
  if (value === null || value === undefined || value === "") return null;
  const read = Number(value);
  return Number.isFinite(read) ? Math.max(low, Math.min(high, read)) : null;
};
const LIMITS = Object.freeze({ population: [1, 1e12], gdp: [1, 1e17], growth: [-60, 60], stability: [0, 100], reputation: [0, 100] });
export const ALMANAC_FIGURES = Object.freeze(Object.keys(LIMITS));
const COUNTRIES_MOST = 600;
// Past this many years a rate of today says nothing more.
const YEARS_MOST = 30;

const normalizeEntry = (raw) => {
  const entry = {};
  for (const [figure, [low, high]] of Object.entries(LIMITS)) {
    const value = number(raw?.[figure], low, high);
    if (value !== null) entry[figure] = value;
  }
  if (!Object.keys(entry).length) return null;
  return { ...entry, ...(clean(raw.date, 20) ? { date: clean(raw.date, 20) } : {}) };
};

export const normalizeAlmanac = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})
  .map(([name, entry]) => [clean(name), normalizeEntry(entry)]).filter(([name, entry]) => name && entry).slice(0, COUNTRIES_MOST));

const entryOf = (almanac, country) => {
  if (!almanac || typeof almanac !== "object") return null;
  if (Object.hasOwn(almanac, country)) return almanac[country];
  const wanted = fold(country);
  return Object.entries(almanac).find(([name]) => fold(name) === wanted)?.[1] ?? null;
};

// One figure of a country on a day, or null.
export const almanacFigure = (world, country, figure, date = "") => {
  const entry = entryOf(world?.almanac, country);
  const value = number(entry?.[figure], ...(LIMITS[figure] ?? [0, 0]));
  if (value === null || figure !== "gdp") return value;
  const days = entry.date && date ? diffGameDays(entry.date, date) : 0;
  const years = Math.max(0, Math.min(YEARS_MOST, (Number(days) || 0) / 365.25));
  return Math.round(value * (1 + (number(entry.growth, ...LIMITS.growth) ?? 0) / 100) ** years);
};

// The countries of a list an almanac says nothing of.
export const missingFrom = (almanac, countries) => countries.filter((country) => !entryOf(almanac, country));

// An almanac with others' entries added where it had none, noted on `date`.
export const withAlmanac = (almanac, added, date = "") => {
  const own = normalizeAlmanac(almanac);
  const fresh = Object.entries(normalizeAlmanac(added)).filter(([name]) => !entryOf(own, name)).map(([name, entry]) => [name, { ...entry, date: entry.date || clean(date, 20) }]);
  return normalizeAlmanac({ ...own, ...Object.fromEntries(fresh) });
};

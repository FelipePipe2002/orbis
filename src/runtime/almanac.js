/*! Open Historia — where every country begins © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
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
// A scenario can say more: all that a sheet of statistics holds. Then the first
// sheet of a country is made from it here, without the AI, which guessed
// Argentina's inflation of 2026 at 245 per cent from what it had read of 2024
// ("yes, improve the preset", a player, 2026-12-23). A scenario with a sheet of
// its own gives its own values, `stats`, by their keys. The Workshop fills them in
// (GameUI/ScenarioStartingStatsPanel.jsx).
//
// world.almanac: { [country]: { population, gdp, growth, stability, reputation, …, stats?, date } }

import { diffGameDays } from "./gameDates.js";

const clean = (value, max = 120) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value).toLowerCase();
const number = (value, low, high) => {
  if (value === null || value === undefined || value === "") return null;
  const read = Number(value);
  return Number.isFinite(read) ? Math.max(low, Math.min(high, read)) : null;
};
const MARK = Object.freeze([0, 100]);
const LIMITS = Object.freeze({
  population: [1, 1e12], gdp: [1, 1e17], growth: [-60, 60], stability: MARK, reputation: MARK,
  inflation: [-50, 100000], unemployment: MARK, debt: [0, 1000], balance: [-100, 100], agriculture: MARK, industry: MARK,
  sovereignty: MARK, food: MARK, energy: MARK, independence: MARK, security: MARK,
});
export const ALMANAC_FIGURES = Object.freeze(Object.keys(LIMITS));
export const ALMANAC_WORDS = Object.freeze(["capital", "continent", "currency", "government", "leader"]);
const STATS_MOST = 60;
const COUNTRIES_MOST = 600;
// Past this many years a rate of today says nothing more.
const YEARS_MOST = 30;

const normalizeEntry = (raw) => {
  const entry = {};
  for (const [figure, [low, high]] of Object.entries(LIMITS)) {
    const value = number(raw?.[figure], low, high);
    if (value !== null) entry[figure] = value;
  }
  for (const word of ALMANAC_WORDS) if (clean(raw?.[word])) entry[word] = clean(raw[word]);
  const stats = Object.fromEntries(Object.entries(raw?.stats && typeof raw.stats === "object" ? raw.stats : {})
    .map(([key, value]) => [clean(key, 40), number(value, -1e17, 1e17)]).filter(([key, value]) => key && value !== null).slice(0, STATS_MOST));
  if (Object.keys(stats).length) entry.stats = stats;
  // What growth, prices and work come back to when what moved them wears off (worldFigures.js).
  const usual = Object.fromEntries(["growth", "inflation", "unemployment"].map((figure) => [figure, number(raw?.usual?.[figure], ...LIMITS[figure])]).filter(([, value]) => value !== null));
  if (Object.keys(entry).length && Object.keys(usual).length) entry.usual = usual;
  if (!Object.keys(entry).length) return null;
  return { ...entry, ...(clean(raw.date, 20) ? { date: clean(raw.date, 20) } : {}) };
};

export const normalizeAlmanac = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})
  .map(([name, entry]) => [clean(name), normalizeEntry(entry)]).filter(([name, entry]) => name && entry).slice(0, COUNTRIES_MOST));

export const almanacEntry = (almanac, country) => {
  if (!almanac || typeof almanac !== "object") return null;
  if (Object.hasOwn(almanac, country)) return almanac[country];
  const wanted = fold(country);
  return Object.entries(almanac).find(([name]) => fold(name) === wanted)?.[1] ?? null;
};

// One figure of a country on a day, or null.
export const almanacFigure = (world, country, figure, date = "") => {
  const entry = almanacEntry(world?.almanac, country);
  const value = number(entry?.[figure], ...(LIMITS[figure] ?? [0, 0]));
  if (value === null || figure !== "gdp") return value;
  const days = entry.date && date ? diffGameDays(entry.date, date) : 0;
  const years = Math.max(0, Math.min(YEARS_MOST, (Number(days) || 0) / 365.25));
  return Math.round(value * (1 + (number(entry.growth, ...LIMITS.growth) ?? 0) / 100) ** years);
};

// The countries of a list an almanac says nothing of.
export const missingFrom = (almanac, countries) => countries.filter((country) => !almanacEntry(almanac, country));

// An almanac with others' entries added where it had none, noted on `date`.
export const withAlmanac = (almanac, added, date = "") => {
  const own = normalizeAlmanac(almanac);
  const fresh = Object.entries(normalizeAlmanac(added)).filter(([name]) => !almanacEntry(own, name)).map(([name, entry]) => [name, { ...entry, date: entry.date || clean(date, 20) }]);
  return normalizeAlmanac({ ...own, ...Object.fromEntries(fresh) });
};

// ---- the sheet a country begins with -----------------------------------------

// The figures under the names a scenario's own sheet gives the standard ones
// (statIndexDefinitions.js DEFAULT_CUSTOM_STAT_SECTIONS).
export const FIGURE_OF_STAT = Object.freeze({
  totalPopulation: "population", gdp: "gdp", nationalStability: "stability", internationalReputation: "reputation", inflation: "inflation", unemployment: "unemployment",
  publicDebt: "debt", budgetBalance: "balance", agricultureShare: "agriculture", industryShare: "industry", sovereignty: "sovereignty", foodAutonomy: "food",
  energyAutonomy: "energy", economicIndependence: "independence", internalSecurity: "security",
});

// What a scenario's own sheet begins with, of the values asked for: { [key]: number }.
export const startingValues = (world, country, keys = [], date = "") => {
  const entry = almanacEntry(world?.almanac, country);
  const of = (figure) => almanacFigure(world, country, figure, date);
  const [population, gdp, agriculture, industry] = ["population", "gdp", "agriculture", "industry"].map(of);
  return Object.fromEntries(keys.flatMap((key) => {
    const value = number(entry?.stats?.[key], -1e17, 1e17) ?? (FIGURE_OF_STAT[key] ? of(FIGURE_OF_STAT[key]) : null)
      ?? (key === "gdpPerCapita" && population > 0 && gdp > 0 ? Math.round(gdp / population) : null)
      ?? (key === "servicesShare" && agriculture !== null && industry !== null ? Math.max(0, 100 - agriculture - industry) : null);
    return value === null ? [] : [[key, value]];
  }));
};

// The people and the income of each part of a country's land, by the country the
// map drew it as. Its own total holds: land nobody has figures of (a region under a
// name of its own) and a corner of another country are a share of it. A whole land
// with figures of its own (Greenland, a neighbour annexed) brings them.
//   parts   [{ geography, heldRegions, totalRegions, weight }] (AI/countryStatsWorkerKernel.js)
export const startingComponents = (world, country, parts = [], date = "") => {
  const of = (name, figure) => almanacFigure(world, name, figure, date);
  const [people, gdp] = [of(country, "population"), of(country, "gdp")];
  if (!(people > 0) || !(gdp > 0) || !parts.length) return null;
  const names = new Set([country, ...(world?.polityOverrides?.[country]?.aliases ?? [])].map(fold));
  const weigh = (part) => Math.max(0.1, Number(part.weight) || Number(part.heldRegions) || 1);
  const heaviest = [...parts].sort((one, other) => weigh(other) - weigh(one))[0];
  const known = (part) => !names.has(fold(part.geography)) && of(part.geography, "population") > 0;
  const own = parts.filter((part) => !known(part));
  const home = own.length ? own : [heaviest];
  const all = parts.reduce((sum, part) => sum + weigh(part), 0);
  const each = gdp / people;
  let left = people;
  const away = parts.filter((part) => !home.includes(part)).map((part) => {
    const whole = !(part.totalRegions > part.heldRegions);
    const [theirs, made] = [of(part.geography, "population"), of(part.geography, "gdp")];
    if (whole) return { geography: part.geography, group: "overseas/dependent", population: theirs, gdpPerCapita: made > 0 ? made / theirs : each };
    const population = Math.min(theirs * (part.heldRegions / part.totalRegions), people * (weigh(part) / all));
    left -= population;
    return { geography: part.geography, group: "integrated", population, gdpPerCapita: each };
  });
  const across = home.reduce((sum, part) => sum + weigh(part), 0);
  return [...home.map((part) => ({ geography: part.geography, group: "core", population: left * (weigh(part) / across), gdpPerCapita: each })), ...away]
    .map((part) => ({ ...part, population: Math.max(1, Math.round(part.population)), gdpPerCapita: Math.max(1, Math.round(part.gdpPerCapita * 100) / 100) }));
};

// As much of a country's sheet of statistics (countryStats.js) as the almanac
// says. Who governs is taken from the Political World where it knows.
export const startingSheet = (world, country, { parts = [], date = "" } = {}) => {
  const entry = almanacEntry(world?.almanac, country);
  if (!entry) return null;
  const only = (fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null && value !== undefined && value !== ""));
  const actor = world?.politicalActors?.byPolity?.[country]?.government;
  const head = actor?.headOfGovernment || actor?.headOfState;
  const components = startingComponents(world, country, parts, date);
  const { agriculture, industry } = entry;
  const indices = only({ sovereignty: entry.sovereignty, foodAutonomy: entry.food, energyAutonomy: entry.energy, economicIndependence: entry.independence, internalSecurity: entry.security, internationalReputation: entry.reputation });
  const economy = only({ gdpGrowth: entry.growth, inflation: entry.inflation, unemployment: entry.unemployment, publicDebt: entry.debt, budgetBalance: entry.balance, currency: entry.currency });
  return {
    ...only({ capital: entry.capital, continent: entry.continent, government: clean(actor?.form) || entry.government, leader: clean(typeof head === "object" ? head?.name : head) || entry.leader, stability: entry.stability }),
    ...(Object.keys(indices).length ? { indices } : {}), ...(Object.keys(economy).length ? { economy } : {}),
    ...(agriculture >= 0 && industry >= 0 && agriculture + industry <= 100 ? { gdpBreakdown: { agriculture: Math.round(agriculture), industry: Math.round(industry), services: 100 - Math.round(agriculture) - Math.round(industry) } } : {}),
    ...(components ? { territorialScope: "mapped", territorialComponents: components } : {}),
  };
};

// The figures the game's own arithmetic reads (statsBackend.js), where the almanac has them.
export const startingBackend = (world, country, date = "") => {
  const of = (figure) => almanacFigure(world, country, figure, date);
  const [population, gdp, budgetBalance, publicDebt] = ["population", "gdp", "balance", "debt"].map(of);
  return population > 0 ? { population, ...(gdp > 0 ? { gdp } : {}), ...(budgetBalance === null ? {} : { budgetBalance }), ...(publicDebt === null ? {} : { publicDebt }) } : null;
};

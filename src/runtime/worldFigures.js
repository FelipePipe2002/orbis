/*! Open Historia — the figures of the whole world, moved by what happens in it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/worldFigures.test.js
//
// A country nobody opened stood where it began, however the world went on: "we
// should evaluate maybe updating other countries, every 6 months by default, or when
// an event calls for it, for example a war or a blockade that affects some or
// everyone" (a player, 2026-12-23). An earlier refresh asked for a whole sheet a
// country and went for what it cost. This asks what happened that was felt (AI/worldFiguresRequest.js),
// and of each such event whom it reaches and how hard: four short requests at most,
// for all of them. What comes back is added here to every country
// it reaches: to its sheet (countryStats.js), or to its line of the almanac
// (almanac.js) where it has no sheet.
//
// Between such reviews what an event did to growth, prices and work wears off:
// half of it in half a year, back to what is usual for the country. Never for a
// country a person plays: what they built up stays, and only events move it.
//
// world.worldFigures: { every, last, moves } — `every` months (0: only when asked),
// the day of the last review, and what the last ones found, for the player to read.

import { almanacEntry, almanacFigure, normalizeAlmanac } from "./almanac.js";
import { countryStatsTrackingMonthsElapsed, mergeCountryStatPatch } from "./countryStats.js";
import { diffGameDays } from "./gameDates.js";

const clean = (value, max = 200) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const fold = (value) => clean(value).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const tenth = (value) => Math.round(value * 10) / 10;

export const REVIEW_MONTHS = Object.freeze([3, 6, 12, 0]);
export const REVIEW_DEFAULT = 6;
const MOVES_KEPT = 12;
// The figures a review moves: how far one development can, and what the figure can be.
export const MOVED = Object.freeze({
  growth: { most: 8, low: -60, high: 60 }, inflation: { most: 40, low: -50, high: 100000 }, unemployment: { most: 8, low: 0, high: 100 },
  stability: { most: 25, low: 0, high: 100 }, reputation: { most: 30, low: 0, high: 100 },
});
const FIGURES = Object.keys(MOVED);
const WEARS_OFF = Object.freeze(["growth", "inflation", "unemployment"]);
const HALF_GONE_DAYS = 183;

const normalizeMove = (raw) => {
  const shift = Object.fromEntries(FIGURES.flatMap((key) => { const value = Number(raw?.[key]); return Number.isFinite(value) && value !== 0 ? [[key, clamp(tenth(value), -MOVED[key].most, MOVED[key].most)]] : []; }));
  const what = clean(raw?.what, 240);
  return what && clean(raw?.date, 20) && Object.keys(shift).length ? { date: clean(raw.date, 20), what, whom: list(raw.whom).map((name) => clean(name, 80)).filter(Boolean).slice(0, 12), count: Math.max(0, Math.trunc(Number(raw.count) || 0)), ...shift } : null;
};
export const normalizeWorldFigures = (raw) => ({
  every: REVIEW_MONTHS.includes(raw?.every) ? raw.every : REVIEW_DEFAULT,
  last: clean(raw?.last, 20),
  moves: list(raw?.moves).map(normalizeMove).filter(Boolean).slice(-MOVES_KEPT),
});

// What has happened since the last review, the great events first, and what goes on still.
export const developmentsSince = (events, world, { date = "", startDate = "", most = 14 } = {}) => {
  const from = normalizeWorldFigures(world?.worldFigures).last || startDate;
  // News that an old war goes on is no news to the figures, which have it in them: only what
  // changed hands in it, or what the game itself calls major.
  const oldWars = new Set(list(world?.wars).filter((one) => one?.id && clean(one.startedDate) && clean(one.startedDate) < from && !(clean(one.endedDate) >= from)).map((one) => one.id));
  const goesOn = (event) => oldWars.has(event.warId) && event.importance !== "major" && !list(event.impacts?.regionTransfers).length && !list(event.impacts?.regionControlOps).length;
  const fresh = list(events).filter((event) => clean(event?.title) && String(event.date ?? "") > from && String(event.date ?? "") <= (date || "9999") && !goesOn(event));
  const great = (event) => event.importance === "major" || Boolean(event.warId) || list(event.combatants).length > 0;
  // (A war or a blockade that began or ended is on the game's own books, whatever its event was called.)
  const turned = (day) => Boolean(clean(day)) && clean(day) >= from && clean(day) <= (date || "9999");
  const war = list(world?.wars).some((one) => turned(one?.startedDate) || turned(one?.endedDate)) || list(world?.blockades).some((one) => turned(one?.since));
  return {
    from, called: war || fresh.some((event) => event.importance === "major"),
    events: [...fresh.filter(great).slice(-most), ...fresh.filter((event) => !great(event)).slice(-most)].slice(0, most).sort((a, b) => String(a.date).localeCompare(String(b.date))),
  };
};
// "season" when it is time, "called" when something great happened since the last, or "".
export const reviewDue = (events, world, { date = "", startDate = "" } = {}) => {
  const { every } = normalizeWorldFigures(world?.worldFigures);
  if (!every || !date) return "";
  const { from, called } = developmentsSince(events, world, { date, startDate });
  if (from && countryStatsTrackingMonthsElapsed(from, date) >= every) return "season";
  return called ? "called" : "";
};

// The countries a name stands for: all of them, a continent's, an institution's members, or one.
const EVERYONE = new Set(["everyone", "everybody", "every country", "all countries", "the world", "world", "the whole world", "all"]);
export const countriesMeant = (name, { world, roster, resolve = null }) => {
  const said = fold(name).replace(/^the /, "");
  if (!said) return [];
  if (EVERYONE.has(fold(name)) || EVERYONE.has(said)) return roster;
  const byName = new Map(roster.flatMap((country) => [[fold(country), country], ...list(world?.polityOverrides?.[country]?.aliases).map((alias) => [fold(alias), country])]));
  if (byName.has(said) || byName.has(fold(name))) return [byName.get(said) ?? byName.get(fold(name))];
  // (USA, Britain: as the game knows its countries by their other names.)
  const known = fold(resolve?.(clean(name)));
  if (known && byName.has(known)) return [byName.get(known)];
  const continent = roster.filter((country) => fold(almanacEntry(world?.almanac, country)?.continent ?? world?.countryStats?.[country]?.continent) === said);
  if (continent.length) return continent;
  const institution = Object.values(world?.institutions?.byId ?? {}).find((one) => [one?.name, one?.shortName].some((title) => fold(title).replace(/^the /, "") === said));
  const members = list(institution?.members).map((member) => fold(typeof member === "string" ? member : member?.polity ?? member?.name));
  return roster.filter((country) => members.includes(fold(country)));
};

// Every country with figures to move.
export const figuresRoster = (world) => {
  const seen = new Map();
  for (const name of [...Object.keys(world?.countryStats ?? {}), ...Object.keys(world?.almanac ?? {})]) if (!seen.has(fold(name))) seen.set(fold(name), name);
  return [...seen.values()];
};

// Until a country has a sheet or an almanac entry, even an effect on everyone
// reaches nobody. The review still records the date and ages earlier changes.
export const needsFigureJudgement = (world, fresh) => fresh.length > 0 && figuresRoster(world).length > 0;

// The world after a review.
//   found    [{ event, of, what, whom: [names], growth, inflation, unemployment, stability, reputation }]; the groups
//            `of` one development in the order of how near they are to it, and a country is moved with the first it is in
//   players  the countries people play; resolve(name), the country the game knows by a name
export const withReview = (world, found, { date = "", startDate = "", players = [], events = [], resolve = null } = {}) => {
  const state = normalizeWorldFigures(world?.worldFigures);
  const roster = figuresRoster(world);
  const played = new Set(players.map(fold));
  const shifts = new Map();
  const moves = [];
  const counted = new Map();
  for (const one of list(found)) {
    const event = list(events).find((entry) => entry.id && entry.id === one.event);
    // (Whom the event itself has moved already is not moved by it again.)
    const told = new Set(list(event?.impacts?.polityChanges).filter((change) => change?.stats).flatMap((change) => [fold(change.name), fold(change.code)]));
    const before = counted.get(one.of ?? one) ?? counted.set(one.of ?? one, new Set()).get(one.of ?? one);
    const reached = [...new Set(list(one.whom).flatMap((name) => countriesMeant(name, { world, roster, resolve })))].filter((country) => !told.has(fold(country)) && !before.has(country));
    reached.forEach((country) => before.add(country));
    const move = normalizeMove({ ...one, date, count: reached.length });
    if (!move || !reached.length) continue;
    moves.push(move);
    for (const country of reached) {
      const shift = shifts.get(country) ?? {};
      for (const key of FIGURES) if (move[key]) shift[key] = (shift[key] ?? 0) + move[key];
      shifts.set(country, shift);
    }
  }
  const days = Math.max(0, diffGameDays(state.last || startDate || date, date) || 0);
  const kept = 0.5 ** (days / HALF_GONE_DAYS);
  const almanac = { ...normalizeAlmanac(world?.almanac) };
  const countryStats = { ...world?.countryStats };
  const internationalReputation = { ...world?.internationalReputation };
  for (const country of roster) {
    const shift = shifts.get(country) ?? {};
    const name = Object.keys(almanac).find((key) => key === country) ?? Object.keys(almanac).find((key) => fold(key) === fold(country));
    const entry = name ? almanac[name] : null;
    const usual = { ...entry, ...entry?.usual };
    const next = (key, now) => {
      if (now === null || now === undefined || now === "" || !Number.isFinite(Number(now))) return null;
      const start = Number(now);
      const back = WEARS_OFF.includes(key) && !played.has(fold(country)) && Number.isFinite(usual[key]) ? usual[key] + (start - usual[key]) * kept : start;
      const { most, low, high } = MOVED[key];
      const value = tenth(clamp(back + clamp(shift[key] ?? 0, -most, most), low, high));
      return value === tenth(start) ? null : key === "stability" || key === "reputation" ? Math.round(value) : value;
    };
    const sheet = countryStats[country];
    if (sheet?.economy || sheet?.stability !== undefined) {
      const economy = Object.fromEntries([["gdpGrowth", "growth"], ["inflation", "inflation"], ["unemployment", "unemployment"]].map(([field, key]) => [field, next(key, sheet.economy?.[field])]).filter(([, value]) => value !== null));
      const [stability, reputation] = [next("stability", sheet.stability), next("reputation", internationalReputation[country] ?? sheet.indices?.internationalReputation)];
      if (reputation !== null && internationalReputation[country] !== undefined) internationalReputation[country] = reputation;
      const patch = { ...(Object.keys(economy).length ? { economy } : {}), ...(stability === null ? {} : { stability }), ...(reputation === null || sheet.indices?.internationalReputation === undefined ? {} : { indices: { internationalReputation: reputation } }) };
      if (Object.keys(patch).length) countryStats[country] = mergeCountryStatPatch(sheet, patch);
      continue;
    }
    if (!entry) continue;
    const moved = Object.fromEntries(FIGURES.map((key) => [key, next(key, entry[key])]).filter(([, value]) => value !== null));
    if (!Object.keys(moved).length) continue;
    // Its economy grew at the old rate until today, and grows at the new one from here.
    const gdp = almanacFigure({ almanac }, name, "gdp", date);
    const was = Object.fromEntries(WEARS_OFF.filter((key) => moved[key] !== undefined || entry.usual?.[key] !== undefined).map((key) => [key, usual[key]]));
    almanac[name] = { ...entry, ...moved, ...(gdp ? { gdp } : {}), ...(Object.keys(was).length ? { usual: was } : {}), date };
  }
  return { ...world, almanac: normalizeAlmanac(almanac), countryStats, internationalReputation, worldFigures: normalizeWorldFigures({ ...state, last: date, moves: [...state.moves, ...moves] }) };
};

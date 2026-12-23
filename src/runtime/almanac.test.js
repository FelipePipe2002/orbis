/*! Open Historia — tests of the figures the rankings go by © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/almanac.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { almanac as authored, lands } from "../../scripts/presets/modern-day-2026.almanac.mjs";
import { buildAlmanacRequest, readAlmanac } from "../Game/AI/almanacRequest.js";
import { RANKING_METRICS, buildRanking } from "../Game/GameUI/countryRanking.js";
import { almanacFigure, missingFrom, normalizeAlmanac, startingComponents, startingSheet, withAlmanac } from "./almanac.js";
import { finalizeCountryStatSheet, isCompleteCountryStatSheet } from "./countryStats.js";
import { normalizeWorldState } from "./gameState.js";
import { peopleFor } from "./militaryPower.js";

const entry = (extra = {}) => ({ population: 10e6, gdp: 100e9, growth: 10, stability: 60, reputation: 40, date: "2026-07-15", ...extra });
const metric = (key) => RANKING_METRICS.find((one) => one.key === key);

test("an economy grows on from the day it was noted, and nothing else does", () => {
  const world = { almanac: { Aland: entry() } };
  assert.equal(almanacFigure(world, "aland", "gdp", "2026-07-15"), 100e9);
  assert.ok(Math.abs(almanacFigure(world, "Aland", "gdp", "2028-07-15") / 121e9 - 1) < 0.001);
  assert.equal(almanacFigure(world, "Aland", "stability", "2028-07-15"), 60);
  assert.equal(almanacFigure(world, "Aland", "gdp", "2020-01-01"), 100e9, "it is not reckoned back");
  assert.deepEqual([almanacFigure(world, "Bland", "gdp"), almanacFigure({}, "Aland", "gdp"), almanacFigure(world, "Aland", "nonsense")], [null, null, null]);
});

test("a ranking lists every country: its own figure first, the almanac's marked as an estimate", () => {
  const world = { almanac: { Aland: entry(), Bland: entry({ population: 90e6 }) }, countryStats: { Aland: { population: { total: 20e6 }, stability: 70 } } };
  const countries = ["Aland", "Bland", "Cland"].map((key) => ({ key, label: key }));
  const ranked = (key) => { const { rows, unranked } = buildRanking({ world, countries, metric: metric(key), date: "2026-07-15" }); return [rows.map((row) => [row.key, row.value, row.estimate === true]), unranked]; };
  assert.deepEqual(ranked("population"), [[["Bland", 90e6, true], ["Aland", 20e6, false]], 1]);
  assert.deepEqual(ranked("stability"), [[["Aland", 70, false], ["Bland", 60, true]], 1]);
  assert.deepEqual(ranked("gdpPerCapita")[0].map(([key, value]) => [key, value]), [["Aland", 10000], ["Bland", 1111]]);
  assert.equal(peopleFor(world, "Bland"), 90e6);
});

test("what is there is not written over, and junk is no entry", () => {
  const kept = withAlmanac({ Aland: entry({ stability: 1 }) }, { aland: entry({ stability: 99 }), Bland: entry({ date: undefined }), Cland: { note: "?" } }, "2027-01-01");
  assert.deepEqual([kept.Aland.stability, kept.Bland.date, Object.keys(kept).length], [1, "2027-01-01", 2]);
  assert.deepEqual(missingFrom(kept, ["ALAND", "Dland"]), ["Dland"]);
  assert.equal(normalizeAlmanac({ Aland: entry({ stability: 400 }) }).Aland.stability, 100);
  assert.deepEqual(normalizeWorldState({ almanac: kept }).almanac, kept, "a saved game keeps it");
});

test("many are asked for at a time, and an answer in full units is read as one in millions", () => {
  const names = Array.from({ length: 25 }, (_, index) => `Land ${index + 1}`);
  const { tool, systemPrompt } = buildAlmanacRequest(names, { date: "1936-01-01", known: [{ name: "Aland", population: 20e6, gdp: 50e9 }] });
  assert.equal(Object.keys(tool.schema.properties).length, 25);
  assert.match(systemPrompt, /1936-01-01[^]*Aland: 20 million people, economy 50 billion/);
  const said = { growth: 2, stability: 50, reputation: 50 };
  assert.deepEqual(readAlmanac({ country1: { people: 12.5, economy: 80, ...said }, country2: { people: 12500000, economy: 80e9, ...said }, country3: { people: 0, economy: 1, ...said } }, names), {
    "Land 1": { population: 12500000, gdp: 80e9, ...said }, "Land 2": { population: 12500000, gdp: 80e9, ...said },
  });
});

test("the 2026 scenario has every country's, in an order of size nobody would dispute", () => {
  const world = { almanac: authored };
  const top = (key, most) => buildRanking({ world, countries: Object.keys(authored).map((name) => ({ key: name })), metric: metric(key) }).rows.slice(0, most).map((row) => row.key);
  assert.deepEqual(top("gdp", 4), ["United States", "China", "Germany", "Japan"]);
  assert.deepEqual(top("population", 4), ["India", "China", "United States", "Indonesia"]);
  assert.equal(Object.keys(normalizeAlmanac(authored)).length, 204 + lands.length);
});

test("a country whose figures are all known has its whole sheet from them, and one without some has not", () => {
  const world = { almanac: authored };
  const whole = (name) => startingSheet(world, name, { parts: [{ geography: name, heldRegions: 5, totalRegions: 5, weight: 5 }] });
  for (const name of Object.keys(authored)) if (!lands.includes(name)) assert.ok(isCompleteCountryStatSheet(whole(name)), name);
  const sheet = finalizeCountryStatSheet(whole("Argentina"));
  assert.deepEqual([sheet.leader, sheet.economy.inflation, sheet.population.total, sheet.gdpBreakdown.services, sheet.indices.foodAutonomy], ["Javier Milei", 32.5, 47950000, 67, 98]);
  assert.ok(Math.abs(sheet.economy.gdp / authored.Argentina.gdp - 1) < 0.001);
  assert.equal(isCompleteCountryStatSheet(startingSheet({ almanac: { Aland: entry() } }, "Aland", { parts: [{ geography: "Aland" }] })), false);
  assert.equal(startingSheet({ ...world, politicalActors: { byPolity: { Argentina: { government: { headOfState: "Another" } } } } }, "Argentina").leader, "Another");
  assert.equal(startingSheet(world, "Nowhere"), null);
});

test("a country's own total holds, whatever pieces the map draws it in", () => {
  const world = { almanac: { Aland: entry({ population: 10e6 }), Bland: entry({ population: 100e6 }), Isle: { population: 1e5, gdp: 1e9 } } };
  const people = (parts) => startingComponents(world, "Aland", parts).map((part) => [part.geography, part.group, part.population]);
  assert.deepEqual(people([{ geography: "Bland", heldRegions: 1, totalRegions: 40, weight: 1 }]), [["Bland", "core", 10e6]], "drawn as a corner of another");
  assert.deepEqual(people([{ geography: "Aland", heldRegions: 3, totalRegions: 3, weight: 3 }, { geography: "The Fens", heldRegions: 1, totalRegions: 1, weight: 1 }]), [["Aland", "core", 7.5e6], ["The Fens", "core", 2.5e6]]);
  const pieces = people([{ geography: "Aland", heldRegions: 9, totalRegions: 9, weight: 9 }, { geography: "Bland", heldRegions: 1, totalRegions: 40, weight: 1 }, { geography: "Isle", heldRegions: 5, totalRegions: 5, weight: 5 }]);
  assert.deepEqual(pieces.at(-1), ["Isle", "overseas/dependent", 1e5]);
  assert.equal(pieces[0][2] + pieces[1][2], 10e6);
  assert.equal(startingComponents(world, "Nowhere", [{ geography: "Aland" }]), null);
});

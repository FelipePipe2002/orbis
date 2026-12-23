/*! Open Historia — tests of what every country of a scenario begins with © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/GameUI/scenarioStartingStats.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { defaultCustomStatSheetDefinition, statSheetKeys } from "../../runtime/statIndexDefinitions.js";
import { startingValues } from "../../runtime/almanac.js";
import { fillStartingStats } from "../AI/startingStatsFill.js";
import { STANDARD_ROWS, buildFillRequest, fillBatch, fromSpreadsheet, missingRows, readFigure, shownFigures, startingRoster, startingRows, toSpreadsheet, withFigures } from "./scenarioStartingStats.js";

const roster = [{ key: "Aland", name: "Aland" }, { key: "Bland, North", name: "Bland, North" }];
const row = (key) => STANDARD_ROWS.find((one) => one.key === key);
const own = { custom: true, sections: [{ key: "realm", label: "Realm", stats: [{ key: "mana", label: "Mana", kind: "index" }, { key: "gdp", label: "Gold", kind: "number" }, { key: "balance", label: "Balance of powers", kind: "index" }] }] };

test("what is typed is read as it is meant, and what cannot be is told apart from nothing", () => {
  assert.deepEqual(["32,5", "32.5 %", "-3", "", "lots", "120000"].map((typed) => readFigure(row("inflation"), typed)), [32.5, 32.5, -3, null, undefined, undefined]);
  assert.equal(readFigure(row("leader"), "  Ann   Lee "), "Ann Lee");
});

test("figures are shown in millions and billions and kept in full, and an empty one is cleared", () => {
  const almanac = withFigures({}, { Aland: { population: 12.5, gdp: 80, stability: 60, capital: "Mariehamn" } }, STANDARD_ROWS, { date: "2026-07-15" });
  assert.deepEqual(almanac.Aland, { population: 12500000, gdp: 80e9, stability: 60, capital: "Mariehamn", date: "2026-07-15" });
  assert.deepEqual(shownFigures(almanac, "aland", STANDARD_ROWS), { population: 12.5, gdp: 80, stability: 60, capital: "Mariehamn" });
  const later = withFigures(almanac, { aland: { stability: null, growth: 2 } }, STANDARD_ROWS);
  assert.deepEqual([later.Aland.stability, later.Aland.growth, Object.keys(later)], [undefined, 2, ["Aland"]]);
  assert.equal(withFigures(almanac, { Aland: { stability: 5 } }, STANDARD_ROWS, { onlyMissing: true }).Aland.stability, 60);
});

test("a scenario with a sheet of its own has its own statistics filled in, and its game finds them", () => {
  const rows = startingRows(own);
  assert.deepEqual(rows.map((one) => one.label), ["People (millions)", "Economy (billions)", "Public debt (% of economy)", "Budget balance (%)", "Mana", "Balance of powers"]);
  const mana = rows.find((one) => one.label === "Mana").key;
  const powers = rows.find((one) => one.label === "Balance of powers").key;
  const almanac = withFigures({}, { Aland: { population: 1, gdp: 2, balance: -4, [mana]: 70, [powers]: 33 } }, rows);
  assert.deepEqual(startingValues({ almanac }, "Aland", ["mana", "gdp", "balance"]), { mana: 70, gdp: 2e9, balance: 33 });
  assert.deepEqual([almanac.Aland.balance, shownFigures(almanac, "Aland", rows)[powers]], [-4, 33]);
  // The standard sheet taken over and changed keeps the figures the scenario had.
  const standard = withFigures({}, { Aland: Object.fromEntries(STANDARD_ROWS.filter((one) => !one.text).map((one) => [one.key, 20])) }, STANDARD_ROWS);
  const keys = statSheetKeys(defaultCustomStatSheetDefinition());
  assert.deepEqual(keys.filter((key) => startingValues({ almanac: standard }, "Aland", keys)[key] === undefined), ["intelligenceService"]);
});

test("a spreadsheet goes out and comes back the same, in either way of writing decimals", () => {
  const almanac = withFigures({}, { Aland: { population: 12.5, inflation: 3.7, leader: 'Ann "Annie" Lee' }, "Bland, North": { gdp: 0.25 } }, STANDARD_ROWS);
  for (const comma of [false, true]) {
    const { figures, countries, unknown, refused } = fromSpreadsheet(toSpreadsheet(almanac, roster, STANDARD_ROWS, { comma }), roster, STANDARD_ROWS);
    assert.deepEqual([withFigures({}, figures, STANDARD_ROWS), countries, unknown, refused], [almanac, 2, [], []]);
  }
  const typed = fromSpreadsheet("Country\tInflation (%)\tstability\nALAND\t4,5\tcalm\nNowhere\t1\t2\n", roster, STANDARD_ROWS);
  assert.deepEqual(typed, { figures: { Aland: { inflation: 4.5 } }, countries: 1, unknown: ["Nowhere"], refused: ['Aland: Stability "calm"'] });
  assert.throws(() => fromSpreadsheet("a,b\n1,2", roster, STANDARD_ROWS), /No column/);
});

test("the AI is asked only for what is missing, and told what is known", async () => {
  const almanac = withFigures({}, { Aland: { population: 12.5, gdp: 80 } }, STANDARD_ROWS);
  assert.deepEqual(fillBatch(almanac, roster, STANDARD_ROWS, new Set(["Aland"])).map(({ key }) => key), ["Bland, North"]);
  const { tool, userMessage } = buildFillRequest(roster, STANDARD_ROWS, almanac, { date: "1936-01-01" });
  assert.equal(Object.keys(tool.schema.properties.country1.properties).length, STANDARD_ROWS.length - 2);
  assert.match(userMessage, /country1: Aland \(known: People \(millions\) 12\.5, Economy \(billions\) 80\)/);
  const read = await fillStartingStats({ countries: roster, rows: STANDARD_ROWS, almanac }, { call: async () => ({ toolInput: { country1: { stability: 70, inflation: 1e9, leader: "Ann" }, country2: {} } }) });
  assert.deepEqual(read, { Aland: { stability: 70, leader: "Ann" } });
  await assert.rejects(fillStartingStats({ countries: roster, rows: STANDARD_ROWS, almanac }, { call: async () => "no" }));
  assert.equal(missingRows(almanac, "Aland", STANDARD_ROWS).length, STANDARD_ROWS.length - 2);
  assert.deepEqual(startingRoster({ polityOverrides: { Zed: { name: "Zed" }, Abe: { name: "Abe" } }, groups: { g: { name: "Rebels" } } }).map(({ name }) => name), ["Abe", "Zed"]);
});

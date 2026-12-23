/*! Open Historia — tests of a small model's country sheet © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localStatSheet.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { mendLocalCalibration, sheetToolForLocal } from "./localStatSheet.js";
import { getGameplayTool } from "./gameplaySchemas.js";
import { validateNativeEconomicCalibration } from "../../runtime/countryStatsCalibration.js";

const tool = getGameplayTool("countryStatSheet");
const anchor = (extra) => ({ mode: "historical_start", historyAuthorityCutoff: "2015-12-31", basis: "Real figures of 2015.", anchorYear: 2015, anchorCurrency: "USD", nominalGdpBillions: 540, nominalGdpPerCapita: 13500, rebasedGdpPerCapita2026Eur: 14500, divergenceEventIds: [], ...extra });
const rows = (gdpPerCapita) => [{ geography: "Argentina", group: "core", population: 40_000_000, gdpPerCapita }];
const verdict = ({ economicCalibration, components }) => validateNativeEconomicCalibration({ calibration: economicCalibration, components, eligibleEvidenceIds: ["e1"], currentDate: "2016-01-01", populationCalibration: { mode: "historical_start" } });

test("the anchors are demanded where the call wants them, first, and left out where it does not", () => {
  const first = sheetToolForLocal(tool, { population: true, economy: true }).schema;
  assert.deepEqual(Object.keys(first.properties).slice(0, 2), ["economicCalibration", "populationCalibration"]);
  assert.ok(["economicCalibration", "populationCalibration", "territorialMacroComponentsText"].every((key) => first.required.includes(key)));
  const later = sheetToolForLocal(tool).schema;
  assert.equal("economicCalibration" in later.properties || "populationCalibration" in later.properties, false);
  assert.deepEqual(later.required, tool.schema.required);
  assert.deepEqual(sheetToolForLocal({ schema: { properties: { morale: {} } } }), { schema: { properties: { morale: {} } } }, "a scenario's own sheet is as it was");
});

test("rows far from the anchor are brought to it, near ones are left", () => {
  assert.equal(mendLocalCalibration({ economicCalibration: anchor(), components: rows(4104) }).components[0].gdpPerCapita, 14500);
  assert.equal(mendLocalCalibration({ economicCalibration: anchor(), components: rows(13500) }).components[0].gdpPerCapita, 13500);
  // What an event of the campaign brought about is not a slip.
  assert.equal(mendLocalCalibration({ economicCalibration: anchor({ divergenceEventIds: ["e1"] }), components: rows(7000), eligibleEvidenceIds: ["e1"] }).components[0].gdpPerCapita, 7000);
});

test("a slip in the anchors no longer costs the country its sheet", () => {
  for (const slip of [
    { mode: "counterfactual_start" }, { anchorYear: 2018 }, { divergenceEventIds: ["made up"] }, { rebasedGdpPerCapita2026Eur: 45000 },
    { rebasedGdpPerCapita2026Eur: 540 }, { nominalGdpBillions: 540000 }, { nominalGdpPerCapita: 135 },
  ]) assert.equal(verdict(mendLocalCalibration({ economicCalibration: anchor(slip), populationCalibration: { mode: "historical_start" }, components: rows(12000), eligibleEvidenceIds: ["e1"] })), "", JSON.stringify(slip));
  assert.equal(mendLocalCalibration({ components: rows(1) }).economicCalibration, undefined);
});

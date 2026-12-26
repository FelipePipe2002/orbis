/*! Open Historia — institution shipped-language coverage regression. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { SHIPPED_PACK_LANGUAGES } from "./i18n.js";

import { catalogText, extractFromSource } from "../../scripts/i18n/extractStrings.mjs";

const fixedStrings = ["InstitutionsWorkspace", "InstitutionAuthoringPanel"].flatMap(name => {
  const file = `src/Game/GameUI/${name}.jsx`;
  const source = fs.readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
  const { exact, patterns, error } = extractFromSource(source, file);
  assert.ifError(error);
  return [...exact, ...patterns].map(([entry]) => catalogText(entry)).filter(Boolean);
});
const catalog = JSON.parse(fs.readFileSync(new URL("../../public/lang/catalog-en.json", import.meta.url), "utf8"));

// Match visible strings in these screens, including dynamic patterns. Substring
// matching would count "Life" in "Lifecycle" and "Error" in "setError".
const runtimeErrorsShownByWorkspace = ["Proposal requires a stable id and title."];
const required = [...new Set([...fixedStrings, ...runtimeErrorsShownByWorkspace])];

test("institution runtime errors shown by the workspace are in the English catalog", () => {
  for (const value of runtimeErrorsShownByWorkspace) {
    assert.ok(catalog.includes(value), `${value} is missing from catalog-en.json`);
  }
});

test("every shipped language pack covers the fixed institution authoring and governance UI", () => {
  assert.ok(required.length > 250, "institution coverage unexpectedly shrank; update this regression if the UI was intentionally reorganized");
  for (const language of SHIPPED_PACK_LANGUAGES) {
    const pack = JSON.parse(fs.readFileSync(new URL(`../../public/lang/${language}.json`, import.meta.url), "utf8"));
    for (const english of required) {
      const translated = String(pack[english] ?? "").trim();
      assert.ok(translated, `${language}: missing ${english}`);
    }
  }
});

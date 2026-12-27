/*! Orbis — the route through a panel uses what is on screen, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { challengeFor, clipControl, controlGuide, controlPath } from "./guideControls.js";

test("one short path per panel keeps duplicate rows available without repeated steps", () => {
    const { all, stops } = controlPath(["shared-close", "life-send", "life-contact", "life-contact",
        "life-message", "shared-help", "shared-resize", "unknown", "constructor"]);
    assert.deepEqual(stops, ["life-contact", "life-message", "life-send"]);
    assert.deepEqual(all, [...stops, "shared-close", "shared-help", "shared-resize"]);
    assert.deepEqual(controlPath(["shared-close", "shared-help"]).stops, []);
});

test("a panel can expose many buttons without making every button compulsory", () => {
    const { all, stops } = controlPath(Object.keys(controlGuide));
    assert.equal(stops.length, 4);
    assert.equal(all.length, Object.keys(controlGuide).length);
    assert.ok(all.every(key => controlGuide[key].label && controlGuide[key].text));
});

test("conditional controls and challenges are chosen from the rendered panel", () => {
    assert.deepEqual(controlPath(["gov-duration", "gov-write"]).stops, ["gov-write", "gov-duration"]);
    assert.deepEqual(controlPath(["gov-submit", "gov-write"]).stops, ["gov-write", "gov-submit"]);
    assert.equal(challengeFor(["gov-ranking", "gov-ranking"], "gov-ranking"), null);
    assert.equal(challengeFor(["gov-compile", "gov-politics"]), null);
    assert.equal(challengeFor(["gov-ranking", "gov-diplomacy"], "gov-ranking"), "gov-diplomacy");
    assert.equal(challengeFor(["life-sheet-life", "life-sheet-money"]), "life-sheet-money");
});

test("scrolling past an edge only leaves the part of the control inside the panel clickable", () => {
    const clip = { top: 80, bottom: 130, left: 20, right: 110 };
    const row = { top: 110, bottom: 160, left: 12, right: 72 };
    assert.deepEqual(clipControl(row, clip), { top: 110, bottom: 130, left: 20, right: 72, width: 52, height: 20 });
    assert.equal(clipControl({ ...row, top: 140 }, clip), null);
    assert.equal(clipControl({ ...row, left: 130, right: 160 }, clip), null);
});

test("instructions, examples and practice questions can all be translated", () => {
    const catalog = new Set(JSON.parse(readFileSync(new URL("../../../public/lang/catalog-en.json", import.meta.url), "utf8")));
    for (const [key, hint] of Object.entries(controlGuide)) {
        for (const text of [hint.label, hint.text, hint.challenge, hint.example]) {
            if (text) assert.ok(catalog.has(text), key + " missing from the English catalog");
        }
    }
});

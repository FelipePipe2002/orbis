/*! Open Historia — tests of the left panels' sizes © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { clampPanelSize, keyedPanelSize, panelSizeCss, readPanelSize, writePanelSize } from "./panelSize.js";

const storage = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key), map }; };
const screen = { width: 80, height: 50 };

test("a dragged size is kept per panel, and a reset forgets it", () => {
    const store = storage();
    writePanelSize(store, "events", { width: 40, height: 30 });
    assert.deepEqual(readPanelSize(store, "events"), { width: 40, height: 30 });
    assert.deepEqual(readPanelSize(store, "actions"), { width: null, height: null });
    writePanelSize(store, "events", { width: null, height: null });
    assert.equal(store.map.size, 0);
    assert.deepEqual(readPanelSize({ getItem: () => "{broken" }, "events"), { width: null, height: null });
    assert.deepEqual(readPanelSize(undefined, "events"), { width: null, height: null });
});

test("no size is larger than the screen or too small to read", () => {
    assert.deepEqual(clampPanelSize({ width: 500, height: 500 }, screen), { width: 79, height: 41 });
    assert.deepEqual(clampPanelSize({ width: 2, height: 2 }, screen), { width: 22, height: 20 });
    assert.deepEqual(clampPanelSize({ width: 40, height: 30 }, { width: 24, height: 24 }), { width: 23, height: 15 }, "a phone gets what it has");
});

test("the Events panel reads at full height, and a dragged one is still capped by the window", () => {
    assert.deepEqual(panelSizeCss("events", {}), { width: "min(max(22rem, min(44rem, 48vw)), calc(100vw - 1rem))", height: "calc(100vh - 9rem)" });
    assert.deepEqual(panelSizeCss("events", { width: 50, height: 25 }), { width: "min(50rem, calc(100vw - 1rem))", height: "min(calc(100vh - 9rem), 25rem)" });
});

test("a panel of buttons is as high as what it holds, until it is dragged", () => {
    assert.equal(panelSizeCss("timeline", {}, { tall: false }).height, "auto");
    assert.equal(panelSizeCss("timeline", { width: null, height: 30 }, { tall: false }).height, "min(calc(100vh - 9rem), 30rem)");
});

test("the arrow keys size it from its corner, and Home puts it back", () => {
    const at = { width: 36, height: 30 };
    assert.equal(keyedPanelSize("ArrowRight", at, { screen }).width, 37);
    assert.equal(keyedPanelSize("ArrowUp", at, { screen, shift: true }).height, 34);
    assert.equal(keyedPanelSize("ArrowLeft", { width: 22, height: 30 }, { screen }).width, 22);
    assert.deepEqual(keyedPanelSize("Home", at, { screen }), { width: null, height: null });
    assert.equal(keyedPanelSize("Enter", at, { screen }), null);
});

/*! Orbis — first-round guide placement, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { guideLayout } from "./guideLayout.js";

const desktop = { width: 1440, height: 900 };
const card = { width: 360, height: 292 };
const drawer = { left: 1008, top: 0, width: 432, height: 900 };
const orders = { left: 8, top: 80, width: 700, height: 738 };

test("a right drawer leaves the top left free and clips the light at the window edges", () => {
    assert.deepEqual(guideLayout(desktop, drawer, card), {
        hole: { left: 1004, top: 0, width: 436, height: 900 },
        card: { left: 24, top: 24 },
    });
});

test("a tall lower-left panel sends the lesson to the bottom right until the panel moves", () => {
    const first = guideLayout(desktop, orders, card);
    assert.deepEqual(first.hole, { left: 4, top: 76, width: 708, height: 746 });
    assert.deepEqual(first.card, { left: 1056, top: 584 });
    const moved = guideLayout(desktop, { ...orders, left: 648.5 }, card);
    assert.equal(moved.hole.left, 644.5);
    assert.deepEqual(moved.card, { left: 24, top: 24 });
});

test("a short panel leaves room above it until longer text makes the lesson taller", () => {
    const short = { x: 8, y: 400, width: 710, height: 410 };
    assert.equal(guideLayout(desktop, short, card).card.left, 24);
    assert.equal(guideLayout(desktop, short, { ...card, height: 416 }).card.left, 1056);
});

test("a tight window gives up margin to avoid overlap and covers as little as possible if it must", () => {
    const tight = guideLayout({ width: 1080, height: 860 }, orders, card);
    assert.ok(tight.card.left >= tight.hole.left + tight.hole.width);
    assert.ok(tight.card.left + card.width <= 1080);
    const narrow = guideLayout({ width: 1000, height: 860 }, orders, card);
    // There are 76 pixels above the opening and only 38 below.
    assert.deepEqual(narrow.card, { left: 640, top: 0 });
});

test("hidden or missing panels leave no opening, including during the first frame of a slide", () => {
    for (const rect of [null, { ...drawer, left: 1440 }, { ...orders, top: -739 }, { ...orders, width: 0 }]) {
        assert.deepEqual(guideLayout(desktop, rect, card).hole, { left: 0, top: 0, width: 0, height: 0 });
    }
});

test("the visible part of an oversized target stays lit and card coordinates never go negative", () => {
    const phone = { width: 375, height: 684 };
    const rect = { left: -30, top: -8, width: 780, height: 720 };
    const full = guideLayout(phone, rect, { width: 410, height: 760 });
    assert.deepEqual(full.hole, { left: 0, top: 0, ...phone });
    assert.deepEqual(full.card, { left: 0, top: 0 });
    const zero = guideLayout({ width: 0, height: 0 }, rect, card);
    assert.deepEqual(zero.hole, { left: 0, top: 0, width: 0, height: 0 });
    assert.deepEqual(zero.card, { left: 0, top: 0 });
});

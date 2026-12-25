/*! Open Historia — tests for the map that goes where somebody points © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { flyTo } from "./flyTo.js";

test("the map goes there beside the panel, and nowhere without a place", () => {
  const calls = [];
  const map = (width) => ({ getZoom: () => 3, getContainer: () => ({ clientWidth: width }), flyTo: (to) => calls.push(to) });
  assert.equal(flyTo(map(1400), { lng: -4.9, lat: 57 }), true);
  assert.equal(flyTo(map(375), { lng: -4.9, lat: 57 }), true);
  assert.deepEqual(calls.map((one) => [one.center, one.zoom, one.offset[0] > 0]), [[[-4.9, 57], 5.2, true], [[-4.9, 57], 5.2, false]]);
  assert.equal(flyTo(map(1400), { lat: 57 }), false);
  assert.equal(flyTo(null, { lng: 1, lat: 1 }), false);
});

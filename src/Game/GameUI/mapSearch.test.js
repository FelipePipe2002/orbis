/*! Orbis — map search and delayed results, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildUnitPlaceEntries } from "../../runtime/placeSearch.js";
import { createMapLookup, mapSearchHint, mapSearchRows } from "./mapSearch.js";

const local = place => ({ primary: place.name, payload: place.payload });
const loc = { lng: 12, lat: 24 };
const unit = buildUnitPlaceEntries([{ id: "u", name: "North Guard", ...loc }])[0];
const rename = { name: "North Hill", aliases: ["north hill"], lookup: "Old Hill" };
const remote = { query: "North", results: [{ primary: "North Beach", ...loc }, { primary: "North Guard", ...loc }] };

test("keyboard and pointer get current answers, with visible units first and no online duplicates", () => {
  const rows = mapSearchRows([unit], " north ", remote, false, local);
  assert.deepEqual(rows.map(row => row.primary), ["North Guard", "North Beach"]);
  assert.equal(rows[0].payload.id, "u");
  assert.deepEqual(mapSearchRows([unit], "North G", remote, false, local), [local(unit)]);
  assert.deepEqual(mapSearchRows([unit], "N ", remote, false, local), []);
});

test("on a fictional map neither an online answer nor an alias requiring a geocoder is selectable", () => {
  assert.deepEqual(mapSearchRows([rename, unit], "North", remote, true, local), [local(unit)]);
  assert.deepEqual(mapSearchRows([rename], "North", remote, true, local), []);
  assert.equal(mapSearchRows([rename], "North", remote, false, local)[0].primary, "North Hill");
});

test("search tells an empty answer apart from a pending or failed request", () => {
  const state = { query: "North", localOnly: false, answered: false, count: 0 };
  assert.match(mapSearchHint({ ...state, query: "  " }), /two characters/);
  assert.match(mapSearchHint(state), /Searching/);
  assert.match(mapSearchHint({ ...state, answered: true }), /No match/);
  assert.match(mapSearchHint({ ...state, localOnly: true }), /No match/);
  assert.match(mapSearchHint({ ...state, status: "offline" }), /Try again/);
  assert.match(mapSearchHint({ ...state, status: "loading" }), /Finding/);
  assert.equal(mapSearchHint({ ...state, count: 1 }), "");
});

test("editing or closing search discards a late camera move, including a reply ignoring cancellation", async () => {
  const pending = [];
  const lookup = createMapLookup((name, signal) => new Promise((resolve, reject) => {
    pending.push({ name, signal, resolve, reject });
  }));
  const log = [];
  const run = name => lookup.run(name, rows => log.push(rows), () => log.push("offline"));
  const first = run("North");
  const second = run("South");
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve([loc, { lat: NaN, lng: 22 }]);
  pending[0].resolve([{ lng: 41, lat: 22 }]);
  await Promise.all([first, second]);
  const closed = run("West");
  lookup.cancel();
  pending[2].resolve([loc]);
  const failed = run("East");
  pending[3].reject(new Error("offline"));
  await Promise.all([closed, failed]);
  assert.deepEqual(log, [[loc], "offline"]);
});

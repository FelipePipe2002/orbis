// A structure's builder and the country where it stands can differ.
// Run with node --test src/Game/AI/placementPublicWorks.test.js
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

import {
    describeApproximatePlacement, describeOtherKind, distanceKm, hashText, homeWaters, nearestInteriorPoint, nearestSea,
    pointInGeometry, regionWithinContainer, resolvePlacement, resolveRegionPlacement, seasForMap,
} from "./placement.js";
import { buildLookupContext } from "./lookupTools.js";
import { editDistance, foldRegionKey, matchRegionName, stripRegionAffixes } from "./regionMatch.js";
import { findUnitByRef, readNameRef, stripKindTags } from "./nameRefs.js";
import { FOOTPRINT_KM, obstaclesOf, spaceOut } from "../../runtime/featureSpacing.js";
import { createApplicationReceipt, noteReceipt } from "../../runtime/applicationReceipt.js";
import { placementNote } from "../../runtime/receiptPlayerNotes.js";
import { applyMarkerOps } from "../../runtime/gameState.js";
import { waterTypeIds } from "../../runtime/regionTypes.js";
import { countryGidFromIdentity } from "../../runtime/countryFlags.js";
import { toCountryName } from "../../runtime/ownerNames.js";
import { resolveStockCountryCode } from "../../runtime/polityIdentity.js";

// As in placementPass.test.js, run the placement pass cut out of the app.
// Here the gazetteer itself matters. Keep the real one, including its cache,
// country ranking and shared-name check. Both towns are on the local map.
const source = readFileSync(new URL("./gameplay.js", import.meta.url), "utf8");
const start = source.indexOf("const buildPlacementGazetteer = ");
const end = source.indexOf("// A garrison or base on another power's land is deployed by");
assert.ok(start !== -1 && end > start);
const helpers = {
    normalizeArray: (value) => Array.isArray(value) ? value : [],
    normalizeString: (value) => String(value ?? "").trim(),
    foldRegionKey, waterTypeIds, toCountryName, resolveStockCountryCode, countryGidFromIdentity,
    matchRegionName, stripRegionAffixes, editDistance, pointInGeometry, placementDistanceKm: distanceKm,
    nearestInteriorPoint, seasForMap, obstaclesOf, spaceOut, FOOTPRINT_KM,
    resolvePlacement, resolveRegionPlacement, describeApproximatePlacement, nearestSea, homeWaters,
    placementHash: hashText, noteReceipt, placementNote, findUnitByRef, readNameRef, regionWithinContainer,
    describeOtherKind, stripKindTags, noteUndeployedPosts() {}, logDebugEvent() {},
    worldCities: { find: () => [] },
};
const place = new Function(...Object.keys(helpers), source.slice(start, end) + "\nreturn resolvePlacements;")(...Object.values(helpers));

const region = (owner, x) => ({
    id: owner + "-bank", owner, name: owner + " Bank",
    geometry: { type: "Polygon", coordinates: [[[x, 10], [x + 4, 10], [x + 4, 14], [x, 14], [x, 10]]] },
});
const regions = [region("Westmark", 10), region("Eastland", 20)];
const town = { Westmark: [12, 12], Eastland: [22, 12] };
const road = (at, ownerCode) => ({ op: "build", kind: "road", name: "North Road", at, ...(ownerCode && { ownerCode }) });
const hospital = (at, ownerCode) => ({ op: "build", marker: { kind: "hospital", name: "County Hospital", at, ...(ownerCode && { ownerCode }) } });

const build = async (markerOps, order) => {
    const cities = order.map((owner) => ({ name: "Millhaven", coordinates: town[owner] }));
    const world = { units: [], markers: [] };
    const context = buildLookupContext({ world, regions, cities });
    const receipt = createApplicationReceipt();
    const tally = await place([{ impacts: { markerOps }, path: "$.events[0]" }], world,
        { receipt, noteGround: true, lookupContext: async () => context });
    assert.equal(tally.placed, markerOps.length);
    const saved = applyMarkerOps([], markerOps);
    assert.equal(saved.length, markerOps.length);
    for (const [index, entry] of markerOps.entries()) {
        const target = entry.marker ?? entry;
        const marker = saved[index];
        assert.equal(marker.name, target.name);
        assert.equal(marker.kind, target.kind);
        assert.equal(marker.ownerCode, target.ownerCode || "");
        assert.equal(target.approximate, undefined);
        assert.deepEqual([marker.lng, marker.lat], town[target.groundOwner]);
    }
    return { ground: markerOps.map((entry) => (entry.marker ?? entry).groundOwner), notes: receipt.notes };
};

for (const order of [["Westmark", "Eastland"], ["Eastland", "Westmark"]]) {
    const [first, second] = order;
    test(first + " listed first, a bare shared town follows each builder in the same payload", async () => {
        const { ground, notes } = await build([road("Millhaven", second), hospital("Millhaven", first)], order);
        assert.deepEqual(ground, [second, first]);
        assert.equal(notes.length, 2);
        for (const [index, note] of notes.entries()) {
            assert.equal(note.kind, "adjusted");
            for (const name of ["Millhaven", first, second]) assert.ok(note.text.includes(name));
            assert.ok(note.text.includes("placed in " + ground[index]));
        }
    });

    test(first + " listed first, an explicit country wins even abroad or with no owner", async () => {
        for (const op of [road("Millhaven, " + second, first), hospital("city: Millhaven, country: " + second)]) {
            const { ground, notes } = await build([op], order);
            assert.deepEqual(ground, [second]);
            assert.deepEqual(notes, []);
        }
    });

    test(first + " listed first, an ownerless shared name reports the choice without inventing an owner", async () => {
        const { ground, notes } = await build([hospital("Millhaven")], order);
        assert.deepEqual(ground, [first]);
        assert.equal(notes.length, 1);
        assert.equal(notes[0].kind, "adjusted");
        for (const name of ["Millhaven", first, second]) assert.ok(notes[0].text.includes(name));
        assert.ok(notes[0].text.includes("placed in " + first));
    });
}

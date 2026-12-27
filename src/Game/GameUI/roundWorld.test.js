/*! Orbis — comparing the record without giving away a turn, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { roundWorldChanges } from "./roundWorld.js";

const date = "2026-06-03";
const game = { round: 3, gameDate: date, country: "West" };
const initial = { game, world: {}, events: [] };

test("diary pages show the date, scene closing and replacements, never the lines or hidden outcome", () => {
    const page = { id: "private-key", title: "Meeting on the pier", date, lines: [{ says: "Private words" }] };
    const life = (...diary) => ({ ...initial, world: { person: { name: "Jo", diary } } });
    const before = life({ ...page, over: true }, { id: "visit", title: "A visit", date });
    const after = life({ ...page, hangs: { comes: "Private outcome" } });
    const rows = roundWorldChanges(before, after).diary;
    assert.deepEqual(rows, [
        { label: page.title, before: "3 Jun 2026 · Scene ended", after: "3 Jun 2026" },
        { label: "A visit", before: "3 Jun 2026", after: "—" },
    ]);
    assert.deepEqual(roundWorldChanges(after, life(page)).diary, []);
    const edit = roundWorldChanges(after, life({ ...page, lines: [{ says: "Private edit" }] }));
    assert.match(edit.diary[0].after, /Changed/);
    assert.doesNotMatch(JSON.stringify(edit), /private/i);
});

test("events stop at the first unseen event and exclude hidden audiences and future records", () => {
    const message = (id, title) => ({ id, date, title, description: "Private copy" });
    const current = {
        ...initial,
        world: { simulationHistory: [{ round: 3, eventIds: ["now", "later", "end"] }] },
        events: [
            message("now", "Bridge opens"), message("later", "Private reveal"), message("end", "Private ending"),
            { ...message("other", "Private order"), audience: ["East"] },
            { ...message("next", "Private plan"), date: "2026-06-04" },
            { ...message("mine", "Private detail"), private: true },
            { ...message("new", "Private idea"), visible: false },
        ],
    };
    const preview = roundWorldChanges(current, initial, { unseen: new Set(["later"]) });
    assert.deepEqual(preview.events, [{ label: "Bridge opens", before: "3 Jun 2026", after: "—" }]);
    const edit = { ...current, events: [{ ...current.events[0], description: "Private edit" }] };
    const changes = roundWorldChanges(current, edit, { unseen: new Set(["later"]) });
    assert.deepEqual(changes.events, [{ label: "Bridge opens", before: "3 Jun 2026", after: "3 Jun 2026 · Changed" }]);
    assert.doesNotMatch(JSON.stringify(changes), /private/i);
});

test("the government sees its own changes to the map and units without regional IDs, flag bytes or foreign troop names", () => {
    const unit = { id: "private-id", name: "Harbour watch", type: "infantry", status: "idle", strength: 80, ownerCode: "West" };
    const now = {
        ...initial, colors: { West: "#7f0102" }, flags: { West: "Private flag bytes" },
        world: {
            regionOwnershipOverrides: { privateDock: "West", privatePort: "West", other: "North" },
            regionSovereigntyOverrides: { privateBay: "West" },
            units: [unit, { ...unit, id: "east", name: "Private regiment", ownerCode: "East" }],
        },
    };
    const earlier = { ...initial, world: {
        regionOwnershipOverrides: { privateDock: "East", privatePort: "East", other: "South" },
        units: [{ ...unit, strength: 100 }],
    } };
    const preview = roundWorldChanges(now, earlier);
    assert.deepEqual(preview.map, [
        { label: "Control · 2 regions", before: "Your country", after: "Foreign" },
        { label: "Sovereignty · 1 region", before: "Your country", after: "Scenario map" },
        { label: "Flag", before: "Custom", after: "Scenario map" },
        { label: "Color", before: "Custom", after: "Scenario map" },
    ]);
    assert.deepEqual(preview.units, [
        { label: unit.name, before: "infantry · 80% · idle", after: "infantry · 100% · idle" },
    ]);
    assert.doesNotMatch(JSON.stringify(preview), /private|#7f0102|East|South|North/i);
    const pending = roundWorldChanges(now, earlier, { unseen: new Set(["later"]) });
    assert.deepEqual(pending.map, []);
    assert.deepEqual(pending.units, []);
});

test("file counts respect the government audience, keep intercepted papers sealed and stay out of a person's game", () => {
    const filed = {
        ...initial,
        world: { reports: [
            { id: "public", visibleTo: null, title: "Private caption" },
            { id: "staff", visibleTo: ["West"], body: "Private report" },
            { id: "other", visibleTo: ["East"] },
        ] },
        intercepts: { PrivateTarget: {
            reportId: "private-file",
            politicalAssessment: { summary: "Private notes" },
            exchanges: ["private-exchange", "doc-staff"].map(id => ({
                id, counterpart: "Private country", subject: "Private message", messages: [{ cipher: "Private cipher" }],
            })),
        } },
    };
    const preview = roundWorldChanges(initial, filed);
    assert.deepEqual(preview.reports, [
        { label: "Documents", before: "0", after: "2" },
        { label: "Intercepts", before: "0", after: "1" },
        { label: "Political assessments", before: "0", after: "1" },
    ]);
    assert.doesNotMatch(JSON.stringify(preview), /private/i);
    assert.deepEqual(roundWorldChanges(initial, filed, { unseen: new Set(["later"]) }).reports, []);
    const life = state => ({ ...state, world: { ...state.world, person: { name: "Jo" } } });
    assert.deepEqual(roundWorldChanges(life(initial), life(filed)).reports, []);
    assert.deepEqual(roundWorldChanges(initial, { ...filed, game: { country: "East" } }).reports, []);
});

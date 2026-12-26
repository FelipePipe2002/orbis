/*! Orbis — confirming results from a diary, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { sheetResults, confirmSheetResult } from "./sheetResults.js";

const date = "2020-06-04";
const point = { id: "shifts", date: "06-01", yearly: { from: 2019, to: 2021, except: [] }, own: true, for: ["staff"], sets: { key: "Shift" } };
const life = { sheet: [{ key: "Shift", of: ["Day", "Night", "Unknown"], unset: "Unknown", tag: true }], story: [point] };
const dialogue = { who: "Supervisor", says: "You are on Night." };
const narration = { who: "", says: "You take the night shift." };
const entry = { date: "2020-06-03", id: "result", kind: "next", title: "The rota", lines: [dialogue, narration] };
const person = { name: "Ari", tags: ["staff"], sheet: [{ key: "Shift", value: "Unknown" }], diary: [{ kind: "start", date: "2020-06-01" }, entry] };
const suggested = { key: "Shift", value: "Night", id: "result", title: "The rota" };

test("confirmation rechecks the source and updates the sheet and its tag only once", () => {
    const world = { person, life };
    assert.deepEqual(sheetResults(life, person, null, date), [suggested]);
    assert.equal(confirmSheetResult(world, { ...suggested, value: "Day" }, date), null);
    const confirmed = confirmSheetResult(world, suggested, date);
    assert.equal(confirmed.person.sheet[0].value, "Night");
    assert.deepEqual(confirmed.person.tags, ["staff", "night"]);
    assert.equal(confirmed.person.diary, person.diary);
    assert.equal(confirmSheetResult(confirmed, suggested, date), null);
    assert.equal(world.person.sheet[0].value, "Unknown");
});

test("no guessed result from the player's wishes, a spectator, a future or open event, or conflicting accounts", () => {
    const find = (lines, changes, story, when = date) => sheetResults(life, { ...person, diary: [person.diary[0], { ...entry, lines }], ...changes }, story, when);
    for (const lines of [[dialogue], [narration], [{ ...dialogue, me: true }, narration], [dialogue, { says: "Day" }], [dialogue, { says: "Night or Day?" }]]) {
        assert.deepEqual(find(lines), []);
    }
    assert.deepEqual(find(entry.lines, { tags: [] }), []);
    assert.deepEqual(find(entry.lines, {}, { open: "shifts@2020" }), []);
    assert.deepEqual(find(entry.lines, {}, { points: { "shifts@2020": { standing: "off" } } }), []);
    assert.deepEqual(find(entry.lines, {}, null, "2020-06-01"), []);
});

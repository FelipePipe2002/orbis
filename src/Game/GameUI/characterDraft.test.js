/*! Orbis — character field changes and AI review, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readCharacter, saveCharacter } from "../../runtime/characterEditor.js";
import { MAX_FIELDS } from "../../runtime/lifeProfile.js";
import { readFieldSuggestions } from "../AI/personTracking.js";
import { addFields, changeField, characterValues, visibleFields } from "./characterDraft.js";

const world = {
    life: {
        sheet: [
            { key: "Year", type: "number", when: { key: "Winner", value: "Yes" } },
            { key: "Winner", type: "choice", of: ["Yes", "No"] },
            { key: "Team", type: "choice", of: ["West", "East"], unset: "Unknown" },
        ],
        gauges: [{ name: "Stamina", usual: 70 }],
    },
    person: { name: "Robin", sheet: [{ key: "Winner", value: "No" }, { key: "Team", value: "West" }] },
};
const original = readCharacter(world);
const visible = draft => visibleFields(draft.fields).map(({ field }) => field.key);

test("the editor respects conditional fields and keeps story and preset definitions intact", () => {
    assert.deepEqual(visible(original), ["Winner", "Team"]);
    const won = changeField(original, 1, { value: "Yes", key: "Renamed", dynamic: true });
    assert.deepEqual(visible(won), ["Year", "Winner", "Team"]);
    assert.equal(won.fields[1].dynamic, false);
    const year = changeField(won, 0, { value: "2019" });
    const applied = saveCharacter(world, original, characterValues(year));
    assert.equal(applied.person.sheet[0].value, "2019");
    assert.deepEqual(changeField(year, 2, { value: "East" }), year);
    assert.deepEqual(changeField(year, 1, null), year);
    const no = changeField(year, 1, { value: "No" });
    assert.deepEqual(saveCharacter(world, original, characterValues(no)).person.sheet, world.person.sheet);
});

test("AI suggestions are editable new fields until explicitly saved, even with extra model properties", () => {
    const suggestions = readFieldSuggestions({ fields: [
        { label: "Goals", kind: "total", rule: "Count my goals." },
        { label: "Assists", kind: "total", rule: "Count my assists." },
    ] });
    const draft = addFields(original, [...suggestions, { key: "Club", type: "choice", of: ["East"], locked: true, custom: false }]);
    assert.equal(draft.fields[5].type, "text");
    assert.equal(draft.fields[5].custom, true);
    assert.equal(draft.fields[5].locked, undefined);
    assert.deepEqual(readCharacter(world), original);
    const review = changeField(changeField(draft, 3, { key: "Career goals", value: "8" }), 5, null);
    assert.equal(review.fields[3].additive, true);
    assert.ok(characterValues(review).fields.every(field => !Object.hasOwn(field, "added")));
    const after = readCharacter(saveCharacter(world, original, characterValues(review)));
    assert.deepEqual(after.fields.slice(-2).map(({ key, value }) => [key, value]), [["Career goals", "8"], ["Assists", "0"]]);
    assert.equal(changeField(after, 3, { key: "Other" }).fields[3].key, "Career goals");
    assert.equal(changeField(after, 3, { dynamic: false }).fields[3].additive, false);
    assert.equal(changeField(after, 3, { type: "text" }).fields[3].additive, false);
});

test("new fields start by hand, can become running totals and respect the shared limit", () => {
    const added = addFields(original);
    assert.equal(added.fields[3].dynamic, false);
    const total = changeField(added, 3, { type: "number", dynamic: true, additive: true });
    assert.equal(total.fields[3].value, "0");
    const full = addFields(total, Array(MAX_FIELDS).fill({ key: "Stat" }));
    assert.equal(full.fields.length, MAX_FIELDS);
    assert.deepEqual(addFields(full), full);
});

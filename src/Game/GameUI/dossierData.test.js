/*! Orbis — player-facing details of a life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { locationOf, schooling, skillGroups, startingItems, stillUnknown } from "./dossierData.js";
import { abilities, possessions } from "./lifeProperty.js";

test("a character abroad sees the current place, with the home town only as a fallback", () => {
    const person = { town: "Marseille", place: { country: "Peru", name: "Lima" } };
    assert.equal(locationOf(person), "Lima");
    assert.equal(locationOf({ town: person.town }), "Marseille");
    assert.equal(locationOf({}), "");
});

test("a possible enrolment, a future start and an actual school year are distinct", () => {
    const life = { stages: { day: "09-01", names: ["Novice", "Apprentice"], after: "Graduate" } };
    const student = { entered: "2029-09-01" };
    const date = "2030-08-20";
    assert.deepEqual(schooling({}, null, date), {});
    assert.deepEqual(schooling({ ...student, setupFacts: { enrollment: "none" } }, life, date), {});
    assert.deepEqual(schooling({ ...student, setupFacts: { enrollment: "eligible" } }, life, date), { eligible: true });
    const next = { setupFacts: { enrollment: "scheduled", startsOn: "2030-09-01" } };
    assert.deepEqual(schooling(next, life, date), { starts: "2030-09-01" });
    assert.deepEqual(schooling(next, life, "2030-09-01"), { stage: "Novice" });
    assert.deepEqual(schooling(student, life, "2030-09-01"), { stage: "Apprentice" });
    assert.deepEqual(schooling(student, life, "2031-09-01"), { stage: "Graduate" });
});

test("subjects stay separate from general abilities and other skills before a lesson starts", () => {
    const skills = [
        { name: "Strength", value: 46, general: true },
        { name: "Música", value: 1, talent: "gifted" },
        { name: "Weaving", value: 63 },
        { name: "Painting", value: 35, lesson: true },
        { name: "Climbing", value: 90 },
        { name: "Forbidden", value: 100, private: true },
    ];
    const before = structuredClone(skills);
    const groups = skillGroups(skills, [{ name: "MU\u0301SICA" }]);
    assert.deepEqual(groups.attributes, [skills[0]]);
    assert.deepEqual(groups.academic, [skills[1], skills[3]]);
    assert.deepEqual(groups.custom, [skills[4], skills[2]]);
    assert.deepEqual(skills, before);
});

test("a change in ownership replaces the original entry without disclosing private accounts", () => {
    const person = {
        ready: true, name: "Rue", setupFacts: { inventory: ["Boots", "Bag", "Map"] },
        facts: [
            { kind: "owner", of: "boots", by: "Alex" },
            { kind: "owner", of: "Bag", by: "Rue" },
            { kind: "owner", of: "Map", by: "Alex", private: true },
            { kind: "permission", of: "borrow the cart", to: "Rue", by: "Alex" },
        ],
        skills: [{ name: "Forging", hidden: true, value: 85, abilities: [{ at: 50, what: "Forge a sword" }] }],
    };
    assert.deepEqual(startingItems(person), ["Map"]);
    assert.deepEqual(possessions(person), [
        { label: "What you own", items: ["Bag"] },
        { label: "Permission from", items: ["Alex · borrow the cart"] },
    ]);
    assert.deepEqual(abilities(person), []);
});

test("a question leaves the unknown list only once its answer is visible", () => {
    assert.deepEqual(stillUnknown({
        setupFacts: { unknownFields: ["Clan", "Rank"] },
        sheet: [{ key: "clan", value: "Oak" }, { key: "Rank", private: true, value: "Chief" }],
    }), ["Rank"]);
});

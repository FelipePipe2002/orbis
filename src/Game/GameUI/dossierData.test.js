/*! Orbis — player-facing details of a life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { locationOf, schooling, skillGroups, startingItems, stillUnknown, studyRecord } from "./dossierData.js";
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

test("a signed choice and a technique's history are separate from marks and later observations", () => {
    const date = "2055-03-08";
    const exercise = { subject: "Navigation", name: "Read a bearing" };
    const person = {
        skills: [{ name: "Navigation", value: 96, lesson: true }],
        diary: [{ id: "exam", date }],
        learning: [
            { ...exercise, state: "mastered", result: "passed", date, source: "exam", detail: "Accurate to one degree." },
            { ...exercise, state: "attempted", result: "partial", date: "2055-03-04" },
            { ...exercise, state: "seen" },
            { ...exercise, state: "seen", date: "2055-03-10" },
            { ...exercise, state: "attempted", result: "failed", date: "2055-03-01" },
        ],
        courseChoices: [{ date: "2055-03-01", subjects: ["Tailoring"] }, { date, subjects: [] }],
    };
    const original = structuredClone(person);
    const early = studyRecord(person, "2055-03-06");
    assert.deepEqual(early.choice.subjects, ["Tailoring"]);
    assert.equal(early.techniques[0].state, "attempted");
    assert.deepEqual(early.techniques[0].history.map(row => row.result ?? row.state), ["partial", "failed", "seen"]);
    const later = studyRecord(person, "2055-03-10");
    assert.deepEqual(later.choice.subjects, []);
    assert.equal(later.techniques.length, 1);
    assert.equal(later.techniques[0].state, "mastered");
    assert.equal(later.techniques[0].history[1].detail, "Accurate to one degree.");
    assert.deepEqual(person, original);
});

test("the Skills panel withholds private, missing, mismatched and future evidence", () => {
    const date = "2025-08-03";
    const lesson = { subject: "Weaving", name: "Wind the bobbin", state: "seen" };
    const rows = [{ private: true }, { visibleTo: "teacher" }, { source: "hidden" }, { source: "absent" },
        { source: "next" }, { date: "2025-08-04" }, { date: "bad" }].map(row => ({ date, ...row }));
    const person = {
        diary: [{ id: "hidden", date, secret: true }, { id: "next", date: "2025-08-04" }],
        courseChoices: rows.map(row => ({ ...row, subjects: ["Weaving"] })),
        learning: rows.map(row => ({ ...row, ...lesson })),
    };
    assert.equal(studyRecord({ skills: [{ name: "Weaving", value: 100 }] }, date), null);
    assert.equal(studyRecord(person, date), null);
    person.learning.push({ ...lesson, detail: "A demonstration. [Private] Answer key." });
    assert.equal(studyRecord(person, ""), null);
    const visible = studyRecord(person, date);
    assert.equal(visible.choice, undefined);
    assert.equal(visible.techniques[0].history[0].detail, "A demonstration.");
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

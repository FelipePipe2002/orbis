/*! Orbis — visible changes across rounds, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { roundStatChanges } from "./roundStats.js";
import { lifeProperty } from "./lifeProperty.js";
import { normalizePerson } from "../../runtime/person.js";

const life = (person, gameDate = "2020-05-23") => ({
    game: { country: "West", gameDate },
    world: { person: { name: "Jo", ready: true, ...person } },
});
const country = (sheet, world = {}) => ({
    game: { country: "West" },
    world: { countryStats: { West: sheet }, ...world },
});

test("the story style is a visible change when returning or switching to the scenario default", () => {
    const now = life({ storyStyle: "mystery" });
    const then = life({});
    assert.deepEqual(roundStatChanges(now, then), [{ label: "Story style", before: "Mystery", after: "Scenario default" }]);
});

test("returning shows the shared news and the remembered scene, even at the same warmth", () => {
    const contact = { name: "Lei", is: "a neighbour", feels: 64 };
    const earlier = life({ people: [contact] });
    const now = life({ people: [{ ...contact,
        moment: { kind: "Became friends", date: "2020-05-22", text: "We are friends." },
        own: [{ date: "2020-05-23", text: "The shop opens.", known: true },
            { text: "Bank loan.", secret: true, known: true }, { text: "A surprise." }],
    }] });
    const changes = roundStatChanges(now, earlier);
    assert.deepEqual(changes.map(row => row.before), ["2020-05-22 · Became friends · We are friends.", "2020-05-23 · The shop opens."]);
    assert.deepEqual(roundStatChanges(earlier, now).map(row => row.after), changes.map(row => row.before));
    now.world.person.people[0].moment.private = true;
    assert.equal(roundStatChanges(now, earlier).length, 1);
});

test("Myself and Return show the player's property and grants without exposing private notes", () => {
    const key = { kind: "owner", of: "brass key", by: "Jo", to: "Lee", is: "A private note." };
    const permission = { kind: "permission", by: "Lee", to: "Jo", of: "use the workshop on Tuesdays", is: "A private note." };
    const now = life({ facts: [key, permission, { ...key, of: "loan", by: "Lee", to: "Jo" },
        { ...permission, to: "Joy" }, { ...permission, of: "enter the vault", hidden: true },
        { ...key, of: "letter", private: true }, { ...key, of: "secret", visible: false },
        { ...permission, of: "call the port", kind: "promise" }, { of: "You", is: "A private note." }] });
    const earlier = life({ facts: [{ ...key, by: "Lee", to: "" }, { ...permission, revoked: true }] });
    const loaded = normalizePerson(now.world.person);
    const values = [
        { label: "What you own", items: ["brass key"] },
        { label: "Permission from", items: ["Lee · use the workshop on Tuesdays"] },
    ];
    assert.deepEqual(lifeProperty(loaded), values);
    assert.deepEqual(lifeProperty(normalizePerson(loaded)), values);
    const lost = values.map(({ label, items }) => ({ label, before: items[0], after: "—" }));
    assert.deepEqual(roundStatChanges(now, earlier), lost);
    assert.deepEqual(roundStatChanges(earlier, now), lost.map(({ label, before }) => ({ label, before: "—", after: before })));
    assert.deepEqual(lifeProperty({}), []);
});

test("returning compares the two personal sheets in order, including zero, gains and losses", () => {
    const now = life({
        money: { unit: "marks", inHand: -12 }, mood: 56,
        sheet: [{ key: "Guild", value: "Spinners" }], gauges: { Energy: 0 },
        skills: [{ name: "Weaving", value: 25.5 }], people: [{ name: "Lou", feels: 68 }],
    });
    const then = life({
        money: { unit: "marks", inHand: 0 }, mood: 50,
        sheet: [{ key: "Guild", value: "None" }],
        people: [{ name: "Lou", feels: 40 }, { name: "Ina", feels: 21 }],
    });
    const rows = [
        { label: "In hand", before: "-12 marks", after: "0 marks" },
        { label: "Mood", before: "56/100", after: "50/100" },
        { label: "Guild", before: "Spinners", after: "None" },
        { label: "Energy", before: "0/100", after: "—" },
        { label: "Skills · Weaving", before: "25/100", after: "—" },
        { label: "People you know · Lou", before: "68/100", after: "40/100" },
        { label: "People you know · Ina", before: "—", after: "21/100" },
    ];
    assert.deepEqual(roundStatChanges(now, then), rows);
    const reversed = roundStatChanges(then, now);
    for (const { label, before, after } of rows) {
        assert.deepEqual(reversed.find(row => row.label === label), { label, before: after, after: before });
    }
});

test("a new date can change the visible stage without a change to the stored sheet", () => {
    const before = life({ entered: "2019-09-01" });
    before.world.life = { story: [], stages: { day: "09-01", names: ["First", "Second"] } };
    const after = { ...before, game: { ...before.game, gameDate: "2020-09-01" } };
    assert.deepEqual(roundStatChanges(before, after), [{ label: "School", before: "First", after: "Second" }]);
});

test("the timetable remains visible when the player stops extra practice", () => {
    const current = practice => life({ skills: [{ name: "Music", value: 33, lesson: true, practice }] });
    assert.deepEqual(roundStatChanges(current("daily"), current("")), [
        { label: "Skills · Music", before: "33/100 · School lessons · Every day", after: "33/100 · School lessons" },
    ]);
});

test("practice schedules and visible conditions change without exposing concealed entries", () => {
    const make = practice => life({
        skills: [{ name: "Sailing", value: 42, practice }, { name: "Private", value: 33, hidden: true }],
        sheet: [{ key: "Private", value: practice, visible: false }],
        times: [{ id: "storm", name: "Storm", level: practice === "all" ? 2 : 1 }],
    });
    const result = roundStatChanges(make("all"), make("some"));
    assert.deepEqual(result, [
        { label: "Skills · Sailing", before: "42/100 · Day and night", after: "42/100 · Now and then" },
        { label: "Storm", before: "It has changed your days", after: "People talk of it" },
    ]);
    const stats = { custom: true, sections: [{ label: "Cabinet", hidden: true, stats: [{ key: "plan", label: "Private" }] }] };
    assert.deepEqual(roundStatChanges(country({}), country({ customStats: { plan: 10 } }), stats), []);
});

test("hidden results, private notes and other people's skills are never revealed", () => {
    const before = life({ people: [{ name: "Lou" }], skills: [{ name: "Drawing", value: 20.1 }] });
    const after = life({
        trueName: "Secret", meant: { Guild: "Spinners" }, facts: [{ text: "Hidden" }],
        archive: [{ name: "Old contact" }], people: [{ name: "Lou", hides: "Secret", skills: [{ name: "Piano", value: 80 }] }],
        skills: [{ name: "Drawing", value: 20.4 }],
    });
    after.world.countryStats = { West: { stability: 30 } };
    const unchanged = structuredClone(after);
    assert.deepEqual(roundStatChanges(before, after), []);
    assert.deepEqual(after, unchanged);
});

test("government shows its own figures, using the currency, percentages and index scales of Stats", () => {
    const before = country({ stability: 62, population: { total: 7000 }, economy: { gdp: 2000, inflation: 1 } });
    const after = country({ stability: 61, population: { total: 7002 }, economy: { gdp: 2100, inflation: 1.18 } });
    after.world.countryStats.East = { stability: 99, indices: { sovereignty: 77 } };
    after.world.intelligence = { East: 71, West: 42 };
    assert.deepEqual(roundStatChanges(before, after), [
        { label: "Intelligence service", before: "40/100", after: "42/100" },
        { label: "National stability", before: "62/100", after: "61/100" },
        { label: "Total population", before: "7,000", after: "7,002" },
        { label: "GDP", before: "€2,000", after: "€2,100" },
        { label: "Inflation", before: "1%", after: "1.2%" },
    ]);
});

test("only the scenario's displayed custom stats appear, and a missing definition exposes no raw fields", () => {
    const definition = { custom: true, sections: [{ label: "Trade", stats: [
        { label: "Grain", key: "wheat", kind: "number", suffix: "tons", decimals: 0 },
        { label: "Old rating", key: "intelligenceService", kind: "index" },
    ] }] };
    const before = country({ customStats: { wheat: 0 } });
    const after = country({ customStats: { wheat: 23, intelligenceService: 79, internal: 88 }, stability: 93 });
    assert.deepEqual(roundStatChanges(before, after, definition), [{ label: "Grain", before: "0 tons", after: "23 tons" }]);
    assert.deepEqual(roundStatChanges(before, after, null), []);
    assert.deepEqual(roundStatChanges(before, after), []);
});

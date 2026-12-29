/*! Orbis — the player's plans and contacts, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PEOPLE_MOST, normalizePerson, withMet, withTalk } from "../../runtime/person.js";
import { withMeeting } from "../../runtime/week.js";
import { beginSimulation, endSimulation } from "../AI/simulationStatus.js";
import { contactList, ideaContext, underWay, withContactPin } from "./lifeChoices.js";

const friday = "2026-07-10";
const life = {
    name: "Lee", ready: true,
    people: [
        { name: "Ada", is: "your aunt", talk: [{ date: friday, text: "See you." }] },
        { name: "Ben", is: "driver", talk: [] },
    ],
    archive: [{ name: "Émile", is: "their teacher", talk: [{ date: "2026-05-01", text: "Private" }], wants: "Surprise" }],
    asks: [{ who: "Ada", text: "When do you arrive?" }],
};
const names = result => result.groups.flatMap(group => group.people.map(one => one.name));

test("search includes archived contacts, ignores accents, and only searches visible fields", () => {
    const copy = structuredClone(life);
    assert.deepEqual(names(contactList(life, "")), ["Ada", "Émile", "Ben"]);
    assert.deepEqual(names(contactList(life, " TEA emi ")), ["Émile"]);
    for (const privateText of ["surprise", "private", "See you", "When do you"]) {
        assert.deepEqual(names(contactList(life, privateText)), []);
    }
    assert.deepEqual(life, copy);
});

test("combining search and requests keeps the active talk, even when the result is empty", () => {
    const result = contactList(life, "Driver", true);
    assert.deepEqual(names(result), []);
    assert.equal(result.people.find(one => one.name === "Ben"), life.people[1]);
    assert.deepEqual(names(contactList(life, "", true)), ["Ada"]);
    assert.deepEqual(names(contactList({ ...life, asks: [] }, "driver", true)), ["Ben"]);
    assert.deepEqual(names(contactList(null, "", false)), []);
});

test("pins combine current and older contacts without overriding search, requests or the chosen conversation", () => {
    const before = structuredClone(life);
    const older = withContactPin(life, "Émile", true);
    const both = withContactPin(older, "Ben", true);
    assert.equal(older.people, life.people);
    assert.equal(both.archive, older.archive);
    assert.equal(withContactPin(both, "Ben", true), both);
    const result = contactList(both, "");
    assert.deepEqual(result.groups[0], { pinned: true, people: [both.archive[0], both.people[1]] });
    assert.deepEqual(names(result), ["Émile", "Ben", "Ada"]);
    assert.deepEqual(names(contactList(both, "emi teac")), ["Émile"]);
    assert.deepEqual(names(contactList(both, "", true)), ["Ada"]);
    assert.deepEqual(names(contactList(both, "teacher", true)), []);
    assert.deepEqual(names(contactList(both, "private")), []);
    assert.equal(contactList(both, "driver").people.find(one => one.name === "Émile"), both.archive[0]);
    assert.deepEqual(names(contactList(withContactPin(both, "Émile", false), "")), ["Ben", "Ada", "Émile"]);
    assert.deepEqual(life, before);
    assert.throws(() => withContactPin(both, "No such person", true));
    beginSimulation();
    try { assert.throws(() => withContactPin(life, "Ada", true), /turn is running/i); }
    finally { endSimulation(); }
});

test("the seventeenth contact still enters the active cast and a pinned reunion continues just one talk", () => {
    const reload = person => normalizePerson(JSON.parse(JSON.stringify(person)));
    const original = normalizePerson({ name: life.name, ready: true, people: [
        life.archive[0], ...Array.from({ length: PEOPLE_MOST - 1 }, (_, i) => ({ name: "Friend " + i, feels: 90 })),
    ] });
    const pinned = withContactPin(original, "Émile", true);
    const newcomer = { name: "Mel", feels: 80 };
    const after = reload(withMet(pinned, newcomer, { date: friday }));
    assert.deepEqual(after.people, withMet(original, newcomer, { date: friday }).people);
    assert.equal(after.people.length, PEOPLE_MOST);
    assert.deepEqual(after.archive, [pinned.people[0]]);
    assert.equal(names(contactList(after, ""))[0], "Émile");
    const back = reload(withTalk(after, { who: "Émile", said: "Hello.", reply: { says: "Good morning." } }, { date: friday }));
    const result = contactList(back, "");
    assert.equal(result.people.filter(one => one.name === "Émile").length, 1);
    assert.equal(result.groups[0].pinned, true);
    assert.deepEqual(result.groups[0].people[0].talk.map(line => line.text), ["Private", "Hello.", "Good morning."]);
    const unpinned = reload(withContactPin(back, "Émile", false));
    assert.equal(unpinned.people.find(one => one.name === "Émile").pinned, undefined);
    assert.deepEqual(withContactPin(unpinned, "Émile", true), back);
});

test("idea context follows changed commitments and scenes but survives queuing and reloading a plan", () => {
    const person = normalizePerson({ ...life, diary: [{ id: "one", date: friday, title: "Training", text: "A draw." }] });
    const key = ideaContext(person);
    assert.ok(key);
    assert.equal(ideaContext(null), "");
    assert.equal(ideaContext(normalizePerson({ ...person, plans: [{ id: "p", text: "Practise." }] })), key);
    assert.notEqual(ideaContext({ ...person, goal: "Win the cup" }), key);
    const training = { ...person, routine: "I practise after work." };
    assert.notEqual(ideaContext(training), key);
    assert.notEqual(ideaContext({ ...training, routinePaused: true }), ideaContext(training));
    assert.equal(underWay(training, friday).count, underWay(person, friday).count);
    assert.notEqual(ideaContext({ ...person, diary: [{ ...person.diary[0], text: "A win." }] }), key);
    assert.notEqual(ideaContext(withMeeting(person, "Ada", { meeting: "Practice", weekday: "Monday" })), key);
    assert.notEqual(ideaContext({ ...person, asks: [] }), key);
});

test("Schedule includes only arranged meetings, ordered across the weekend, and follows a change or an end", () => {
    let person = normalizePerson({ ...life, week: { hours: [{ days: [5], what: "Work", with: "Ada" }] } });
    const arts = { meeting: "Art club", where: "Cafe", weekday: "Monday" };
    person = withMeeting(person, "Ada", arts);
    person = withMeeting(person, "Ben", { meeting: "Chess", weekday: "Saturday" });
    person = withMeeting(person, "Ada", { meeting: "Running", weekday: "Saturday", part: "morning" });
    const copy = structuredClone(person);
    assert.deepEqual(underWay(person, friday).weekly.map(row => row.meeting), ["Running", "Chess", "Art club"]);
    assert.deepEqual(person, copy);
    person = withMeeting(person, "Ada", { which: "Art club", weekday: "Friday" });
    const [first] = underWay(person, friday).weekly;
    assert.deepEqual([first.meeting, first.days[0], first.with, first.where], ["Art club", 5, "Ada", "Cafe"]);
    person = withMeeting(person, "Ada", { which: "Art club", end: true });
    assert.deepEqual(underWay(person, friday).weekly.map(row => row.meeting), ["Running", "Chess"]);
});

test("the tab badge matches the rows, including a cancelled appointment the player can reinstate", () => {
    const person = { ...life, agreed: [{ id: "a", text: "Visit", broken: true }, { id: "b", text: "Lunch" }], pursuits: [{ id: "c", text: "Build a boat" }] };
    const tasks = underWay(person, friday);
    assert.equal(tasks.count, 4);
    assert.deepEqual(tasks.open.map(row => row.kind), ["asked"]);
    assert.deepEqual(tasks.weekly, []);
});

test("Schedule orders appointments by date and still lets you restore a cancelled promise", () => {
    const agreed = [
        { id: "none", text: "Bring my notebook" },
        { id: "later", text: "Visit my aunt", day: "2026-07-20" },
        { id: "next", text: "See a play", day: "2026-07-12", broken: true },
    ];
    const schedule = underWay({ ...life, agreed, pursuits: [] }, friday);
    assert.deepEqual(schedule.agreed.map(one => one.id), ["next", "later", "none"]);
    assert.equal(schedule.agreed[0].broken, true);
    assert.equal(agreed[0].id, "none");
    assert.ok(!schedule.open.some(one => one.kind === "agreed"));
});

test("plans, talks and scenes ask before replacing a draft and each meeting opens its own conversation", () => {
    const read = name => readFileSync(new URL("./" + name + ".jsx", import.meta.url), "utf8");
    const plans = read("lifeActions");
    for (const source of [plans, read("lifeChat")]) {
        assert.match(source, /useDraftChoice\(draft,/);
        assert.match(source, /onChange=\{write\}/);
    }
    assert.match(read("LifeDraftChoice"), /draft\.trim\(\) && draft !== suggestion/);
    assert.match(read("life"), /setOpen\(true\); offer\(deed\)/);
    assert.match(plans, /openLife\("chat", \{ who: hour\.with \}\)/);
    assert.match(plans, /if \(detail\.draft\) offer\(detail\.draft\)/);
});

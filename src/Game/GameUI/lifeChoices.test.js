/*! Orbis — the player's plans and contacts, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizePerson } from "../../runtime/person.js";
import { withMeeting } from "../../runtime/week.js";
import { contactList, underWay } from "./lifeChoices.js";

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

test("Under way includes only arranged meetings, ordered across the weekend, and follows a change or an end", () => {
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

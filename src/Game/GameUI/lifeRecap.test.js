/*! Orbis — the current turn only, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { nextPlanContext, queueNext, recapOf } from "./lifeRecap.js";
import { normalizePerson, withDaysLived } from "../../runtime/person.js";
import { comingUp } from "../../runtime/comingUp.js";
import { buildNextPlansRequest, readNextPlans } from "../AI/personDeeds.js";

const date = "2001-04-07";
const prior = {
    name: "Jo", ready: true, plans: [], money: { inHand: 80, unit: "$" },
    skills: [{ name: "Rowing", value: 22 }],
    people: [{ name: "May Vale", feels: 43, why: { text: "Earlier reason", date: "2001-04-01", up: true } }],
};
const snap = { before: prior, round: 2, from: "2001-04-01" };
const why = { text: "Jo mended the boat.", date, up: true };
const current = {
    ...prior, money: { ...prior.money, inHand: 66 },
    skills: [{ name: "Rowing", value: 23 }, { name: "Secret", value: 48, hidden: true }],
    people: [{ name: "May Vale", feels: 51, why, wants: "Private intent" }, { name: "Private name", hidden: true, why }],
    facts: [{ kind: "owner", of: "oars", by: "Jo", is: "Private notes" }, { kind: "owner", of: "Secret", by: "Jo", private: true, is: "Secret" }],
};

test("the current turn compares the public sheet only and explains a new bond", () => {
    const changes = recapOf(snap, current, 2, date);
    const shown = JSON.stringify(changes);
    assert.match(shown, /\$66/);
    assert.match(shown, /Rowing/);
    assert.match(shown, /oars/);
    assert.doesNotMatch(shown, /Private|Secret|Earlier reason/);
    assert.deepEqual(changes.filter(row => row.reason).map(row => row.reason), [why].map(({ text, up }) => ({ text, up })));
    assert.deepEqual(recapOf(snap, current, 1, date), []);
    assert.deepEqual(recapOf(null, current, 2, date), []);
    for (const old of [prior.people[0].why, { ...why, date: "2001-03-31" }, { ...why, private: true }]) {
        assert.ok(recapOf(snap, { ...current, people: [{ ...current.people[0], why: old }] }, 2, date).every(row => !row.reason));
    }
});

test("private details stay private when the HUD loads the save", () => {
    const saved = normalizePerson(normalizePerson({
        ...current, sheet: [{ key: "Private", value: "Private", visible: false }],
        people: [...current.people, { name: "Lou", why: { ...why, text: "Secret", private: true } }],
        threads: [{ id: "t", what: "Hidden", unrevealed: true }, { id: "b", what: "Public", else: "Private" }],
        asks: [{ who: "May", text: "Hidden", secret: true }],
        agreed: [{ id: "a", who: "May", text: "Hidden", revealed: false }],
        times: [{ id: "a", name: "Secret", private: true }],
        lost: [{ name: "Secret", hidden: true }],
    }));
    assert.ok(saved.people.some(one => one.private) && saved.skills.some(one => one.private));
    assert.deepEqual(comingUp(saved, { date }).map(one => one.what), ["Public"]);
    const recap = recapOf(snap, saved, 2, date);
    assert.doesNotMatch(JSON.stringify([recap, nextPlanContext(saved)]), /Secret|Private|Hidden/);
});

test("the next plan is added once, without replacing a full queue or injecting a direction", () => {
    const first = { id: "first", text: "Visit May", extra: "private" };
    const next = queueNext(prior, first);
    assert.deepEqual(next.plans, [{ id: first.id, text: first.text }]);
    assert.deepEqual(prior.plans, []);
    for (const plan of [{ ...first, id: "more" }, { ...first, text: "Duplicate ID" }, { id: "bad", text: "Go {win}" }])
        assert.equal(queueNext(next, plan), next);
    const full = { ...next, plans: ["1","2","3","4"].map(id => ({ id, text: "Plan " + id })) };
    assert.equal(queueNext(full, first), full);
    const reminders = plans => comingUp({ plans, threads: [{ id: "a", what: "Collect the tickets" }],
        asks: [{ text: "Will you help?", who: "May" }] });
    assert.deepEqual(reminders(full.plans).map(one => [one.kind, !!one.planListFull]), [["open", true], ["asked", false]]);
    assert.ok(reminders(next.plans).every(one => !one.planListFull));
});

test("the recap dates a missed deadline without scheduling it for the following week", () => {
    const person = normalizePerson({ ...prior, threads: [
        { id: "a", what: "Repair the garden gate by Friday", pastDue: "2001-03-30" },
        { id: "b", what: "Pay last month's rent", due: "2001-04-01" },
    ] });
    const rows = comingUp(person, { date });
    assert.equal(rows.filter(row => row.day).length, 1);
    assert.equal(rows[1].pastDue, "2001-03-30");
    assert.equal(rows[1].left, null);
    const { userMessage } = buildNextPlansRequest(nextPlanContext(person), { date });
    assert.match(userMessage, /Deadline passed on 2001-03-30/);
    assert.match(userMessage, /Deadline passed on 2001-04-01/);
});

test("recap suggestions know the current place and recent public moments, even away from home", () => {
    const person = normalizePerson({
        ...prior, age: 14, work: "Apprentice", town: "Stavanger",
        place: { name: "Workshop", country: "Denmark", lat: 55, lng: 12 },
        goal: "Learn to build a mandolin", plans: [{ id: "a", text: "I return the saw. {Secret}" }],
        diary: [
            { id: "old", date: "2001-04-01", title: "Too old" },
            { id: "one", date, title: "A new tool", text: "May lends a saw. [Internal] Secret" },
            { id: "two", kind: "days", dayKind: "goal", date, title: "Woodwork", text: "A broken bridge.", hangs: { comes: "Secret" } },
            { id: "three", date, title: "The strings", lines: [
                { who: "May", says: "Try a lighter string." }, { who: "May", says: "Secret", private: true },
                { me: true, says: "*I nod* {Secret}" },
            ] },
            { id: "private", date, title: "Secret", private: true },
            { id: "future", date: "2001-04-08", title: "Tomorrow's news" },
        ],
    });
    const projected = nextPlanContext(person, date);
    const request = buildNextPlansRequest(projected, { date });
    const context = JSON.parse(request.userMessage);
    assert.equal(context.location, "Workshop, Denmark");
    assert.equal(context.privateAim, person.goal);
    assert.equal(context.age, 14);
    assert.deepEqual(context.queued, ["I return the saw."]);
    assert.deepEqual(context.recent.map(one => one.title), ["A new tool", "Woodwork", "The strings"]);
    assert.match(request.userMessage, /May lends a saw.*Try a lighter string.*I nod/);
    assert.doesNotMatch(JSON.stringify([projected, request]), /Secret|Stavanger|Tomorrow's news|Too old/);
    const quietDay = { ...person, diary: [...person.diary, { kind: "days", date: "2001-04-09", text: "A visitor knocked." }] };
    const quiet = buildNextPlansRequest(nextPlanContext(quietDay, "2001-04-09"), { date: "2001-04-09" });
    assert.doesNotMatch(JSON.stringify(quiet), /Learn to build a mandolin|goalStep|privateAim/);
    assert.equal(quietDay.goal, person.goal);
});

test("new plans use visible open matters and never copy secret instructions into the queue", () => {
    const person = { ...current, trouble: "Private", trueName: "Hidden", threads: [
        { id: "ferry", what: "Fix the ferry", who: "May Vale", due: date, else: "Private" },
        { id: "hidden", what: "Secret", hidden: true },
    ] };
    const prompt = buildNextPlansRequest(person, { date });
    assert.match(prompt.userMessage, /Fix the ferry/);
    assert.deepEqual(prompt.tool.schema.required, ["practical", "bold", "playful"]);
    assert.deepEqual(readNextPlans({ practical: { i: "fix the ferry" }, bold: { i: "take over the route" }, playful: { i: "draw a ferry on my hat" } }),
        ["I fix the ferry", "I take over the route", "I draw a ferry on my hat"]);
    assert.doesNotMatch(JSON.stringify(prompt), /Secret|Private|Hidden/);
    assert.deepEqual(readNextPlans({ could: ["I fix the ferry.", "I fix the ferry.", "I go {win}", "I visit May."] }), ["I fix the ferry.", "I visit May."]);
});

test("a relationship can change without the recap publishing a confidence or a private letter", () => {
    const who = "May Vale";
    const friend = { ...prior.people[0], hides: "The person in trouble is Edda Voss." };
    const person = normalizePerson({ ...prior, people: [friend] });
    const change = { who, because: "You stood up for Edda Voss.", up: true,
        moment: { kind: "Stood up for you", text: "Edda Voss needed help.", date } };
    const others = [{ who, date, secret: true, text: "Edda Voss needed help.", message: "I wrote to Edda Voss." }];
    const saved = normalizePerson(withDaysLived(person, { bonds: [change], others }, { round: 2, from: snap.from, to: date }));
    assert.notEqual(saved.people[0].feels, friend.feels);
    assert.equal(saved.people[0].why.private, true);
    assert.equal(saved.people[0].moment, undefined);
    const recap = recapOf(snap, saved, 2, date);
    assert.match(JSON.stringify(recap), /May Vale/);
    assert.doesNotMatch(JSON.stringify([recap, nextPlanContext(saved), saved.diary, saved.people[0].talk]), /Edda|Voss/);
});

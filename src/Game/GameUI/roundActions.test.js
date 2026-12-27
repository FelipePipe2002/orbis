/*! Orbis — only the player's visible decisions in the comparison, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { roundActionChanges } from "./roundActions.js";

const game = { country: "West", round: 4, gameDate: "2027-01-02" };
const country = (actions = [], world = {}) => ({ game, world, actions });
const life = person => country([], { person: { name: "Jo", ready: true, ...person } });
const blank = { plans: [], meetings: [], goals: [], orders: [], projects: [] };
const meeting = {
    id: "w", meeting: "Ferry club", what: "Practice knots", days: [1], part: "evening",
    with: "Bea", others: "Sam", where: "Pier", note: "private memory",
};
const plan = { id: "plan-a", text: "Visit the lake {private instructions}" };
const bridge = {
    id: "bridge", name: "New bridge", ownerCode: "West", status: "active", progress: 40,
    note: "private briefing", onComplete: { text: "private operations" },
};

test("a change of approach alone is visible before a return", () => {
    const state = approach => life({ plans: [{ id: "race", text: "Enter the race", approach }] });
    assert.deepEqual(roundActionChanges(state("bold"), state("careful")).plans, [
        { label: "Plan", before: "1. Enter the race · Bold", after: "1. Enter the race · Careful" },
    ]);
});

test("the plan queue shows edits, the order of play and a removed plan without directions to the storyteller", () => {
    const town = { id: "town", text: "Visit town" };
    const now = life({ plans: [plan, town, { id: "note", text: "{private only}" }] });
    const earlier = life({ plans: [town, { ...plan, text: "Visit the island" }] });
    const changes = roundActionChanges(now, earlier);
    assert.deepEqual(changes.plans, [
        { label: "Plan", before: "1. Visit the lake", after: "2. Visit the island" },
        { label: "Plan", before: "2. Visit town", after: "1. Visit town" },
        { label: "Plan", before: "3. Private instructions", after: "—" },
    ]);
    assert.doesNotMatch(JSON.stringify(changes), /private|plan-a/);
    assert.deepEqual(roundActionChanges(earlier, now).plans.at(-1),
        { label: "Plan", before: "—", after: "3. Private instructions" });
});

test("a rescheduled meeting, a broken agreement and progress under way are separate from a generated weekly routine", () => {
    const promise = { id: "promise", day: "2027-01-03", text: "Share a boat", who: "Sam" };
    const pursuit = { id: "course", text: "Learn to sail", so: "One lesson" };
    const earlier = life({
        week: { hours: [meeting, { what: "private routine", days: [2] }] },
        agreed: [promise], pursuits: [pursuit],
    });
    const later = life({
        week: { hours: [{ ...meeting, days: [4], part: "morning", where: "Marina" }] },
        agreed: [{ ...promise, broken: true }], pursuits: [{ ...pursuit, so: "Two lessons" }],
    });
    const changes = roundActionChanges(earlier, later);
    assert.deepEqual(changes.meetings, [
        { label: "Ferry club", before: "Monday · evening · Bea · Sam · Pier · Practice knots",
            after: "Thursday · morning · Bea · Sam · Marina · Practice knots" },
        { label: "Agreed", before: "Share a boat · Sam · 3 January 2027", after: "Share a boat · Sam · 3 January 2027 · Not keeping" },
    ]);
    assert.deepEqual(changes.goals, [{ label: "Under way", before: "Learn to sail · One lesson", after: "Learn to sail · Two lessons" }]);
    assert.doesNotMatch(JSON.stringify(changes), /private/);
    assert.equal(roundActionChanges(later, life({})).meetings[0].after, "—");
});

test("an outstanding request names the contact without quoting the message or the consequence of inaction", () => {
    const pending = life({ asks: [{ who: "Jo", text: "Private request", date: "2027-01-04" }] });
    const result = roundActionChanges(pending, life({}));
    assert.deepEqual(result.goals, [{ label: "Waiting for a reply", before: "Jo", after: "—" }]);
});

test("orders include moves and changed queue positions but omit cabinet, foreign, resolved and private message text", () => {
    const pave = { id: "a", status: "planned", ownerCode: "West", text: "Pave the road", rawInput: "private draft" };
    const move = { id: "m", text: "March south", source: "order", unitRevert: { unitId: "private unit" } };
    const now = country([
        { text: "private cabinet", source: "cabinet" }, { text: "private foreign", ownerCode: "East" },
        { text: "private result", status: "resolved" }, { text: "private hidden", hidden: true },
        move, pave, { kind: "chat", title: "private chat", text: "private message", chatStarter: "private opener" },
    ]);
    const changes = roundActionChanges(now, country([{ ...pave, text: "Repair the bridge" }]));
    assert.deepEqual(changes.orders, [
        { label: "Movement order", before: "1. March south", after: "—" },
        { label: "Order", before: "2. Pave the road", after: "1. Repair the bridge" },
        { label: "Order", before: "3. Diplomatic message", after: "—" },
    ]);
    assert.doesNotMatch(JSON.stringify(changes), /private/);
    assert.deepEqual(roundActionChanges(country(["First order"]), country(["First order"])), blank);
});

test("the board reports status, progress, priority, next milestone and the player's own goal", () => {
    const before = country([], {
        projects: [bridge, { name: "private rival", ownerCode: "East" }, { name: "private intent", hidden: true }],
        playerGoals: { West: { text: "Rebuild", progress: { progress: 10 } }, East: "private aim" },
    });
    const after = country([], {
        projects: [{ ...bridge, status: "stalled", progress: 55, priority: "high", milestones: [{ title: "Set pier", date: "2027-06-03" }] }],
        playerGoals: { West: { text: "Repair roads" } },
    });
    const changes = roundActionChanges(before, after);
    assert.deepEqual(changes.projects, [{
        label: "New bridge", before: "active · 40% · Normal priority", after: "stalled · 55% · High priority · Set pier · 3 June 2027",
    }]);
    assert.deepEqual(changes.goals, [{ label: "Goal", before: "Rebuild · 10%", after: "Repair roads" }]);
    assert.doesNotMatch(JSON.stringify(changes), /private/);
    assert.equal(roundActionChanges(country(), after).projects[0].before, "—");
    assert.equal(roundActionChanges(before, country()).projects[0].after, "—");
});

test("no comparison exposes another role, another government or effects of pending events", () => {
    const government = country(["Order"], { projects: [bridge] });
    const person = life({ plans: [plan] });
    assert.deepEqual(roundActionChanges(government, person), blank);
    assert.deepEqual(roundActionChanges(government, { ...country(), game: { country: "East" } }), blank);
    assert.deepEqual(roundActionChanges(government, country(), new Set(["unseen"])), blank);
    assert.deepEqual(roundActionChanges(person, life({}), new Set(["unseen"])), blank);
    assert.deepEqual(roundActionChanges(country(["Order"], { person: person.world.person, projects: [bridge] }), person), blank);
});

test("private edits leave a change marker with no message, nested directions or unfinished note", () => {
    const before = life({ plans: [{ ...plan, text: "Walk {private {nested} inside} home" }] });
    const after = life({ plans: [{ ...plan, text: "Walk home {don't reveal" }, { ...plan, id: "hidden", hidden: true }] });
    assert.deepEqual(roundActionChanges(before, after).plans, [
        { label: "Plan", before: "1. Walk home", after: "1. Walk home · Changed" },
    ]);
    const message = chatStarter => country([{ id: "n1", kind: "chat", title: "Private", chatStarter }]);
    assert.deepEqual(roundActionChanges(message("Monday"), message("Tuesday")).orders, [
        { label: "Order", before: "1. Diplomatic message", after: "1. Diplomatic message · Changed" },
    ]);
});

test("a change of board visibility shows only the public side, with no private goals or foreign intelligence", () => {
    const known = country([], { projects: [bridge] });
    for (const changes of [{ hidden: true }, { visible: false }, { ownerCode: "East" }, { secret: true }, { private: true }]) {
        const other = country([], {
            projects: [{ ...bridge, ...changes, name: "private project", summary: "private summary" }],
            playerGoals: { West: { text: "private goal", hidden: true } },
        });
        assert.deepEqual(roundActionChanges(known, other), {
            ...blank, projects: [{ label: "New bridge", before: "active · 40% · Normal priority", after: "—" }],
        });
        assert.doesNotMatch(JSON.stringify(roundActionChanges(other, known)), /private/);
    }
});

test("only a vote on a visible ballot can be lost, and the choice stays private", () => {
    const vote = party => {
        const date = "2027-01-24";
        const state = life({ vote: { party, date } });
        state.world.home = { country: "West", election: { date } };
        const parties = ["A", "B"].map(id => ({ id, name: "Private " + id, support: { percent: 50 } }));
        state.world.politicalActors = { byPolity: { West: { parties } } };
        return state;
    };
    assert.deepEqual(roundActionChanges(vote("Private A"), vote("Private B")).plans, [
        { label: "Your vote", before: "24 January 2027", after: "24 January 2027 · Changed" },
    ]);
    const old = vote("Private A");
    old.game = { ...game, gameDate: "2027-02-01" };
    assert.deepEqual(roundActionChanges(old, life({})), blank);
});

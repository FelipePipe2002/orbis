/*! Orbis — checking the comparison before returning, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { comparisonFor, compareRounds, reviewChanged, reviewRounds } from "./roundChanges.js";
import { roundReview } from "../../../server/roundReview.js";

const point = round => ({
    round, id: "record-" + round, campaignId: "port", timeline: {},
    state: {
        game: { round, country: "West" },
        world: { person: {
            name: "Jo", ready: true, mood: 50 + round,
            people: [{ name: "Pia", talk: Array.from({ length: round }, (_, i) => ({ text: "Line " + i })) }],
        } },
        colors: {}, flags: {}, intercepts: {}, advisor: [], chat: [], events: [], actions: [],
    },
});
const stops = [1, 2, 3].map(round => ({
    id: "round-" + round, round, kind: "round", restore: round < 3 ? point(round) : null,
}));
const period = round => comparisonFor(stops, { round, kind: "events" }, 3);
const back = comparisonFor(stops, stops[0], 3);
const options = {
    game: point(3).state.game, campaignId: "port",
    loadPoint: id => stops.find(stop => stop.restore?.id === id).restore,
    loadCurrent: () => point(3).state,
};

test("What changed reads just the two adjacent stops, while Return compares to now in reverse", async () => {
    const early = await compareRounds(period(2), { ...options, loadCurrent: () => assert.fail("past interval loaded today's game") });
    assert.deepEqual(early.stats, [{ label: "Mood", before: "51/100", after: "52/100" }]);
    assert.deepEqual(early.chats, [{ label: "Pia", before: "1 message", after: "2 messages · 1 added" }]);
    const latest = await compareRounds(period(3), options);
    assert.equal(latest.stats[0].after, "53/100");
    const preview = await compareRounds(back, options);
    assert.deepEqual(preview.stats, [{ label: "Mood", before: "53/100", after: "51/100" }]);
    assert.deepEqual(preview.chats, [{ label: "Pia", before: "3 messages", after: "1 message · 2 removed" }]);
    assert.doesNotMatch(JSON.stringify(preview), /Line /);
});

test("no comparing across missing points or accepting a stale preview", async () => {
    assert.equal(period(1), null);
    assert.equal(comparisonFor([stops[0], stops[2]], { kind: "events", round: 2 }, 3), null);
    assert.equal(comparisonFor(stops, stops[2], 3), null);
    await assert.rejects(compareRounds(back, { ...options, loadPoint: () => point(2) }));
    await assert.rejects(compareRounds(back, { ...options, loadCurrent: () => point(4).state }));
    await assert.rejects(compareRounds(back, { ...options, loadPoint: () => ({ ...point(1), state: {} }) }));
});

test("a pending reveal conceals final stats, a different government exposes nothing private", async () => {
    assert.deepEqual((await compareRounds(back, { ...options, unseen: new Set(["later"]) })).stats, []);
    const changed = point(3).state;
    changed.game.country = "East";
    assert.deepEqual(await compareRounds(back, { ...options, loadCurrent: () => changed }),
        { switched: true, stats: [], chats: [] });
    const other = { ...options, game: { ...options.game, country: "East" } };
    assert.deepEqual(await compareRounds(period(2), other), { switched: true, stats: [], chats: [] });
});

test("editing an erased message or a hidden field invalidates the preview even when every visible row is identical", async () => {
    const current = point(3).state;
    const snapshot = point(1);
    const loadReview = () => roundReview("port", structuredClone(current), snapshot, [snapshot]);
    const review = () => reviewRounds(back, { ...options, loadReview, loadCurrent: () => assert.fail("cached read") });
    const first = await review();
    assert.equal(reviewChanged(first, await review()), false);
    current.world.person.people[0].talk[2].text = "Private message edited";
    const edited = await review();
    assert.deepEqual(first.data, edited.data);
    assert.equal(reviewChanged(first, edited), true);
    current.world.person.secret = "Private fact";
    const concealed = await review();
    assert.deepEqual(edited.data, concealed.data);
    assert.equal(reviewChanged(edited, concealed), true);
    current.world.person.plans = [{ id: "plan", text: "Visit the port" }];
    const planned = await review();
    assert.equal(reviewChanged(concealed, planned), true);
    assert.deepEqual(planned.data.plans, [{ label: "Plan", before: "1. Visit the port", after: "—" }]);
    assert.doesNotMatch(JSON.stringify(planned), /Private fact|Private message|Line /);
    await assert.rejects(reviewRounds(back, { ...options, loadReview: () => ({ ...loadReview(), revision: null }) }));
    await assert.rejects(reviewRounds(back, { ...options, loadReview: () => ({ ...loadReview(), campaignId: "other" }) }));
});

test("the same government comparison hides pending results and shows its orders and projects once revealed", async () => {
    const current = point(3).state;
    const snapshot = point(1);
    current.world = { projects: [{ name: "Rail", id: "r", ownerCode: "West", status: "active", progress: 70 }] };
    snapshot.state.world = {};
    current.actions = [{ id: "a", status: "planned", text: "Open the port" }];
    current.events = [{ id: "bill", title: "The bill passes" }];
    const loadReview = () => roundReview("port", current, snapshot, [snapshot]);
    const review = unseen => reviewRounds(back, { ...options, loadReview, unseen, loadSheet: () => null });
    const pending = await review(new Set(["bill"]));
    assert.doesNotMatch(JSON.stringify(pending), /Rail|Open the port|The bill passes/);
    const revealed = await review(new Set());
    assert.equal(pending.revision, revealed.revision);
    assert.equal(reviewChanged(pending, revealed), true);
    assert.match(revealed.data.projects[0].before, /70%/);
    assert.equal(revealed.data.orders[0].after, "—");
    assert.equal(revealed.data.events[0].label, "The bill passes");
});

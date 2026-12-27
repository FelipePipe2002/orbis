/*! Orbis — checking the comparison before returning, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { comparisonFor, compareRounds } from "./roundChanges.js";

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

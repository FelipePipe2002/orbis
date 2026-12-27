/*! Orbis — tests for returning to a played round, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { checkedRound, readRoundState, roundPoint, timelineOfTurn } from "./roundRestore.js";

const state = {
    game: { round: 3, gameDate: "1950-03-02" },
    world: { playerGoals: { dock: "Repair" }, countryStats: { dock: { pay: 13 } }, person: { diary: [{ title: "Tuesday" }] } },
    actions: [{ text: "Request a quote." }], advisor: [{ text: "Compare prices." }],
    chat: [{ id: "dock" }], events: [{ id: "news" }], intercepts: { sealed: true }, colors: {}, flags: {},
};
const point = { round: 3, fromDate: state.game.gameDate, id: "point-three", campaignId: "one", state, timeline: {} };
const target = { expectedRound: 3, expectedSnapshotId: point.id, currentRound: 17 };
const verify = snapshot => checkedRound(snapshot, target, { round: 17 }, "one");

test("all nine changing game documents belong to this round, including goals and the advisor", async () => {
    const collected = await readRoundState(key => structuredClone(state[key]));
    assert.deepEqual(collected, state);
    assert.deepEqual(verify(point), { id: point.id, currentRound: 17, round: 3 });
    for (const key of Object.keys(state)) {
        assert.throws(() => verify({ ...point, state: { ...state, [key]: undefined } }));
        await assert.rejects(readRoundState(k => k === key ? Promise.reject(new Error("disk failure")) : state[k]), /disk failure/);
    }
});

test("a missing optional file can be empty, a missing world cannot", async () => {
    const absent = () => { throw Object.assign(new Error("not found"), { status: 404 }); };
    assert.deepEqual((await readRoundState(k => k === "flags" ? absent() : state[k])).flags, {});
    const initial = { startDate: "1990-01-01" };
    const first = await readRoundState(k => k === "game" ? initial : state[k]);
    assert.equal(first.game.round, 1);
    assert.equal(initial.round, undefined);
    checkedRound({ ...point, state: first, round: 1, fromDate: initial.startDate }, { ...target, expectedRound: 1 }, { round: 17 }, "one");
    await assert.rejects(readRoundState(k => k === "world" ? absent() : state[k]), /not found/);
});

test("an empty legacy event map can start a round without discarding unknown history", async () => {
    const initial = Object.freeze({});
    const read = events => readRoundState(key => key === "events" ? events : state[key]);
    const collected = await read(initial);
    assert.deepEqual(collected.events, []);
    assert.deepEqual(initial, {});
    assert.deepEqual((await read([{ id: "event-a" }])).events, [{ id: "event-a" }]);
    for (const damaged of [{ old: [{ id: "event-a" }] }, null, "{}", false]) {
        await assert.rejects(read(damaged), /could not be saved in full/);
    }
    for (const key of ["actions", "chat", "advisor"]) {
        await assert.rejects(readRoundState(k => k === key ? {} : state[k]), /could not be saved in full/);
    }
});

test("a missing, old, foreign or superseded point never silently selects another turn", () => {
    for (const change of [{ id: "branch-b" }, { timeline: undefined }, { round: 4 }, { campaignId: "other" }, { fromDate: "1950-03-03" }]) {
        assert.throws(() => verify({ ...point, ...change }));
    }
    assert.throws(() => checkedRound(point, target, { round: 18 }, "one"));
    for (const group of [[], [point, point], [{ ...point, timeline: undefined }], [{ ...point, campaignId: "elsewhere" }]]) {
        assert.equal(roundPoint(group, 3, 17, "one"), null);
    }
    assert.equal(roundPoint([point], 3, 3, "one"), null);
    assert.equal(roundPoint([point], 3, 17, "one"), point);
});

test("the timeline index does not include the world, model responses or cabinet actions", () => {
    const result = timelineOfTurn({ state, eventIds: ["news"], submittedPlans: [], rawResponse: "secret",
        plannedActions: [{ id: "a", text: "Vote.", result: "secret" }, { id: "b", text: "secret", source: "cabinet" }] });
    assert.deepEqual(result.eventIds, ["news"]);
    assert.deepEqual(result.submittedPlans, []);
    assert.equal(result.plannedActions.length, 1);
    assert.doesNotMatch(JSON.stringify(result), /secret|countryStats/);
});

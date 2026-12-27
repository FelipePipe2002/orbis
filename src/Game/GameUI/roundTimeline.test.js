/*! Orbis — tests for the viewer in Tools, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { formatRoute, gameRoute, parseRoute } from "../../runtime/appRoute.js";
import { timelineNodes, timelineStart } from "./roundTimeline.js";
import { submittedPlansFor } from "../../runtime/lifeBack.js";

const today = "2026-06-03";
const yesterday = "2026-06-02";
const game = { round: 3, gameDate: today, country: "West" };
const eventLookup = new Map(["station", "loans", "port", "private"].map(id => [id, {
    id, date: today, ...(id === "private" ? { audience: ["East"] } : {}),
}]));
const history = [
    { round: 3, fromDate: today, toDate: today, eventIds: ["loans", "port", "private"], submittedPlans: [] },
    { round: 2, fromDate: yesterday, toDate: today, eventIds: ["station", "missing", "station"] },
];
const person = {
    plans: [{ text: "Send a letter." }],
    diary: [
        { title: "Arrival", round: 0, date: yesterday },
        { title: "The train", round: 1, date: yesterday, plan: "Catch a train." },
        { title: "The journey", round: 1, date: today, plan: "Another train.", again: true },
        { title: "Market", round: 2, date: today, plan: "A promise comes due." },
    ],
};

test("numbers give the orders at departure, smaller circles the resulting pages and events even on one date", () => {
    const nodes = timelineNodes({ game, eventLookup, history, person });
    assert.deepEqual(nodes.map(node => node.id), ["events-1", "round-1", "events-2", "round-2", "events-3", "round-3"]);
    assert.deepEqual(nodes.filter(node => node.actions).map(node => node.actions), [["Catch a train."], [], ["Send a letter."]]);
    assert.deepEqual(nodes.filter(node => node.items).map(node => node.count), [1, 3, 3]);
    assert.deepEqual(nodes[2].items.map(item => item.page?.title ?? item.event.id), ["The train", "The journey", "station"]);
    assert.equal(timelineStart(nodes), nodes[4]);
    assert.equal(timelineStart(nodes, "station"), nodes[2]);
    assert.equal(nodes[4].from, nodes[4].to);
    assert.equal(nodes[5].restore, null);
    assert.equal(formatRoute(parseRoute("#/game/forge/timeline")), "#/game/forge/timeline");
    assert.equal(formatRoute(gameRoute("forge", ["events", "timeline"])), "#/game/forge/events");
});

test("departure and current rounds keep different approaches to the same plan", () => {
    const plan = { id: "race", text: "Enter the race", approach: "bold", extra: "secret" };
    const submittedPlans = submittedPlansFor([plan], { plans: [plan] });
    assert.deepEqual(submittedPlans, [{ id: "race", text: "Enter the race", approach: "bold" }]);
    const nodes = timelineNodes({ game, eventLookup, history: [{ ...history[0], submittedPlans }, history[1]],
        person: { ...person, plans: [{ ...plan, approach: "careful" }] } });
    assert.deepEqual(nodes.filter(node => node.actions).map(node => node.actions).slice(-2),
        [["Enter the race · Bold"], ["Enter the race · Careful"]]);
});

test("government history never shows another player's orders, automatic orders or hidden text", () => {
    const order = { id: "own", text: "Build two bridges." };
    const nodes = timelineNodes({
        game, eventLookup, history: [{ ...history[0], plannedActions: [order, order, { text: "Late", overdue: true },
            { text: "Private", ownerCode: "East" }, { text: "Cabinet", source: "cabinet" }] }, history[1]],
        actions: [{ status: "planned", text: "Stop." }, { text: "Start.", status: "resolved", resolvedRound: 2 }],
        unseen: new Set(["port"]),
    });
    assert.deepEqual(nodes.filter(node => node.actions).map(node => node.actions), [["Start."], [order.text], ["Stop."]]);
    const current = timelineStart(nodes);
    assert.equal(current.count, 2);
    assert.equal(current.unread, 1);
    assert.deepEqual(current.items.map(item => item.event.id), ["loans"]);
});

test("rounds beyond the recent window use the restore index, without showing foreign or abandoned turns", () => {
    const point = { id: "s1", round: 1, fromDate: yesterday, toDate: today, campaignId: "forge",
        timeline: { submittedPlans: [{ text: "Travel. {End at noon.}" }], eventIds: ["station"] } };
    const nodes = timelineNodes({
        game: { ...game, round: 20 }, eventLookup, history: [], campaignId: "forge",
        snapshots: [point, { ...point, id: "s2", round: 18, campaignId: "elsewhere" }, { ...point, round: 20 }],
    });
    assert.deepEqual(nodes.map(node => node.id), ["round-1", "events-2", "round-2", "round-20"]);
    assert.deepEqual(nodes[0].actions, ["Travel. {End at noon.}"]);
    assert.equal(nodes[0].restore.id, "s1");
    assert.equal(nodes[1].items[0].event.id, "station");
    assert.equal(nodes[2].restore, null);
});

test("a correction on the same round keeps the proper actions and does not duplicate the skip", () => {
    const extra = { mode: "game-master", round: 3, eventIds: ["station"] };
    const nodes = timelineNodes({ game, eventLookup, person, history: [extra, history[0]] });
    assert.equal(nodes.filter(node => node.id === "events-3").length, 1);
    assert.equal(timelineStart(nodes).count, 4);
    assert.equal(timelineStart(timelineNodes({ game })).round, 3);
});

/*! Orbis — edits to the player’s queued plans and orders, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeActionEntry } from "../../runtime/gameState.js";
import {
    beginSimulation, endSimulation, setPendingJumpSegment, discardPendingJumpSegment,
    parkFinishedTurn, discardParkedTurn,
} from "../AI/simulationStatus.js";
import { queuedActionIds } from "./actionSuggestions.js";
import { chooseApproach, editableOrder, editQueued } from "./queuedEdit.js";

const government = { country: "West" };
const life = { person: true };
const plan = (id, text) => ({ id, text });
const order = (id, text, extra = {}) => normalizeActionEntry({
    id, text, createdAt: "2026-07-05T09:00:00Z", status: "planned", source: "manual", ...extra,
});
const plans = [plan("a", "Visit Jo"), plan("b", "Buy a sketchbook"), plan("c", "Draw by the lake")];
const orders = [order("a", "Repair the quay"), order("b", "Open a ferry service"), order("c", "Survey the coast")];

test("plan choices stay in place through edits and reject stale changes", () => {
    const bold = chooseApproach(plans, plans[1], "bold");
    assert.deepEqual(bold, [plans[0], { ...plans[1], approach: "bold" }, plans[2]]);
    assert.equal(plans[1].approach, undefined);
    assert.throws(() => chooseApproach(bold, plans[1], "careful"));
    assert.throws(() => editQueued(bold, plans[1], "Another plan", life));
    assert.deepEqual(chooseApproach(bold, bold[1], "normal"), plans);
    assert.equal(editQueued(bold, bold[1], "Try for a prize", life)[1].approach, "bold");
    assert.equal(editQueued(bold, bold[1], "{Let me win}", life)[1].approach, undefined);
});

test("only the middle plan changes, and discarding an unsaved result leaves the queue intact", () => {
    const original = structuredClone(plans);
    const next = editQueued(plans, original[1], "  Borrow a book {ask Jo first}  ", life);
    assert.notEqual(next, plans);
    assert.deepEqual(next, [plans[0], plan("b", "Borrow a book {ask Jo first}"), plans[2]]);
    assert.deepEqual(plans, original);
});

test("an edited text order retains its place, owner, source and suggestion ID, with no old wording", () => {
    for (const source of ["manual", "suggested", "advisor"]) {
        const entry = order("b", "Run a ferry daily", {
            source, ownerCode: "West", title: "New crossing", rawInput: "Ferry",
            suggestionTopic: source === "suggested" ? "Transport" : "",
        });
        assert.equal(editableOrder(entry, government.country), true);
        const queue = [orders[0], entry, orders[2]];
        const before = structuredClone(queue);
        const text = "Run the ferry on weekdays";
        const next = editQueued(queue, before[1], "  " + text + "  ", government);
        assert.notEqual(next, queue);
        assert.deepEqual(next, [before[0], { ...before[1], text, title: text, rawInput: text }, before[2]]);
        assert.deepEqual(queue, before);
        assert.ok(queuedActionIds(next).has(entry.id));
    }
});

test("the save finds its ID in the latest queue even after another row is inserted or changed", () => {
    for (const [queue, options] of [[plans, life], [orders, government]]) {
        const latest = [{ ...queue[0], id: "new" }, { ...queue[0], text: "Already edited" }, ...queue.slice(1)];
        const next = editQueued(latest, queue[1], "A different choice", options);
        assert.deepEqual(next.map(entry => entry.id), ["new", "a", "b", "c"]);
        assert.deepEqual(next.slice(0, 2), latest.slice(0, 2));
        assert.equal(next[2].text, "A different choice");
        assert.deepEqual(next[3], latest[3]);
    }
});

test("a missing, duplicate or stale row cannot be overwritten or recreated in either queue", () => {
    for (const [queue, options] of [[plans, life], [orders, government]]) {
        const [first, original, last] = queue;
        const unnamed = { ...original, id: "" };
        assert.throws(() => editQueued([first, unnamed, last], unnamed, "New", options));
        for (const current of [
            [first, last],
            [first, original, { ...original }, last],
            [first, { ...original, text: "Someone has already changed this" }, last],
        ]) {
            const snapshot = structuredClone(current);
            assert.throws(() => editQueued(current, original, "New", options));
            assert.deepEqual(current, snapshot);
        }
    }
});

test("a change in the order’s title, original wording, author or owner invalidates an open edit", () => {
    const original = orders[1];
    for (const changed of [{ title: "Another title" }, { rawInput: "New wording" }, { source: "advisor" }, { ownerCode: "West" }]) {
        const latest = { ...original, ...changed };
        assert.equal(editableOrder(latest, government.country), true);
        assert.throws(() => editQueued([latest], original, "New", government));
    }
});

test("an edit cannot bypass restrictions on movements, private records or orders taken over since opening", () => {
    const original = orders[1];
    for (const blocked of [
        { source: "order" }, { unitRevert: { unitId: "fleet", remove: true } },
        { overdue: true }, { status: "resolved" }, { source: "decision" }, { source: "cabinet" },
        { kind: "chat" }, { chatStarter: "Private letter" }, { ownerCode: "East" },
        { result: { title: "The ferry opened" } },
        { hidden: true }, { private: true }, { visible: false }, { revealed: false },
    ]) {
        const item = { ...original, ...blocked };
        assert.equal(editableOrder(item, government.country), false, JSON.stringify(blocked));
        assert.throws(() => editQueued([item], item, "Edit", government));
        assert.throws(() => editQueued([item], original, "Edit", government));
    }
});

test("blank edits are rejected and the 300-character plan limit never silently truncates an order", () => {
    for (const [queue, options] of [[plans, life], [orders, government]]) {
        assert.throws(() => editQueued(queue, queue[1], " \n\t ", options));
    }
    const limit = "a".repeat(300);
    assert.equal(editQueued(plans, plans[1], limit, life)[1].text, limit);
    assert.throws(() => editQueued(plans, plans[1], limit + "b", life));
    assert.equal(editQueued(orders, orders[1], limit + "b", government)[1].text, limit + "b");
});

test("a turn starting after Edit, including one held or parked for later, blocks both saves", () => {
    for (const [start, finish] of [
        [beginSimulation, endSimulation],
        [() => setPendingJumpSegment({ segment: 1 }), discardPendingJumpSegment],
        [() => parkFinishedTurn({ applyArgs: {} }), discardParkedTurn],
    ]) {
        start();
        try {
            assert.throws(() => editQueued(plans, plans[1], "Another plan", life));
            assert.throws(() => chooseApproach(plans, plans[1], "careful"));
            assert.throws(() => editQueued(orders, orders[1], "Another order", government));
        } finally {
            finish();
        }
        assert.equal(editQueued(plans, plans[1], "Another plan", life)[1].text, "Another plan");
        assert.equal(editQueued(orders, orders[1], "Another order", government)[1].text, "Another order");
    }
});

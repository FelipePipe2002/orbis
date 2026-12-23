/*! Open Historia — tests of what came of the player's orders © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/orderResults.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { changesByEvent, normalizeOrderResult, orderHistory, withOrderResults } from "./orderResults.js";
import { normalizeActions } from "./gameState.js";

const before = {
  countryStats: { Argentina: { stability: 62, economy: { inflation: 28, budgetBalance: -3.1 }, military: { sea: 48 } } },
  relations: [{ id: "r1", a: "Chile", b: "Argentina", score: 35 }], projects: [{ id: "old", name: "Old", eventIds: ["e1"] }],
};
const after = {
  ...before,
  relations: [{ id: "r1", a: "Chile", b: "Argentina", score: 45, sourceEventIds: ["e1"] }, { id: "r2", a: "Peru", b: "Brazil", score: 9, sourceEventIds: ["e1"] }],
  agreements: [{ id: "t", title: "Trade Treaty", parties: ["Argentina", "Chile"], sourceEventIds: ["e1"] }],
  projects: [...before.projects, { id: "new", name: "Two Frigates", eventIds: ["e1"] }],
};
const event = { id: "e1", title: "Plan in force", date: "2016-11-24", impacts: { actionIds: ["a"], polityChanges: [{ code: "Argentina", stats: { economy: { inflation: "26.3" } }, military: { sea: 1 } }] } };

test("a turn writes on each order it answered what came of it, and the save keeps it", () => {
  const [order, waiting, old] = normalizeActions(withOrderResults([
    { id: "a", title: "Reduce inflation", status: "resolved", resolvedRound: 10 },
    { id: "b", title: "Later", status: "planned" },
    { id: "c", title: "Earlier", status: "resolved", resolvedRound: 9 },
  ], [event], { round: 10, before, after, country: "Argentina", outcomes: { a: "begun", b: "done" } }));
  assert.deepEqual(order.result, { eventId: "e1", title: "Plan in force", date: "2016-11-24", outcome: "begun", changes: [
    { kind: "figure", what: "inflation", from: 28, to: 26.3 }, { kind: "figure", what: "navy", from: 48, to: 49 },
    { kind: "relation", what: "Chile", from: 35, to: 45 }, { kind: "agreement", what: "Trade Treaty" }, { kind: "project", what: "Two Frigates" },
  ] });
  assert.equal(waiting.result ?? old.result, undefined);
});

test("only the player's own country is told of", () => {
  assert.deepEqual(changesByEvent(event, { before, after, country: "Bolivia" }).map((change) => change.kind), ["project"]);
});

test("the answered orders are listed by turn, the newest first", () => {
  const order = (id, resolvedRound, extra) => ({ id, title: id, text: id, status: "resolved", kind: "action", resolvedRound, ...extra });
  const events = [event, { id: "e2", title: "Pact ratified", date: "2016-10-26", agency: { authority: "player-order", authorityRef: "x" } }];
  const actions = [order("x", 9), order("talk", 10, { kind: "chat" }), order("a", 10), order("seen later", 10, { result: { eventId: "e9", title: "Secret" } }), order("queued", undefined, { status: "planned" })];
  const turns = orderHistory(actions, events, { hidden: new Set(["e9"]), tells: (told) => told.id !== "e2" });
  assert.deepEqual(turns.map((turn) => [turn.round, turn.date, turn.orders.map((entry) => [entry.id, entry.result?.title ?? null])]), [[10, "2016-11-24", [["a", "Plan in force"]]], [9, "", [["x", null]]]]);
});

test("what is kept is plain and bounded", () => {
  assert.equal(normalizeOrderResult({ outcome: "done" }), null);
  assert.deepEqual(normalizeOrderResult({ title: "T", outcome: "made up", changes: [{ kind: "figure", what: "mood", to: 3 }, { kind: "relation", what: "Chile", to: "x" }] }), { eventId: "", title: "T", date: "", changes: [{ kind: "relation", what: "Chile" }] });
});

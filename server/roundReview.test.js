/*! Orbis — detecting late edits before returning to a round, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { checkRoundReview, roundReview } from "./roundReview.js";

const state = round => ({
  game: { round }, world: { person: { name: "Sol" } }, actions: [], events: [],
  chat: [], colors: {}, flags: {}, advisor: [], intercepts: {},
});
const current = state(4);
const point = { id: "one", campaignId: "bay", round: 1, timeline: {}, state: state(1) };
const index = [{ ...point, id: "two", round: 2 }, point];
const { revision } = roundReview("bay", current, point, index);
const payload = { ...point.state, restoreRound: { revision } };

test("all nine documents participate in the comparison even when the round and visible totals are unchanged", () => {
  const restore = now => checkRoundReview(payload, "bay", now, point, index);
  restore(structuredClone(current));
  for (const [key, value] of Object.entries(current)) {
    const edit = Array.isArray(value) ? [{ id: "new" }] : { ...value, note: "Private edit" };
    assert.throws(() => restore({ ...current, [key]: edit }), { status: 409 }, key);
  }
});

test("a reused point ID, a changed archive and a stale cached target cannot replace the reviewed game", () => {
  const other = { ...point, state: { ...point.state, chat: [{ id: "other" }] } };
  assert.throws(() => checkRoundReview(payload, "bay", current, other, index), { status: 409 });
  assert.throws(() => checkRoundReview(payload, "bay", current, point, [point]), { status: 409 });
  assert.throws(() => checkRoundReview({ ...payload, chat: other.state.chat }, "bay", current, point, index), { status: 409 });
  assert.throws(() => roundReview("other", current, point, index), { status: 409 });
});

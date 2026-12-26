/*! Open Historia — tests for the long stories as the player reads them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/GameUI/storylineView.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { readableStorylines } from "./storylineView.js";

const events = ["a", "b", "c"].map((id, index) => ({ id, title: `Event ${id}`, date: `2016-0${index + 1}-01` }));
const story = (extra = {}) => ({ id: "s", title: "The Row", participants: ["Chile"], status: "active", pressure: 60, question: "Who yields?", state: "Ships wait.", sourceEventIds: ["a", "b"], ...extra });

test("each period shows only its part of a long story, without giving away a later result", () => {
  const read = (ids, past) => readableStorylines([story({ status: "resolved" })], events, { roundEvents: ids.map((id) => ({ id })), past });
  assert.deepEqual(read(["c"], false), []);
  assert.deepEqual(read([], true), []);
  const [earlier] = read(["a"], true);
  assert.deepEqual(earlier.steps.map((e) => e.id), ["a"]);
  assert.deepEqual([earlier.question, earlier.state, earlier.status], ["", "", ""]);
  assert.deepEqual(read(["b"], false)[0].steps.map((e) => e.id), ["b"]);
  assert.deepEqual(readableStorylines([story()], events, { roundEvents: [events[1]], unseen: new Set(["b"]) }), []);
});

test("a story is told by the events that were read, newest first, with its question", () => {
  const [row] = readableStorylines([story()], events);
  assert.deepEqual(row, { id: "s", title: "The Row", countries: ["Chile"], status: "tense", question: "Who yields?", state: "Ships wait.", unread: 0, steps: [{ id: "b", date: "2016-02-01", title: "Event b" }, { id: "a", date: "2016-01-01", title: "Event a" }] });
});

test("what the player has not read is not given away", () => {
  const [row] = readableStorylines([story({ status: "resolved", state: "Chile yields." })], events, { unseen: new Set(["b"]) });
  assert.deepEqual([row.status, row.state, row.question, row.unread, row.steps.map((step) => step.id)], ["open", "", "", 1, ["a"]]);
  assert.deepEqual(readableStorylines([story({ sourceEventIds: ["b"] })], events, { unseen: new Set(["b"]) }), []);
});

test("the engine's own secrets are never listed", () => {
  assert.deepEqual(readableStorylines([story({ id: "storyline-puppet-x" }), story({ sourceEventIds: [] }), story({ sourceEventIds: ["gone"] })], events), []);
  const [hosted] = readableStorylines([story({ question: "", state: "A secret plan." })], events);
  assert.deepEqual([hosted.state, hosted.status], ["", "open"]);
});

test("running stories come first, each by its latest event", () => {
  const rows = readableStorylines([story({ id: "done", status: "resolved", sourceEventIds: ["c"] }), story({ id: "old", sourceEventIds: ["a"] }), story({ id: "new", pressure: 10 }), story({ id: "asleep", status: "dormant", sourceEventIds: ["a"] })], events);
  assert.deepEqual(rows.map((row) => [row.id, row.status]), [["new", "easing"], ["old", "tense"], ["asleep", "quiet"], ["done", "settled"]]);
});

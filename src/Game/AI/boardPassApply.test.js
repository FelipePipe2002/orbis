/*! Open Historia — the board pass carries a completion's rename and colour © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: npm ci && node --test src/Game/AI/boardPassApply.test.js
// Needs node_modules: gameState.js reaches assets.js, which imports maplibre-gl.
import test from "node:test";
import assert from "node:assert/strict";

import { applyBoardCarriers, fileLocalProjects, timelineProjectOps } from "./boardPassApply.js";
import { normalizeGameplayPayload, validateGameplayPayload } from "./gameplaySchemas.js";
import { remapBoardOps } from "./turnReview.js";
import { boardPassCarriers } from "../../runtime/projects.js";
import { applyProjectOps, normalizeWorldState } from "../../runtime/gameState.js";

const project = (onComplete) => ({
  op: "create",
  name: "Unification",
  summary: "Proclaim the empire.",
  status: "active",
  progress: 90,
  onComplete,
});

const worldWith = (onComplete) => normalizeWorldState({
  polityOverrides: { Prussia: { name: "Prussia" } },
  projects: applyProjectOps([], [project(onComplete)]),
});

const completing = (over = {}) => ({
  onTimeline: true,
  eventIndex: 0,
  stampsActivity: true,
  fallback: false,
  ops: [{ op: "complete", name: "Unification", note: "Proclaimed at Versailles." }],
  ...over,
});

const events = [{ id: "event-1", date: "1871-01-18", title: "The empire is proclaimed" }];

for (const timing of ["linked", "unrelated news", "no news"]) {
  test(`local completion with ${timing} grants the benefit once and credits only its cause`, () => {
    const player = "Coast";
    const date = "1871-02-01";
    const sheet = { military: { sea: 48 } };
    const projects = [{ id: "p1", name: "Patrol boats", ownerCode: player, eventIds: ["prior"], status: "active", progress: 99 }];
    const linked = timing === "linked";
    const visibleEvents = timing === "no news" ? [] : [{ ...events[0], impacts: { actionIds: ["order"] } }];
    const changes = [{
      eventIndex: linked ? 0 : -1, brings: ["navy", "up a lot"],
      op: { op: "complete", progress: 100, projectId: "p1", name: "Patrol boats", note: "Ready for sea." },
    }];
    const free = fileLocalProjects({ changes, events: visibleEvents, projects, player, sheet });
    const attached = visibleEvents.flatMap((event, eventIndex) =>
      (event.impacts.projectOps || []).map((op) => ({ ...op, eventIndex })));
    assert.equal(free.length, linked ? 0 : 1);
    assert.equal(attached.length, linked ? 1 : 0);
    if (visibleEvents.length) {
      assert.deepEqual(visibleEvents[0].impacts.actionIds, ["order"]);
      assert.equal(visibleEvents[0].impacts.polityChanges, undefined);
    }
    const data = normalizeGameplayPayload("projects", { projectOps: [...attached, ...free] });
    assert.equal(validateGameplayPayload("projects", data).valid, true);
    const { ops } = remapBoardOps({ ops: data.projectOps, shownEvents: visibleEvents, visibleEvents });
    const carriers = boardPassCarriers({ ops, visibleEvents });
    assert.equal(timelineProjectOps(carriers).length, linked ? 1 : 0);
    const apply = (world) => applyBoardCarriers({ world, carriers, visibleEvents, date, round: 2 });
    const result = apply(normalizeWorldState({ projects, countryStats: { [player]: sheet } }));
    const after = result.world.projects[0];
    assert.equal(after.onCompleteAppliedAt, linked ? events[0].date : date);
    assert.deepEqual(after.eventIds, linked ? ["event-1", "prior"] : ["prior"]);
    assert.equal(result.hiddenEventsThatMoved, 0);
    assert.equal(result.world.countryStats[player].military.sea, 52);
    const restored = normalizeWorldState(JSON.parse(JSON.stringify(result.world)));
    assert.equal(apply(restored).world.countryStats[player].military.sea, 52);
  });
}

test("a tag never replaces an existing completion effect", () => {
  const op = { op: "complete", projectId: "p" };
  const projects = [{ id: "p", onComplete: { polityChanges: [{ code: "Coast", name: "Ports" }] } }];
  const changes = [{ eventIndex: -1, op, brings: ["navy", "up a lot"] }];
  assert.deepEqual(fileLocalProjects({
    changes, projects, player: "Coast", sheet: { military: { sea: 48 } }, events: [],
  }), [op]);
});

test("a completion's rename comes back with the world, for the caller to re-key", () => {
  const pass = applyBoardCarriers({
    world: worldWith({ polityChanges: [{ code: "Prussia", name: "German Empire" }] }),
    colors: { Prussia: "#1f2937" },
    carriers: [completing()],
    visibleEvents: events,
    date: "1871-01-18",
    round: 4,
  });
  assert.deepEqual(pass.renamedPolities, [{ from: "Prussia", to: "German Empire" }]);
  assert.ok(pass.world.polityOverrides["German Empire"], "the world is keyed by the new name");
  assert.equal(pass.colors["German Empire"], "#1f2937", "the colour follows the rename");
  assert.equal("Prussia" in pass.colors, false);
  assert.equal(pass.world.projects[0].status, "complete");
});

test("a completion that changes nothing about polities returns the colours it was given and no renames", () => {
  const colors = { Prussia: "#1f2937" };
  const pass = applyBoardCarriers({
    world: worldWith(null),
    colors,
    carriers: [completing()],
    visibleEvents: events,
    date: "1871-01-18",
    round: 4,
  });
  assert.deepEqual(pass.renamedPolities, []);
  assert.deepEqual(pass.colors, colors);
});

test("a provisional event whose own ops moved nothing is unbacked", () => {
  const pass = applyBoardCarriers({
    world: worldWith(null),
    colors: {},
    carriers: [completing({ ops: [{ op: "note", name: "No such entry" }] })],
    visibleEvents: events,
    provisionalIndexes: new Set([0]),
    date: "1871-01-18",
    round: 4,
  });
  assert.ok(pass.unbackedIds.has("event-1"));
});

test("a provisional event the board pass left no ops on is unbacked before anything is applied", () => {
  const pass = applyBoardCarriers({
    world: worldWith(null),
    colors: {},
    carriers: [],
    visibleEvents: events,
    provisionalIndexes: new Set([0]),
  });
  assert.ok(pass.unbackedIds.has("event-1"));
});

test("a Hidden event that moves an entry is counted", () => {
  const pass = applyBoardCarriers({
    world: worldWith(null),
    colors: {},
    carriers: [completing({ onTimeline: false, hiddenIndex: 0, eventIndex: -1, stampsActivity: false })],
    hiddenEvents: [{ id: "hidden-1", date: "1871-01-10", title: "Quiet negotiations" }],
    date: "1871-01-18",
    round: 4,
  });
  assert.equal(pass.hiddenEventsThatMoved, 1);
  assert.equal(pass.movedByHidden.size, 1);
  assert.equal(pass.world.projects[0].status, "complete");
  assert.equal(pass.world.projects[0].eventIds.includes("hidden-1"), false, "a Hidden event is never stamped into an entry's activity");
});

test("a timeline event's ops are stamped into the entry's activity", () => {
  const pass = applyBoardCarriers({
    world: worldWith(null),
    colors: {},
    carriers: [completing()],
    visibleEvents: events,
    date: "1871-01-18",
    round: 4,
  });
  assert.equal(pass.world.projects[0].eventIds.includes("event-1"), true);
});

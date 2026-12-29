/*! Orbis — project authorization tests, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";

import { JSON_URLS, primeJson } from "./assets.js";
import {
  applyEventImpactsToWorld,
  applyProjectOps,
  applyProjectOpsToWorld,
  normalizeActions,
  normalizeEvents,
  normalizeWorldState,
  releaseProjectCompletionEffects,
  viewAsSeen,
} from "./gameState.js";

const proposal = {
  id: "bureau",
  name: "Civil bureau",
  ownerCode: "France",
  status: "proposed",
  mandateId: "order-1",
  milestones: [{ id: "first", title: "First appointments", repeat: "annual", date: "2031-01-01" }],
  onComplete: { polityChanges: [{ code: "France", intelligence: 72 }] },
};
const start = () => normalizeWorldState({ intelligence: { France: 40 }, projects: [proposal] });
const eventsFor = (projectOps) => [{
  id: "event-1", title: "The council meets", date: "2031-01-01", impacts: { projectOps },
}];
const roundTrip = (value) => JSON.parse(JSON.stringify(value));

test("decisions and findings round-trip independently, without carrying through arbitrary authority flags", () => {
  const authorization = { kind: "work", orderId: "order-1", date: "2031-01-01" };
  const [action, invalid] = normalizeActions(roundTrip(normalizeActions([
    { text: "Approve the bureau.", authorization: { ...authorization, payment: true } },
    { text: "Hold a vote.", authorization: { kind: "both", date: "2031-01-01" } },
  ])));
  assert.deepEqual(action.authorization, authorization);
  assert.equal("authorization" in invalid, false);
  const mandate = { orderId: "order-1", work: true, payment: false, stage: "planning", decision: action.id };
  const [event] = eventsFor([]);
  const [saved, ordinary] = normalizeEvents(roundTrip(normalizeEvents([
    { ...event, mandate: { ...mandate, extra: true } }, { ...event, mandate: { payment: true } },
  ])));
  assert.deepEqual(saved.mandate, mandate);
  assert.equal("mandate" in ordinary, false);
});

test("a project mandate survives saving, while ordinary and malformed entries keep the old shape", () => {
  const restored = normalizeWorldState(roundTrip(start()));
  assert.equal(restored.projects[0].mandateId, proposal.mandateId);
  for (const mandateId of [undefined, "", "  ", 12, { id: proposal.mandateId }]) {
    const [project] = applyProjectOps([], [{ op: "create", name: "Ordinary project", mandateId }]);
    assert.equal("mandateId" in project, false);
    assert.equal(project.status, "active");
  }
});

test("a restricted create stays a proposal even if the same event claims to have finished it", () => {
  const ops = [
    { op: "create", project: { ...proposal, status: "completed", progress: 100 } },
    { op: "finish", id: proposal.id },
  ];
  const { world } = applyEventImpactsToWorld({
    events: eventsFor(ops), world: { intelligence: { France: 40 } }, checkedProjectOps: true,
  });
  assert.equal(world.intelligence.France, 40);
  assert.equal(world.projects[0].mandateId, proposal.mandateId);
  assert.equal(world.projects[0].status, "proposed");
  assert.equal(world.projects[0].progress, 0);
  assert.equal(world.projects[0].startedAt, "");
  assert.equal(world.projects[0].onCompleteAppliedAt, "");
});

test("each project verb and alias respects the lock, including the completion pre-scan", () => {
  const before = start();
  const ops = [
    { op: "progress", id: "bureau", progress: 12 },
    { op: "update", name: "Civil bureau", patch: { status: "running" } },
    { op: "update", id: "bureau", startDate: "2031-01-01" },
    { op: "update", name: "Civil bureau", patch: { status: "stalled" } },
    { op: "edit", name: 'Operation "Civil bureau"', patch: { status: "delivered" } },
    { op: "milestone", id: "bureau", milestone: { title: "First appointments", status: "met" } },
    { op: "update", id: "bureau", milestones: [{ title: "First appointments", status: "done" }] },
    { op: "add", name: "civil bureau", status: "active", progress: 80 },
    { op: "create", project: { name: "Civil bureau", status: "complete" }, provided: ["status", "mandateId"] },
    { op: "complete", id: "bureau" },
    { op: "delete", name: "Civil bureau" },
  ];
  for (const op of ops) {
    assert.deepEqual(releaseProjectCompletionEffects(before.projects, [op]).projectIds, [], op.op);
    const { world } = applyEventImpactsToWorld({ world: before, events: eventsFor([op]), checkedProjectOps: true });
    assert.equal(world.intelligence.France, 40);
    assert.deepEqual(world.projects, before.projects, JSON.stringify(op));
  }
});

test("advisors, raw events and mismatched decisions cannot grant themselves permission", () => {
  const before = start();
  const ops = [
    { op: "update", id: "bureau", patch: { status: "active", progress: 25 }, workRelease: "order-1" },
    { op: "complete", name: "Civil bureau", workRelease: "order-1" },
  ];
  const advisor = applyProjectOpsToWorld({ world: before, ops, checkedProjectOps: true });
  assert.deepEqual(advisor.world.projects, before.projects);
  const raw = applyEventImpactsToWorld({ world: before, events: eventsFor(ops) });
  assert.deepEqual(raw.world.projects, before.projects);
  assert.equal(raw.world.intelligence.France, 40);
  const different = applyEventImpactsToWorld({
    world: before, checkedProjectOps: true,
    events: eventsFor(ops.map((op) => ({ ...op, workRelease: "another-order" }))),
  });
  assert.deepEqual(different.world.projects, before.projects);
  assert.equal(different.world.intelligence.France, 40);
});

test("the player can prioritize, annotate, pause and abandon a proposal without granting authority", () => {
  const { world } = applyProjectOpsToWorld({
    actor: "player", playerCountry: "France", world: start(),
    ops: [
      { op: "update", id: "bureau", priority: "high", status: "paused" },
      { op: "create", name: "Civil bureau", note: "Await a vote." },
    ],
  });
  assert.equal(world.projects[0].priority, "high");
  assert.equal(world.projects[0].status, "paused");
  assert.equal(world.projects[0].note, "Await a vote.");
  assert.equal(world.projects[0].mandateId, "order-1");
  const [cancelled] = applyProjectOps(world.projects, [{ op: "abandon", id: "bureau" }]);
  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.mandateId, "order-1");
  assert.equal(cancelled.onCompleteAppliedAt, "");
});

test("a checked decision releases only the matching project and ordinary later progress can finish it", () => {
  const original = start();
  const events = roundTrip(normalizeEvents(eventsFor([{
    op: "update", id: "bureau", patch: { status: "active", progress: 30 }, workRelease: "order-1",
  }])));
  const { world } = applyEventImpactsToWorld({ world: original, events, checkedProjectOps: true });
  assert.equal(original.projects[0].mandateId, "order-1");
  assert.equal("mandateId" in world.projects[0], false);
  assert.equal(world.projects[0].progress, 30);
  assert.equal(world.projects[0].startedAt, "2031-01-01");
  assert.equal(world.projects[0].status, "active");
  const finish = [{ op: "complete", id: "bureau" }];
  const final = applyEventImpactsToWorld({ world, events: eventsFor(finish) }).world;
  assert.equal(final.intelligence.France, 72);
  assert.equal(final.projects[0].status, "complete");
  assert.deepEqual(releaseProjectCompletionEffects(final.projects, finish).projectIds, []);
});

test("a checked completion releases its reward exactly once even on a hidden board event", () => {
  const ops = [{ op: "finish", id: "bureau", workRelease: "order-1" }];
  const events = roundTrip(normalizeEvents(eventsFor(ops)));
  const { world } = applyEventImpactsToWorld({
    world: start(), events, checkedProjectOps: true, boardOnlyEventIds: ["event-1"],
  });
  assert.equal(world.intelligence.France, 72);
  assert.equal(world.projects[0].status, "complete");
  assert.equal(world.projects[0].onCompleteAppliedAt, "2031-01-01");
  assert.deepEqual(world.projects[0].eventIds, []);
  assert.deepEqual(releaseProjectCompletionEffects(world.projects, ops, { checkedProjectOps: true }).projectIds, []);
});

test("a documented breach records the incident without approving follow-up work", () => {
  for (const fresh of [false, true]) {
    const first = fresh
      ? { op: "create", project: { ...proposal, status: "active", progress: 12 } }
      : { op: "update", id: "bureau", status: "active", progress: 12 };
    const events = roundTrip(normalizeEvents(eventsFor([
      { ...first, workBreach: proposal.mandateId },
      { op: "update", id: "bureau", progress: 40 },
      { op: "complete", id: "bureau" },
    ])));
    const before = start();
    if (fresh) before.projects = [];
    const { world } = applyEventImpactsToWorld({ world: before, events, checkedProjectOps: true });
    assert.equal(world.projects[0].status, "active");
    assert.equal(world.projects[0].progress, 12);
    assert.equal(world.projects[0].mandateId, proposal.mandateId);
    assert.equal(world.intelligence.France, 40);
    const raw = applyEventImpactsToWorld({ world: before, events }).world;
    assert.equal(raw.projects[0].progress, 0);
    assert.equal(raw.projects[0].status, "proposed");
  }
});

test("a checked proposal can place a prior discussion on hold by restating the project", () => {
  const before = start();
  delete before.projects[0].mandateId;
  const events = eventsFor([
    { op: "create", project: { ...proposal } },
    { op: "complete", id: "bureau" },
  ]);
  const { world } = applyEventImpactsToWorld({ world: before, events, checkedProjectOps: true });
  assert.equal(world.projects[0].status, "proposed");
  assert.equal(world.projects[0].mandateId, proposal.mandateId);
  assert.equal(world.intelligence.France, 40);
});

test("the advisor's staged view respects both the revealed approval and a still-unseen completion", async () => {
  const before = start();
  const fromDate = "2030-12-31", toDate = "2031-01-03";
  const [grant] = eventsFor([{ op: "update", id: "bureau", workRelease: "order-1", status: "active", progress: 20 }]);
  const completion = { ...eventsFor([{ op: "finish", id: "bureau" }])[0], id: "e2", date: toDate };
  const events = roundTrip(normalizeEvents([grant, completion]));
  const turn = { fromDate, toDate, round: 2, eventIds: [grant.id, completion.id] };
  primeJson(JSON_URLS.snapshots, [{ ...turn, state: { world: before } }]);
  const { world } = applyEventImpactsToWorld({ world: before, events, checkedProjectOps: true });
  world.simulationHistory = [turn];
  assert.equal(world.intelligence.France, 72);
  const seen = await viewAsSeen({ world, events }, { unseen: new Set([completion.id]) });
  assert.equal(seen.world.intelligence.France, 40);
  assert.equal(seen.world.projects[0].status, "active");
  assert.equal(seen.world.projects[0].progress, 20);
});

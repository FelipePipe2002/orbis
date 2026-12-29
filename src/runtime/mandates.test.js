/*! Orbis — government decisions. AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { checkMandates, mandateBrief, qualifyReport } from "./mandates.js";

const player = "Republic";
const plan = {
  id: "harbour", source: "manual", status: "resolved",
  text: "Commission estimates for the eastern harbour. No construction or payments until a separate vote.",
  result: { date: "2020-01-01", eventId: "origin" },
};
const prior = [{ id: "origin", date: "2020-01-01", storylineIds: ["coast"], impacts: { actionIds: ["harbour"] } }];
const record = (kind, orderId = "harbour", fields = {}) => ({
  id: "order-" + kind, source: "manual", status: "resolved", text: "Council decision",
  result: { eventId: "decision", date: "2020-01-05", outcome: "done" },
  authorization: { kind, orderId, date: "2020-01-05", ...fields },
});
const hearing = {
  id: "decision", date: "2020-01-06", storylineIds: ["coast"], title: "Design hearing", description: "The estimate is 800.",
  impacts: {
    actionIds: ["hearing"], markerOps: [{ op: "build", marker: { name: "Eastern harbour", ownerCode: player, status: "under_construction" } }],
    projectOps: [{ op: "create", project: { name: "Eastern harbour", ownerCode: player, progress: 8, status: "active" } }],
    polityChanges: [{ code: player, stats: { economy: { budgetBalance: -3, publicDebt: 98, unemployment: 7 } } }],
  },
};
const check = (decisions = [], event = hearing, world = {}) => checkMandates({
  player, actions: [plan, ...decisions], priorEvents: prior, events: [event], world,
}).events[0];
test("a hearing can choose a design, without construction, elapsed work or a budget charge", () => {
  const e = check();
  assert.equal(e.description, hearing.description);
  assert.equal(e.impacts.markerOps[0].marker.status, "planned");
  assert.equal(e.impacts.projectOps[0].project.mandateId, "harbour");
  assert.equal(e.impacts.projectOps[0].project.progress, 0);
  assert.deepEqual(e.impacts.polityChanges[0].stats.economy, { unemployment: 7 });
  assert.equal(hearing.impacts.projectOps[0].project.progress, 8);
  assert.deepEqual(check([], JSON.parse(JSON.stringify(e))), e);
});
test("a survey tender is a contract, not a new facility", () => {
  const e = check([], { ...hearing, title: "Contract awarded for site surveys", storylineIds: [],
    impacts: { markerOps: [{ op: "build", marker: { name: "Eastern harbour surveys", kind: "research", ownerCode: player } }] } });
  assert.equal(e.mandate.stage, "contract");
  assert.deepEqual(e.impacts.markerOps, []);
});
test("generated votes, stale, denied, future, postponed and unrelated decisions do not lift a hold", () => {
  for (const d of [record("rejected"), record("postponed"), record("work", "road"), record("both", "harbour", { date: "2020-01-10" }),
    { ...record("work"), source: "suggested" }, { ...record("work"), result: { outcome: "refused" } },
    record("work", "harbour", { date: "2019-11-10" })]) {
    const e = check([d], { ...hearing, description: "The vote passed. Construction has started.", mandate: { work: true } });
    assert.equal(e.mandate.work, false);
    assert.equal(e.impacts.markerOps[0].marker.status, "planned");
  }
});
test("work, payment permission and a recorded payment are separate", () => {
  const e = check([record("work")]);
  assert.equal(e.impacts.markerOps[0].marker.status, "under_construction");
  assert.equal(e.mandate.payment, false);
  const audit = { ...hearing, title: "Audit", description: "Eight million have been paid." };
  const p = check([record("payment")], audit);
  assert.equal(p.mandate.work, false);
  assert.equal(p.mandate.payment, true);
  assert.match(p.description, /unverified/i);
  assert.equal(p.impacts.polityChanges[0].stats.economy.publicDebt, undefined);
  const posted = check([record("payment"), record("paid", "harbour", { evidence: "Receipt 7 for 8 million" })], { ...audit, impacts: { ...audit.impacts, actionIds: ["order-paid"] } });
  assert.equal(posted.mandate.receipt, "order-paid");
  assert.equal(posted.impacts.polityChanges[0].stats.economy.publicDebt, 98);
  assert.equal(posted.impacts.markerOps[0].marker.status, "planned");
});
test("only a documented breach can explain unauthorized work, and only on the cited event", () => {
  const d = record("breach", "harbour", { actor: "Inspector", evidence: "Signed site log 42" });
  const linked = { ...hearing, impacts: { ...hearing.impacts, actionIds: [d.id] } };
  const e = check([d], linked);
  assert.equal(e.mandate.work, false);
  assert.equal(e.mandate.breach, d.id);
  assert.equal(e.impacts.markerOps[0].marker.status, "under_construction");
  assert.equal(check([d], { ...hearing, id: "later" }).impacts.markerOps[0].marker.status, "planned");
  assert.equal(check([record("breach")], linked).impacts.markerOps[0].marker.status, "planned");
  assert.match(mandateBrief({ player, actions: [plan, d], events: [...prior, e] }), /Signed site log 42/);
});
test("a structured restriction works without keywords and leaves another government's project alone", () => {
  const actions = [{ ...plan, text: "港湾整備", authorization: { kind: "plan", date: "2020-01-01" } }];
  const [e] = checkMandates({ actions, player, events: [{ ...hearing, impacts: { ...hearing.impacts, actionIds: [plan.id],
    projectOps: [{ op: "create", name: "Road", ownerCode: "Other", status: "active" }] } }] }).events;
  assert.equal(e.impacts.markerOps[0].marker.status, "planned");
  assert.equal(e.impacts.projectOps[0].status, "active");
});

test("recovery and the hidden board recheck the exact owner, order and outcome", () => {
  const projects = [{ id: "lock", ownerCode: player, name: "Port", mandateId: plan.id, status: "proposed" }];
  const priorEvents = [...prior, { id: "separate", title: "An unrelated vote", date: "2020-01-02" }];
  const world = { projects, decisions: [{ id: "other", title: "Port", chosen: "Approve all", orderId: "separate" }] };
  const op = { op: "update", projectId: "lock", patch: { status: "active", progress: 20 }, workRelease: "harbour" };
  const attempt = (grant, outcomes) => checkMandates({ player, actions: [plan, grant], world, priorEvents, outcomes, date: "2020-01-09" }).projects([op]);
  for (const grant of [record("rejected"), { ...record("work"), ownerCode: "Elsewhere" }, { ...record("work"), overdue: true },
    { ...record("work"), authorization: { ...record("work").authorization, date: "2020-00-71" } }]) assert.deepEqual(attempt(grant), []);
  assert.deepEqual(attempt(record("work"), { "order-work": "refused" }), []);
  assert.deepEqual(attempt(record("work")), [op]);
});

test("one receipt cannot verify a different sum or be posted on a second event", () => {
  const paid = record("paid", "harbour", { evidence: "800 EUR · Invoice A14" });
  const e = check([record("payment"), paid], { ...hearing, id: "audit", description: "The ministry paid 5000 EUR." });
  assert.match(e.description, /unverified/i);
  assert.equal(e.impacts.polityChanges[0].stats.economy.publicDebt, undefined);
  const [second] = checkMandates({ player, actions: [plan, record("payment"), paid], priorEvents: prior,
    events: [{ ...hearing, impacts: { ...hearing.impacts, actionIds: [paid.id] } }, { ...hearing, id: "later", impacts: { ...hearing.impacts, actionIds: [paid.id] } }] }).events.slice(1);
  assert.equal(second.impacts.polityChanges[0].stats.economy.publicDebt, undefined);
});

test("a recorded diversion needs a named actor and receipt and cannot become approval", () => {
  const d = record("diversion", "harbour", { actor: "Procurement office", evidence: "100 EUR · Receipt B9" });
  const e = check([d], { ...hearing, impacts: { ...hearing.impacts, actionIds: [d.id] } });
  assert.equal(e.mandate.receipt, d.id);
  assert.equal(e.mandate.breach, d.id);
  assert.equal(e.mandate.payment, false);
  assert.equal(e.impacts.markerOps[0].marker.status, "planned");
  assert.match(mandateBrief({ player, actions: [plan, d], events: [e] }), /Receipt B9/);
});

test("surveying does not commission a facility even if another project has approval", () => {
  const other = { ...plan, id: "wind", text: "Plan the coastal wind farm.", authorization: { kind: "plan", date: "2020-01-01" } };
  const guard = checkMandates({ actions: [plan, other, record("work", "wind")], events: [hearing], priorEvents: prior, player });
  assert.equal(guard.events[0].mandate.work, false);
  assert.equal(guard.projects([{ op: "launch", name: "Eastern harbour" }], hearing)[0].mandateId, plan.id);
});

test("the latest saved hearing does not replace the older condition or leak a private order", () => {
  const followUp = { id: "hearing", source: "manual", text: "Hold an eastern harbour hearing. Planning meeting only." };
  const world = { simulationHistory: [{ plannedActions: [followUp] }, { plannedActions: [plan] }] };
  const actions = [plan, followUp, { ...plan, id: "hidden", private: true, text: "Secret canal. No work." }];
  const [e] = checkMandates({ player, events: [hearing], world, actions }).events;
  assert.equal(e.mandate.orderId, plan.id);
  const context = mandateBrief({ player, actions, world, events: [e] });
  assert.match(context, /separate vote/);
  assert.doesNotMatch(context, /Secret canal/);
});

test("a newspaper and social posts keep the attribution of an unverified payment", () => {
  const event = check([], { ...hearing, description: "The contractor was paid 12 million." });
  const items = [{ headline: "Audit", text: "Contractor paid", eventId: event.id },
    { text: "12 million gone?" }, { text: "12 million", kind: "player" }, { text: "30 million" }];
  const [story, post, own, other] = items.map(qualifyReport([event]));
  assert.match(story.headline, /unverified/i);
  assert.match(post.text, /unverified/i);
  assert.equal(own, items[2]);
  assert.equal(other, items[3]);
});

test("the local board can resume a released proposal only on evidence of work and replay its normalized operations", async () => {
  const { projectsUnderWay, readLocalProjects } = await import("../Game/AI/localProjects.js");
  const { applyEventImpactsToWorld, normalizeEvents, normalizeActions, normalizeWorldState } = await import("./gameState.js");
  const world = normalizeWorldState({ projects: [{ id: "dock", name: "Eastern harbour", ownerCode: player, status: "proposed", mandateId: plan.id }] });
  const actions = normalizeActions([plan, record("work")]);
  const checked = checkMandates({ player, actions, world, priorEvents: prior, events: [{ ...hearing, title: "Eastern harbour works begin", impacts: { actionIds: ["order-work"] } }] });
  const events = checked.events;
  const options = { events, projects: world.projects, player, orders: actions };
  assert.equal(projectsUnderWay(world.projects, player, events).length, 1);
  assert.equal(readLocalProjects({}, options).length, 0);
  const changes = readLocalProjects({ projects: { project1: { event: 1, went: "went on" } } }, options);
  assert.equal(changes.length, 1);
  const ops = checked.projects([changes[0].op], events[0]);
  const saved = JSON.parse(JSON.stringify(normalizeEvents([{ ...events[0], impacts: { projectOps: ops } }])));
  const next = applyEventImpactsToWorld({ world, events: saved, checkedProjectOps: true }).world.projects;
  assert.equal(next[0].status, "active");
  assert.ok(next[0].progress > 0);
  assert.equal(next[0].mandateId, undefined);
  assert.equal(projectsUnderWay(world.projects, player, [check()]).length, 0);
});
test("a minister cannot start the restricted project before a board entry exists", async () => {
  const { applyAdvisorProjectProposal } = await import("../Game/GameUI/advisorProjectRouting.js");
  const { applyProjectOpsToWorld } = await import("./gameState.js");
  let saved;
  await applyAdvisorProjectProposal({
    proposal: [{ op: "create", name: "Eastern harbour", ownerCode: player, status: "active", progress: 32 }],
    readOrders: () => [plan], player, gameDate: hearing.date, round: 2,
    mutateWorldState: async change => { saved = await change({ projects: [] }); }, applyProjectOpsToWorld,
  });
  assert.equal(saved.projects[0].status, "proposed");
  assert.equal(saved.projects[0].progress, 0);
  assert.equal(saved.projects[0].mandateId, plan.id);
});
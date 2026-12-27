/*! Open Historia — tests of the player's long efforts, as a small model keeps them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localProjects.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { FIGURE_NAMES, moveFigure } from "./localHomeAffairs.js";
import { PROJECT_BRINGS, buildLocalProjectsRequest, projectsUnderWay, readLocalProjects } from "./localProjects.js";
import { applyProjectOpsToWorld } from "../../runtime/gameState.js";
import { addGameDays, diffGameDays } from "../../runtime/gameDates.js";

const project = (extra = {}) => ({ id: "p1", name: "Naval Expansion", status: "active", progress: 20, startedAt: "2016-01-01", targetDate: "2016-12-31", ownerCode: "Argentina", ...extra });
const order = (id, title) => ({ id, title, text: `${title}, by next year.` });
const events = [{ title: "Keel laid", impacts: { actionIds: ["a1"] } }, { title: "Talks", impacts: {} }];
const read = (answer, options = {}) => readLocalProjects(answer, { events, projects: [project()], player: "Argentina", days: 73, date: "2016-05-01", daysBetween: diffGameDays, addDays: addGameDays, ...options });

test("agents in place, standing efforts, others' and closed projects are not among those that move", () => {
  const all = [project(), project({ id: "spy", ongoing: true }), project({ id: "s2", linkedSpyIds: ["x"] }), project({ id: "theirs", ownerCode: "Chile" }), project({ id: "done", status: "complete" }), project({ id: "mine", ownerCode: "" })];
  assert.deepEqual(projectsUnderWay(all, "Argentina").map((entry) => entry.id), ["p1", "mine"]);
});

test("a project moves by the time that passed, more or less as the events went", () => {
  const after = (went, event = 1) => read({ projects: { project1: { went, event, note: "The hull is up." } } })[0].op;
  assert.deepEqual([after("went on").progress, after("got well ahead").progress, after("was held up").progress, after("not mentioned").progress], [40, 54, 24, 32]);
  assert.deepEqual([after("was finished").op, after("was finished").progress], ["complete", 100]);
  assert.equal(after("was finished", 0).op, "update", "nothing told of its end");
  assert.equal(read(null)[0].op.progress, 32, "unasked, it still moves");
  assert.equal(read({ projects: {} }, { projects: [project({ progress: 95 })] })[0].op.op, "complete");
});

test("an order that takes time opens a project, on the event that answered it", () => {
  const orders = [order("a1", "Expand the navy"), order("a2", "Visit Chile"), order("a3", "Expand the navy again")];
  const answer = { orders: {
    order1: { takes: "about a year", name: "River Patrol Fleet", goal: "Six new patrol ships.", brings: "navy", event: 0 },
    order2: { takes: "no time: done, or a one-off", name: "", goal: "", event: 2 },
    order3: { takes: "several years", name: "naval expansion", goal: "More.", event: 2 },
  } };
  const opened = read(answer, { orders }).filter(({ op }) => op.op === "create");
  assert.equal(opened.length, 1, "one under way already is not opened again");
  assert.deepEqual([opened[0].eventIndex, opened[0].op.name, opened[0].op.targetDate, opened[0].op.progress], [0, "River Patrol Fleet", "2017-05-01", 10]);
  assert.deepEqual(opened[0].op.tags, ["navy"]);
  // As the board takes it.
  const { world } = applyProjectOpsToWorld({ world: { projects: [] }, ops: [opened[0].op], date: "2016-05-01", playerCountry: "Argentina" });
  assert.deepEqual([world.projects[0].name, world.projects[0].status, world.projects[0].progress], ["River Patrol Fleet", "active", 10]);
});

test("a finished project brings what it was for, on the event that tells of it", () => {
  const done = read({ projects: { project1: { went: "was finished", event: 1, note: "" } } }, { projects: [project({ tags: ["navy"] })] })[0];
  assert.deepEqual(done.brings, ["navy", "up a lot"]);
  const told = { impacts: { actionIds: ["a1"] } };
  assert.equal(moveFigure(told, "Argentina", { military: { sea: 48 } }, ...done.brings), true);
  assert.deepEqual(told.impacts, { actionIds: ["a1"], polityChanges: [{ operation: "update", code: "Argentina", military: { sea: 4 } }] });
  for (const [figure, goes] of Object.values(PROJECT_BRINGS).filter(Boolean)) assert.ok(FIGURE_NAMES.includes(figure) && /^(up|down) a (lot|little)$/.test(goes));
});

test("the answering order ID decides where a new project starts", () => {
  const orders = [order("a1", "Expand the navy")];
  const answer = { orders: { order1: { takes: "about a year", name: "Patrol Fleet", event: 2 } } };
  const open = (stories) => read(answer, { orders, projects: [], events: stories })[0];
  assert.equal(open([events[0], { impacts: { actionIds: ["a2"] } }]).eventIndex, 0);
  assert.equal(open([events[0], { impacts: { actionIds: ["a1"] } }]).eventIndex, 1, "either event answered this order");
  const unattached = open([events[1]]);
  assert.deepEqual([unattached.eventIndex, unattached.op.op], [-1, "create"]);
});

test("an unrelated report cannot take credit for a delay or finish an effort", () => {
  const stories = [
    { title: "Shipyard falls behind on the new patrol fleet", playerRelated: true },
    { title: "Central bank revises interest rates", description: "Borrowing is cheaper.", playerRelated: true, impacts: { actionIds: ["a2"] } },
    { title: "A neighbour completes its patrol fleet", playerRelated: false },
  ];
  const change = (event, went, note) => read({ projects: { project1: { event, went, note } } }, {
    events: stories, projects: [project({ name: "Coastal Patrol Fleet", tags: ["navy"] })],
  })[0];
  assert.equal(change(1, "was held up").eventIndex, 0);
  for (const event of [2, 3, 0, 99, undefined]) {
    const delayed = change(event, "was held up", "The yard needs more steel.");
    assert.deepEqual([delayed.eventIndex, delayed.op.progress, delayed.op.lastUpdate], [-1, 24, "The yard needs more steel."]);
    const claimed = change(event, "was finished", "The fleet is complete.");
    assert.deepEqual([claimed.eventIndex, claimed.op.op, claimed.op.progress], [-1, "update", 32]);
    assert.equal(claimed.op.lastUpdate, undefined);
    assert.equal(claimed.brings, undefined);
  }
});

test("time alone can finish an effort and deliver its reward without a story", () => {
  const projects = [project({ progress: 95, tags: ["navy"] })];
  for (const stories of [[], [{ title: "Naval Expansion", playerRelated: true }]]) {
    const [done] = read({ projects: { project1: { went: "not mentioned", event: 1 } } }, { projects, events: stories });
    assert.deepEqual([done.eventIndex, done.op.op, done.op.progress, done.brings], [-1, "complete", 100, ["navy", "up a lot"]]);
  }
});

test("a short project name needs a whole word in the story or the order behind a headline", () => {
  const carrier = (event, orders = []) => read({ projects: { project1: { went: "went on", event: 1 } } }, {
    events: [event], orders, projects: [project({ name: "Rail" })],
  })[0].eventIndex;
  assert.equal(carrier({ title: "Work starts on the trail" }), -1);
  assert.equal(carrier({ title: "Work starts", description: "The first crews arrive for RAIL." }), 0);
  assert.equal(carrier(events[0], [order("a1", "Expand the navy")]), -1);
});

test("the question is bounded", () => {
  const { schema } = buildLocalProjectsRequest(events, { player: "Argentina", projects: [project()], orders: [order("a1", "Expand the navy")] }).tool;
  assert.deepEqual(schema.required, ["projects", "orders"]);
  const open = [];
  (function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if ((node.type === "array" && !node.maxItems) || (node.type === "string" && !node.enum && !node.maxLength)) open.push(path);
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  })(schema, "$");
  assert.deepEqual(open, []);
});

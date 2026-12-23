/*! Open Historia — tests of what came of an agent's operation © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localCovertOperations.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalCovertOperationsRequest, operationsToTell, readLocalCovertOperations } from "./localCovertOperations.js";
import { normalizeSpies, resolveEspionage } from "../../runtime/spycraft.js";

const operation = (extra = {}) => ({ id: "op-1", spyId: "s1", owner: "Argentina", target: "Peru", kind: "operation", instructions: "get people into the government", outcome: "success", caught: false, identified: false, ...extra });
const answer = (extra = {}) => ({ operation1: { report: "A deputy secretary now passes us the cabinet's papers.", gained: "somebody in place", what: "a deputy secretary in the interior ministry", noticed: "yes", headline: "New Deputy Secretary Named in Lima", story: "The interior ministry in Lima named a new deputy secretary on Tuesday.", ...extra } });
const dateOf = () => "2016-11-01";

test("only what there is something to tell of is asked", () => {
  const all = [operation(), operation({ outcome: "failure" }), operation({ outcome: "failure", caught: true }), operation({ outcome: "foiled" })];
  assert.deepEqual(operationsToTell(all).map((entry) => [entry.outcome, entry.caught]), [["success", false], ["failure", true]]);
});

test("a success has its report, somebody in place, and the news it made", () => {
  const { operations, events } = readLocalCovertOperations(answer(), [operation({ outcome: "failure", id: "op-0" }), operation()], { dateOf });
  assert.deepEqual([operations[0].result, operations[1].result, operations[1].source], [undefined, "A deputy secretary now passes us the cabinet's papers.", "a deputy secretary in the interior ministry"]);
  assert.deepEqual([events[0].title, events[0].date, events[0].places], ["New Deputy Secretary Named in Lima", "2016-11-01", ["country: Peru"]]);
  assert.equal(readLocalCovertOperations(answer({ gained: "papers or knowledge", what: "the draft budget" }), [operation()], { dateOf }).operations[0].source, undefined);
  assert.deepEqual(readLocalCovertOperations(answer({ noticed: "no" }), [operation()], { dateOf }).events, []);
  assert.equal(readLocalCovertOperations(null, [operation()], { dateOf }).operations[0].outcome, "success");
});

test("news that names a culprit nobody knows is not printed", () => {
  const leaks = answer({ story: "Officials blamed Argentine agents for the appointment." });
  assert.deepEqual(readLocalCovertOperations(leaks, [operation()], { dateOf }).events, []);
  assert.equal(readLocalCovertOperations(leaks, [operation({ caught: true, identified: true })], { dateOf }).events.length, 1);
});

test("an agent caught or a thing blown up is always news, and the question says who is known", () => {
  const { tool, userMessage } = buildLocalCovertOperationsRequest([operation({ kind: "sabotage" }), operation(), operation({ outcome: "failure", caught: true, identified: true })]);
  const { operation1, operation2, operation3 } = tool.schema.properties;
  assert.deepEqual([operation1, operation2, operation3].map((entry) => entry.properties.noticed.enum), [["yes"], ["no", "yes"], ["yes"]]);
  assert.equal(operation3.properties.gained, undefined);
  assert.match(userMessage, /nobody will ever know[\s\S]*Peru knows that Argentina sent them/);
});

test("what came of it is kept with the agent, and whoever is in place becomes a source", () => {
  const spies = [{ id: "s1", owner: "Argentina", target: "Peru", status: "active", deployedAt: "2016-02-07", mission: { kind: "operation", instructions: "get people into the government", orderedAt: "2016-10-17" } }];
  const { operations } = readLocalCovertOperations(answer(), [operation()], { dateOf });
  const resolved = resolveEspionage({ spies, intelligence: { Argentina: 42, Peru: 45 } }, { round: 9, date: "2016-11-16", playerPolity: "Argentina", operations });
  const [spy] = normalizeSpies((resolved.world ?? resolved).spies ?? resolved.spies);
  assert.equal(spy.operations[0].result, "A deputy secretary now passes us the cabinet's papers.");
  assert.deepEqual(spy.assets.map((asset) => asset.who), ["a deputy secretary in the interior ministry"]);
  assert.equal(spy.mission, undefined);
});

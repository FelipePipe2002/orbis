/*! Open Historia — tests of a small model's agents' reports © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localAgentReports.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalAgentReportsRequest, readLocalAgentReports } from "./localAgentReports.js";
import { assignAgentReports } from "./foldedSkip.js";
import { validateGameplayPayload } from "./gameplaySchemas.js";

test("the reports are the ones a skip files itself, each to its agent", () => {
  const jobs = [{ key: "agent_1", name: "Peru" }, { key: "agent_2", name: "Bolivia" }];
  assert.deepEqual(buildLocalAgentReportsRequest(jobs, { brief: "[Agents' Reports]" }).tool.schema.required, ["agent_1", "agent_2"]);
  const said = { exchanges: [{ counterpart: "Brazil", date: "2016-11-20", subject: "Lithium", messages: [{ speaker: "Peru", text: "We will not sign." }, { speaker: "Brazil", text: "Then we wait." }] }], politicalAssessment: { summary: "Divided.", findings: [{ topic: "Cabinet", assessment: "Split." }] } };
  const assigned = assignAgentReports(jobs, readLocalAgentReports({ agent_1: said, agent_2: { exchanges: [] } }, jobs));
  assert.deepEqual(assigned.map(({ job }) => job.name), ["Peru"]);
  assert.equal(validateGameplayPayload("spyIntercept", assigned[0].report).valid, true);
});

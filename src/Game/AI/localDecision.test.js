/*! Open Historia — tests of the decision a small model puts © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localDecision.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalDecisionRequest, decisionEvents, readLocalDecision } from "./localDecision.js";
import { chooseOption } from "../../runtime/decisions.js";

const sheet = { stability: 60, economy: { inflation: 28, budgetBalance: -3 } };
const events = [{ title: "Wage Freeze Begins", description: "It began." }];
const option = (label, improves, worsens, extra) => ({ label, what: "It is done by decree on Monday.", improves, worsens, size: "small", abroad: "no country", abroad_feels: "pleased", ...extra });

test("only what the country's sheet has can be a price", () => {
  const { tool, userMessage } = buildLocalDecisionRequest(events, { player: "Argentina", sheet, governed: true, countries: ["Chile"] });
  assert.deepEqual(tool.schema.properties.option1.properties.improves.enum, ["inflation", "budget balance", "stability", "support for the government"]);
  assert.deepEqual(tool.schema.properties.option3.properties.abroad.enum, ["no country", "Chile"]);
  assert.match(userMessage, /Wage Freeze Begins/);
});

test("the answer is a decision that can be taken", () => {
  const answer = {
    event: 1, title: "Rail workers demand an end to the freeze", situation: "They threaten to stop the trains.",
    option1: option("Lift the freeze", "stability", "budget balance"), option2: option("Offer a bonus", "stability", "stability"), option3: option("Refuse", "inflation", "support for the government", { size: "large", abroad: "Chile", abroad_feels: "offended" }),
  };
  const { decision, eventTitle } = readLocalDecision(answer, events, { player: "Argentina", sheet, governed: true, round: 10, date: "2016-12-16" });
  assert.equal(eventTitle, "Wage Freeze Begins");
  assert.deepEqual(decision.options.map((entry) => entry.label), ["Lift the freeze", "Refuse"]);
  assert.deepEqual(decision.options[1].abroad, { country: "Chile", better: false });
  assert.equal(chooseOption({ decision, countryStats: { Argentina: sheet } }, "option-1", { country: "Argentina" }).world.countryStats.Argentina.economy.budgetBalance, -3.3);
  assert.equal(readLocalDecision({ ...answer, event: 4 }, events, { sheet }), null);
  assert.equal(readLocalDecision(null, events, { sheet }), null);
});

test("it comes from what happened in the player's country", () => {
  assert.deepEqual(decisionEvents([{ title: "A", playerRelated: true }, { title: "B" }, { title: "Ours" }], (event) => event.title === "Ours").map((event) => event.title), ["A", "Ours"]);
});

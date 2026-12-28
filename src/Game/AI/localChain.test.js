/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildChainRequest, chainOf, readChain } from "./localChain.js";

const event = (title, more = {}) => ({ title, description: `${title} was settled after a long night by the cabinet, for 300 million and with one vote to spare.`, playerRelated: true, ...more });
const page = "The finance minister signs it on the bonnet of a car, because the ministry has no power since noon, and hands the pen to the driver to keep. “Three hundred,” she says, “and not one more.” The driver puts the pen behind his ear and leaves it there for the rest of the week.";

test("only the player's own are told once more, and one alone is no story", () => {
  assert.deepEqual(chainOf([event("The port loan"), event("A coup abroad", { playerRelated: false })]), []);
  assert.deepEqual(chainOf([event("The port loan"), event("A coup abroad", { playerRelated: false }), event("The strike")]).map((one) => one.title), ["The port loan", "The strike"]);
  const many = Array.from({ length: 12 }, (_, index) => event(`Law ${index}`, index === 11 ? { importance: "major" } : {}));
  assert.equal(chainOf(many).length, 9);
  assert.equal(chainOf(many).at(-1).title, "Law 11");
});

test("the request has the facts, what was told of the period and what was before it", () => {
  const { systemPrompt, userMessage } = buildChainRequest([event("The strike")], { at: 3, told: [event("The port loan")], before: [event("The budget")], player: "Uruguay", leader: "Ana Paz", language: "Spanish" });
  assert.match(systemPrompt, /governs Uruguay/);
  assert.match(systemPrompt, /Write in Spanish/);
  assert.match(userMessage, /4\. The strike\n {3}- The strike was settled/);
  assert.match(userMessage, /- The budget:/);
  assert.match(userMessage, /ended so: … .*to spare\./);
});

test("the words are new, the headline and all that was recorded stay", () => {
  const events = [event("The port loan", { impacts: { actionIds: ["a"] } }), event("The strike")];
  const told = readChain(`# 1. The loan\n${page}\n\n# 2\nToo short.`, events);
  assert.equal(told[0].description, page);
  assert.equal(told[0].title, "The port loan");
  assert.deepEqual(told[0].impacts, { actionIds: ["a"] });
  assert.equal(told[1], events[1]);
});

test("a figure nobody gave it leaves the event as it was", () => {
  const events = [event("The port loan")];
  assert.equal(readChain(`# 1\n${page} It costs 450 million.`, events)[0], events[0]);
  assert.match(readChain(`# 1\n${page} It costs 450 million.`, events, { known: ["450 million were asked for"] })[0].description, /450/);
  assert.equal(readChain("", events)[0], events[0]);
});

test("the facts given back in another tense are no story", () => {
  const events = [event("The port loan", { description: "The cabinet approved the port loan after a long debate and signed the contracts with local builders, who welcomed the decision and promised quick work." })];
  assert.equal(readChain("# 1\nThe cabinet approves the port loan after a long debate and signs the contracts with local builders, who welcome the decision and promise quick work. The builders are welcome.", events)[0], events[0]);
});

test("retelling events never draws on a private briefing or the confidential part of a public one", () => {
  const privateReport = event("Sealed report", { audience: ["Bland"] });
  const mixed = event("The new rescue station", { description: "The station opens with 96 berths. Confidential audit code: Silverbird." });
  const order = event("The road budget");
  assert.deepEqual(chainOf([order, privateReport, mixed]), [order, mixed]);
  const { userMessage } = buildChainRequest([order], { before: [mixed, privateReport], told: [mixed, privateReport] });
  assert.match(userMessage, /96 berths/);
  assert.doesNotMatch(userMessage, /Sealed report|Silverbird/);
  assert.equal(readChain("# 1\n" + page + " Internal only: Silverbird.", [order])[0], order);
});

test("an order's result cannot borrow a single digit or a clock reading from another story", () => {
  const balance = event("Cabinet budget", { impacts: { actionIds: ["loan"] }, description: "The cabinet settles the final amount of the annual finance bill at 8 million." });
  const hours = event("The depot", { impacts: { actionIds: ["depot"] }, description: "The doors open at 07:15 and the last passengers can board at 19:45." });
  const other = event("By the river");
  assert.deepEqual(chainOf([balance, hours, other]), []);
  assert.deepEqual(chainOf([balance, hours], { history: true }), [balance, hours]);
  for (const [entry, changes] of [[balance, "It costs 7 million."], [hours, "The doors open at 07:45."]]) {
    assert.equal(readChain("# 1\n" + page + " " + changes, [entry], { known: [changes] })[0], entry);
  }
});

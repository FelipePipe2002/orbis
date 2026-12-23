/*! Open Historia — tests of what the player's orders brought © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localPlayerEvents.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalPlayerEventsRequest, homeEventsWanted, homeSources, ordersUnanswered, readLocalPlayerEvents, tellsOfOrder, withoutFalseAnswers } from "./localPlayerEvents.js";
import { JUMP_FORWARD_TOOL } from "./gameplaySchemas.js";

// A player's own two orders, and what a skip answered them with (2026-12-23).
const accounts = { id: "a", title: "Sanitize public accounts", text: "Sanitize public accounts of the goverments, to reduce budget defficits and purge the goverment of unnecesary costs, reduce obstacles for export and import on sectors where we do not have companies and factories in, to reduce costs for companies that needs them, change regulations speed up transactions" };
const inflation = { id: "b", title: "Adress the Ministry of Economy to create a plan to sabilize the inflation and reduce it", text: "Adress the Ministry of Economy to create a plan to sabilize the inflation and reduce it" };
const ratified = { title: "Paraguayan Congress Ratifies Austral Pact Amid Opposition Criticism", description: "The Paraguayan Congress voted to ratify the Austral Pact charter. The vote was narrow, with the opposition securing concessions on the drafting commission's composition and guarantees for the sovereignty of the Paraná and Paraguay rivers. President Horacio Cartes welcomed the decision.", impacts: { actionIds: ["a", "elsewhere"] } };
const cuts = { title: "Argentina Cuts Ministries to Reduce the Budget Deficit", description: "The government merged five ministries and froze hiring to cut the public deficit, and halved the costs of customs clearance for export.", impacts: { actionIds: ["a"] } };

test("an order is answered by an event that tells of it, not by one that names it", () => {
  assert.equal(tellsOfOrder(ratified, accounts), false);
  assert.equal(tellsOfOrder(cuts, accounts), true);
  assert.equal(tellsOfOrder(ratified, inflation), false);
  assert.equal(tellsOfOrder({ title: "Economy Ministry Adopts Plan Against Inflation", description: "Prices are to rise by less than two in a hundred a month." }, inflation), true);
  const { events, taken } = withoutFalseAnswers([ratified, cuts], [accounts, inflation]);
  assert.deepEqual(events.map((event) => event.impacts.actionIds), [["elsewhere"], ["a"]]);
  assert.equal(taken.length, 1);
  assert.deepEqual(ordersUnanswered(events, [accounts, inflation]).map((order) => order.id), ["b"]);
  assert.deepEqual(ordersUnanswered([withoutFalseAnswers([ratified], [accounts]).events[0]], [accounts]).map((order) => order.id), ["a"]);
});

test("a name every event has does not answer an order", () => {
  const order = { id: "c", title: "Advance the consolidation of the Austral Pact with common customs posts" };
  const event = { title: "Austral Pact Welcomes a Visitor", description: "The Austral Pact opened its doors." };
  assert.equal(tellsOfOrder(event, order, { leaveOut: ["Austral Pact"] }), false);
  assert.equal(tellsOfOrder({ title: "Customs posts opened", description: "The common customs posts were consolidated." }, order, { leaveOut: ["Austral Pact"] }), true);
});

test("the country has its share, and no more than four are asked for beside the orders", () => {
  assert.equal(homeEventsWanted({ total: 10, share: 40, have: 1 }), 3);
  assert.equal(homeEventsWanted({ total: 10, share: 40, have: 6 }), 0);
  assert.equal(homeEventsWanted({ total: 16, share: 75, have: 0 }), 4);
  assert.equal(homeEventsWanted({ total: 10, share: 0, have: 0 }), 0);
});

test("events at home follow from the orders of the last turns, the newest first", () => {
  const action = (title, resolvedRound, extra) => ({ title, resolvedRound, status: "resolved", kind: "action", ...extra });
  assert.deepEqual(homeSources({
    actions: [action("Old", 2), action("Roads", 7), action("Schools", 8), action("Schools", 8), action("A talk", 8, { kind: "chat" }), { title: "Queued", status: "planned" }],
    projects: ["Frigates"], institutions: ["Austral Pact"], round: 9,
  }), ["Schools", "Roads", "Frigates", "Austral Pact"]);
});

test("every order has a record of its own that cannot be left out", () => {
  const { tool, systemPrompt, userMessage } = buildLocalPlayerEventsRequest({ orders: [accounts, inflation], home: 2, sources: ["Roads"], player: "Argentina", state: "inflation 28", days: 30, from: "2016-10-17", to: "2016-11-16", language: "Spanish" });
  assert.deepEqual(tool.schema.required, ["order1", "order2", "home1", "home2"]);
  assert.deepEqual(tool.schema.properties.home1.properties.follows.enum, ["Roads"]);
  assert.match(systemPrompt, /inflation 28[\s\S]*Write in Spanish/);
  assert.match(userMessage, /order2\. Adress the Ministry/);
  assert.deepEqual(buildLocalPlayerEventsRequest({ orders: [inflation], home: 3 }).tool.schema.required, ["order1"], "with nothing to follow from, nothing at home is asked");
});

test("the answer is events of the skip, each order's with its id", () => {
  const entry = (title, extra) => ({ day: 3, title, description: "It was done.", ...extra });
  const home = (title, extra) => entry(title, { follows: "Roads", side: "another country reacts", ...extra });
  const events = readLocalPlayerEvents({ order1: entry("Ministries merged", { description: "On day 12, a decree was signed on day 14 of the period by all." }), order2: entry("Prices frozen", { outcome: "carried out" }), home1: home("Chile complains of the roads"), home2: home("Chile complains again"), home3: home("Told before", { side: "a company invests or closes" }) },
    { orders: [accounts, inflation], player: "Argentina", dateOf: (day) => `2016-10-0${day}`, toldBefore: (title) => title === "Told before" });
  assert.deepEqual(events.map((event) => [event.title, event.impacts.actionIds ?? []]), [["Ministries merged", ["a"]], ["Prices frozen", ["b"]], ["Chile complains of the roads", []]]);
  assert.equal(events[0].description, "A decree was signed by all.");
  const fields = Object.keys(JUMP_FORWARD_TOOL.schema.properties.events.items.properties);
  assert.deepEqual(events.flatMap((event) => Object.keys(event)).filter((key) => !fields.includes(key)), []);
  assert.deepEqual(readLocalPlayerEvents(null, { orders: [accounts], dateOf: () => "" }), []);
});

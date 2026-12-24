/*! Open Historia — tests of what the player's orders brought © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localPlayerEvents.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalPlayerEventsRequest, outcomesOf, headlinesOrder, homeEventsWanted, homeSources, ordersUnanswered, readLocalPlayerEvents, tellsOfOrder, withoutFalseAnswers } from "./localPlayerEvents.js";
import { JUMP_FORWARD_TOOL, validateGameplayPayload } from "./gameplaySchemas.js";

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

test("a headline that is an order's own story is known by its words", () => {
  const base = { title: "Build a new naval base in Ushuaia", text: "" };
  assert.equal(headlinesOrder({ title: "Naval Base Construction Began in Ushuaia" }, base), true);
  assert.equal(headlinesOrder({ title: "Chilean Senate Debates Mining Protections" }, { title: "Negotiate and sign a trade agreement with Chile" }), false);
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

test("an order about a formation or an agent says what it does on the map", () => {
  const move = { id: "m", title: "Move the 5th Brigade to Bahia Blanca", text: "" };
  const spy = { id: "s", title: "Plant a spy in Peru", text: "" };
  const { properties } = buildLocalPlayerEventsRequest({ orders: [move, spy, inflation], units: ["5th Brigade"] }).tool.schema;
  assert.deepEqual([1, 2, 3].map((number) => ["forces", "agent"].filter((key) => key in properties[`order${number}`].properties)), [["forces"], ["agent"], []]);
  const entry = (title, extra) => ({ day: 1, title, description: "It was done.", ...extra });
  const events = readLocalPlayerEvents({ order1: entry("Moved", { forces: { does: "moves", unit: "5th Brigade", name: "", kind: "infantry", city: "Bahia Blanca" } }), order2: entry("Sent", { agent: { does: "goes there", country: "Peru" } }), order3: entry("Raised", { forces: { does: "raised", unit: "a new one", name: "9th Regiment", kind: "infantry", city: "Salta" } }) },
    { orders: [move, spy, { id: "r", title: "Raise a regiment" }], player: "Argentina", units: ["5th Brigade"], dateOf: () => "2016-10-01" });
  assert.deepEqual(events[0].impacts.unitOps, [{ op: "move", unitId: "5th Brigade", at: "city: Bahia Blanca" }]);
  assert.deepEqual(events[1].impacts.spyOps, [{ op: "deploy", target: "Peru" }]);
  assert.equal(events[2].impacts.unitOps[0].unit.name, "9th Regiment");
  assert.equal(validateGameplayPayload("jumpForward", { events: events.map((event) => ({ ...event, importance: "minor" })), stopDate: "2016-10-30", summary: "A month." }).error ?? "", "");
});

test("the answer is events of the skip, each order's with its id", () => {
  const entry = (title, extra) => ({ day: 3, title, description: "It was done.", ...extra });
  const home = (title, extra) => entry(title, { follows: "Roads", side: "another country reacts", ...extra });
  const events = readLocalPlayerEvents({ order1: entry("Ministries merged", { description: "By day 12, Argentine officials signed on day 14 of the period." }), order2: entry("Prices frozen", { outcome: "carried out" }), home1: home("Chile complains of the roads"), home2: home("Chile complains again"), home3: home("Told before", { side: "a company invests or closes" }) },
    { orders: [accounts, inflation], player: "Argentina", dateOf: (day) => `2016-10-0${day}`, toldBefore: (title) => title === "Told before" });
  assert.deepEqual(events.map((event) => [event.title, event.impacts.actionIds ?? []]), [["Ministries merged", ["a"]], ["Prices frozen", ["b"]], ["Chile complains of the roads", []]]);
  assert.equal(events[0].description, "Argentine officials signed.");
  const fields = Object.keys(JUMP_FORWARD_TOOL.schema.properties.events.items.properties);
  assert.deepEqual(events.flatMap((event) => Object.keys(event)).filter((key) => !fields.includes(key)), []);
  assert.deepEqual(readLocalPlayerEvents(null, { orders: [accounts], dateOf: () => "" }), []);
});

test("what by the model's own word takes longer than the period is begun, not done", () => {
  const orders = [{ id: "road", text: "Build a highway from Rosario to Cordoba" }, { id: "tax", text: "Lower export taxes on wheat" }];
  const { order1 } = buildLocalPlayerEventsRequest({ orders, player: "Argentina", days: 30 }).tool.schema.properties;
  assert.ok(Object.keys(order1.properties).indexOf("takes") < Object.keys(order1.properties).indexOf("outcome"), "asked before how it went");
  const done = order1.properties.outcome.enum[0];
  const said = { order1: { outcome: done, takes: "several months" }, order2: { outcome: done, takes: "done as soon as it is ordered" } };
  assert.deepEqual(outcomesOf(said, orders, { days: 30 }), { road: "begun", tax: "done" });
  assert.deepEqual(outcomesOf(said, orders, { days: 200 }), { road: "done", tax: "done" });
});

test("an order is told with what it goes back to, and that this is over", () => {
  const orders = [{ id: "a", text: "Publish the evidence of the hidden tariff" }, { id: "b", text: "Build a zoo" }];
  const { userMessage } = buildLocalPlayerEventsRequest({ orders, player: "Argentina", pastOf: (order) => (order.id === "a" ? ["2027-01-24, Hidden tariff on nuclear fuel. Twelve percent since March."] : []) });
  assert.match(userMessage, /order1\. Publish[^\n]*\n {3}Before it, and known: 2027-01-24, Hidden tariff on nuclear fuel\. Twelve percent/);
  assert.match(userMessage, /order2\. Build a zoo\n/);
  assert.match(userMessage, /is over and is not told again/);
  assert.doesNotMatch(buildLocalPlayerEventsRequest({ orders, player: "Argentina" }).userMessage, /Before it|is over/);
});

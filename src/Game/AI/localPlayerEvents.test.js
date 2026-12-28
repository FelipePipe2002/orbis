/*! Open Historia — tests of what the player's orders brought © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localPlayerEvents.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeActions, normalizeEvents } from "../../runtime/gameState.js";
import { withOrderResults } from "../../runtime/orderResults.js";
import { settleOrders } from "./playerFocus.js";
import { chainOf, readChain } from "./localChain.js";
import { buildEventHistoryText } from "./promptContext.js";
import { buildLocalPlayerEventsRequest, pastForOrder, reconcilePlayerEvents, playerEventBatches, outcomesOf, headlinesOrder, homeEventsWanted, homeSources, ordersUnanswered, readLocalPlayerEvents, tellsOfOrder, withoutFalseAnswers } from "./localPlayerEvents.js";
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

test("a public order quotes the public capacity and a released name, never the ledger", () => {
  const orders = [{ id: "station", text: "Open the rescue station and announce its capacity." }];
  const record = "The station has 96 berths. Private ledger only: donor Darby, file Thistle. Not for publication: Ember. Public: Darby has agreed to be named.";
  const pastOf = () => [record, "The ward has 13 beds. Confidential audit code: Northgate."];
  const request = buildLocalPlayerEventsRequest({
    orders, pastOf, told: [record], noteOf: () => "A private firm built it. [Internal] Beacon",
    home: 1, sources: ["Railway", "Private: Rowan"],
  });
  assert.doesNotMatch(JSON.stringify(request), /thistle|northgate|beacon|rowan|ember/i);
  assert.match(request.userMessage, /96 berths.*Darby has agreed/);
  assert.match(request.userMessage, /private firm/);
  assert.match(request.userMessage, /13 beds/);
  assert.deepEqual(request.tool.schema.properties.home1.properties.follows.enum, ["Railway"]);
  const story = { title: "Rescue station opens", description: "Darby funded the station with 96 berths." };
  const read = change => readLocalPlayerEvents({ order1: { ...story, ...change } }, { orders, pastOf, dateOf: () => "2015-05-01" });
  assert.equal(read({}).at(0).description, story.description);
  assert.equal(read({ description: story.description + " Internal: file Thistle." })[0].description, story.description);
  for (const leak of [{ title: "THISTLE opens" }, { in_force: "File Northgate" }, { description: "Refusing to identify Thistle." }]) {
    const rejected = read(leak);
    assert.deepEqual(rejected, []);
    assert.deepEqual(ordersUnanswered(rejected, orders), orders);
    assert.deepEqual(outcomesOf({ order1: { outcome: "carried out" } }, orders, { events: rejected }), {});
  }
});

test("a covert order keeps its operational result and its own audience, away from home stories", () => {
  const spy = { id: "s", title: "Send a spy to Peru" };
  const roads = { id: "r", title: "Widen the road to the docks" };
  assert.deepEqual(playerEventBatches([roads, spy], 1), [[spy], [roads]]);
  assert.doesNotMatch(buildLocalPlayerEventsRequest({ orders: [roads, spy], noteOf: order => order === spy ? "Crane" : "" }).userMessage, /Peru|Crane/);
  assert.deepEqual(playerEventBatches([spy], 1), [[spy], []]);
  assert.deepEqual(playerEventBatches([spy]), [[spy]]);
  const sources = homeSources({ actions: [spy, roads, { title: "Under seal", audience: ["Aland"] }].map(action => ({ ...action, status: "resolved", resolvedRound: 1 })) });
  assert.deepEqual(sources, [roads.title]);
  const request = buildLocalPlayerEventsRequest({ orders: [spy], home: 1, sources, noteOf: () => "Classified: ref Tern." });
  assert.deepEqual(request.tool.schema.required, ["order1"]);
  assert.match(request.userMessage, /Classified: ref Tern/);
  const [sent] = readLocalPlayerEvents({ order1: { title: "Service report", description: "Classified: ref Tern.", agent: { does: "goes there", country: "Peru" } } },
    { orders: [spy], player: "Aland", dateOf: () => "2015-05-01" });
  assert.deepEqual(sent.audience, ["Aland"]);
  assert.deepEqual(sent.impacts.spyOps, [{ op: "deploy", target: "Peru" }]);
  assert.equal(sent.description, "Classified: ref Tern.");
});

const order = { id: "supply", text: "Withdraw 4 generators from the coastal reserve and publish the corrected total." };
const account = (entry, action = order) => readLocalPlayerEvents({ order1: { day: 2, outcome: "carried out",
  title: "Coastal reserve inventory corrected", description: "An official posted the new inventory at the gate.", ...entry } },
{ orders: [action], player: "Aland", dateOf: () => "2026-02-02" });
const draft = { title: "Coastal reserve inventory corrected", description: "Of the 31 generators, 4 were withdrawn. The coastal reserve now has 27 generators.", impacts: { actionIds: [order.id] } };
const reports = account({ in_force: "The reserve has 26 generators.", description: "There are now 26 generators in the coastal reserve." });
const options = { orders: [order], outcomes: { supply: "done" } };

test("the general draft, separate ruling, published account and next turn keep the same corrected balance", () => {
  const [submitted] = normalizeActions([order]);
  const { others, beside } = reconcilePlayerEvents([draft], reports, options);
  assert.deepEqual(others, []);
  const [published] = beside;
  assert.equal(published.description, draft.description);
  assert.equal(published.digest, draft.description);
  assert.equal(published.date, reports[0].date);
  assert.deepEqual(published.impacts.actionIds, [order.id]);
  assert.equal(reports[0].digest, "The reserve has 26 generators.", "no mutation of competing draft");
  const unrelated = { playerRelated: true, title: "School opens", description: "The district school opened in a converted warehouse today, with 26 pupils in the first class." };
  assert.ok(!chainOf([unrelated, published, { ...unrelated, title: "New class" }]).includes(published));
  const rewrite = "# 1\nThe reserve lists 26 generators on the books. An inspector comes to collect the list at the gate and takes the sheet of paper to the manager who signs it without looking.";
  assert.equal(readChain(rewrite, [published], { known: [unrelated.description] })[0], published);
  const saved = normalizeEvents(JSON.parse(JSON.stringify([{ ...published, id: "balance" }, { ...unrelated, id: "other" }])));
  const resolved = settleOrders([submitted], saved, { round: 3 });
  const actions = normalizeActions(JSON.parse(JSON.stringify(withOrderResults(resolved, saved, { ...options, round: 3 }))));
  assert.equal(actions[0].result.eventId, "balance");
  const history = buildEventHistoryText(saved.slice(0, 1), { world: { simulationHistory: [{ date: "2026-02-08", eventIds: ["other"] }] }, digests: true });
  assert.match(history, /27 generators/);
  const follow = { id: "read", text: "Check the coastal reserve generator total again." };
  const pastOf = next => pastForOrder(next, [], { actions, events: saved, player: "Aland" });
  const request = buildLocalPlayerEventsRequest({ orders: [follow], pastOf });
  assert.match(request.userMessage, /27 generators/);
  assert.doesNotMatch(request.userMessage, /26 (generators|pupils)/);
  assert.deepEqual(pastForOrder(follow, [], { actions, events: saved.map(event => ({ ...event, audience: ["Aland"] })) }), []);
  assert.deepEqual(pastForOrder(follow, [], { actions: actions.map(action => ({ ...action, ownerCode: "Bland" })), events: saved, player: "Aland" }), []);
});

test("the agreed result beats conflicting prose, including single digits and a wrong headline", () => {
  const [event] = account({ in_force: "The reserve now has 7 generators.", title: "The reserve keeps 8 generators",
    description: "The reserve keeps 8 generators. The dispatcher hands the receipt to the operator." });
  assert.match(event.description, /7 generators.*dispatcher/);
  assert.match(event.digest, /7 generators/);
  assert.doesNotMatch(JSON.stringify(event), /8 generators/);
  const [correct] = account({ in_force: "13.5 percent is due.", description: "The new rate is 13.5 percent. The minister signs the notice." });
  assert.match(correct.description, /^The new rate is 13\.5/);
});

test("a public draft cannot override an explicit figure with a stale count, expose secrets or cross order boundaries", () => {
  const other = { title: "Market report", description: "The stallholders kept 88 supplies on hand." };
  const conflicting = { ...draft, description: "The coastal reserve keeps 20 generators. File Sequoia." };
  const choose = (event, changes = {}) => reconcilePlayerEvents([event], reports, { ...options, ...changes }).beside[0];
  for (const event of [{ ...draft, audience: ["Aland"] }, { ...draft, impacts: { actionIds: ["other"] } }, other]) assert.equal(choose(event), reports[0]);
  assert.equal(choose(conflicting, { pastOf: () => ["The reserve opened. Private: Sequoia."] }), reports[0]);
  assert.equal(choose({ ...draft, description: "The coastal reserve assigned 19 inspectors to the inventory." }), reports[0]);
  assert.equal(choose(draft, { outcomes: { supply: "refused" } }), reports[0]);
  assert.equal(choose(draft, { orders: [{ ...order, text: "Correct the coastal reserve inventory to 26 generators." }] }), reports[0]);
  assert.equal(reconcilePlayerEvents([draft, conflicting], reports, options).beside[0], reports[0], "ambiguous drafts");
  assert.equal(reconcilePlayerEvents([draft], [{ ...reports[0], audience: ["Aland"] }], options).beside[0].description, reports[0].description);
  const [released] = account({ in_force: "7 generators available. Private: Slate.", description: "The public list is ready." });
  assert.doesNotMatch(JSON.stringify(released), /Slate/);
});

test("a successful timetable names actual hours and keeps each service's time through retelling", () => {
  const schedule = { id: "times", text: "Post the public shuttle timetable with departures at 07:15 and 16:45." };
  const supplied = { title: "Shuttle timetable posted", in_force: "Eastbound at 07:15 and westbound at 16:45.",
    description: "The shuttle leaves at 07:45 and 16:15. New signs go up by the ticket office." };
  const [event] = account(supplied, schedule);
  assert.match(event.description, /07:15.*16:45/);
  assert.doesNotMatch(event.description, /07:45|16:15/);
  assert.equal(event.digest, supplied.in_force);
  const bad = { ...event, description: "The new shuttle timetable has departures at 07:45 and 16:15." };
  assert.equal(reconcilePlayerEvents([bad], [event], { orders: [schedule] }).beside[0], event);
  assert.equal(readChain("# 1\n" + bad.description.repeat(4), [event], { known: [bad.description] })[0], event);
  const generic = { ...schedule, text: "Publish the public shuttle timetable." };
  const noHours = { title: "New shuttle timetable", in_force: "New timetable posted.", description: "There will be 3 departures each morning." };
  assert.match(buildLocalPlayerEventsRequest({ orders: [generic] }).systemPrompt, /actual clock times/);
  for (const badEntry of [noHours, { ...noHours, description: "Departures from 25:00 to 29:09." }]) {
    const rejected = account(badEntry, generic);
    assert.deepEqual(rejected, []);
    assert.deepEqual(ordersUnanswered(rejected, [generic]), [generic]);
  }
  assert.equal(account({ ...noHours, description: "The shuttle runs at 7 am and 4:45 pm." }, generic).length, 1);
  assert.equal(account({ ...noHours, description: "Only 07:15 is listed." }, schedule).length, 0);
  assert.equal(account({ ...noHours, description: "Departures at 7:15 a.m. and 4:45 PM." }, schedule).length, 1);
  assert.equal(account({ ...noHours, description: "Departures at 7:15 p.m. and 4:45 PM." }, schedule).length, 0);
  assert.equal(account({ ...noHours, description: "Departs at 15:20 p.m." }, generic).length, 0);
  assert.equal(account({ ...noHours, outcome: "blocked or refused" }, generic).length, 1);
  const [morning] = account({ ...noHours, in_force: "Departure at 7 am.", title: "Departure at 7 pm" }, generic);
  assert.equal(morning.title, "Departure at 7 am.");
});

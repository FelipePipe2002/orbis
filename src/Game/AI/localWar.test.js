/*! Open Historia — tests of a small model's wars © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localWar.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalTroopsRequest, buildLocalWarRequest, enemiesOf, isWarOrder, peaceNoteOf, placesOrdered, readLocalTroops, readLocalWar, warToAskOf } from "./localWar.js";
import { buildLocalPlayerEventsRequest } from "./localPlayerEvents.js";
import { decodeFrontOrders } from "./nativeFrontLedger.js";
import { decodeWarUpdates } from "./nativeWarLedger.js";
import { readGivenOrders } from "./frontOrderFunction.js";
import { readTreatyLines } from "../../runtime/peaceTerms.js";

const events = [
  { date: "2016-11-17", title: "Argentina Calls Up Reservists", description: "Twelve thousand men.", impacts: { actionIds: ["call"] } },
  { date: "2016-11-18", title: "Argentina Invades Paraguay", description: "Troops crossed from Formosa.", impacts: { actionIds: ["invade"] } },
  { date: "2016-11-20", title: "Shelling Near Pilar", description: "Paraguayan guns answered." },
  { date: "2016-11-25", title: "Strike in Lima", description: "Teachers stopped work." },
];
const orders = [{ id: "invade", title: "Invade Paraguay and take Asuncion" }, { id: "call", title: "Call up reservists" }];
const fought = (war, one, other) => ({ war, one_side: one, other_side: other });
const command = (value, extra) => ({ command: value, against: "Paraguay", stretch: "all", place: "", formations: 0, ...extra });
const answer = {
  event1: { war: "no war in it" }, event2: fought("a war begins", ["Argentina"], ["Paraguay"]), event3: fought("fighting in a war", ["Paraguay"], ["Argentina"]), event4: { war: "no war in it" },
  order1: [command("storm a place", { place: "Asuncion" })], order2: [command("bring more troops, call up reservists", { formations: 10 })],
};
const war = { id: "war-1", title: "The War", status: "active", sideA: ["Argentina"], sideB: ["Paraguay"] };

test("a declared war is entered once, and its fighting belongs to it", () => {
  const read = readLocalWar(answer, events, { player: "Argentina", orders });
  const [start, ...more] = decodeWarUpdates(read.warUpdates);
  assert.deepEqual([start.id, start.op, start.actors, start.opponents, start.eventIndexes, more.length], ["war-argentina-paraguay-2016", "start", ["Argentina"], ["Paraguay"], [1], 0]);
  assert.deepEqual(read.marks.map((mark) => [mark.index, mark.warId]), [[1, start.id], [2, start.id]]);
});

test("the player's orders reach the troops, each resting on the event that carries it out", () => {
  const [storm, draft] = decodeFrontOrders(readLocalWar(answer, events, { player: "Argentina", orders }).frontOrders);
  assert.deepEqual([storm.battlefield, storm.side, storm.order, storm.objective, storm.eventIndexes, storm.effort, storm.problem], ["Argentina-Paraguay Front", "Argentina", "assault", "city: Asuncion", [1], "major", undefined]);
  assert.deepEqual([draft.battlefield, draft.order, draft.count, draft.eventIndexes], [storm.battlefield, "reinforce", 10, [1]]);
  // On a battlefield that is open it keeps its name; in peace an attack crosses the border, and a call-up is made at home.
  const open = readLocalWar(answer, events, { player: "Argentina", orders, wars: [war], battlefields: [{ name: "Chaco Front", sides: [["Paraguay"], ["Argentina"]] }] });
  assert.equal(decodeFrontOrders(open.frontOrders)[0].battlefield, "Chaco Front");
  const calm = readLocalWar({ ...answer, event2: { war: "no war in it" }, event3: { war: "no war in it" } }, events, { player: "Argentina", orders });
  assert.deepEqual(decodeFrontOrders(calm.frontOrders).map((order) => order.battlefield), ["border: Argentina / Paraguay", "home: Argentina"]);
});

test("news of a war this game never opened opens none", () => {
  assert.equal(readLocalWar({ event4: fought("fighting in a war", ["Syria"], ["Turkey"]) }, events, { player: "Argentina" }).warUpdates, "");
  assert.equal(readLocalWar({ event4: fought("a war begins", ["Peru"], ["Peru"]) }, events, { player: "Argentina" }).warUpdates, "", "nobody fights themselves");
});

test("a country that joins stands beside whom it joins", () => {
  const read = readLocalWar({ event3: fought("a country joins a war", ["Bolivia", "Paraguay"], ["Argentina"]) }, events.with(2, { ...events[2], title: "Bolivian Troops Enter the Chaco" }), { player: "Argentina", wars: [war] });
  assert.deepEqual(decodeWarUpdates(read.warUpdates).map((line) => [line.op, line.actors]), [["join-b", ["Bolivia"]]]);
});

test("peace is the player's to make, and an enemy may ask for it or take it", () => {
  const enemy = (peace, extra) => ({ enemy1: { peace, land: "each keeps what it holds", pays: "Paraguay pays", letter: "We ask for an end to the bloodshed.", ...extra } });
  const asked = readLocalWar(enemy("asks for peace"), events, { player: "Argentina", wars: [war], enemies: [{ name: "Paraguay" }] });
  assert.deepEqual([asked.outreach[0].speaker, asked.outreach[0].peaceOffer.reparationsPayer, asked.warUpdates], ["Paraguay", "Paraguay", ""]);
  assert.equal(readLocalWar(enemy("fights on"), events, { player: "Argentina", enemies: [{ name: "Paraguay" }] }).outreach.length, 0);
  const taken = readLocalWar(enemy("accepts the peace it was offered"), events, { player: "Argentina", wars: [war], enemies: [{ name: "Paraguay", offered: "as held" }] });
  assert.deepEqual(readTreatyLines(taken.peaceTreaties).map((line) => [line.from, line.to, line.terms.territory]), [["Argentina", "Paraguay", "as held"]]);
  const refused = readLocalWar(enemy("refuses the peace it was offered"), events, { player: "Argentina", wars: [war], enemies: [{ name: "Paraguay", offered: "as held" }] });
  assert.deepEqual([refused.declines, refused.peaceTreaties, refused.outreach[0].peaceOffer], [["Paraguay"], "", undefined]);
  // No event ends the player's war: the order offers the enemy peace, or takes the enemy's.
  const offers = readLocalWar({ event2: fought("peace is made or offered", ["Argentina"], ["Paraguay"]), event3: fought("a ceasefire", ["Argentina"], ["Paraguay"]) }, events, { player: "Argentina", wars: [war] });
  assert.equal(offers.warUpdates, "");
  const says = (value) => readLocalWar({ order1: [command(value)] }, events, { player: "Argentina", wars: [war], orders });
  assert.deepEqual(says("offer the enemy peace, back to the old borders").proposals, [{ warId: "war-1", from: "Argentina", terms: { territory: "restored" } }]);
  const both = readLocalWar({ order1: [command("offer the enemy peace, each keeping what it holds")], ...enemy("asks for peace") }, events, { player: "Argentina", wars: [war], orders, enemies: [{ name: "Paraguay" }] });
  assert.deepEqual([both.proposals.length, both.peaceTreaties, both.outreach[0].peaceOffer], [1, "Argentina | Paraguay | as held; none", undefined]);
  assert.deepEqual(says("accept the peace the enemy offered").accepts, ["Paraguay"]);
});

test("the answer to an offer of peace is not told before it is given", () => {
  const about = (title, wars = [war]) => peaceNoteOf({ title, text: "" }, { wars, player: "Argentina" });
  assert.match(about("Offer Paraguay peace"), /NOT answered yet/);
  assert.match(about("Accept the peace Paraguay offers"), /is accepted/);
  assert.equal(about("Offer Paraguay peace", []) || about("Storm Asuncion"), "");
});

test("orders to troops who fight already are what the order function takes", () => {
  const { tool, systemPrompt } = buildLocalTroopsRequest(orders, { player: "Argentina", battlefields: [{ name: "Chaco Front", sides: [["Argentina"], ["Paraguay"]] }] });
  assert.deepEqual(tool.schema.properties.order1.items.properties.against.enum, ["Chaco Front"]);
  assert.match(systemPrompt, /Chaco Front: Argentina against Paraguay/);
  const { lines, ordered } = readLocalTroops({ order1: [command("surround a place", { against: "Chaco Front", stretch: "north", place: "Asuncion" })], order2: [command("nothing: it is no order to troops")] }, orders, { player: "Argentina" });
  const { given, refused } = readGivenOrders(lines, { players: ["Argentina"], fromDate: "2016-12-01", days: 14 });
  assert.deepEqual([given[0].order, given[0].sector, given[0].objective, refused, ordered], ["encircle", "north", "city: Asuncion", [], ["invade"]]);
});

test("a period with no word of war is not asked about", () => {
  assert.equal(warToAskOf({ events: [events[3]] }), false);
  assert.equal(warToAskOf({ events: [events[3]], wars: [war] }), true);
  assert.equal(warToAskOf({ events, language: "English" }), true);
  assert.equal(warToAskOf({ events: [events[3]], language: "Spanish" }), true);
  assert.deepEqual(enemiesOf([war], "Argentina"), ["Paraguay"]);
  const { tool } = buildLocalWarRequest(events, { player: "Argentina", orders, countries: ["Argentina", "Paraguay"], enemies: [{ name: "Paraguay", offered: "as held" }] });
  assert.deepEqual(tool.schema.properties.enemy1.properties.peace.enum, ["refuses the peace it was offered", "accepts the peace it was offered"]);
});

test("a war the player ordered is one the player began, and a call-up waits for its front", () => {
  const read = readLocalWar({ ...answer, event2: fought("a war begins", ["Paraguay"], ["Argentina"]), event3: { war: "no war in it" } }, events, { player: "Argentina", orders });
  assert.deepEqual(decodeWarUpdates(read.warUpdates)[0].actors, ["Argentina"]);
  assert.deepEqual(decodeFrontOrders(read.frontOrders)[1].eventIndexes, [1]);
  assert.deepEqual([isWarOrder(orders[0]), isWarOrder(orders[1]), isWarOrder({ title: "Build two frigates", text: "For the navy" })], [true, true, false]);
});

test("a place the troops have not taken is said to be the enemy's still", () => {
  const field = { sides: [["Paraguay"], ["Argentina"]], brief: { holds: [{ cities: [], regions: [] }, { cities: [{ name: "Pilar" }], regions: ["Itapúa"] }] } };
  const told = { order1: [command("surround a place", { place: "Asuncion" })], order2: [command("storm a place", { place: "Pilar" })] };
  const { said, untaken } = placesOrdered(told, orders, { player: "Argentina", battlefields: [field] });
  assert.match(said, /Asuncion IS NOT TAKEN[\s\S]*Pilar IS TAKEN/);
  assert.deepEqual(untaken, ["invade"]);
  const { tool } = buildLocalPlayerEventsRequest({ orders, player: "Argentina", unfinished: untaken, isOwnToGive: isWarOrder });
  assert.deepEqual(tool.schema.properties.order1.properties.outcome.enum, ["carried out in part", "begun: its first measures are in force"]);
});

test("nobody is put at war by an event that does not name them", () => {
  const raid = { date: "2026-09-21", title: "Gang Assault on Port-au-Prince Convoy", description: "Gangs attack a convoy. The Haitian police strike back." };
  const seizure = { date: "2026-08-28", title: "US Seizes Cuban Trawlers", description: "Cuba declares war." };
  const said = (one_side, other_side) => ({ event1: { war: "a war begins", one_side, other_side } });
  const starts = (answer, event, extra) => readLocalWar(answer, [event], { player: "Argentina", ...extra }).starts.map(({ sideA, sideB }) => [sideA, sideB]);
  assert.deepEqual(starts(said(["Cuba", "United States", "Israel"], ["Haiti"]), raid), []);
  assert.deepEqual(starts(said(["United States", "Israel"], ["Cuba"]), seizure), [[["United States"], ["Cuba"]]]);
  const spanish = { date: "2026-08-28", title: "Estados Unidos invade una isla", description: "Comienza la guerra." };
  assert.deepEqual(starts(said(["United States"], ["Haiti"]), spanish, { language: "Spanish" }), [[["United States"], ["Haiti"]]]);
  assert.deepEqual(starts(said(["United States"], ["Haiti"]), spanish), []);
});

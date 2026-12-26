/*! Open Historia — tests of the world's figures moved by its events © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/worldFigures.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildEffectsRequest, buildJudgingRequest, readEffects, readJudging } from "../Game/AI/worldFiguresRequest.js";
import { normalizeWorldState } from "./gameState.js";
import { countriesMeant, developmentsSince, figuresRoster, needsFigureJudgement, normalizeWorldFigures, reviewDue, withReview } from "./worldFigures.js";

const START = "2026-07-15";
const line = (extra = {}) => ({ population: 10e6, gdp: 100e9, growth: 2, inflation: 3, unemployment: 5, stability: 60, reputation: 50, continent: "Europe", date: START, ...extra });
const world = (extra = {}) => ({
  almanac: { Aland: line(), Bland: line({ continent: "Asia" }), Home: line(), Shed: line() },
  countryStats: { Home: { stability: 55, economy: { gdp: 1e9, gdpGrowth: 6, inflation: 9 }, indices: { internationalReputation: 40 } }, Shed: { stability: 50, economy: { gdp: 1e9, gdpGrowth: 6, inflation: 9 } } },
  institutions: { byId: { u: { name: "The Northern Union", shortName: "NU", members: [{ polity: "Aland" }, { polity: "Shed" }] } } }, ...extra,
});
const event = (id, date, extra = {}) => ({ id, date, title: `Event ${id}`, description: "It happened.", importance: "minor", ...extra });

test("a review is due twice a year, and when a war or something great comes, unless it is off", () => {
  const due = (date, events = [], extra = {}) => reviewDue(events, world(extra), { date, startDate: START });
  assert.deepEqual([due("2026-08-01", [event("a", "2026-07-20")]), due("2027-01-14"), due("2027-01-15")], ["", "", "season"]);
  assert.equal(due("2026-08-01", [event("a", "2026-07-20", { importance: "major" })]), "called");
  assert.equal(due("2026-08-01", [event("a", "2026-07-10", { importance: "major" })]), "", "what was before the game began is in its figures");
  assert.equal(due("2026-08-01", [], { wars: [{ startedDate: "2026-07-25" }] }), "called");
  assert.equal(due("2026-08-01", [], { wars: [{ startedDate: "2022-02-24" }] }), "");
  assert.equal(due("2026-08-01", [], { blockades: [{ country: "Bland", since: "2026-07-20" }] }), "called");
  assert.equal(due("2026-08-10", [event("a", "2026-07-20", { importance: "major" })], { worldFigures: { last: "2026-08-01" } }), "", "once judged is judged");
  assert.equal(due("2030-01-01", [event("a", "2029-07-20", { importance: "major" })], { worldFigures: { every: 0 } }), "");
  assert.deepEqual([normalizeWorldFigures({ every: 7 }).every, normalizeWorldState({}).worldFigures.every], [6, 6]);
});

test("a review with no figures still records the date without asking about effects that cannot reach anyone", () => {
  const empty = world({ ownerCodes: ["Aland", "Shed"], countryStats: {}, almanac: {} });
  const events = [event("strike", "2026-07-20", { importance: "major" })];
  const when = { date: "2026-07-29", startDate: START };
  assert.equal(reviewDue(events, empty, when), "called");
  const { events: fresh } = developmentsSince(events, empty, when);
  assert.equal(fresh.length, 1);
  assert.equal(needsFigureJudgement(empty, fresh), false);
  const effects = [{ event: "strike", what: "The ports closed.", whom: ["everyone", "NU", "Aland"], growth: -2 }];
  const reviewed = withReview(empty, [], { ...when, events });
  assert.deepEqual(reviewed, withReview(empty, effects, { ...when, events }));
  assert.equal(reviewed.worldFigures.last, when.date);
  assert.equal(reviewDue(events, reviewed, when), "");
});

test("one country sheet or one almanac entry is enough to judge new events", () => {
  const fresh = [event("strike", "2026-07-20")];
  for (const known of [{ countryStats: { Home: world().countryStats.Home } }, { almanac: { Aland: line() } }]) {
    assert.equal(needsFigureJudgement(known, fresh), true);
    assert.equal(needsFigureJudgement(known, []), false);
  }
});

test("a name can be a country, a continent, a union or everybody", () => {
  const all = world();
  const roster = figuresRoster(all);
  const meant = (name) => countriesMeant(name, { world: all, roster }).sort();
  assert.deepEqual([meant("aland"), meant("Asia"), meant("the Northern Union"), meant("NU"), meant("Everyone").length, meant("Atlantis")], [["Aland"], ["Bland"], ["Aland", "Shed"], ["Aland", "Shed"], 4, []]);
});

test("a development moves everybody it reaches, on their sheet or in the almanac, and never twice", () => {
  const events = [event("oil", "2026-07-20", { impacts: { polityChanges: [{ name: "Home", stats: { stability: 55 } }] } })];
  const next = withReview(world(), [{ event: "oil", what: "Oil is dear.", whom: ["everyone"], growth: -1, inflation: 2, stability: -3 }], { date: START, startDate: START, players: ["Home"], events });
  assert.deepEqual([next.almanac.Aland.growth, next.almanac.Aland.inflation, next.almanac.Aland.stability, next.almanac.Aland.unemployment], [1, 5, 57, 5]);
  assert.deepEqual([next.countryStats.Shed.economy.gdpGrowth, next.countryStats.Shed.economy.inflation, next.countryStats.Shed.stability], [5, 11, 47]);
  assert.deepEqual(next.countryStats.Home, world().countryStats.Home, "its own event had moved it already");
  assert.deepEqual(next.worldFigures, { every: 6, last: START, moves: [{ date: START, what: "Oil is dear.", whom: ["everyone"], count: 3, growth: -1, inflation: 2, stability: -3 }] });
  assert.deepEqual(normalizeWorldState(next).almanac.Aland.usual, { growth: 2, inflation: 3 }, "a saved game keeps what is usual");
  // An impossible answer stays within what one development can do.
  assert.equal(withReview(world(), [{ event: "x", what: "All is lost.", whom: ["Bland"], stability: -500, growth: 900 }], { date: START, startDate: START }).almanac.Bland.stability, 35);
});

test("what an event did wears off by half in half a year, but not for the player", () => {
  const hit = withReview(world(), [{ event: "x", what: "A crash.", whom: ["everyone"], growth: -4, stability: -10 }], { date: START, startDate: START, players: ["Home"] });
  assert.equal(hit.almanac.Aland.growth, -2);
  const later = withReview(hit, [], { date: "2027-01-14", startDate: START, players: ["Home"] });
  assert.deepEqual([later.almanac.Aland.growth, later.almanac.Aland.stability], [0, 50], "order at home does not come back by itself");
  assert.ok(later.almanac.Aland.gdp < 100e9 && later.almanac.Aland.gdp > 98e9, "it shrank for half a year first");
  assert.equal(later.countryStats.Home.economy.gdpGrowth, 2, "6 less 4, and it stays");
  assert.equal(later.countryStats.Shed.economy.gdpGrowth, 2, "on its way back to the 2 that is usual for it");
  assert.equal(later.worldFigures.moves.length, 1);
});

test("the model is shown the great events first and may find nothing", () => {
  const many = Array.from({ length: 30 }, (_, index) => event(`e${index}`, "2026-08-01")).concat(event("war", "2026-07-20", { importance: "major" }));
  const { events } = developmentsSince(many, world(), { date: "2026-09-01", startDate: START });
  assert.deepEqual([events.length, events[0].id], [14, "war"]);
  // An old war that only goes on is none of them; one that began since is, and so is land that changed hands.
  const wars = [{ id: "old", startedDate: "2022-02-24" }, { id: "new", startedDate: "2026-07-20" }];
  const told = [event("a", "2026-08-01", { warId: "old" }), event("b", "2026-08-01", { warId: "old", impacts: { regionControlOps: [{}] } }), event("c", "2026-08-01", { warId: "new" })];
  assert.deepEqual(developmentsSince(told, world({ wars }), { date: "2026-09-01", startDate: START }).events.map(({ id }) => id), ["b", "c"]);
  const { userMessage, systemPrompt, tool } = buildJudgingRequest(events, { going: [{ title: "A siege" }], date: "2026-09-01", from: START });
  assert.match(userMessage, /^1\. 2026-07-20 Event war/);
  assert.match(systemPrompt, /not to be picked:\n- A siege/);
  assert.equal(tool.schema.properties.felt.items.properties.number.maximum, 14);
  assert.deepEqual(readJudging({ felt: [{ number: 1, whose: "the whole world" }, { number: 1, whose: "the whole world" }, { number: 99, whose: "x" }] }, events), [{ event: events[0], reach: 3 }]);
  assert.deepEqual([readJudging({ felt: [] }, events), readJudging(null, events)], [[], []]);
});

test("how hard is said in words, and felt less the farther away", () => {
  const siege = event("siege", "2026-08-01");
  const worst = { how: "Nothing comes in.", felt: "hurt badly", in: ["economy", "prices", "nonsense"] };
  const found = readEffects({ centre: { whom: ["Bland"], ...worst }, doers: { whom: ["Aland"], how: "It pays for a fleet.", felt: "hurt a little", in: [], standing: "worse" }, near: { whom: ["Shed"], ...worst }, others: { whom: [], ...worst }, rest: worst }, siege);
  assert.deepEqual(found.map(({ whom, growth, inflation, reputation }) => [whom[0], growth, inflation, reputation]), [["Bland", -4, 8, undefined], ["Aland", undefined, undefined, -5], ["Shed", -1, 2, undefined], ["everyone", -0.2, 0.4, undefined]]);
  const next = withReview(world(), found, { date: "2026-08-01", startDate: "2026-08-01", events: [siege], resolve: (name) => (name === "The Shed" ? "Shed" : "") });
  assert.deepEqual([next.almanac.Bland.growth, next.almanac.Aland.growth, next.almanac.Aland.reputation, next.countryStats.Shed.economy.gdpGrowth, next.countryStats.Home.economy.gdpGrowth], [-2, 2, 45, 5, 5.8], "each is moved once by one event, where it is nearest to it");
  assert.deepEqual(readEffects({ others: { whom: ["Bland"], how: "", felt: "helped a lot", in: ["prices"] } }, siege).map(({ inflation, what }) => [inflation, what]), [[-2, "Event siege"]]);
  const { tool, userMessage } = buildEffectsRequest(siege, { wide: true });
  assert.deepEqual([Object.keys(tool.schema.properties), Object.keys(buildEffectsRequest(siege).tool.schema.properties).length], [["centre", "doers", "near", "others", "rest"], 4]);
  assert.match(userMessage, /^2026-08-01 Event siege\nIt happened\.$/);
  assert.deepEqual(countriesMeant("The Shed", { world: world(), roster: ["Shed"], resolve: () => "Shed" }), ["Shed"]);
});

/*! Open Historia — tests of planned events the world can move © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/futureEvents.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeScriptedEvents } from "../../server/gameFeatures.js";
import { plannedEvents } from "../../scripts/presets/enrich-scenario.mjs";
import * as data2026 from "../../scripts/presets/modern-day-2026.data.mjs";
import { planScriptedEvents } from "../Game/AI/scriptedEventResolution.js";
import { asNews, buildStandingRequest, buildTouchedRequest, readStanding, readTouched } from "../Game/AI/futureEventsRequest.js";
import { asTheyStand, normalizeFutureEvents, upcomingEvents, withJudgedEvents } from "./futureEvents.js";
import { normalizeWorldState } from "./gameState.js";

const always = { mode: "rules", operator: "all", conditions: [], percent: 100 };
const events = [
  { id: "feast", date: "1991-10-31", title: "The feast", text: "The feast is held.", trigger: always },
  { id: "stone", date: "1992-06-04", title: "The Stone", text: "Quirrell goes after the Stone.", needs: "Quirrell teaches.", trigger: always, impactRows: [{ kind: "x" }], outcomes: [{ id: "a", text: "He fails.", weight: 1 }] },
  { id: "cup", date: "1992-06-20", title: "The Cup", text: "Gryffindor wins.", needs: "The Stone was saved.", trigger: always },
];
const today = "1992-01-10";
const judge = (one, world = {}) => withJudgedEvents(world, [{ id: "stone", why: "So it is.", ...one }], events, { date: today });
const fires = (world) => planScriptedEvents(asTheyStand(events, world), { world: {} }).eligible.map((event) => event.id);

test("an event nobody moved, and one with no needs, stand as the author wrote them", () => {
  assert.deepEqual(asTheyStand(events, {}), events);
  const forced = { futureEvents: { feast: { standing: "off", date: "1991-10-31" } } };
  assert.equal(asTheyStand(events, forced)[0], events[0]);
});

test("sooner, later and otherwise: the event has another day or another telling", () => {
  const at = (one) => asTheyStand(events, judge(one))[1];
  assert.equal(at({ standing: "sooner", date: "1992-03-01" }).date, "1992-03-01");
  assert.equal(at({ standing: "later", date: "1992-09-01" }).date, "1992-09-01");
  assert.deepEqual([at({ standing: "sooner", date: "1992-12-01" }).date < "1992-06-04", at({ standing: "later", date: "1992-02-01" }).date > "1992-06-04"], [true, true], "a day that contradicts it is put right");
  assert.equal(at({ standing: "sooner", date: "1991-01-01" }).date > today, true, "never in the past");
  assert.equal(at({ standing: "later" }).outcomes.length, 1);
  const other = at({ standing: "changed", title: "Snape and the Stone", text: "Snape goes after it instead." });
  assert.deepEqual([other.title, other.text, other.date, other.outcomes, other.impactRows], ["Snape and the Stone", "Snape goes after it instead.", "1992-06-04", undefined, undefined]);
  // Told otherwise once, it keeps that telling when it is moved.
  const moved = asTheyStand(events, withJudgedEvents(judge({ standing: "changed", title: "Snape", text: "Snape goes after it." }), [{ id: "stone", standing: "later", date: "1992-08-01", why: "x" }], events, { date: today }))[1];
  assert.deepEqual([moved.date, moved.text], ["1992-08-01", "Snape goes after it."]);
});

test("called off it does not fire, and it can come back", () => {
  const off = judge({ standing: "off" });
  assert.deepEqual([fires({}), fires(off)], [["feast", "stone", "cup"], ["feast", "cup"]]);
  const back = withJudgedEvents(off, [{ id: "stone", standing: "planned", why: "He is free again." }], events, { date: today });
  assert.deepEqual(fires(back), ["feast", "stone", "cup"]);
  assert.deepEqual(normalizeWorldState(off).futureEvents, off.futureEvents, "a saved game keeps it");
  assert.deepEqual(normalizeFutureEvents({ x: { standing: "nonsense" } }), {});
});

test("the AI is asked of those to come that can move, the nearest first", () => {
  const ids = (world, extra = {}) => upcomingEvents(events, world, { date: today, ...extra }).map(({ event }) => event.id);
  assert.deepEqual([ids({}), ids({}, { date: "1992-06-10" }), ids({}, { resolved: { stone: { outcome: "fired" } } }), ids(judge({ standing: "off" })), ids(judge({ standing: "done" })), ids({}, { date: "1985-01-01" })], [["stone", "cup"], ["cup"], ["cup"], ["stone", "cup"], ["cup"], []]);
});

test("what the model says is read as facts, and the word for it is found from them", () => {
  const upcoming = upcomingEvents(events, {}, { date: today });
  const news = [{ date: "1992-01-08", title: "Quirrell is caught", description: "He is taken away." }];
  const asked = buildTouchedRequest(news, upcoming, { date: today });
  assert.match(asked.systemPrompt, /P1\. 1992-06-04 The Stone\nNeeds: Quirrell teaches\.\nP2\./);
  const touched = readTouched({ touched: [{ news: 1, does: "He teaches no more.", plan: "P1", both: "Professor Quirrell" }, { news: 1, does: "It is all one.", plan: "P2", both: "peace" }, { news: 9, does: "x", plan: "P2", both: "x" }, { news: 1, does: "x", plan: "P7", both: "Quirrell" }] }, news, upcoming);
  assert.deepEqual(touched.map(({ entry, news: of }) => [entry.event.id, of.length]), [["stone", 1]]);
  const { comes, way } = buildStandingRequest(touched[0], { date: today }).tool.schema.properties;
  const say = (index, day, other) => readStanding({ comes: comes.enum[index], day, way: way.enum[other], happens: "Another goes after the Stone that night.", headline: "Another thief", why: "He is gone." }, touched[0]);
  assert.deepEqual([say(0, "1992-06-04", 0), say(0, "1992-02-01", 0).standing, say(0, "1992-08-01", 0).standing, say(0, "1992-06-04", 1).standing, say(1, "1992-06-04", 1).standing, say(2, "1992-06-04", 0).standing], [null, "sooner", "later", "changed", "off", "done"]);
  assert.equal(say(1, "1992-03-01", 1).standing, "sooner", "what has another day is not off");
  assert.equal(readStanding({ comes: comes.enum[2], day: "1992-09-01", way: way.enum[0], happens: "x", headline: "x", why: "x" }, touched[0], today).standing, "later", "what is still to come has not been");
  assert.match(asNews(say(1, "", 0), touched[0], today).title, /The Stone: it does not come any more/);
  assert.deepEqual([readTouched({ touched: [] }, news, upcoming), readTouched(null, news, upcoming), readStanding(null, touched[0])], [[], [], null]);
});

test("the editor's field is kept with the scenario, and the 2026 plan is whole", () => {
  const [kept, bare] = normalizeScriptedEvents([{ date: "2026-10-04", text: "Brazil votes.", needs: "  It is\n at peace. " }, { date: "2026-10-05", text: "Rain.", needs: " " }]);
  assert.deepEqual([kept.needs, "needs" in bare], ["It is at peace.", false]);
  const own = [{ id: "a", date: "2026-10-04", title: "Voters across Brazil", text: "Voters across Brazil head to the polls." }, { id: "b", date: "2026-09-01", title: "x", text: "A trilateral meeting" }];
  const plan = plannedEvents(own, data2026);
  assert.equal(plan.length, 1 + data2026.scriptedAdded.length);
  assert.ok(plan.every((event) => event.needs && event.date > data2026.startDate));
  assert.deepEqual(plannedEvents(plan, data2026), plan, "done twice, it is the same");
  assert.equal(normalizeScriptedEvents(plan).length, plan.length);
});

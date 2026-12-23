/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildBornRequest, buildNewsRequest, buildPlansRequest, buildStoriesRequest, newsFor, readBorn, readNews, readPlans, readStories, weekdayOf } from "./personRequest.js";
import { normalizePerson } from "../../runtime/person.js";

const carlos = normalizePerson({
  name: "Carlos Gomez", town: "Rosario", ready: true, work: "Electrician", money: { unit: "pesos", inHand: 1000000, pay: 1450000, usual: 1500000 },
  people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home", feels: 85 }, { name: "Sergio Paz", is: "his boss", wants: "the job done", feels: 50 }],
  plans: [{ id: "a", text: "Ask Sergio for a raise" }, { id: "b", text: "Build a rocket" }],
});
const plan = (more) => ({ depends: "Sergio", reach: "easy for them", takes: "done these days", comes: "He says yes to it.", went: "done", day: "Friday 17 July", who: "Sergio Paz", feels: "closer", wants: "", paid: "nothing", earned: "nothing", ...more });
const same = { work: "the same work", work_now: "", pay: "the same", home: "the same home", home_now: "", health: "the same", mood: "the same", met: "", met_is: "" };

test("a date knows its weekday, before and after the one it is counted from", () => {
  assert.equal(weekdayOf("2026-07-19"), "Sunday");
  assert.equal(weekdayOf("1991-09-01"), "Sunday");
});

test("the days of a week are picked by name, a season's by number", () => {
  const week = buildPlansRequest(carlos, { country: "Argentina", from: "2026-07-15", days: 7 });
  assert.equal(week.tool.schema.properties.plan1.properties.day.enum.length, 7);
  assert.match(week.userMessage, /Sunday 19 July/);
  assert.equal(buildPlansRequest(carlos, { from: "2026-07-15", days: 60 }).tool.schema.properties.plan1.properties.day.maximum, 60);
  assert.deepEqual(buildPlansRequest(carlos, { from: "2026-07-15", days: 0.25 }).tool.schema.properties.plan1.properties.day.enum, ["Wednesday 15 July"]);
  assert.doesNotMatch(week.systemPrompt, /1450000|1000000/);
});

test("what takes long is not done in a week, and what is out of reach is not done at all", () => {
  const read = readPlans({ plan1: plan({ takes: "some months" }), plan2: plan({ reach: "out of their reach", who: "nobody they know" }), after: same }, carlos, { from: "2026-07-15", days: 7 });
  assert.deepEqual(read.plans.map((one) => [one.went, one.who, one.date]), [["under way", "Sergio Paz", "2026-07-17"], ["turned down", "", "2026-07-17"]]);
  assert.equal(read.after.work, "same");
  assert.equal(readPlans({ plan1: plan({}) }, carlos, { from: "2026-07-15", days: 7 }), null, "a plan nobody judged leaves them all where they were");
});

test("what was agreed on for a day is told on that day", () => {
  const agreed = { ...carlos, plans: [{ id: "x", text: "Be there on Saturday 18 July, as agreed with Ana Ruiz: dancing", day: "2026-07-18" }] };
  const { tool } = buildPlansRequest(agreed, { from: "2026-07-15", days: 4 });
  assert.deepEqual(tool.schema.properties.plan1.properties.day.enum, ["Saturday 18 July"]);
  assert.match(tool.schema.properties.plan1.properties.comes.description, /how it goes on Saturday 18 July itself/);
  assert.equal(readPlans({ plan1: plan({ day: "Thursday 16 July" }), after: same }, agreed, { from: "2026-07-15", days: 4 }).plans[0].date, "2026-07-18");
});

test("somebody met is known by name from then on", () => {
  const read = readPlans({ plan1: plan({ who: "somebody not named above" }), plan2: plan({}), after: { ...same, met: "Lucho Benitez", met_is: "a customer" } }, carlos, { from: "2026-07-15", days: 7 });
  assert.equal(read.plans[0].who, "Lucho Benitez");
  assert.deepEqual(read.after.met, { name: "Lucho Benitez", is: "a customer" });
});

test("a birth keeps the town the player gave and turns feelings into points", () => {
  const request = buildBornRequest(carlos, { country: "Argentina", date: "2026-07-15" });
  assert.match(request.userMessage, /Lives in: Rosario/);
  const born = readBorn({ age: 34, work: "Electrician", town: "Villa Ballester", lives: "A flat", trouble: "Rent", pay: "about the average wage", home_costs: "half of the pay", savings: "in debt", people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home", feels: "loves or trusts them" }, { name: "Carlos", is: "himself" }] }, carlos);
  assert.deepEqual([born.town, born.people.length, born.people[0].feels], ["Rosario", 1, 85]);
  assert.equal(readBorn({ work: "", people: [] }, carlos), null);
});

test("news of their own country is asked about first, and the nearest of what reaches them is kept", () => {
  const events = Array.from({ length: 14 }, (_, index) => ({ title: index === 2 ? "Argentina raises tariffs" : `Event ${index}`, description: "", date: "2026-07-16" }));
  const asked = newsFor(events, { country: "Argentina", since: "2026-07-15" });
  assert.equal(asked.length, 9);
  assert.ok(asked.some((event) => event.title.startsWith("Argentina")));
  assert.equal(newsFor(events, { since: "2026-07-20" }).length, 0);
  assert.equal(Object.keys(buildNewsRequest(carlos, asked).tool.schema.properties).length, 9);
  const answer = { news1: "through the town they live in", news2: "not at all", news3: "through their own work" };
  assert.deepEqual(readNews(answer, asked, { days: 7 }).map((entry) => entry.event), [asked[2]]);
  assert.equal(readNews(answer, asked, { days: 30 }).length, 2);
});

test("a plan without a story keeps the referee's words, and a question is only what was said", () => {
  const period = { plans: [{ id: "a", text: "Ask", date: "2026-07-17", went: "done", comes: "Yes.", who: "Sergio Paz" }], acts: [{ who: "Ana Ruiz", date: "2026-07-18" }], news: [] };
  assert.deepEqual(Object.keys(buildStoriesRequest(carlos, { ...period, from: "2026-07-15", days: 7 }).tool.schema.properties), ["plan1", "act1"]);
  const read = readStories({ plan1: { title: "", story: "", ask: "Sergio asks: 'Can you start on Monday?'" } }, period);
  assert.deepEqual([read.plans[0].comes, read.plans[0].ask, read.acts.length], ["Yes.", "Can you start on Monday?", 0]);
  assert.equal(readStories({ plan1: { title: "Flowers", story: "She smiled.", ask: "Thank you, they are lovely." } }, period).plans[0].ask, "", "a thank-you waits for no answer");
});

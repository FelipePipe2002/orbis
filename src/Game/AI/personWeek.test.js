/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { withWeek } from "../../runtime/week.js";
import { buildEditorRequest } from "./personBest.js";
import { chainTold, layDays } from "./personChain.js";
import { HOURS_ASKED, buildWeekRequest, readWeek } from "./personWeek.js";

const lucia = normalizePerson({ name: "Lucia Ferri", ready: true, age: 39, work: "Bookkeeper", town: "Naples", about: "Sings in a choir.", people: [{ name: "Marco", is: "her husband", feels: 75 }, { name: "Ida", is: "her sister", feels: 80, away: true }] });
// `at`: the day (0 is Sunday; "*": nearly every day) and the time of an hour that is asked of.
const answered = (...all) => Object.fromEntries(all.map(([day, part, what, more = {}]) => [`hour${HOURS_ASKED.findIndex((hour) => hour.part === part && (day === "*" ? hour.days.length > 1 : hour.days.length === 1 && hour.days[0] === day)) + 1}`, { what, where: "at home", with: "nobody", others: "", ...more }]));

test("a week is asked of who they are, with those who are there", () => {
  const { tool, systemPrompt } = buildWeekRequest(lucia, { country: "Italy", date: "2015-03-10" });
  assert.equal(Object.keys(tool.schema.properties).length, HOURS_ASKED.length);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].filter((day) => !HOURS_ASKED.some((hour) => hour.days.length === 1 && hour.days[0] === day)), [], "every day has an hour of its own");
  assert.deepEqual(tool.schema.properties.hour1.properties.with.enum, ["Marco", "nobody"]);
  assert.match(systemPrompt, /Lucia Ferri, 39\. Sings in a choir\. Work: Bookkeeper\.[\s\S]*Naples/);
});

test("the shared instructions leave all sixteen hours with their own day, part and company", () => {
  const { tool, systemPrompt } = buildWeekRequest(lucia);
  assert.equal(systemPrompt.match(/5–9 words/g)?.length, 1);
  assert.equal(tool.schema.required.length, 16);
  const reply = {};
  for (const [index, { name }] of HOURS_ASKED.entries()) {
    const key = `hour${index + 1}`;
    const hour = tool.schema.properties[key];
    assert.deepEqual(hour.required, ["what", "where", "with", "others"]);
    assert.equal(hour.properties.what.description, name);
    assert.deepEqual(hour.properties.with.enum, ["Marco", "nobody"]);
    reply[key] = { what: `Rehearses the chorus of song ${index + 1}`, where: "the square", with: "Marco", others: "two neighbours" };
  }
  const hours = readWeek(reply, lucia);
  assert.deepEqual(hours.map(({ days, part }) => [days, part]), HOURS_ASKED.map(({ days, part }) => [days, part]));
  assert.ok(hours.every((hour) => hour.with === "Marco" && hour.others === "two neighbours" && hour.where === "the square"));
});

test("its answer, each thing once and with its days", () => {
  const hours = readWeek(answered([2, "evening", "Choir practice in the church.", { others: "the choir" }], [5, "evening", "choir practice in the church"], [3, "morning", "the books of the fishmonger", { with: "Marco" }], [0, "morning", "x"]), lucia);
  assert.deepEqual(hours.map((hour) => [hour.what, hour.with, hour.others, hour.days, hour.part]), [["Choir practice in the church", "", "the choir", [2], "evening"], ["the books of the fishmonger", "Marco", "", [3], "morning"]]);
  assert.deepEqual(readWeek(null, lucia), []);
});

test("about a third of the pages are hours of the week, at their time, and what is certain stays", () => {
  const person = withWeek(lucia, readWeek(answered([2, "evening", "Choir practice"], [3, "morning", "the books of the fishmonger"], ["*", "morning", "the market with the big bag"], ["*", "evening", "cards with Marco", { with: "Marco" }], [4, "evening", "the roof with the washing"]), lucia), { date: "2015-03-08" });
  const beats = [{ id: "p0", date: "2015-03-10", hour: 2, told: "You buy a boat." }, { id: "a0", date: "2015-03-11", told: "Marco asks." }];
  let n = 7; const roll = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  const laid = layDays(person, beats, { count: 9, from: "2015-03-08", days: 5, roll });
  const hours = laid.filter((event) => event.week);
  assert.equal(laid.length, 9);
  assert.equal(hours.length, 3);
  assert.equal(new Set(hours.map((event) => event.week)).size, 3);
  assert.deepEqual(laid.filter((event) => event.of).map((event) => event.of), ["p0", "a0"]);
  for (const event of hours) assert.match(event.goes, /^An hour as there is one in most weeks/);
  const order = ["in the morning", "around midday", "in the afternoon", "in the evening", "late, before sleep"];
  for (const [index, event] of laid.entries()) if (laid[index + 1]?.date === event.date) assert.ok(order.indexOf(event.hour) <= order.indexOf(laid[index + 1].hour));
  assert.equal(layDays(person, beats, { count: 9, from: "2015-03-08", days: 5, had: 3 }).some((event) => event.week), false, "those the scenario brings count");
  assert.equal(layDays(lucia, beats, { count: 9, from: "2015-03-08", days: 5 }).some((event) => event.week), false);
  assert.match(buildEditorRequest(person, hours.map((event) => ({ ...event, happens: "Something." }))).userMessage, /An hour of their ordinary week, and it stays that hour/);
  assert.equal(chainTold(hours.map((event) => ({ ...event, title: "T", text: "x" }))).between[0].week, hours[0].week);
});

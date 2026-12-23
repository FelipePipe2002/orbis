/*! Open Historia — tests of the news from elsewhere © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localFreshEvents.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalFreshEventsRequest, countriesUnseen, freshEventsWanted, readLocalFreshEvents } from "./localFreshEvents.js";
import { JUMP_FORWARD_TOOL } from "./gameplaySchemas.js";
import { sameStory } from "./localConsequences.js";

test("as many are asked for as were left out, or as the period is short of", () => {
  assert.equal(freshEventsWanted({ kept: 11, retold: 3, days: 30 }), 3);
  assert.equal(freshEventsWanted({ kept: 7, retold: 0, days: 30 }), 3);
  assert.equal(freshEventsWanted({ kept: 1, retold: 0, days: 30 }), 6);
  assert.equal(freshEventsWanted({ kept: 13, retold: 0, days: 30 }), 0);
  assert.equal(freshEventsWanted({ kept: 2, retold: 0, days: 5 }), 0);
});

test("only countries out of the news are offered, others each round", () => {
  const bySize = ["Russia", "Brazil", "Canada", "United States", "Kenya", "Peru", ...Array.from({ length: 30 }, (_, index) => `Land${String.fromCharCode(97 + index % 26)}${index}`)];
  const events = [{ title: "Brazilian Senate Votes", description: "The United States and Russian envoys watch." }];
  const first = countriesUnseen(bySize, events, { player: "Peru" });
  assert.deepEqual([first.length, first.slice(0, 2)], [14, ["Canada", "Kenya"]]);
  assert.equal(countriesUnseen(bySize, events, { player: "Peru", round: 1 }).includes("Canada"), false);
  assert.deepEqual(countriesUnseen([], events), []);
});

test("the answer is events of the skip, one a country, none told before", () => {
  const entry = (extra) => ({ country: "Kenya", kind: "strike or protest", day: 4, title: "Dockers Stop Work in Mombasa", description: "The port stood still for three days.", ...extra });
  const events = readLocalFreshEvents({ events: [entry(), entry({ title: "Another in Kenya" }), entry({ country: "Canada", title: "Global Markets React to Trade Deal" }), entry({ country: "Norway", title: "" })] },
    { dateOf: (day) => `2016-05-0${day}`, toldBefore: (title) => sameStory(title, "Global Markets React to the Trade Deal") });
  assert.deepEqual(events.map((event) => [event.date, event.title, event.places, event.tags]), [["2016-05-04", "Dockers Stop Work in Mombasa", ["country: Kenya"], ["Politics"]]]);
  // As the skip's own contract has them.
  const fields = Object.keys(JUMP_FORWARD_TOOL.schema.properties.events.items.properties);
  assert.deepEqual(Object.keys(events[0]).filter((key) => !fields.includes(key)), []);
  assert.deepEqual(readLocalFreshEvents(null, { dateOf: () => "" }), []);
});

test("the question is bounded, and names no story to copy", () => {
  const { tool, systemPrompt, userMessage } = buildLocalFreshEventsRequest(3, { countries: ["Kenya"], from: "2016-05-01", to: "2016-05-30", language: "Spanish" });
  assert.deepEqual([tool.schema.properties.events.minItems, tool.schema.properties.events.maxItems], [3, 3]);
  assert.match(systemPrompt, /Write in Spanish/);
  assert.equal(userMessage, "Write 3 events.");
});

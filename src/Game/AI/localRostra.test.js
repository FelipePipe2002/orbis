/*! Open Historia — tests of a small model's posts © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localRostra.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalRostraRequest, readLocalRostra, rostraPlan } from "./localRostra.js";
import { readSkipPollResults, readSkipPosts, withPlayerPost } from "../../runtime/socialFeed.js";

const events = [
  { title: "Chilean Port Reopens", description: "Ships enter Valparaiso." },
  { title: "Argentina Freezes Public Wages", description: "The freeze began.", impacts: { actionIds: ["a"] } },
  { title: "Farmers Block Roads", description: "In Córdoba.", playerRelated: true },
];
const feed = withPlayerPost(withPlayerPost({}, { by: "Argentina", text: "Our reforms are working.", date: "2016-11-01", round: 9 }).world, { by: "Argentina", text: "Are you better off?", date: "2016-11-02", round: 9, choices: ["Yes", "No"] }).world.socialFeed;
const world = { player: "Argentina", rivals: [{ name: "Ana Paz", party: "Radical Union" }], allies: [{ name: "Luis Rey", party: "Civic Coalition" }], leaders: [{ name: "Michelle Bachelet", title: "President", country: "Chile" }] };

test("who posts is settled: the opposition on what the government did, an answer to it, a leader abroad", () => {
  const plan = rostraPlan({ ...world, events, round: 9, everyday: true });
  assert.deepEqual(plan.map((slot) => [slot.author ?? "", slot.event ?? null, slot.quote ?? ""]), [
    ["Ana Paz", 1, ""], ["Luis Rey", 1, "#1"], ["", 2, ""], ["Michelle Bachelet", 0, ""], ["", null, ""],
  ]);
  assert.equal(plan.at(-1).everyday, true);
  assert.notEqual(rostraPlan({ ...world, events, round: 10 })[2].role, plan[2].role, "others speak the next time");
});

test("every post of the player's is answered, by the leader it names where it names a country", () => {
  const [one, two] = rostraPlan({ ...world, events: [], posts: [{ id: "p1", text: "Chile must open its ports." }] });
  assert.deepEqual([one.author, one.answers, two.answers], ["Michelle Bachelet", "p1", "p1"]);
});

test("the answer is read as the skip's own posts and poll results are", () => {
  const slots = rostraPlan({ ...world, events, posts: feed, round: 9 });
  const { tool, userMessage } = buildLocalRostraRequest(slots, { events, posts: feed, polls: [feed[1]], player: "Argentina" });
  assert.ok(["post1", "landed_p1", "poll_p2"].every((key) => tool.schema.required.includes(key)));
  assert.equal("first_name" in tool.schema.properties.post1.properties, false, "a known person is not named by the model");
  assert.match(userMessage, /p1: "Our reforms are working\."/);
  const answer = Object.fromEntries(slots.map((slot, index) => [slot.key, { first_name: "Maria", family_name: `Gomez ${"abcdefghij"[index]}`, tone: "angry", text: `A post of its own, number ${index}.` }]));
  const read = readLocalRostra({ ...answer, landed_p1: "put people off", landed_p2: "won people over", poll_p2: { choice1: 30, choice2: 70, thousands_of_votes: 900, consensus: "Most say no." } }, slots, { posts: feed, polls: [feed[1]], dateOf: () => "2016-11-20" });
  assert.deepEqual(read.landed, [{ id: "p1", points: -0.6 }, { id: "p2", points: 0.6 }]);
  const kept = readSkipPosts(read.posts, { feed, from: "2016-11-01", to: "2016-11-30", round: 10, knownNames: ["Argentina", "Chile"] });
  assert.equal(kept.length, slots.length);
  assert.ok(kept.some((post) => post.quote === "p1") && kept.some((post) => post.quote && post.quote !== "p1" && post.quote !== "p2"));
  assert.equal(readSkipPollResults(read.polls, { feed, round: 10 }).answered, 1);
});

test("a post left out takes the answer to it along", () => {
  const slots = rostraPlan({ ...world, events, round: 9 });
  assert.deepEqual(readLocalRostra({ post2: { text: "You had your turn." } }, slots).posts, []);
});

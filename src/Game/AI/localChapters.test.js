/*! Open Historia — tests for the next steps of the world's long stories © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localChapters.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { MATTERS_LEAST, buildLocalChaptersRequest, chaptersWanted, planChapters, readLocalChapters } from "./localChapters.js";
import { chapterUpdates, runningStories, storiesNote } from "./localStorylines.js";
import { applyWorldStorylineUpdates } from "./nativeWorldDirector.js";
import { normalizeWorldState } from "../../runtime/gameState.js";

const story = (id, participants, extra = {}) => ({ id, kind: "security", title: `The ${id} matter`, participants, status: "active", pressure: 60, momentum: 50, startedDate: "2024-01-01", state: `${participants[0]} holds the bridge.`, ...extra });
const storylines = [
  story("island", ["Aland", "Borduria"]), story("river", ["Cisland", "Dorland"]), story("coup", ["Eland"]), story("debt", ["Fland"]), story("home", ["Player", "Aland"]), story("homely", ["Player"]),
  story("front", ["Gland", "Hland"], { kind: "war" }), story("mine", ["Player", "Hland"], { kind: "war" }), story("over", ["Aland"], { status: "resolved" }),
];
const countries = ["Player", "Aland", "Borduria", "Cisland", "Dorland", "Eland", "Fland", "Gland", "Hland", "Iland", "Jland"];
const period = { player: "Player", from: "2026-08-01", to: "2026-08-31", days: 30, countries, unseen: ["Iland", "Jland"] };
const league = { id: "l", name: "Northern League", shortName: "NL", status: "active", members: ["Aland", "Borduria", "Iland"].map((polity) => ({ polity, status: "member" })) };

test("longer periods bring more steps, and none is the player's own war or an ended story", () => {
  assert.deepEqual([3, 7, 14, 30, 60].map(chaptersWanted), [0, 1, 2, 3, 4]);
  for (let round = 1; round < 40; round += 1) {
    const chosen = planChapters({ storylines }, { ...period, round });
    assert.equal(chosen.length, 3);
    assert.equal(new Set(chosen.map(({ story: { id } }) => id)).size, 3);
    assert.ok(chosen.every(({ story: { id } }) => !["mine", "over"].includes(id)));
    assert.ok(chosen.filter(({ story: { participants } }) => participants.includes("Player")).length <= 1);
    assert.ok(chosen.every(({ story: { kind }, way }) => (kind === "war") === ["attack", "counter", "deadlock", "contact"].includes(way)));
    assert.deepEqual(planChapters({ storylines }, { ...period, round }), chosen, "a turn asked again falls the same way");
  }
});

test("every open matter has its turn within a few months, the longest untold first", () => {
  let world = storylines.map((entry) => ({ ...entry }));
  const seen = new Set();
  for (let round = 1; round <= 4; round += 1) {
    const to = `2026-${String(round + 7).padStart(2, "0")}-28`;
    for (const { story: { id } } of planChapters({ storylines: world }, { ...period, to, round })) { seen.add(id); world = world.map((entry) => (entry.id === id ? { ...entry, lastVisibleEventDate: to } : entry)); }
  }
  for (const id of ["island", "river", "coup", "debt", "front"]) assert.ok(seen.has(id), id);
});

test("a story whose time is up ends, and one whose council can speak has it speak", () => {
  const chosen = planChapters({ storylines: [story("island", ["Aland", "Borduria"], { endsBy: "2026-08-10" }), ...storylines.slice(1)], institutions: { byId: { l: league } } }, { ...period, round: 2 });
  assert.equal(chosen.find(({ story: { id } }) => id === "island").way, "end");
  const councils = Array.from({ length: 30 }, (_, round) => planChapters({ storylines, institutions: { byId: { l: league } } }, { ...period, round })).flat();
  assert.ok(councils.some(({ council }) => council?.name === "NL"));
  assert.ok(councils.every(({ council, story: { participants } }) => !council || participants.some((name) => ["Aland", "Borduria"].includes(name))));
});

test("a world with few matters gets a new one, of two at odds or one long out of the news, never the player's", () => {
  assert.ok(MATTERS_LEAST > 2);
  const relations = [{ a: "Iland", b: "Jland", score: -60 }, { a: "Player", b: "Iland", score: -90 }];
  const about = new Set();
  for (let round = 1; round < 30; round += 1) {
    const chosen = planChapters({ storylines: [story("island", ["Aland", "Borduria"])], relations }, { ...period, round });
    assert.deepEqual(chosen.map(({ way }) => way === "begins"), [false, true]);
    const { participants } = chosen[1].story;
    assert.ok(!participants.includes("Player") && participants.every((name) => ["Iland", "Jland"].includes(name)));
    about.add(participants.length);
  }
  assert.deepEqual([...about].sort(), [1, 2]);
});

const planned = [{ story: storylines[0], way: "worse", council: { name: "NL" } }, { story: storylines[6], way: "attack", council: null }, { story: { id: "", kind: "economy", about: "tariffs", participants: ["Iland", "Jland"], title: "", state: "", pressure: 55 }, way: "begins", council: null }];
const part = (title) => ({ day: 4, title, deed: `${title}, with three hundred men at the bridge of Tern`, answer: "Borduria shuts its harbours to it.", now: "The bridge is lost and the road is open.", went: "it gets worse", question: "Will the road hold?" });
const answer = { story1: { ...part("Aland Storms the Bridge"), council: "The NL sends observers; Iland votes against." }, story2: part("Gland Shells Hland's Capital"), story3: { ...part("Iland Seizes a Grain Ship"), name: "The Grain Quarrel" } };
const read = (said = answer, extra = {}) => readLocalChapters(said, planned, { player: "Player", round: 9, dateOf: (day) => `2026-08-0${day}`, ...extra });

test("each step is asked in its parts, with a way it might go", () => {
  const { tool, systemPrompt, userMessage } = buildLocalChaptersRequest(planned, { world: { relations: [{ a: "Aland", b: "Borduria", score: -70 }], agreements: [{ title: "The Tern Truce", status: "active", parties: ["Aland", "Borduria"] }] }, player: "Player", from: "2026-08-01", to: "2026-08-31" });
  const fields = (name) => Object.keys(tool.schema.properties[name].properties);
  assert.ok(fields("story1").includes("council") && !fields("story2").includes("council") && fields("story3").includes("name"));
  assert.match(tool.schema.properties.story1.properties.deed.description, /^Perhaps: Which side goes a step further.*Another turn if the matter calls for one/);
  assert.ok(!tool.schema.properties.story2.properties.went.enum.some((went) => /settled/.test(went)), "a war is ended by the war's own ledger");
  assert.match(userMessage, /Aland and Borduria are enemies\. In force: The Tern Truce\./);
  assert.match(userMessage, /a new matter\] Iland and Jland: tariffs/);
  assert.match(systemPrompt, /Never tell what Player decides/);
});

test("a step is an event, and moves its story without another question", () => {
  const { events, chapters } = read();
  assert.deepEqual(events.map((event) => [event.date, event.importance, event.kind]), [["2026-08-04", "major", "world"], ["2026-08-04", "major", "military"], ["2026-08-04", "major", "world"]]);
  assert.match(events[0].description, /Tern\. Borduria shuts its harbours to it\. The NL sends observers; Iland votes against\. The bridge is lost/);
  const { updates, links } = chapterUpdates(chapters, { events: [{ title: "Something else" }, ...events], stopDate: "2026-08-31" });
  assert.deepEqual(links, [[1, "island"], [2, "front"], [3, "the-grain-quarrel-9"]]);
  assert.deepEqual(updates.map((update) => [update.id, update.status, update.pressure, update.state]), [["island", "active", 75, "The bridge is lost and the road is open."], ["the-grain-quarrel-9", "active", 55, "The bridge is lost and the road is open."]], "a war's standing is the ledger's");
  assert.equal(updates[0].endsBy, "", "no end is set to one that has none");
  const world = normalizeWorldState({ storylines: storylines.slice(0, 2) });
  const kept = applyWorldStorylineUpdates({ world, updates, events: events.map((event, index) => ({ ...event, id: `e${index}`, storylineIds: [updates[index === 2 ? 1 : 0].id] })), stopDate: "2026-08-31", round: 9 }).world.storylines;
  assert.ok(kept.some((entry) => entry.title === "The Grain Quarrel" && entry.status === "active"));
});

test("which way it went is the model's to say", () => {
  const { events, chapters } = read({ ...answer, story1: { ...answer.story1, went: "it calms down" } });
  assert.deepEqual([events[0].importance, chapters[0].move], ["minor", "eases"]);
  assert.equal(chapterUpdates(chapters, { events, stopDate: "2026-08-31" }).updates[0].pressure, 45);
});

test("a step not written, or told before, moves nothing", () => {
  assert.equal(read({ ...answer, story1: { title: "Nothing" } }).events.length, 2);
  assert.equal(read(answer, { toldBefore: (title) => title.includes("Grain") }).chapters.length, 2);
  assert.deepEqual(read(null), { events: [], chapters: [] });
  assert.deepEqual(chapterUpdates(read().chapters, { events: [] }), { updates: [], links: [] });
});

test("what is much at stake outlasts a quiet season, and a full world shows the stories its events tell of", () => {
  const frozen = story("frozen", ["Aland", "Dorland"], { lastVisibleEventDate: "2025-01-01", title: "The Glacier Line", state: "Trenches." });
  const many = [frozen, ...["b", "c", "d", "e", "f", "g"].map((id) => story(id, ["Eland"]))].reverse();
  assert.equal(runningStories(many).length, 6);
  assert.ok(runningStories(many, { events: [{ title: "Aland Shells the Glacier", description: "" }] }).some(({ id }) => id === "frozen"));
  assert.doesNotMatch(storiesNote([frozen], "2026-08-31"), /Due to be settled/);
  // One a scenario began with, which no event has told of yet, is not over for that.
  assert.doesNotMatch(storiesNote([story("vote", ["Eland"], { pressure: 40, startedDate: "2026-01-01" })], "2026-08-31"), /Due to be settled/);
  assert.match(storiesNote([frozen, storylines[0]], "2026-08-31", { chapters: ["The island matter"] }), /Give one of them its next step[^]*- The Glacier Line[^]*Written already, by others: the next step of The island matter/);
});

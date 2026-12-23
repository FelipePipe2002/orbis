/*! Open Historia — tests for the long stories a small model tells © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localStorylines.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { STALLED_DAYS, buildLocalStorylinesRequest, readLocalStorylines, runningStories, storiesNote } from "./localStorylines.js";
import { sameStory } from "./localConsequences.js";
import { applyWorldStorylineUpdates, buildWorldInitiativeContext } from "./nativeWorldDirector.js";
import { normalizeWorldState } from "../../runtime/gameState.js";

const stopDate = "2016-05-20";
const event = (title, description = `${title}.`, extra = {}) => ({ id: `e-${title.length}`, date: "2016-05-08", title, description, importance: "minor", ...extra });
const story = (extra = {}) => ({
  id: "fishing-row", kind: "diplomacy", title: "South Atlantic Fishing Row", participants: ["Argentina", "United Kingdom"], status: "active", pressure: 40, momentum: 50,
  startedDate: "2016-02-01", lastVisibleEventDate: "2016-04-10", endsBy: "2016-12-01", state: "Both navies patrol the grounds.", question: "Who may fish off the Falkland Islands?", ...extra,
});
const events = [
  event("Argentine Coast Guard Seizes a Trawler", "The coast guard boards a British trawler in the disputed fishing grounds."),
  event("Coalition Talks Collapse in Madrid", "Spain's parties fail to form a government; the king calls new elections."),
];
const opening = (extra = {}) => ({ event: 2, title: "Spain Without a Government", kind: "politics", countries: ["Spain"], question: "Who will govern Spain?", now: "New elections are called for June.", length: "a few months", ...extra });
const said = (extra = {}) => ({ move: "escalates", now: "A British trawler is held in port.", question: "Will London answer the seizure?", ...extra });
// The first event is the running story's own.
const own = { events: { event1: "story1", event2: "none" } };
const countries = ["Argentina", "United Kingdom", "Spain"];
const read = (answer, options = {}) => readLocalStorylines(answer, { events, storylines: [story()], countries, stopDate, sameStory, ...options });

test("a story moves on the events that tell of it, and a new one is opened from one", () => {
  const { updates, links, counts } = read({ ...own, running: { story1: said() }, opened: [opening()] });
  assert.deepEqual(counts, { moved: 1, ended: 0, opened: 1, refused: 0 });
  assert.deepEqual(links, [[0, "fishing-row"], [1, "spain-without-a-government-2016-05"]]);
  const [row, spain] = updates;
  assert.deepEqual([row.status, row.pressure, row.momentum, row.state, row.question, row.endsBy], ["active", 55, 62, "A British trawler is held in port.", "Will London answer the seizure?", "2016-12-01"]);
  assert.deepEqual([spain.startedDate, spain.endsBy, spain.participants], ["2016-05-08", "2016-09-17", ["Spain"]]);
});

test("a story's state given back as it was is told by the event that moved it", () => {
  const copied = read({ ...own, running: { story1: said({ now: story().state }) }, opened: [] });
  assert.equal(copied.updates[0].state, "The coast guard boards a British trawler in the disputed fishing grounds.");
});

test("an event that has nothing to do with a story does not move it, nor end it", () => {
  const { updates, links } = read({ events: { event2: "story1" }, running: { story1: said({ move: "ends", now: "It is all over." }) }, opened: [] });
  assert.deepEqual(links, []);
  assert.deepEqual([updates[0].status, updates[0].state, updates[0].question], ["active", story().state, story().question]);
  // Happening in a country of the story's is not enough.
  const elsewhere = [event("Argentine Unions March", "Argentina's teachers march against a school reform in Buenos Aires.")];
  assert.deepEqual(read({ events: { event1: "story1" }, running: { story1: said() }, opened: [] }, { events: elsewhere }).links, []);
});

test("a story nobody moves for long, or whose time is up, ends; one an event moves goes on", () => {
  const quiet = said({ move: "advances", now: "The row faded without a deal." });
  for (const late of [{ endsBy: "2016-05-01" }, { lastVisibleEventDate: "2016-02-01" }]) {
    const storylines = [story(late)];
    const { updates, counts } = read({ running: { story1: quiet }, opened: [] }, { storylines });
    assert.deepEqual([updates[0].status, updates[0].state, counts.ended], ["resolved", "The row faded without a deal.", 1]);
    const { tool, systemPrompt } = buildLocalStorylinesRequest(events, { storylines, stopDate });
    assert.deepEqual(tool.schema.properties.running.properties.story1.properties.move.enum, ["advances", "escalates", "ends"]);
    assert.match(systemPrompt, /TIME IS UP/);
    assert.match(storiesNote(storylines, stopDate), /settled by the end of this period[^\n]*South Atlantic Fishing Row/);
  }
  const { updates } = read({ ...own, running: { story1: said() }, opened: [] }, { storylines: [story({ endsBy: "2016-05-01" })] });
  assert.deepEqual([updates[0].status, updates[0].endsBy], ["active", "2016-09-17"]);
  assert.ok(STALLED_DAYS > 60, "one quiet month does not end a story");
});

test("the same story is not opened twice, nor one about nobody on the map or without its event", () => {
  const refused = [
    opening({ title: "South Atlantic Fishing Row", event: 1, countries: ["Argentina"] }),
    opening({ title: "The Fishing Quarrel", event: 1, kind: "diplomacy", countries: ["United Kingdom", "Argentina"] }),
    opening({ countries: ["International partners"] }),
    opening({ event: 9 }),
    opening({ event: 1, title: "A Crown in Crisis", question: "Will the king abdicate?" }),
  ];
  assert.deepEqual(read({ ...own, running: { story1: said() }, opened: refused }).counts, { moved: 1, ended: 0, opened: 0, refused: 5 });
  const twice = read({ ...own, running: { story1: said() }, opened: [opening(), opening()] }).counts;
  assert.deepEqual([twice.opened, twice.refused], [1, 1]);
  assert.deepEqual(read(null).counts, { moved: 0, ended: 0, opened: 0, refused: 0 }, "no answer moves nothing");
});

test("the question asks for new stories while few run, and never for a war's or a hidden one", () => {
  const asked = (storylines, told = events) => {
    const { opened, openedElsewhere } = buildLocalStorylinesRequest(told, { player: "Argentina", storylines, stopDate }).tool.schema.properties;
    return [opened, openedElsewhere].map((list) => (list ? [list.minItems, list.maxItems, list.items.properties.event.enum] : null));
  };
  const many = (count, extra) => Array.from({ length: count }, (_, index) => story({ id: `s${index}`, title: `Story ${index}`, ...extra }));
  // The player's own, and others': the second list is offered only events that leave the player out.
  assert.deepEqual(asked([]), [[1, 2, [1, 2]], [1, 1, [2]]]);
  assert.deepEqual(asked(many(3)), [[0, 0, [1, 2]], [1, 1, [2]]]);
  assert.deepEqual(asked([...many(2), ...many(2, { participants: ["Spain"] })]), [[0, 1, [1, 2]], [0, 1, [2]]]);
  assert.deepEqual(asked(many(5)), [[0, 0, [1, 2]], [0, 0, [2]]]);
  assert.equal(asked([], events.slice(0, 1))[1], null);
  const abroad = read({ ...own, running: { story1: said() }, opened: [], openedElsewhere: [opening({ countries: ["Argentina", "Spain"] })] }, { player: "Argentina" });
  assert.deepEqual(abroad.updates[1].participants, ["Spain"]);
  assert.deepEqual(runningStories([story({ kind: "war" }), story({ id: "storyline-puppet-x" }), story({ status: "resolved" }), story()]).map((entry) => entry.id), ["fishing-row"]);
  assert.equal(storiesNote([], stopDate), "");
  // Nothing in the grammar is without an end.
  const open = [];
  (function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if ((node.type === "array" && node.maxItems === undefined) || (node.type === "string" && !node.enum && !node.maxLength)) open.push(path);
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  })(buildLocalStorylinesRequest(events, { storylines: many(2), stopDate }).tool.schema, "$");
  assert.deepEqual(open, []);
});

test("the ledger keeps a story's question and term, links its events, and shows them to the next skip", () => {
  const { updates, links } = read({ ...own, running: { story1: said() }, opened: [opening()] });
  const told = events.map((entry, index) => ({ ...entry, id: `event-${index}`, storylineIds: links.filter(([at]) => at === index).map(([, id]) => id) }));
  const { world } = applyWorldStorylineUpdates({ world: { storylines: [story()] }, updates, events: told, stopDate, round: 4 });
  const kept = normalizeWorldState(world).storylines;
  const spain = kept.find((entry) => entry.title === "Spain Without a Government");
  assert.deepEqual([spain.question, spain.endsBy, spain.sourceEventIds, spain.lastVisibleEventDate], ["Who will govern Spain?", "2016-09-17", ["event-1"], "2016-05-08"]);
  const { text } = buildWorldInitiativeContext({ world: { storylines: kept }, events: told, game: { country: "Argentina", gameDate: stopDate } }, { targetDate: "2016-06-20" });
  assert.match(text, /open question: Who will govern Spain\?/);
});

test("what is the player's country's alone is left to the player's orders", () => {
  assert.equal(storiesNote([story({ participants: ["Argentina"] })], stopDate, { player: "Argentina" }), "");
  assert.notEqual(storiesNote([story()], stopDate, { player: "Argentina" }), "");
});

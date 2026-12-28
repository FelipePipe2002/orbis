/*! Open Historia — tests of the country's newspaper © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/newspaper.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildNewspaperRequest, readNewspaper } from "../Game/AI/newspaperRequest.js";
import { normalizeWorldState } from "./gameState.js";
import { EDITIONS_KEPT, editionDue, editionFrom, newsSince, normalizeNewspaper, setEdition, withEdition } from "./newspaper.js";

const event = (id, date, extra = {}) => ({ id, date, title: `Title ${id}`, description: `First of ${id}. Second of ${id}. Third. Fourth.`, importance: "minor", places: ["country: Bland"], ...extra });
const events = [
  event("a", "2026-08-01"), event("b", "2026-08-05", { importance: "major" }), event("c", "2026-08-09", { playerRelated: true }), event("d", "2026-08-12"), event("e", "2026-08-20", { importance: "major", places: ["country: Aland"] }),
  event("f", "2026-08-21"), event("g", "2026-08-22"), event("h", "2026-08-23"),
];
const player = "Aland";

test("a journalist follows a published pledge past its due date, then reports a published result", () => {
  const start = event("vote", "2026-04-03", { kind: "domestic", description: "The winning party will repair the ferry." });
  const result = event("result", "2026-06-30", { title: "Ferry reopens" });
  const project = { ownerCode: player, summary: "repair the ferry", targetDate: "2026-06-01", tags: ["campaign pledge"], status: "active", eventIds: ["vote"] };
  const issue = (changes = {}, options = {}) => editionFrom(null, [event("news", "2026-06-15")], {
    player, date: "2026-06-15", world: { projects: [{ ...project, ...changes }] }, published: [start], ...options,
  });
  const late = issue();
  assert.equal(late.supplements[0].headline, "Promise overdue");
  assert.deepEqual(late.eventIds, ["news", "vote"]);
  assert.equal(issue({}, { date: "2026-06-01" }).supplements, undefined);
  assert.equal(issue({ ownerCode: "Bland" }).supplements, undefined);
  assert.equal(issue({ summary: "an unpublished promise" }).supplements, undefined);
  assert.equal(issue({}, { published: [] }).supplements, undefined);
  const paper = withEdition(null, late);
  assert.equal(issue({}, { paper }).supplements, undefined);
  const done = { status: "complete", eventIds: ["result", "vote"], lastUpdate: result.title };
  assert.equal(issue(done, { paper }).supplements, undefined);
  const after = { published: [start, result], paper, date: "2026-07-01" };
  assert.equal(issue(done, after).supplements[0].headline, "Promise kept");
  assert.equal(issue({ ...done, lastUpdate: "no proof" }, after).supplements, undefined);
  assert.equal(issue({ ...done, status: "failed", lastUpdate: "The crossing is cancelled" }, { ...after, published: [start, { ...result, title: "The crossing is cancelled" }] }).supplements[0].headline, "Promise broken");
});

test("inside pages keep a snapshot of public news and carry only their own edition's sources", () => {
  const front = event("shore", "2026-06-01", { warId: "war", places: [{ kind: "country", name: "Bland" }] });
  const sealed = event("sealed", "2026-06-01", { warId: "war", description: "Confidential." });
  const news = newsSince([front, sealed], null, { player, hidden: new Set(["sealed"]) });
  const options = { player, town: "Brook", date: "2026-06-01", world: { person: { town: "Brook" } } };
  const request = buildNewspaperRequest(news, options);
  assert.ok(request.tool.schema.properties.town);
  assert.deepEqual(request.tool.schema.properties.abroad.properties.event.enum, [1]);
  assert.doesNotMatch(request.userMessage, /Confidential/);
  const item = { headline: "A closed port", text: "The ferry has stopped.", event: 1 };
  const written = readNewspaper({ lead: item, town: item, letter: item, abroad: { ...item, headline: "Last boat for home" } }, news);
  const first = editionFrom(written, news, options);
  assert.deepEqual(first.supplements.map((part) => part.kind), ["war", "letters", "abroad", "town"]);
  assert.ok(first.supplements.every((part) => part.eventId === "shore"));
  assert.deepEqual(first.supplements[2].countries, ["Bland"]);
  assert.equal(first.supplements[2].standfirst, "A closed port");
  assert.equal(first.supplements[3].standfirst, "Brook");
  options.world.person.town = "Another town";
  const hidden = { ...first.supplements[0], eventId: "sealed", text: "Confidential." };
  const saved = normalizeNewspaper({ editions: [{ ...first, supplements: [...first.supplements, hidden] }] });
  assert.deepEqual(saved.editions[0], first);
  assert.equal(editionFrom(null, news, options).supplements[0].headline, front.title);
  const home = [event("only", "2026-06-02", { places: ["country: Aland"] })];
  const tool = buildNewspaperRequest(home, { player }).tool;
  assert.ok(!tool.schema.properties.town && !tool.schema.properties.abroad);
  assert.equal(editionFrom(readNewspaper({ letter: { ...item, event: 8 }, town: item, abroad: item }, home), home, about).supplements, undefined);
});
const world = { countryStats: { Aland: { stability: 50, economy: { gdpGrowth: 2, inflation: 30, unemployment: 7 } } } };
const about = { world, player, date: "2026-08-31", startDate: "2026-07-15", round: 2 };
const paperOf = (list = events, extra = {}) => withEdition(null, editionFrom(null, newsSince(list, null, { player }), { ...about, ...extra }), { name: "The Aland Herald", motto: "Read by all" });

test("the news is what no edition has printed yet, the weightiest first", () => {
  assert.deepEqual(newsSince(events, null, { player }).slice(0, 3).map(({ id }) => id), ["e", "b", "c"]);
  const paper = paperOf();
  assert.deepEqual(newsSince(events, paper, { player }), []);
  assert.deepEqual(newsSince([...events, event("i", "2026-09-04")], paper, { player }).map(({ id }) => id), ["i"]);
  assert.deepEqual(newsSince([event("j", "2020-01-01"), event("i", "2026-09-04")], paperOf([event("i0", "2026-08-30")]), { player }).map(({ id }) => id), ["i"], "what came long before the last edition is not news");
  assert.ok(!newsSince(events, null, { player, hidden: new Set(["e"]) }).some(({ id }) => id === "e"), "nor what the player has not been shown");
});

test("an edition comes out once a season, or for something extraordinary, and never for a quiet day", () => {
  const due = (list, date, paper = null) => editionDue(list, paper, { player, date, startDate: "2026-07-15" });
  assert.equal(due(events, "2026-08-31"), "");
  assert.equal(due(events, "2026-10-20"), "season");
  assert.equal(due(events.slice(0, 2), "2026-12-31"), "", "two small events fill no page");
  const fall = event("x", "2026-08-25", { impacts: { politicalActorOps: [{ op: "form-coalition", polityKey: "Aland", argsJson: "{}" }] } });
  assert.equal(due([...events, fall], "2026-08-31"), "special");
  assert.equal(due([...events, { ...fall, impacts: { politicalActorOps: [{ op: "form-coalition", polityKey: "Bland" }] } }], "2026-08-31"), "", "another country's government is no special edition here");
  assert.equal(due([...events, fall], "2026-08-31", paperOf([...events, fall])), "", "it is printed once");
});

test("without a word of a model's the page is set from the events", () => {
  const { editions: [edition], name } = paperOf();
  assert.deepEqual([name, edition.number, edition.lead.headline, edition.stories.length, edition.briefs.length], ["The Aland Herald", 1, "Title e", 2, 4]);
  assert.deepEqual(edition.figures.find(({ what }) => what === "inflation"), { what: "inflation", now: 30 });
  const ids = [edition.lead, ...edition.stories, ...edition.briefs].map(({ eventId }) => eventId);
  assert.equal(new Set(ids).size, ids.length, "nothing is told twice on a page");
  assert.equal(setEdition([event("only", "2026-08-01")]).stories.length, 0);
});

test("what is written goes over it, each part of an event there was, and figures say how they moved", () => {
  const news = newsSince(events, null, { player });
  const { tool, systemPrompt } = buildNewspaperRequest(news, { player, date: "2026-08-31" });
  assert.ok("paper" in tool.schema.properties && "brief4" in tool.schema.properties);
  assert.match(systemPrompt, /leading newspaper of Aland/);
  const story = (number, headline) => ({ event: number, headline, text: `${headline} is told here, at some length.` });
  const written = readNewspaper({ paper: { name: "La Verdad", motto: "Cada día" }, lead: { ...story(1, "The Harbour Burns"), standfirst: "Nobody knows why." }, story2: story(1, "Told again"), story3: story(3, "Bread Is Dearer"), brief1: { event: 99, text: "Of nothing." }, brief2: { event: 5, text: "Rain in the north." }, quote: { words: "We saw it from the hill.", who: "a fisherman" }, opinion: { title: "Too late", text: "The government slept." } }, news);
  const first = withEdition(null, editionFrom(written, news, about), written);
  const [edition] = first.editions;
  assert.deepEqual([first.name, edition.lead.headline, edition.lead.countries, edition.stories.map(({ headline }) => headline), edition.briefs[0].text, edition.briefs.length], ["La Verdad", "The Harbour Burns", ["Aland"], ["Bread Is Dearer", "Title b"], "Rain in the north.", 4]);
  const later = { ...world, countryStats: { Aland: { stability: 44, economy: { gdpGrowth: 2, inflation: 33 } } } };
  const next = editionFrom(null, [event("z", "2026-11-01")], { ...about, world: later, paper: first, date: "2026-11-05" });
  assert.deepEqual([next.number, next.from, next.figures.find(({ what }) => what === "inflation")], [2, "2026-08-31", { what: "inflation", now: 33, was: 30 }]);
  assert.equal("paper" in buildNewspaperRequest(news, { player, name: "La Verdad" }).tool.schema.properties, false, "its name is asked once");
});

test("the last editions are kept with the game, and an unfit one is not", () => {
  let paper = paperOf();
  for (let index = 0; index < 20; index += 1) paper = withEdition(paper, editionFrom(null, [event(`n${index}`, "2026-09-01")], { ...about, paper }));
  assert.deepEqual([paper.editions.length, paper.editions.at(-1).number], [EDITIONS_KEPT, 21]);
  assert.deepEqual(normalizeWorldState({ newspaper: paper }).newspaper, paper);
  assert.equal(normalizeNewspaper({ editions: [{ date: "2026-01-01" }] }), null);
  assert.equal(normalizeNewspaper(null), null);
});

test("a government report can be visible to the player without being public news", () => {
  const sealed = [{ audience: [player] }, { audience: player }, { classified: true }, { private: true }, { secret: true },
    { visibility: "restricted" }, { visibleTo: [] }, { hidden: true }, { secrecy: "covert" }];
  const mixed = event("coast", "2026-05-01", { audience: [], description: "The port has 96 berths. Confidential: file Cascade." });
  const reports = sealed.map((scope, index) => event("ref" + index, mixed.date, scope));
  const news = newsSince([...reports, mixed], null, { player });
  assert.deepEqual(news.map(item => [item.id, item.description]), [["coast", "The port has 96 berths."]]);
  assert.match(mixed.description, /Cascade/);
  const pledge = { ownerCode: player, summary: "repair the ferry", targetDate: "2026-06-01", tags: ["campaign pledge"], status: "active", eventIds: ["vote"] };
  const vote = event("vote", "2026-04-03", { kind: "domestic", description: "The winning party will repair the ferry.", audience: [player] });
  assert.equal(editionFrom(null, news, { player, date: "2026-06-15", world: { projects: [pledge] }, published: [vote] }).supplements, undefined);
});

/*! Open Historia — tests of the local model's second question © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localConsequences.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalConsequencesRequest, dropTrailingPosts, forLocalModel, localEventLimit, localSkipNote, mergeLocalConsequences, sameStory, withLimits, withoutRetold } from "./localConsequences.js";
import { JUMP_FORWARD_TOOL, foldJumpTool } from "./gameplaySchemas.js";
import { applyDiplomaticUpdates, validateDiplomaticLedgerPayload } from "./nativeDiplomaticDirector.js";

const event = (title, extra = {}) => ({ date: "2016-03-08", title, description: `${title}.`, importance: "minor", ...extra });
const story = { events: [event("Talks open"), event("A defence treaty is signed"), event("Ground broken in Bariloche")], summary: "s", agreementUpdates: "none" };
const deal = (extra) => ({ event: 2, stage: "signed", kind: "mutual_defense", parties: ["Argentina", "Uruguay"], title: "River Plate Defence Treaty", terms: "Each defends the other.", ...extra });
const site = (extra) => ({ event: 3, name: "Bariloche Research Centre", kind: "research centre", city: "Bariloche", country: "Argentina", status: "under_construction", ...extra });
const countries = ["Argentina", "Uruguay", "Chile"];

test("trade disruptions keep the deal, dates, parties and source event without signing it again", () => {
  const record = { id: "river", type: "trade_economic", title: "River Grain Accord", parties: countries.slice(0, 2),
    status: "active", terms: "Each accepts duty-free wheat.", startedDate: "2015-12-10", sourceEventIds: ["original"] };
  const world = { agreements: [record], polityOverrides: Object.fromEntries(countries.map((name) => [name, { name }])) };
  for (const [stage, status] of [["suspended", "suspended"], ["terminated", "ended"]]) {
    const terms = `Argentina ${stage} the River Grain Accord with Uruguay.`;
    const events = [event(record.title, { id: "news", description: terms })];
    const entry = deal({ kind: record.type, stage, title: record.title, terms, event: 1 });
    const run = (change, options) => mergeLocalConsequences({ events }, { agreements: [{ ...entry, ...change }] },
      { countries, agreements: world.agreements, ...options }).payload;
    const candidate = run();
    assert.ok(candidate.agreementUpdates.startsWith("river~"));
    assert.equal(validateDiplomaticLedgerPayload(candidate, { world, allowNativeBinding: true }), "");
    const next = applyDiplomaticUpdates({ world, ...candidate, stopDate: "2016-03-30", round: 3 });
    assert.equal(next.agreements.length, 1);
    const [after] = next.agreements;
    assert.equal(after.status, status);
    assert.equal(after.terms, record.terms);
    assert.deepEqual(after.sourceEventIds, ["original", "news"]);
    assert.equal(after.lastUpdatedDate, events[0].date);
    assert.equal(run({ stage: "announced" }).agreementUpdates, "");
    assert.equal(run({ terms: "This sentence is not in the news." }).agreementUpdates, "");
    assert.equal(run({ parties: ["Chile", "Argentina"] }).agreementUpdates, "");
    assert.equal(run({}, { refused: [record.title] }).agreementUpdates, "");
    assert.equal(run({}, { agreements: [record, { ...record, id: "second" }] }).agreementUpdates, "");
  }
});

test("a signed treaty, a warmed relation and a building are written where the skip keeps them", () => {
  const { payload, added } = mergeLocalConsequences(story, {
    agreements: [deal()], relations: [{ event: 2, countryA: "Argentina", countryB: "Uruguay", change: "better", why: "The treaty." }], buildings: [site()],
  }, { countries, relations: [{ a: "Uruguay", b: "Argentina", score: 20 }] });
  assert.equal(payload.agreementUpdates, "river-plate-defence-treaty-2016~start~mutual_defense~Argentina,Uruguay~2~River Plate Defence Treaty~Each defends the other.");
  assert.equal(payload.relationUpdates, "Argentina~Uruguay~30~~2~The treaty.", "from the score on record");
  assert.deepEqual(payload.events[2].impacts.markerOps.map((op) => [op.op, op.kind, op.ownerCode, op.at]), [["build", "research centre", "Argentina", "city: Bariloche"]]);
  assert.equal(payload.events[1].importance, "major", "a defence treaty is no minor event");
  assert.deepEqual(added, { agreements: 1, relations: 1, buildings: 1, major: 1 });
  assert.equal(story.events[2].impacts, undefined, "the answer handed in is not touched");
});

test("talks, strangers to the map, repeats and what is already on record add nothing", () => {
  const none = (answer, known = {}) => mergeLocalConsequences(story, answer, { countries, ...known }).added;
  const nothing = { agreements: 0, relations: 0, buildings: 0, major: 0 };
  assert.deepEqual(none({ agreements: [deal({ stage: "talks" })] }), nothing);
  assert.deepEqual(none({ agreements: [deal({ parties: ["Uruguay", "international partners"] })] }), nothing);
  assert.deepEqual(none({ agreements: [deal()] }, { agreements: [{ type: "mutual_defense", status: "active", parties: ["Uruguay", "Argentina"] }] }), nothing);
  assert.deepEqual(none({ relations: [{ event: 1, countryA: "Argentina", countryB: "Chile", change: "unchanged", why: "x" }] }), nothing);
  assert.deepEqual(none({ buildings: [site()] }, { markers: [{ kind: "research_centre", name: "Bariloche Nuclear Centre" }] }), nothing);
  assert.equal(none({ buildings: [site(), site({ event: 1, name: "Another name" })] }).buildings, 1);
  assert.deepEqual(none({ agreements: [deal({ event: 9 })], buildings: [site({ event: 0 })] }), nothing);
  assert.deepEqual(none(null), nothing);
});

test("nobody called New Governor Name takes office", () => {
  const op = (name) => ({ op: "replace-leader", polityKey: "Argentina", argsJson: JSON.stringify({ office: "headOfCentralBank", leader: { name } }) });
  const ops = ["New Governor Name", "TBD", "[Name]", "Newton Name", "Federico Sturzenegger"].map(op);
  const { payload } = mergeLocalConsequences({ events: [event("A", { impacts: { politicalActorOps: ops } })] }, null);
  assert.deepEqual(payload.events[0].impacts.politicalActorOps, ops.slice(3));
});

test("a story already told is left out, a new step of it and the player's own order are not", () => {
  const prior = [event("Uruguayan Economy Shows Resilience Amid Regional Turmoil"), event("Chilean President Bachelet Visits Uruguay"), event("Argentine Infantry Brigade Deploys to Bahia Blanca")];
  const next = [
    event("Uruguayan Economy Shows Resilience Amid the Regional Turmoil"),
    event("Chilean President Bachelet Visits Buenos Aires"),
    event("Argentine Infantry Brigade Deploys to Bahia Blanca", { impacts: { actionIds: ["order-1"] } }),
    event("Uruguayan Central Bank Governor Resigns"),
    event("Uruguay's Central Bank Governor Resigns"),
  ];
  const { events, retold } = withoutRetold(next, prior);
  assert.deepEqual(events.map((entry) => entry.title), [next[1].title, next[2].title, next[3].title]);
  assert.deepEqual(retold, [next[0].title, next[4].title], "nor the same one twice in one period");
  assert.equal(withoutRetold([prior[0], prior[1]], prior).events.length, 2, "a period is never emptied");
  // An order some new event answers does not keep a copy that names it too.
  const orders = (title) => event(title, { impacts: { actionIds: ["order-1"] } });
  assert.deepEqual(withoutRetold([orders(prior[2].title), orders("Brigade Ambushed Outside Bahia Blanca"), event("Quake Hits Lima"), event("Coup Fails in Ankara")], prior).retold, [prior[2].title]);
  assert.equal(sameStory("Global climate summit in Paris sees leaders commit", "Global Climate Summit in Paris Sees Leaders Commit"), true);
  assert.match(localSkipNote("Argentina"), /At most two of them are about Argentina/);
});

test("what the skip recorded itself stands", () => {
  const own = "pact~start~mutual_defense~Argentina,Uruguay~2~Pact~Terms";
  const { payload } = mergeLocalConsequences({ ...story, agreementUpdates: own }, { agreements: [deal()] }, { countries });
  assert.equal(payload.agreementUpdates, own);
});

test("the question names every event, and what is already on record", () => {
  const { userMessage, systemPrompt, tool } = buildLocalConsequencesRequest(story.events, { player: "Argentina", agreements: [{ title: "Old Pact", parties: ["Chile", "Uruguay"], status: "active" }, { title: "Dead Pact", parties: ["Chile"], status: "ended" }] });
  assert.match(userMessage, /^1\. 2016-03-08 Talks open[\s\S]*3\. 2016-03-08 Ground broken/);
  assert.match(systemPrompt, /Old Pact/);
  assert.doesNotMatch(systemPrompt, /Dead Pact/);
  assert.equal(tool.schema.properties.agreements.items.properties.event.maximum, 3);
});

test("a skip asked of a local model is bounded, and says where things happen", () => {
  const { events } = forLocalModel(JUMP_FORWARD_TOOL, 30).schema.properties;
  assert.equal(events.maxItems, 14);
  assert.ok(events.items.required.includes("places"));
  // No list and no text is left without an end.
  const open = [];
  (function walk(node, path) {
    if (Array.isArray(node)) { node.forEach((entry, index) => walk(entry, `${path}[${index}]`)); return; }
    if (!node || typeof node !== "object") return;
    if ((node.type === "array" && !node.maxItems) || (node.type === "string" && !node.enum && !node.maxLength)) open.push(path);
    for (const [key, value] of Object.entries(node)) if (value && typeof value === "object") walk(value, `${path}.${key}`);
  })(forLocalModel(JUMP_FORWARD_TOOL, 30).schema, "$");
  assert.deepEqual(open, []);
  assert.equal(forLocalModel(JUMP_FORWARD_TOOL, 30).schema.properties.storylineUpdates, undefined, "asked for on their own (localStorylines.js)");
  assert.ok(JUMP_FORWARD_TOOL.schema.properties.storylineUpdates);
  assert.equal(forLocalModel(JUMP_FORWARD_TOOL, 30).schema.properties.events.items.properties.impacts.properties.politicalActorOps, undefined, "asked for on their own (localHomeAffairs.js)");
  // What is prose has room to end its sentence. The history most of all: the
  // events it stands for are never shown to the model again.
  const { summary, events: { items } } = forLocalModel(JUMP_FORWARD_TOOL, 30).schema.properties;
  const { history } = withLimits(foldJumpTool(JUMP_FORWARD_TOOL, { history: true }).schema).properties;
  assert.equal(forLocalModel(JUMP_FORWARD_TOOL, 30, { most: 5 }).schema.properties.events.maxItems, 5);
  assert.equal(summary.maxLength, 1600);
  assert.equal(items.properties.description.maxLength, 1600);
  assert.equal(withLimits({ type: "object", properties: { body: { type: "string" } } }).properties.body.maxLength, 1600);
  const historyTexts = [];
  (function walk(node, key) {
    if (!node || typeof node !== "object") return;
    if (node.type === "string" && !node.enum) historyTexts.push([key, node.maxLength]);
    for (const [name, value] of Object.entries(node)) walk(value, name);
  })(history, "history");
  assert.ok(historyTexts.length >= 3);
  assert.deepEqual(historyTexts.filter(([, most]) => most !== 1600), []);
  assert.equal(JUMP_FORWARD_TOOL.schema.properties.events.maxItems, undefined, "the shared contract is not touched");
  assert.deepEqual([localEventLimit(1), localEventLimit(7), localEventLimit(365)], [5, 7, 16]);
  assert.deepEqual(dropTrailingPosts([event("A"), event("Social Media: B"), event("C"), event("Social Media: D")]).map((entry) => entry.title), ["A", "Social Media: B", "C"]);
});

test("those who sign together are on better terms, every two of them", () => {
  const pact = { events: [event("A trade pact is signed in Lima")], summary: "s" };
  const scores = ({ payload }) => Object.fromEntries(payload.relationUpdates.split("\n").filter(Boolean).map((line) => { const [a, b, score] = line.split("~"); return [`${a}-${b}`, Number(score)]; }));
  const signed = { agreements: [{ event: 1, stage: "signed", kind: "trade_economic", parties: ["Peru", "Ecuador", "Chile"], title: "Pacific Trade", terms: "t" }] };
  assert.deepEqual(scores(mergeLocalConsequences(pact, signed, { relations: [{ a: "Peru", b: "Chile", score: 40 }] })), { "Peru-Ecuador": 25, "Ecuador-Chile": 25 });
  // One the events moved is left where they put it.
  const cold = { ...signed, relations: [{ event: 1, countryA: "Peru", countryB: "Ecuador", change: "worse", why: "a dispute" }] };
  assert.equal(scores(mergeLocalConsequences(pact, cold, { relations: [] }))["Peru-Ecuador"], -10);
});

test("joining a bloc is no alliance, and one written down as such is ended", () => {
  const blocs = [{ name: "Austral Pact", countries: ["Argentina", "Chile", "Paraguay"], defence: false }];
  const told = { events: [event("Paraguay's Congress ratifies the Austral Pact")], summary: "s" };
  const deal = (extra) => ({ agreements: [{ event: 1, stage: "signed", kind: "alliance", parties: ["Argentina", "Paraguay"], title: "Congress Ratification", terms: "Paraguay joins.", ...extra }] });
  assert.equal(mergeLocalConsequences(told, deal(), { blocs }).payload.agreementUpdates, "");
  assert.equal(mergeLocalConsequences(told, deal({ kind: "trade_economic", title: "Austral Pact Charter" }), { blocs }).payload.agreementUpdates, "");
  // An alliance with somebody outside it, or one in a pact that is for defence, is one.
  assert.match(mergeLocalConsequences(told, deal({ parties: ["Argentina", "Peru"] }), { blocs }).payload.agreementUpdates, /~start~alliance~/);
  assert.match(mergeLocalConsequences(told, deal(), { blocs: [{ ...blocs[0], defence: true }] }).payload.agreementUpdates, /~start~alliance~/);
  const agreements = [{ id: "bad", title: "Paraguayan Congress Ratification", type: "alliance", parties: ["Argentina", "Paraguay"], status: "active" }, { id: "good", title: "Defence League", type: "alliance", parties: ["Argentina", "Chile"], status: "active" }];
  assert.match(mergeLocalConsequences(told, null, { blocs, agreements }).payload.agreementUpdates, /^bad~end~alliance~Argentina,Paraguay~1~[^\n]*$/);
});

test("a ship is no place, and nothing stands that was refused", () => {
  const events = [{ title: "Navy Orders Frigates" }, { title: "Congress Rejects the Base" }, { title: "Shipyard Opens" }].map((event) => ({ ...event, description: "It happened." }));
  const built = (event, name) => ({ event, name, kind: "naval base", city: `City ${event}`, country: "Argentina", status: "planned" });
  const { added } = mergeLocalConsequences({ events }, { buildings: [built(1, "Two New Frigates"), built(2, "Naval Base of Ushuaia"), built(3, "Frigate Shipyard")] }, { refused: ["Congress Rejects the Base"] });
  assert.equal(added.buildings, 1);
});

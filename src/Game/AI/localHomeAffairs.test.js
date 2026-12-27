/*! Open Historia — tests of what events change inside a country, as a small model says it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localHomeAffairs.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalHomeAffairsRequest, mergeLocalHomeAffairs } from "./localHomeAffairs.js";
import { renderSchemaOutline } from "./schemaOutline.js";
import { applyPoliticalActorOperation, parsePoliticalArgs, validatePoliticalActorOperationShape } from "../../runtime/politicalActorOps.js";
import { getPoliticalProfile, normalizePoliticalActors } from "../../runtime/politicalActors.js";
import { mergeCountryStatPatch, withGrownEconomies } from "../../runtime/countryStats.js";

const sheet = { stability: 62, indices: { energyAutonomy: 72, internationalReputation: 45 }, economy: { gdp: 100000000000, gdpGrowth: 1.2, inflation: 28, unemployment: 8.4, publicDebt: 62.3, budgetBalance: -3.1 } };

test("the printed outline shares only identical figure and support objects, keeping the response schema whole", () => {
  const countries = ["North", "South", "West", "East", "Centre"].map((name) => ({ name, sheet, parties: [{ name: "Union", governs: true, support: 30 }] }));
  const { schema } = buildLocalHomeAffairsRequest([event("A"), event("B")], { player: "North", countries }).tool;
  const before = structuredClone(schema);
  const outline = renderSchemaOutline(schema);
  assert.deepEqual(schema, before);
  const forms = Object.values(schema.properties.figures.properties).flatMap((state) => Object.keys(state.properties));
  assert.equal(outline.match(/: FigureChange,/g).length, forms.length);
  assert.equal(outline.match(/: SupportChange,/g).length, 5);
  assert.equal(outline.match(/0 for unchanged/g).length, 2);
  for (const name of [...forms, ...countries.map((country) => country.name)]) assert.ok(outline.includes(JSON.stringify(name)));
  assert.match(outline, /"up a lot"/);
  assert.match(outline, /"loses a lot"/);
  assert.match(outline, /"event": integer 0\.\.2/);
  const changed = before.properties.figures.properties.North.properties;
  changed.inflation = { ...changed.inflation, description: "Different instructions" };
  assert.doesNotMatch(renderSchemaOutline(before), /FigureChange/);
});
const event = (title) => ({ date: "2016-08-10", title, description: `${title}.`, importance: "minor" });
const worldOf = () => ({ politicalActors: normalizePoliticalActors({ schemaVersion: 2, byPolity: { Spain: {
  polityKey: "Spain", name: "Spain", goals: ["Keep the euro"], government: { form: "Constitutional monarchy" },
  parties: [{ id: "pp", name: "People's Party", shortName: "PP", support: { percent: 40 } }, { id: "psoe", name: "Socialist Party", shortName: "PSOE", support: { percent: 60 } }],
} } }) });

const figures = (moves, { country = "Argentina", ...options } = {}) => {
  const events = [event("Roads"), event("Refunds"), event("A visit")];
  const answer = { figures: { [country]: Object.fromEntries(Object.entries(moves).map(([figure, [goes, at]]) => [figure, { goes, event: at }])) }, events: {}, politics: [] };
  const { payload, added } = mergeLocalHomeAffairs({ events }, answer, { sheetOf: (name) => (name === "Argentina" ? sheet : null), ...options });
  return { stats: payload.events.map((entry) => entry.impacts.polityChanges?.map((change) => change.stats)), payload, added };
};

test("a figure goes from where it stands, by a little or a lot, on the event that moved it", () => {
  const { stats, payload, added } = figures({ "budget balance": ["down a little", 1], stability: ["up a little", 1], inflation: ["down a lot", 2], "energy autonomy": ["up a lot", 2], unemployment: ["unchanged", 0] });
  assert.deepEqual(stats, [[{ economy: { budgetBalance: "-3.4" }, stability: 64 }], [{ economy: { inflation: "22.1" }, indices: { energyAutonomy: 76 } }], undefined]);
  assert.deepEqual(payload.events[0].impacts.polityChanges[0].code, "Argentina");
  assert.equal(added.figures, 4);
  // As the game takes it.
  const next = mergeCountryStatPatch(sheet, stats[1][0]);
  assert.deepEqual([next.economy.inflation, next.economy.gdpGrowth, next.indices.energyAutonomy], [22.1, 1.2, 76]);
});

test("what is spent on the forces raises them, written as the change", () => {
  const armed = { ...sheet, military: { land: 52, sea: 48, air: 50, quality: 58, technology: 55 } };
  const { payload } = figures({ navy: ["up a lot", 1], "budget balance": ["down a little", 1] }, { sheetOf: () => armed });
  assert.deepEqual(payload.events[0].impacts.polityChanges, [{ operation: "update", code: "Argentina", military: { sea: 4 }, stats: { economy: { budgetBalance: "-3.4" } } }]);
  assert.equal(figures({ navy: ["up a lot", 1] }).added.figures, 0, "no figure, no change");
});

test("nothing moves without its event, past its limits, or in a country without figures", () => {
  assert.equal(figures({ stability: ["up a lot", 0], inflation: ["up a lot", 9], mood: ["up a lot", 1], unemployment: ["sideways", 1] }).added.figures, 0);
  assert.equal(figures({ stability: ["up a lot", 1] }, { country: "Peru" }).added.figures, 0);
  assert.equal(figures({ stability: ["up a lot", 1] }, { sheetOf: () => ({ ...sheet, stability: 98 }) }).stats[0][0].stability, 100);
});

const VOTE = "Spain votes: Pedro Sánchez is sworn in, Ana Ruiz stands down, and in Chile the New Majority and the Radical Party form a government";
const politics = (records, { world = worldOf(), support = {}, moves = {}, told = VOTE } = {}) => {
  const answer = { figures: moves, government_support: support, events: { event1: "election" }, politics: records.map((record) => ({ event: 1, ...record })) };
  const scratch = structuredClone(world);
  const { payload } = mergeLocalHomeAffairs({ events: [event(told)] }, answer, {
    sheetOf: () => sheet, actorOf: (name) => getPoliticalProfile(scratch, name),
    actorAfter: (name, operation) => { applyPoliticalActorOperation(scratch, operation); return getPoliticalProfile(scratch, name); },
  });
  const ops = payload.events[0].impacts.politicalActorOps ?? [];
  for (const { op, polityKey, argsJson } of ops) {
    const operation = { ...JSON.parse(argsJson), op, polityKey };
    assert.equal(validatePoliticalActorOperationShape(operation, { allowNativeDerived: false }), "");
    assert.equal(applyPoliticalActorOperation(world, operation).error, undefined);
  }
  return { ops: ops.map((entry) => entry.op), actor: (country) => getPoliticalProfile(world, country), event: payload.events[0] };
};
const shares = (actor) => Object.fromEntries(actor.parties.map((party) => [party.id, party.support?.percent]));

test("an election, a government and its leader are carried out as the game records them", () => {
  const { ops, actor, event: told } = politics([
    { change: "election_result", country: "Spain", parties: [{ party: "PSOE", percent: 90 }, { party: "People's Party", percent: 60 }, { party: "Nobody's Party", percent: 5 }] },
    { change: "new_government", country: "Spain", form: "Minority coalition", parties: ["Socialist Party", "People's Party"], next_election: "2020" },
    { change: "new_leader", country: "Spain", office: "head of government", person: "Pedro Sánchez" },
  ]);
  assert.deepEqual(ops, ["set-party-support", "set-party-support", "set-government", "form-coalition", "replace-leader"]);
  const spain = actor("Spain");
  assert.deepEqual([spain.government.form, spain.government.rulingPartyIds, spain.government.coalitionPartyIds, shares(spain)], ["Minority coalition", ["psoe"], ["pp"], { pp: 40, psoe: 60 }]);
  assert.equal(spain.government.headOfGovernment.name ?? spain.government.headOfGovernment, "Pedro Sánchez");
  assert.equal(told.importance, "major");
});

test("what the government wins the others lose, and it goes a little with how the country fares", () => {
  const world = () => { const own = worldOf(); own.politicalActors.byPolity.Spain.government.rulingPartyIds = ["pp"]; return own; };
  const after = (options) => shares(politics([], { world: world(), ...options }).actor("Spain"));
  assert.deepEqual(after({ support: { Spain: { goes: "gains a lot", event: 1 } } }), { pp: 45, psoe: 55 });
  assert.deepEqual(after({ support: { Spain: { goes: "unchanged", event: 0 } } }), { pp: 40, psoe: 60 });
  const crisis = { Spain: { "economic growth": { goes: "down a lot", event: 1 }, unemployment: { goes: "up a little", event: 1 } } };
  assert.deepEqual(after({ moves: crisis, support: { Spain: { goes: "unchanged", event: 0 } } }), { pp: 38.6, psoe: 61.4 });
  // Nobody governs on the record: nobody is praised or blamed.
  assert.deepEqual(politics([], { support: { Spain: { goes: "gains a lot", event: 1 } } }).ops, []);
  // Votes that were counted are not moved again.
  const voted = politics([{ change: "election_result", country: "Spain", parties: [{ party: "PP", percent: 52 }, { party: "PSOE", percent: 48 }] }], { world: world(), support: { Spain: { goes: "loses a lot", event: 1 } } });
  assert.deepEqual(shares(voted.actor("Spain")), { pp: 52, psoe: 48 });
});

test("a record at 180% is put right as it moves", () => {
  const world = worldOf();
  Object.assign(world.politicalActors.byPolity.Spain, { government: { rulingPartyIds: ["pp"] }, parties: [["pp", 90], ["psoe", 60], ["cs", 30]].map(([id, percent]) => ({ id, name: id, support: { percent } })) });
  const now = shares(politics([], { world, support: { Spain: { goes: "gains a little", event: 1 } } }).actor("Spain"));
  assert.ok(Object.values(now).reduce((sum, percent) => sum + percent, 0) <= 100);
  assert.equal(now.pp, 51.5);
});

test("a country with no parties on record is given those that govern, and can then be told of them", () => {
  const { ops, actor } = politics([{ change: "new_government", country: "Chile", form: "Coalition", parties: ["New Majority", "Radical Party"] }, { change: "party_ends", country: "Chile", party: "Radical Party" }]);
  assert.deepEqual(ops, ["create-party", "create-party", "set-government", "form-coalition", "dissolve-party"]);
  assert.deepEqual(actor("Chile").parties.map((party) => party.name), ["New Majority"]);
});

test("nobody takes office in an event that does not tell of it", () => {
  // A border war was read as a junta taking the player's government.
  const told = "Paraguay declares war after a border clash";
  assert.deepEqual(politics([
    { change: "new_government", country: "Spain", form: "Military Junta", parties: ["Socialist Party"] }, { change: "new_leader", country: "Spain", office: "head of state", person: "Juan Perez" },
    { change: "new_party", country: "Spain", party: "War Party", ideology: "Militarism" },
  ], { told }).ops, []);
  assert.deepEqual(politics([{ change: "new_leader", country: "Spain", office: "head of state", person: "Juan Perez" }], { told: "General Perez takes power in Madrid" }).ops, ["replace-leader"]);
});

test("somebody left for later takes no office, and what is there already is not founded", () => {
  assert.deepEqual(politics([
    { change: "new_leader", country: "Spain", office: "head of state", person: "New Governor Name" },
    { change: "new_leader", country: "Spain", office: "head of the central bank", person: "Ana Ruiz" },
    { change: "party_ends", country: "Spain", party: "Nobody's Party" },
    { change: "new_party", country: "Spain", party: "PSOE", ideology: "Social Democracy" },
    { change: "something", country: "Spain" },
  ]).ops, []);
});

test("the question shows the figures and parties it asks after, and nothing in it is without an end", () => {
  const { tool, systemPrompt } = buildLocalHomeAffairsRequest([event("A"), event("B")], { player: "Argentina", ideologies: ["Social Democracy"], countries: [{ name: "Argentina", sheet, parties: [{ name: "Civic Coalition", support: 21, governs: true }] }, { name: "Spain", sheet, parties: [] }] });
  assert.match(systemPrompt, /- Argentina: economic growth 1\.2, inflation 28,/);
  assert.match(systemPrompt, /- Argentina: Civic Coalition 21% \(governs\)/);
  // Every figure of the player's country is asked after, and what a period's news moves of the others'.
  const { figures: asked, government_support: support } = tool.schema.properties;
  assert.deepEqual([asked.required, Object.keys(asked.properties.Argentina.properties).length, asked.properties.Spain.required], [["Argentina", "Spain"], 8, ["economic growth", "inflation", "budget balance", "stability"]]);
  assert.deepEqual(support.required, ["Argentina"]);
  const bare = buildLocalHomeAffairsRequest([event("A")]).tool.schema;
  assert.deepEqual(bare.required, ["events", "politics"]);
  const open = [];
  (function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if ((node.type === "array" && !node.maxItems) || (node.type === "string" && !node.enum && !node.maxLength)) open.push(path);
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  })(tool.schema, "$");
  assert.deepEqual(open, []);
});

test("a bracket or a comma after an operation's arguments does not lose them", () => {
  // As Qwen3.5 9B wrote them.
  const args = { perceptions: { Uruguay: { threat: 10, note: 'a "} brace' } } };
  for (const after of ["", ",", "}", "}],", " }}"]) assert.deepEqual(parsePoliticalArgs(JSON.stringify(args) + after), args);
  for (const broken of ["", "nonsense", '{"a":1} and more', '{"a":']) assert.throws(() => parsePoliticalArgs(broken));
});

test("an economy grows by the time that passes, its people's share with it", () => {
  const components = [{ geography: "Argentina", group: "core", population: 40000000, gdpPerCapita: 2500 }];
  const world = { countryStats: { Argentina: { ...sheet, territorialComponents: components, economy: { ...sheet.economy, gdpGrowth: 4 } }, Peru: { stability: 5 } } };
  const year = withGrownEconomies(world, 365.25).countryStats.Argentina;
  assert.equal(Math.round(year.economy.gdp / 1e8), 1040);
  assert.equal(Math.round(year.economy.gdpPerCapita), 2600);
  // Day by day comes to the same.
  let daily = world;
  for (let day = 0; day < 365; day += 1) daily = withGrownEconomies(daily, 1);
  assert.ok(Math.abs(daily.countryStats.Argentina.economy.gdp / 1.04e11 - 1) < 0.002);
  assert.equal(withGrownEconomies({ countryStats: { Peru: { stability: 5 } } }, 30).countryStats.Peru.stability, 5);
  assert.equal(world.countryStats.Argentina.territorialComponents[0].gdpPerCapita, 2500, "the world handed in is not touched");
});

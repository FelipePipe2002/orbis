/*! Open Historia — a scenario's bundle given the state of the world on its first day © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Usage:
//   node scripts/presets/enrich-scenario.mjs <unpacked-bundle-folder> <world.data.mjs> <out.json>
//
// Takes a scenario exported from the Workshop (its zip, unpacked: scenario.json
// and assets/), and a data module such as modern-day-2026.data.mjs, and writes a
// bundle the game imports, with the institutions, treaties, relations, wars and
// open crises of that day. The map, the briefing and everything else stay the
// author's: the scenario's description names them and its licence.
// Refuses a country the scenario does not have, and never touches a library.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Legislative snapshots may include parties whose position is unknown. Keep
// their full support basis and leave their alignment unset.
export const scenarioPolitics = (data) => ({ ...data.legislatures, ...data.politics });

// The scenario's scripted events with what the data says of them: some left out, some
// put right, what each needs (src/runtime/futureEvents.js), and more.
export const plannedEvents = (events, data) => {
  const own = events.filter((entry) => !data.scriptedAdded.some((added) => added.id === entry.id) && !data.scriptedLeftOut.some((pattern) => pattern.test(entry.text)))
    .map((entry) => data.scriptedCorrections.reduce((said, [was, is]) => ({ ...said, title: said.title.replace(was, is), text: said.text.replace(was, is) }), entry))
    .map((entry) => { const needs = data.scriptedNeeds.find(([pattern]) => pattern.test(entry.text))?.[1]; return needs ? { ...entry, needs } : entry; });
  return [...own, ...data.scriptedAdded].sort((a, b) => a.date.localeCompare(b.date));
};

const asProgram = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (asProgram) await main();
async function main() {
const [folder, dataFile, out] = process.argv.slice(2);
if (!folder || !dataFile || !out) { console.error("Usage: node scripts/presets/enrich-scenario.mjs <unpacked-bundle-folder> <world.data.mjs> <out.json>"); process.exit(2); }

const bundle = JSON.parse(fs.readFileSync(path.join(folder, "scenario.json"), "utf8"));
const data = await import(pathToFileURL(path.resolve(dataFile)).href);
const { world, game } = bundle.data;
if (game.startDate !== data.startDate) { console.error(`The data is of ${data.startDate}, the scenario begins on ${game.startDate}.`); process.exit(1); }

const countries = new Set(Object.keys(world.polityOverrides ?? {}));
const politics = scenarioPolitics(data);
const unknown = new Set([
  ...data.institutions.flatMap((institution) => institution.members.map((member) => member.polity)), ...data.agreements.flatMap((agreement) => agreement.parties),
  ...data.relations.flatMap(({ a, b }) => [a, b]), ...data.wars.flatMap((war) => [...war.sideA, ...war.sideB]), ...data.crises.flatMap((crisis) => crisis.participants), ...Object.keys(politics), ...Object.keys(data.almanac ?? {}).filter((name) => !(data.lands ?? []).includes(name)),
].filter((name) => !countries.has(name)));
if (unknown.size) { console.error(`Not in the scenario: ${[...unknown].join(", ")}`); process.exit(1); }

const slug = (value) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
world.institutions = { schemaVersion: 1, ledgerVersion: 1, byId: Object.fromEntries(data.institutions.map((institution) => [institution.id, { status: "active", ...institution }])) };
if (data.rotatingSeats?.length) world.rotatingSeats = data.rotatingSeats;
world.agreements = data.agreements.map((agreement) => ({ id: `treaty-${slug(agreement.title)}`, lastUpdatedDate: agreement.startedDate, ...agreement }));
world.scenarioFronts = data.fronts ?? [];
if (data.almanac) world.almanac = Object.fromEntries(Object.entries(data.almanac).map(([name, entry]) => [name, { ...entry, date: data.startDate }]));
world.politicalActors = { ...world.politicalActors, byPolity: { ...world.politicalActors?.byPolity, ...Object.fromEntries(Object.entries(politics).map(([name, actor]) => [name, { polityKey: name, name, ...actor }])) } };
const from = (ref) => (data.sources[ref] ? { sourceEventRefs: data.sources[ref] } : {});
world.prehistory = {
  version: 1, prompt: "", summary: data.summary, events: data.events,
  updates: {
    warUpdates: [], agreementUpdates: [], puppetUpdates: [], storylineUpdates: [],
    relationUpdates: data.relations.map(({ a, b, score }) => ({ a, b, score, status: "", summary: "" })),
    canonicalUpdates: [...data.wars.map((war) => ({ kind: "war", ...war, ...from(war.ref) })), ...data.crises.map((crisis) => ({ kind: "storyline", status: "active", ...crisis, ...from(crisis.ref) }))],
  },
};
for (const [was, is] of data.corrections) {
  if (!world.startingTimelineText.includes(was)) { console.error(`The briefing no longer says: ${was.slice(0, 80)}`); process.exit(1); }
  world.startingTimelineText = world.startingTimelineText.replace(was, () => is);
}
const direction = bundle.scenario.features?.worldDirection;
if (direction?.scriptedEvents) direction.scriptedEvents = plannedEvents(direction.scriptedEvents, data);
const credit = "Map, borders and briefing by DarknightK197 (CC BY 4.0), changed: alliances, treaties, relations, wars and crises added, some facts corrected.";
if (!bundle.scenario.description.includes(credit)) bundle.scenario.description = `${bundle.scenario.description}\n\n${credit}`;
bundle.scenario.name = "Modern Day 2026";
bundle.scenario.id = "modern-day-2026";

// The assets travel inside the one file.
for (const asset of Object.values(bundle.assets)) {
  if (asset?.mode !== "file") continue;
  const bytes = fs.readFileSync(path.join(folder, asset.file));
  Object.assign(asset, { mode: "embedded", ...(asset.format === "json" ? { data: JSON.parse(bytes.toString("utf8")) } : { encoding: "base64", data: bytes.toString("base64") }) });
  delete asset.file;
}
fs.writeFileSync(out, JSON.stringify(bundle));
console.log(`${out}: ${data.institutions.length} institutions, ${data.agreements.length} treaties, ${data.relations.length} relations, ${data.wars.length} wars, ${data.crises.length} crises, ${data.events.length} events; ${direction?.scriptedEvents?.length ?? 0} scripted events kept.`);
}

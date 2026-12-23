/*! Open Historia — the figures of countries nobody has looked at yet, asked many at a time © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/almanac.test.js
//
// What runtime/almanac.js keeps, asked of any model: twenty-five countries to a
// request, five numbers each, in millions and billions so that no zeros are lost.

const text = (value, max = 200) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const ALMANAC_TASK = "almanac";
export const ALMANAC_BATCH = 25;

const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const figure = (description) => ({ type: "number", description });

// `known`: [{ name, population, gdp }], a few countries whose figures are settled, for the scale.
export const buildAlmanacRequest = (countries, { date = "", era = "", rules = "", known = [] } = {}) => ({
  tool: {
    name: "submit_almanac", description: "Five figures of each country.",
    schema: record(Object.fromEntries(countries.map((name, index) => [`country${index + 1}`, record({
      people: figure("How many people live there, in millions."),
      economy: figure("What its economy produces in a year, in billions of euros."),
      growth: figure("By how many per cent a year that grows, or shrinks."),
      stability: figure("How firmly it is governed and how quiet it is, 0 to 100: 90 a calm old state, 50 a country under strain, 10 one in civil war."),
      reputation: figure("How the rest of the world thinks of it, 0 to 100."),
    }, text(name, 80))]))),
  },
  systemPrompt: [
    "You compile an almanac of countries for a strategy game that ranks them against each other: estimates a reference book of that year would give, in the right order of size. Every country has its own figures.",
    date ? `The day is ${text(date, 20)}${era ? ` (${text(era, 60)})` : ""}. Figures are of that year, not of today.` : "",
    text(rules, 600) ? `This world: ${text(rules, 600)}` : "",
    known.length ? `Settled already, for the scale:\n${known.slice(0, 8).map((entry) => `- ${text(entry.name, 80)}: ${Math.round(entry.population / 1e5) / 10} million people, economy ${Math.round(entry.gdp / 1e9)} billion euros`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: countries.map((name, index) => `country${index + 1}: ${text(name, 80)}`).join("\n"),
});

// { [country]: entry } as withAlmanac takes them; a country without people or economy is left out.
export const readAlmanac = (answer, countries) => Object.fromEntries(countries.flatMap((name, index) => {
  const said = answer?.[`country${index + 1}`];
  const [people, economy] = [Number(said?.people), Number(said?.economy)];
  if (!(people > 0) || !(economy > 0)) return [];
  // (Written out in full by a model that did not heed the unit.)
  const population = people > 1e5 ? people : people * 1e6;
  const gdp = economy > 1e7 ? economy : economy * 1e9;
  return [[name, { population: Math.round(population), gdp: Math.round(gdp), growth: Number(said.growth), stability: Number(said.stability), reputation: Number(said.reputation) }]];
}));

/*! Open Historia — the statistics every country of a scenario begins with © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/GameUI/scenarioStartingStats.test.js
//
// "maybe we could edit preset creation to be able to fill stats for each country,
// since in the preset we can set up the stats we want to have" (a player,
// 2026-12-23). The Stats section of the Scenario Editor says which statistics a
// scenario has; ScenarioStartingStatsPanel.jsx fills them in for each country, by
// hand, from a spreadsheet, or by the AI for those that have none. They are kept in
// world.almanac (runtime/almanac.js), which a country's first sheet is made from.
//
// Pure, and loads in plain Node.

import { FIGURE_OF_STAT, almanacEntry, normalizeAlmanac } from "../../runtime/almanac.js";
import { flattenStatSheetRows } from "../../runtime/statIndexDefinitions.js";
import { scenarioMilitaryRoster } from "./scenarioMilitary.js";

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const fold = (value) => clean(value).toLowerCase();
const mark = (key, label, description) => ({ key, label, group: "Out of 100", minimum: 0, maximum: 100, description });
const PEOPLE = Object.freeze({ key: "population", label: "People (millions)", group: "People and economy", scale: 1e6, minimum: 0.0001, maximum: 1e6, needed: true, description: "How many people live there, in millions." });
const ECONOMY = Object.freeze({ key: "gdp", label: "Economy (billions)", group: "People and economy", scale: 1e9, minimum: 0.0001, maximum: 1e8, needed: true, description: "What its economy produces in a year, in billions of euros." });
const BUDGET = [
  { key: "debt", label: "Public debt (% of economy)", group: "People and economy", minimum: 0, maximum: 1000, description: "Public debt, in per cent of a year's economy." },
  { key: "balance", label: "Budget balance (%)", group: "People and economy", minimum: -100, maximum: 100, description: "Its budget's balance in per cent of the economy: a deficit is below 0." },
];
const word = (key, label, description) => ({ key, label, group: "State", text: true, description });

// The rows of the standard sheet.
export const STANDARD_ROWS = Object.freeze([
  PEOPLE, ECONOMY,
  { key: "growth", label: "Growth (% a year)", group: "People and economy", minimum: -60, maximum: 60, description: "By how many per cent a year its economy grows, or shrinks." },
  { key: "inflation", label: "Inflation (%)", group: "People and economy", minimum: -50, maximum: 100000, description: "By how many per cent prices rise in a year." },
  { key: "unemployment", label: "Unemployment (%)", group: "People and economy", minimum: 0, maximum: 100, description: "How many per cent of those who seek work have none." },
  ...BUDGET,
  { key: "agriculture", label: "Agriculture (% of economy)", group: "People and economy", minimum: 0, maximum: 100, description: "The share of its economy that farming makes, in per cent." },
  { key: "industry", label: "Industry (% of economy)", group: "People and economy", minimum: 0, maximum: 100, description: "The share industry, mines and building make, in per cent. Services make the rest." },
  mark("stability", "Stability", "How firmly it is governed and how quiet it is, 0 to 100: 90 a calm old state, 50 a country under strain, 10 one in civil war."),
  mark("reputation", "Reputation", "How the rest of the world thinks of it, 0 to 100."),
  mark("sovereignty", "Sovereignty", "How free it is to act without asking another power, 0 to 100."),
  mark("food", "Food autonomy", "How far it feeds itself, 0 to 100."),
  mark("energy", "Energy autonomy", "How far it meets its own need of energy, 0 to 100."),
  mark("independence", "Economic independence", "How far its economy stands on its own, 0 to 100."),
  mark("security", "Internal security", "How safe it is from crime, revolt and terror, 0 to 100."),
  word("capital", "Capital", "Its capital city."), word("continent", "Continent", "The continent it lies on."), word("currency", "Currency", "The name of its money."),
  word("government", "Government", "Its form of government, in a few words."), word("leader", "Leader", "The name of the person who governs it on that day."),
]);
// Of a scenario's own sheet, those the game works out itself.
const WORKED_OUT = new Set(["gdpPerCapita", "servicesShare"]);

// What there is to fill in for each country: [{ key, label, group, text?, scale?, minimum?, maximum?, stat?, description }].
// A scenario with a sheet of its own has its own values, and under them the four figures wars and rankings are reckoned with.
export const startingRows = (definition) => {
  if (!definition?.custom) return STANDARD_ROWS;
  const own = flattenStatSheetRows(definition).filter((row) => !WORKED_OUT.has(row.key) && !["population", "gdp", "debt", "balance"].includes(FIGURE_OF_STAT[row.key]));
  const base = [PEOPLE, ECONOMY, ...BUDGET].map((row) => ({ ...row, group: "What wars and rankings are reckoned with" }));
  const taken = new Set([...base.map((row) => row.key), ...Object.values(FIGURE_OF_STAT)]);
  return [
    ...base,
    // (`stat`: its key on the scenario's own sheet, where that is no figure of the standard one.)
    ...own.map((row) => ({ key: FIGURE_OF_STAT[row.key] ?? (taken.has(row.key) ? `own${row.key}` : row.key), label: row.label, group: row.sectionLabel, minimum: row.minimum, maximum: row.maximum, ...(FIGURE_OF_STAT[row.key] ? {} : { stat: row.key }), description: row.description || `${row.label}, as this world measures it.` })),
  ];
};

// The countries of a scenario, by name.
export const startingRoster = (world) => scenarioMilitaryRoster(world ?? {}).filter((entry) => !entry.group).map((entry) => ({ key: entry.key, name: entry.name })).sort((a, b) => a.name.localeCompare(b.name));

const round = (value) => Number(Number(value).toPrecision(12));
// A country's figures as they are shown and typed: { [row key]: number | string }, without those it has not.
export const shownFigures = (almanac, country, rows) => {
  const entry = almanacEntry(almanac, country);
  return Object.fromEntries(rows.flatMap((row) => {
    const value = row.stat ? entry?.stats?.[row.stat] : entry?.[row.key];
    return value === undefined || value === null || value === "" ? [] : [[row.key, row.scale ? round(value / row.scale) : value]];
  }));
};
export const missingRows = (almanac, country, rows) => { const has = shownFigures(almanac, country, rows); return rows.filter((row) => has[row.key] === undefined); };

// What is typed in a field, read as its row wants it: a value, null for an empty field, undefined for something it cannot be.
export const readFigure = (row, typed) => {
  const text = clean(typed);
  if (!text) return null;
  if (row.text) return text.slice(0, 120);
  const value = Number(text.replace(/[%\s]/g, "").replace(/^([^.]*),([^,]*)$/, "$1.$2"));
  if (!Number.isFinite(value) || (Number.isFinite(row.minimum) && value < row.minimum) || (Number.isFinite(row.maximum) && value > row.maximum)) return undefined;
  return value;
};

// An almanac with figures written into it: { [country]: { [row key]: value as shown, null to clear } }.
//   only missing   those a country has already are left
export const withFigures = (almanac, figures, rows, { date = "", onlyMissing = false } = {}) => {
  const next = { ...normalizeAlmanac(almanac) };
  const byKey = new Map(rows.map((row) => [row.key, row]));
  for (const [country, values] of Object.entries(figures ?? {})) {
    const name = Object.keys(next).find((key) => fold(key) === fold(country)) ?? country;
    const entry = { ...next[name], stats: { ...next[name]?.stats } };
    for (const [key, value] of Object.entries(values ?? {})) {
      const row = byKey.get(key);
      if (!row || value === undefined) continue;
      const [place, at] = row.stat ? [entry.stats, row.stat] : [entry, key];
      if (value === null) delete place[at];
      else if (!onlyMissing || place[at] === undefined) place[at] = row.scale ? Math.round(value * row.scale) : value;
    }
    next[name] = { ...entry, date: entry.date || date };
  }
  return normalizeAlmanac(next);
};

// ---- a spreadsheet of it --------------------------------------------------------

const COUNTRY = "Country";
// `comma`: decimals are written with a comma where the reader's language does, and the cells are then parted by a semicolon, as Excel does there.
export const toSpreadsheet = (almanac, roster, rows, { comma = false } = {}) => {
  const part = comma ? ";" : ",";
  const cell = (value) => { const text = typeof value === "number" ? (comma ? String(value).replace(".", ",") : String(value)) : String(value ?? ""); return /[",;\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
  const line = (cells) => cells.map(cell).join(part);
  return `\uFEFF${[line([COUNTRY, ...rows.map((row) => `${row.label} [${row.key}]`)]), ...roster.map(({ key }) => { const has = shownFigures(almanac, key, rows); return line([key, ...rows.map((row) => has[row.key] ?? "")]); })].join("\r\n")}\r\n`;
};

const cellsOf = (text, part) => {
  const lines = [[""]];
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const sign = text[at];
    const line = lines.at(-1);
    if (quoted) {
      if (sign === '"' && text[at + 1] === '"') { line[line.length - 1] += '"'; at += 1; } else if (sign === '"') quoted = false; else line[line.length - 1] += sign;
    } else if (sign === '"') quoted = true;
    else if (sign === part) line.push("");
    else if (sign === "\n") lines.push([""]);
    else if (sign !== "\r") line[line.length - 1] += sign;
  }
  return lines.filter((line) => line.some((value) => value.trim()));
};

// { figures, countries, unknown, refused }: what a spreadsheet says, by country; the names that are no country of
// the scenario's; the cells that are not what their column holds. An empty cell changes nothing.
export const fromSpreadsheet = (text, roster, rows) => {
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const head = source.split(/\r?\n/, 1)[0];
  const part = ["\t", ";", ","].map((sign) => [sign, head.split(sign).length]).sort((a, b) => b[1] - a[1])[0][0];
  const [titles = [], ...lines] = cellsOf(source, part);
  const columns = titles.map((title) => {
    const said = clean(title);
    const key = /\[([^\]]+)\]\s*$/.exec(said)?.[1];
    return rows.find((row) => (key ? row.key === key : fold(row.label) === fold(said) || fold(row.key) === fold(said))) ?? null;
  });
  if (columns.slice(1).every((column) => !column)) throw new Error("No column of this file is one of the scenario's statistics. Save the spreadsheet from here first and fill that one in.");
  const known = new Map(roster.flatMap(({ key, name }) => [[fold(name), key], [fold(key), key]]));
  const [figures, unknown, refused] = [{}, [], []];
  for (const [name, ...cells] of lines) {
    const country = known.get(fold(name));
    if (!country) { if (clean(name)) unknown.push(clean(name)); continue; }
    const read = {};
    cells.forEach((cell, index) => {
      const row = columns[index + 1];
      const value = row ? readFigure(row, cell) : null;
      if (value === undefined) refused.push(`${country}: ${row.label} "${clean(cell)}"`);
      else if (value !== null) read[row.key] = value;
    });
    if (Object.keys(read).length) figures[country] = read;
  }
  return { figures, countries: Object.keys(figures).length, unknown, refused };
};

// ---- the AI fills in what nobody has ------------------------------------------------

export const FILL_TASK = "startingStats";
// (So many values to an answer, however many a country has.)
const VALUES_MOST = 110;
export const fillBatch = (almanac, roster, rows, tried = new Set()) => roster.filter(({ key }) => !tried.has(key) && missingRows(almanac, key, rows).length).slice(0, Math.max(1, Math.min(12, Math.floor(VALUES_MOST / Math.max(1, rows.length)))));

const strict = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
//   almanac   what is known already: told of each country, and of a few others for the scale
export const buildFillRequest = (countries, rows, almanac, { date = "", rules = "" } = {}) => {
  const told = (key) => Object.entries(shownFigures(almanac, key, rows)).map(([row, value]) => `${rows.find((one) => one.key === row).label} ${value}`).join(", ");
  const scale = Object.keys(almanac ?? {}).filter((name) => !countries.some(({ key }) => fold(key) === fold(name)) && missingRows(almanac, name, rows).length <= rows.length / 3).slice(0, 5);
  return {
    tool: {
      name: "submit_starting_stats", description: "The statistics of each country.",
      schema: strict(Object.fromEntries(countries.map(({ key, name }, index) => [`country${index + 1}`, strict(Object.fromEntries(missingRows(almanac, key, rows).map((row) => [`${row.key}`, {
        type: row.text ? "string" : "number", description: `${row.description}${!row.text && row.stat && Number.isFinite(row.minimum) && Number.isFinite(row.maximum) ? ` From ${row.minimum} to ${row.maximum}.` : ""}`,
      }])), clean(name).slice(0, 80))]))),
    },
    systemPrompt: [
      "You set up a strategy game: you give each country the statistics it begins with, as a reference book of that year would, in the right order of size beside the others. Every country has its own figures, and none is left at a round middle for want of thought.",
      date ? `The day is ${clean(date)}. Everything is of that year, not of today.` : "",
      clean(rules) ? `This world: ${clean(rules).slice(0, 1200)}` : "",
      scale.length ? `Settled already, for the scale:\n${scale.map((name) => `- ${name}: ${told(name)}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: countries.map(({ key, name }, index) => `country${index + 1}: ${name}${told(key) ? ` (known: ${told(key)})` : ""}`).join("\n"),
  };
};
export const readFillAnswer = (answer, countries, rows) => Object.fromEntries(countries.flatMap(({ key }, index) => {
  const said = answer?.[`country${index + 1}`];
  const read = Object.fromEntries(rows.flatMap((row) => {
    const value = readFigure(row, said?.[row.key]);
    return value === null || value === undefined ? [] : [[row.key, value]];
  }));
  return Object.keys(read).length ? [[key, read]] : [];
}));

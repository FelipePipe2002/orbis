/*! Orbis — dated celebrations and school breaks, AGPL-3.0-or-later (see LICENSE). */
import { YEARLY } from "./castProfile.js";
import { addGameDays, compareGameDates, formatGameDate, isGameDate, normalizeGameDate, parseGameDate, shiftGameYear } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const words = value => publicText(value).normalize("NFKC").toLowerCase().replace(/[’']/gu, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const names = row => [row.name, ...list(row.aliases)].map(words).filter(Boolean);
const includes = (span, day) => compareGameDates(span.from, day) <= 0 && compareGameDates(day, span.to) <= 0;

// A scenario's own date and aliases take precedence, including dated
// observances that move each year. Never look for a feast in plot text.
const common = [
  { name: "Christmas", date: "12-25", aliases: ["Christmas Day", "Xmas"] },
  { name: "New Year’s Day", date: "01-01", aliases: ["New Year", "New Years"] },
  { name: "Halloween", date: "10-31" },
];
const regional = {
  GB: [{ name: "Boxing Day", date: "12-26" }],
  US: [{ name: "Independence Day", date: "07-04", aliases: ["Fourth of July"] }],
  CA: [{ name: "Canada Day", date: "07-01" }, { name: "Boxing Day", date: "12-26" }],
};
const countries = { "united kingdom": "GB", britain: "GB", uk: "GB", "united states": "US", "united states of america": "US", usa: "US", canada: "CA" };
function holidays(life) {
  const region = String(life?.calendar?.locale || "").match(/[-_]([a-z]{2})$/iu)?.[1]?.toUpperCase()
    || countries[words(life?.country)] || life?.country;
  const defaults = [...common, ...list(regional[region])];
  const authored = list(life?.calendar?.holidays).filter(row => publicRecord(row) && words(row.name)
    && (YEARLY.test(row.date) ? isGameDate("2000-" + row.date) : isGameDate(row.date)));
  const taken = new Set(authored.flatMap(names));
  const overrides = authored.map(row => {
    const key = names(row);
    const match = defaults.find(one => names(one).some(name => key.includes(name)));
    return match ? { ...row, aliases: [...list(row.aliases), ...names(match)] } : row;
  });
  return [...overrides, ...defaults.filter(row => !names(row).some(name => taken.has(name)))];
}

function breaks(life) {
  const authored = list(life?.calendar?.breaks).filter(row => publicRecord(row) && words(row.name));
  if (authored.length || !life?.stages) return authored;
  // Earlier school presets repeat the closure on the recurring scenes.
  // One withdrawn lesson is not enough to close the whole school.
  const scenes = list(life.scenes).filter(publicRecord);
  const counts = new Map();
  for (const { skip } of scenes) {
    if (!Array.isArray(skip) || !YEARLY.test(skip[0]) || !YEARLY.test(skip[1])) continue;
    const key = skip.join("/");
    const count = (counts.get(key) ?? 0) + 1;
    if (count > 1 && count * 2 > scenes.length) return [{ name: "School break", from: skip[0], to: skip[1] }];
    counts.set(key, count);
  }
  return [];
}

// A recurring break can straddle New Year. A dated exception is a single
// span and must never be replayed the following year.
function spans(row, year) {
  const from = row.date ?? row.from, to = row.date ?? row.to;
  const name = publicText(row.name);
  if (isGameDate(from) && isGameDate(to) && compareGameDates(from, to) <= 0) {
    return [{ name, from: normalizeGameDate(from), to: normalizeGameDate(to) }];
  }
  if (!YEARLY.test(from) || !YEARLY.test(to)) return [];
  const on = (y, stamp) => formatGameDate({ year: y, month: Number(stamp.slice(0, 2)), day: Number(stamp.slice(3)) });
  return [-1, 0, 1].flatMap(offset => {
    const y = shiftGameYear(year, offset);
    const first = on(y, from), last = on(to < from ? shiftGameYear(y, 1) : y, to);
    return isGameDate(first) && isGameDate(last) ? [{ name, from: first, to: last }] : [];
  });
}

function at(rows, date) {
  const year = parseGameDate(date)?.year;
  if (!year) return null;
  for (const row of rows) {
    const found = spans(row, year).find(span => includes(span, date));
    if (found) return found;
  }
  return null;
}
export const holidayAt = (life, date) => at(holidays(life), date);
export const breakAt = (life, date) => at(breaks(life), date);

// Resolve only a direct instruction. A card, a conversation about a
// holiday and the words of a letter do not set the day of the action.
function intent(text) {
  const line = words(String(text ?? "").replace(/“[^”]*”|"[^"]*"|‘[^’]*’/gu, " "));
  const action = /^((?:i|we) .+?) ((?:on|before|during|over) .+)$/u.exec(line);
  if (action && /\b(?:ask|write|read|say|tell|think|remember|whether|about|what|if|never|not|dont|wont)\b/u.test(action[1])) return null;
  const timing = action?.[2] || line;
  const match = /^(?:on )?(?:the )?(?:(day|night|morning|evening|afternoon|first day|last day) (?:of |before )|(?:in the (?:days|weeks|months) )?before |during |over |throughout |on )(?:the )?(.+)$/u.exec(timing);
  if (!match) return null;
  const prefix = timing.slice(0, -match[2].length);
  return { phrase: match[2], before: prefix.includes("before"), unit: match[1], period: /\b(?:during|over|throughout)\b/u.test(prefix) };
}

const starts = (phrase, word) => phrase === word || phrase.startsWith(word + " ");
const sameDay = date => ({ from: date, to: date });
const earliest = (a, b) => compareGameDates(a.from, b.from);

// Return an inclusive window. A flexible instruction is still free to
// join a suitable appointment, but never one outside that window.
export function holidayForPlan(life, text, from, days) {
  const order = intent(text);
  const year = parseGameDate(from)?.year;
  if (!year || !order) return null;
  const first = days < 1 ? from : addGameDays(from, 1);
  const { phrase, before, unit } = order;
  const daysOff = breaks(life);
  const options = [...daysOff, ...holidays(life)].flatMap(row => {
    const terms = names(row);
    if (daysOff.includes(row)) terms.push("break", "holidays", "school holidays", "school break");
    return terms.filter(name => starts(phrase, name)).map(name => ({ row, name }));
  }).sort((a, b) => b.name.length - a.name.length);
  if (!options.length) return null;
  const term = options[0].name;
  const suffix = phrase.slice(term.length).trim();
  const period = /^(?:(?:school|winter|summer) )?(?:break|holidays?|vacation|recess)\b/u.test(suffix);
  const eve = /^eve\b/u.test(suffix);
  const scope = options.filter(option => option.name === term);
  const windows = scope.flatMap(({ row }) => {
    const school = daysOff.includes(row);
    if (!school && order.period && !period) return [];
    if (!school && !period && !eve && !before && !unit && suffix
      && !/^(?:day|morning|afternoon|evening|night|at|i|we|my|let|please)\b/u.test(suffix)) return [];
    return spans(row, year).flatMap(span => {
      const range = !school && period ? at(daysOff, span.from) : span;
      if (!range) return [];
      if (before || eve) {
        const stop = addGameDays(range.from, -1);
        return eve || unit ? sameDay(stop) : { from: first, to: stop };
      }
      if (unit === "last day") return sameDay(range.to);
      if (unit === "first day") return sameDay(range.from);
      return { from: compareGameDates(range.from, first) < 0 ? first : range.from, to: range.to };
    });
  }).filter(span => compareGameDates(span.from, first) >= 0 && compareGameDates(span.from, span.to) <= 0);
  return windows.sort(earliest)[0] ?? null;
}

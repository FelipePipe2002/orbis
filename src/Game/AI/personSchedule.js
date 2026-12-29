/*! Orbis — the dates behind suggested plans, AGPL-3.0-or-later (see LICENSE). */
import { comingUp, weekdayName } from "../../runtime/comingUp.js";
import { addGameDays, compareGameDates, diffGameDays, formatGameDateReadable, isGameDate, parseGameDate } from "../../runtime/gameDates.js";
import { LANGUAGES } from "../../runtime/i18n.js";
import { PARTS } from "../../runtime/lifeClock.js";
import { isFirstTurn, splitWords } from "../../runtime/person.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { meetingsIn, weekdayAt, WEEKDAYS } from "../../runtime/week.js";

const visible = rows => (Array.isArray(rows) ? rows : []).filter(visibleRecord);
const clean = value => splitWords(publicText(value)).filter(part => part.kind !== "note")
  .map(part => part.text).join(" ").trim().slice(0, 180);

// Ask for the next actual occurrence, the same way the diary does. An
// appointment with the same person is independent of that weekly routine.
export function adviceCalendar(person, date) {
  if (!person || !isGameDate(date)) return [];
  const dated = comingUp(person, { date }).filter(item => item.day && item.left !== null && item.left >= 0)
    .slice(0, 10).map(item => ({
      kind: item.kind === "agreed" ? "appointment" : "deadline", what: clean(item.what), who: clean(item.who), day: item.day,
    }));
  const hours = visible(person.week?.hours).filter(hour => hour.meeting && hour.days?.length);
  const today = person.includeToday ?? (isFirstTurn(person) || person.clock || person.stopped?.date === date);
  const start = today ? addGameDays(date, -1) : date;
  const weekly = meetingsIn({ people: visible(person.people), week: { hours } }, start, today ? 8 : 7, hours.length * 2)
    .filter(({ date: on, hour }) => on !== date || PARTS.indexOf(hour.part) >= PARTS.indexOf(person.clock))
    .filter(({ hour }, index, all) => all.findIndex(one => one.hour === hour) === index)
    .slice(0, 6).map(({ date: day, hour }) => ({
      kind: "weekly", name: clean(hour.meeting), what: clean(hour.what), who: clean(hour.with),
      part: hour.part, where: clean(hour.where), day,
    }));
  return [...dated, ...weekly].sort((a, b) => compareGameDates(a.day, b.day)).map(item => ({
    ...item, when: weekdayName(item.day) + ", " + formatGameDateReadable(item.day), daysAhead: diffGameDays(date, item.day),
  }));
}

export const scheduleRule = "The calendar is authoritative. Each row is separate, even with the same person. Weekly rows give the next occurrence. Do not combine them with one-off appointments. Refer to an activity by its exact name. When its timing matters, use the exact weekday and date in that row's when field. Otherwise omit timing. Never guess a day, hour or relative date. Suggest preparation or an optional extra step, never booking something already agreed.";

const key = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const contains = (phrase, name) => name && (" " + phrase + " ").includes(" " + key(name) + " ");

// Only parse dates with an unambiguous month. The same number can be a
// day or month in a short numeric date. Keep both orders of a named date.
function namedDates(words, months) {
  const dates = [];
  const add = (number, month, year) => {
    if (months.has(month)) dates.push({ day: Number(number), month: months.get(month), year: Number(year) });
  };
  for (const [, day, month, year] of words.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)? (?:of |de )?(\p{L}+)(?: (?:de )?(\d{4,6})\b)?/gu)) add(day, month, year);
  for (const [, month, day, year] of words.matchAll(/(\p{L}+) (\d{1,2})(?:st|nd|rd|th)?\b(?: (\d{4,6})\b)?/gu)) add(day, month, year);
  return dates;
}

// A model can still write “Wednesday, 4 August” or “tomorrow's lesson”.
// Check dates against the named activity, including the one in the heading
// if a response refers back to it. Leave independent plans alone.
export function checkSchedule(person, { date, language = "" } = {}) {
  const calendar = adviceCalendar(person, date);
  if (!calendar.length) return () => true;
  const base = String(language).toLowerCase().split(/[-_]/)[0];
  const locale = LANGUAGES.find(one => one.code === base || [one.name, one.native].includes(language))?.code || "en";
  const names = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  // Fixed dates for translations only. The in-game calendar supplies the
  // actual dates and weekdays, including those before AD 1.
  const weekdays = WEEKDAYS.map((name, i) => [name, names.format(Date.UTC(2026, 6, 12 + i))]);
  const months = new Map();
  for (const code of new Set(["en", locale])) {
    const month = new Intl.DateTimeFormat(code, { month: "long", timeZone: "UTC" });
    for (let i = 0; i < 12; i++) months.set(key(month.format(Date.UTC(2000, i, 1))), i + 1);
  }
  const near = [["today", relative.format(0, "day")], ["tomorrow", relative.format(1, "day")]];
  const match = words => calendar.filter(item => contains(words, item.name) || contains(words, item.what));
  return (value, heading = "") => {
    const words = key(value);
    let rows = match(words);
    if (!rows.length) rows = match(key(heading));
    if (!rows.length) return true;
    const mentioned = choices => choices.flatMap((labels, i) => labels.some(label => contains(words, label)) ? [i] : []);
    const days = mentioned(weekdays), ahead = mentioned(near);
    const dates = value.match(/-?\d{4,6}-\d\d-\d\d/g) ?? [];
    const named = namedDates(words, months);
    return rows.some(row => {
      const actual = parseGameDate(row.day);
      return days.every(day => day === weekdayAt(row.day)) && ahead.every(n => n === row.daysAhead)
        && dates.every(day => day === row.day)
        && named.every(one => one.day === actual.day && one.month === actual.month && (!one.year || one.year === Math.abs(actual.year)));
    });
  };
}

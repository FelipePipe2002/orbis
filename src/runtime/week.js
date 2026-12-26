/*! Open Historia — the ordinary week of a person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/week.test.js
//
// "Add everyday life events, to fill in the middle … while focusing on what the player wants and the lore develops, fill in the gaps to
// make it more immersive" (a player, 2026-12-25). What one does all day is what makes a place real. So each life has a week of its own:
// some hours of it on each day, with who is there, thought up once from who they are and where (AI/personWeek.js), and
// again when that changes. Which of them comes on which day is worked out here, and AI/personChain.js layDays lays them between the rest.
import { PARTS, isPart } from "./lifeClock.js";
import { compareGameDates, diffGameDays, parseGameDate } from "./gameDates.js";

const WEEK_MOST = 16;
// So long a week holds before it is thought up anew: what they do has moved on by then, and with whom.
const HOLDS_DAYS = 28;

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => String(value ?? "").toLowerCase();
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim();
// 0 is Sunday. (Reckoned from a Sunday, and not by the clock of the device: there are lives in 1200.)
export const weekdayAt = (date) => { const days = parseGameDate(date) ? diffGameDays("2026-07-12", date) : null; return days === null || days === undefined ? -1 : ((days % 7) + 7) % 7; };

// { key, since, hours: [{ id, what, where, with, others, days, part, last, note }] }, or null. `key`: of which life it is the week (weekKey);
// `last`, `note`: when that hour was told last, and what the page was called.
export const normalizeWeek = (raw) => {
  const hours = list(raw?.hours).map((one, index) => ({
    id: clean(one?.id, 20) || `h${index + 1}`, what: clean(one?.what, 180), where: clean(one?.where, 90), with: clean(one?.with, 60), others: clean(one?.others, 100),
    days: [...new Set(list(one?.days).map(Number).filter((day) => day >= 0 && day <= 6))], part: isPart(one?.part) ? one.part : PARTS[1], last: clean(one?.last, 20), note: clean(one?.note, 120),
  })).filter((one) => one.what && one.days.length).slice(0, WEEK_MOST);
  return hours.length ? { key: clean(raw.key, 400), since: clean(raw.since, 20), hours } : null;
};
// What a week rests on. `stage`: where they stand by the scenario's own world (a school year, holidays).
export const weekKey = (person, stage = "") => fold([person.work, person.lives, person.town, stage].map((one) => clean(one, 90)).join("|"));
export const weekDue = (person, { date, stage = "" }) => !person.week || person.week.key !== weekKey(person, stage) || (diffGameDays(person.week.since, date) ?? HOLDS_DAYS) >= HOLDS_DAYS;

// The week as it was thought up. What stays from the one before remembers when it was last told.
export const withWeek = (person, hours, { date, stage = "" }) => {
  const was = new Map(list(person.week?.hours).map((one) => [fold(one.what), one]));
  const week = normalizeWeek({ key: weekKey(person, stage), since: date, hours: list(hours).map((one) => { const before = was.get(fold(one.what)); return before ? { ...one, last: before.last, note: before.note } : one; }) });
  return week ? { ...person, week } : person;
};

// The hour of their week that fits into a day between two parts of it (`from` and `to`, places in PARTS), the one that was told longest
// ago first; or null. `used`: ids. (With somebody who is not there now, it does not come.)
export const hourFor = (person, { date, from = 0, to = PARTS.length - 1, used = [], roll = 0 }) => {
  const day = weekdayAt(date);
  const isThere = (one) => !one.with || person.people.some((other) => other.name === one.with && !other.far && !other.away);
  const free = list(person.week?.hours).filter((one) => !used.includes(one.id) && one.days.includes(day) && PARTS.indexOf(one.part) >= from && PARTS.indexOf(one.part) <= to && isThere(one));
  if (!free.length) return null;
  const oldest = [...free].sort((a, b) => (a.last && b.last ? compareGameDates(a.last, b.last) : Number(Boolean(a.last)) - Number(Boolean(b.last))))[0].last;
  const open = free.filter((one) => one.last === oldest);
  return open[Math.min(open.length - 1, Math.floor(roll * open.length))];
};
// `told`: [{ week, date, title }], the pages that were such an hour.
export const withHoursTold = (person, told) => (!person.week || !told.some((one) => one.week) ? person : { ...person, week: { ...person.week, hours: person.week.hours.map((hour) => { const page = told.filter((one) => one.week === hour.id).at(-1); return page ? { ...hour, last: page.date, note: clean(page.title, 120) } : hour; }) } });

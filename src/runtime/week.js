/*! Open Historia — the ordinary week of a person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/week.test.js
//
// "Add everyday life events, to fill in the middle … while focusing on what the player wants and the lore develops, fill in the gaps to
// make it more immersive" (a player, 2026-12-25). What one does all day is what makes a place real. So each life has a week of its own:
// some hours of it on each day, with who is there, thought up once from who they are and where (AI/personWeek.js), and
// again when that changes. Which of them comes on which day is worked out here, and AI/personChain.js layDays lays them between the rest.
import { PARTS, isPart } from "./lifeClock.js";
import { addGameDays, compareGameDates, diffGameDays, parseGameDate } from "./gameDates.js";

const WEEK_MOST = 16;
export const WEEKDAYS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
// So long a week holds before it is thought up anew: what they do has moved on by then, and with whom.
const HOLDS_DAYS = 28;

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => String(value ?? "").toLowerCase();
// Compare labels, not display spelling. Preserve the original label on a
// move, and never use this key to merge the people who attend.
export const meetingKey = (value) => {
  const label = fold(value).normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  return label.replace(/^(?:a|an|the|el|la|las|los|le|les|un|une|una|il|lo|gli|o|os|as|um|uma|der|die|das) /, "").replaceAll(" ", "");
};
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim();
// 0 is Sunday. (Reckoned from a Sunday, and not by the clock of the device: there are lives in 1200.)
export const weekdayAt = (date) => { const days = parseGameDate(date) ? diffGameDays("2026-07-12", date) : null; return days === null || days === undefined ? -1 : ((days % 7) + 7) % 7; };

// { key, since, hours: [{ id, what, where, with, others, days, part, last, note }] }, or null. `key`: of which life it is the week (weekKey);
// `last`, `note`: when that hour was told last, and what the page was called.
export const normalizeWeek = (raw) => {
  const all = list(raw?.hours).map((one, index) => ({
    ...(clean(one?.meeting, 80) ? { meeting: clean(one.meeting, 80) } : {}),
    id: clean(one?.id, 20) || `h${index + 1}`, what: clean(one?.what, 180), where: clean(one?.where, 90), with: clean(one?.with, 60), others: clean(one?.others, 100),
    days: [...new Set(list(one?.days).map(Number).filter((day) => day >= 0 && day <= 6))], part: isPart(one?.part) ? one.part : PARTS[1], last: clean(one?.last, 20), note: clean(one?.note, 120),
  })).filter((one) => one.what && one.days.length);
  // The limit belongs to the generated timetable. A full week still has
  // room for what the player promised, even after it is generated again.
  // Older games may have saved the same arrangement twice. A later
  // agreement supersedes the first, which may still be on the old day.
  const meetings = new Map();
  for (const hour of all) {
    const key = meetingKey(hour.meeting);
    if (!key || !hour.with) continue;
    if (key === meetingKey(hour.where)) hour.where = "";
    meetings.set(JSON.stringify([hour.with, key]), hour);
  }
  const hours = [...meetings.values(), ...all.filter((one) => !one.meeting).slice(0, WEEK_MOST)];
  return hours.length ? { key: clean(raw.key, 400), since: clean(raw.since, 20), hours } : null;
};
// What a week rests on. `stage`: where they stand by the scenario's own world (a school year, holidays).
export const weekKey = (person, stage = "") => fold([person.work, person.lives, person.town, stage].map((one) => clean(one, 90)).join("|"));
export const weekDue = (person, { date, stage = "" }) => !person.week || person.week.key !== weekKey(person, stage) || (diffGameDays(person.week.since, date) ?? HOLDS_DAYS) >= HOLDS_DAYS;

export const meetingsWith = (person, who) => list(person.week?.hours).filter((hour) => hour.meeting && hour.with === who);
export const meetingTold = (hour) => `${hour.meeting} every ${WEEKDAYS[hour.days[0]]} ${hour.part} with ${hour.with}${hour.others ? ` and ${hour.others}` : ""}${hour.where ? ` at ${hour.where}` : ""}: ${hour.what}`;

// A change refers to a meeting with this speaker only. Never replace an
// unrelated hour just because it falls on the same day.
export const withMeeting = (person, who, change) => {
  if (!change) return person;
  const hours = list(person.week?.hours);
  const key = meetingKey(change.which || change.meeting);
  if (!key) return person;
  const before = meetingsWith(person, who).find((one) => meetingKey(one.meeting) === key);
  if (change.which && !before) return person;
  if (change.end && !before) return person;
  const days = WEEKDAYS.includes(change.weekday) ? [WEEKDAYS.indexOf(change.weekday)] : before?.days;
  const meeting = before && (!change.meeting || meetingKey(change.meeting) === key) ? before.meeting : change.meeting;
  if (!change.end && (!days || !meeting)) return person;
  const rest = hours.filter((one) => one !== before);
  if (!change.end) {
    let n = 1;
    // An ended meeting can still come back if that day's talk is undone.
    const reserved = [...hours, ...person.people.flatMap((one) => list(one.before?.meetings))];
    while (reserved.some((one) => one.id === `m${n}`)) n += 1;
    rest.push({
      ...before, id: before?.id || `m${n}`, meeting, with: who, days,
      what: change.what || before?.what || meeting,
      where: change.where && meetingKey(change.where) !== meetingKey(meeting) ? change.where : before?.where,
      others: change.others || before?.others, part: isPart(change.part) ? change.part : before?.part || "evening",
    });
  }
  return { ...person, week: normalizeWeek({ ...person.week, hours: rest }) };
};

// Show actual occurrences in place of free pages. In a long skip sample
// across the interval instead of spending the entire diary on one routine.
export const meetingsIn = (person, from, span, most, nearby) => {
  const start = weekdayAt(from);
  if (start < 0 || !most) return [];
  const due = [];
  for (const hour of list(person.week?.hours)) {
    if (!hour.meeting) continue;
    const other = person.people.find((one) => one.name === hour.with);
    if (!other || other.away) continue;
    const first = (hour.days[0] - start + 7) % 7 || 7;
    for (let offset = first; offset <= span; offset += 7) {
      const date = addGameDays(from, offset);
      if (date && (!hour.last || compareGameDates(hour.last, date) < 0)
        && (nearby ? nearby(other, date) : !other.far)) due.push({ date, hour });
    }
  }
  due.sort((a, b) => compareGameDates(a.date, b.date));
  if (due.length <= most) return due;
  return Array.from({ length: most }, (_, i) => due[Math.floor(i * (due.length - 1) / Math.max(1, most - 1))]);
};

// The week as it was thought up. What stays from the one before remembers when it was last told.
export const withWeek = (person, hours, { date, stage = "" }) => {
  const meetings = list(person.week?.hours).filter((one) => one.meeting);
  const was = new Map(list(person.week?.hours).filter((one) => !one.meeting).map((one) => [fold(one.what), one]));
  const ordinary = list(hours).filter((one) => !meetings.some((fixed) => meetingKey(one.what).includes(meetingKey(fixed.meeting))));
  const week = normalizeWeek({ key: weekKey(person, stage), since: date, hours: [...meetings, ...ordinary.map((one) => { const before = was.get(fold(one.what)); return before ? { ...one, last: before.last, note: before.note } : one; })] });
  return week ? { ...person, week } : person;
};

// The hour of their week that fits into a day between two parts of it (`from` and `to`, places in PARTS), the one that was told longest
// ago first; or null. `used`: ids. (With somebody who is not there now, it does not come.)
const isThere = (person, one) => !one.with || person.people.some((other) => other.name === one.with && !other.far && !other.away);
export const hourFor = (person, { date, from = 0, to = PARTS.length - 1, used = [], roll = 0, nearby }) => {
  const day = weekdayAt(date);
  const free = list(person.week?.hours).filter((one) => !one.meeting && !used.includes(one.id) && one.days.includes(day) && PARTS.indexOf(one.part) >= from && PARTS.indexOf(one.part) <= to && isThere(person, one) && (!nearby || !one.with || nearby(person.people.find(other => other.name === one.with), date)));
  if (!free.length) return null;
  const oldest = [...free].sort((a, b) => (a.last && b.last ? compareGameDates(a.last, b.last) : Number(Boolean(a.last)) - Number(Boolean(b.last))))[0].last;
  const open = free.filter((one) => one.last === oldest);
  return open[Math.min(open.length - 1, Math.floor(roll * open.length))];
};
// `told`: [{ week, date, title }], the pages that were such an hour.
export const withHoursTold = (person, told) => (!person.week || !told.some((one) => one.week) ? person : { ...person, week: { ...person.week, hours: person.week.hours.map((hour) => { const page = told.filter((one) => one.week === hour.id).at(-1); return page ? { ...hour, last: page.date, note: clean(page.title, 120) } : hour; }) } });

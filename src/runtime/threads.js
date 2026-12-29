/*! Open Historia — what is open in a person's life, and comes back © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/threads.test.js
//
// The story had a list of five lines of what was still open, asked for anew after each turn; and from the 5th to the 19th of October it
// was the same five lines, word for word: a key was still a riddle whose door had long been opened, and a dragon promised for Friday was
// never on it (a school year played by hand, 2026-12-25). So each thing that is open is a record of its own, and is held against the pages
// by itself (AI/personThreads.js); what has a day comes on that day, done or not; and what nobody speaks of comes up once more, and ends.
import { addGameDays, compareGameDates, diffGameDays } from "./gameDates.js";
import { privacyOf } from "./recordVisibility.js";

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => String(value ?? "").toLowerCase();
const clean = (value, most = 200) => {
  const said = String(value ?? "").replace(/\s+/g, " ").trim();
  if (said.length <= most) return said;
  const cut = said.slice(0, most);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), most - 20)).trimEnd();
};

export const THREADS_MOST = 8;
// So long untouched, a thing without a day comes up again by itself.
export const QUIET_DAYS = 14;
// And one that is only ever moved on, after so many.
const OLD_DAYS = 28;

// Those that have to do with one of these people: all that a talk or a scene can have settled.
export const threadsWith = (person, names) => list(person?.threads).filter((one) => names.some((name) => { const first = fold(name).split(" ")[0]; return fold(one.who).includes(first) || fold(one.what).includes(first); }));

// { id, what, who, due, else, stands, opened, touched }. `else`: what happens if nothing is done; `stands`: how it stands. `was`: the
// lines of a save from before they were records.
export const normalizeThreads = (raw, was = []) => {
  const all = Array.isArray(raw) ? raw : list(was).map((line, index) => ({ id: `t0-${index + 1}`, what: line }));
  const ids = new Set();
  return all.map((one, index) => ({
    id: clean(one?.id, 40) || `t-${index + 1}`, what: clean(one?.what, 200), who: clean(one?.who, 60), due: clean(one?.due, 20), else: clean(one?.else, 240), stands: clean(one?.stands, 220),
    opened: clean(one?.opened, 20), touched: clean(one?.touched, 20),
    ...privacyOf(one),
    ...(one?.pastDue && !one.due ? { pastDue: clean(one.pastDue, 20) } : {}),
  })).filter((one) => one.what && !ids.has(one.id) && ids.add(one.id)).slice(0, THREADS_MOST);
};

// What was lived since they were last gone through: { pages, played, talks }. `threadsRead`: { round, date, played }, up to where, and
// whether what was said and played after those days was with it. Without one (a new life, an older save) the last days are new.
const TOLD = new Set(["plan", "people", "story", "opening", "days", "next", "heard", "news"]);
export const unreadOf = (person) => {
  const diary = list(person?.diary).filter((entry) => TOLD.has(entry.kind) && (entry.text || entry.lines?.length));
  const last = Math.max(-1, ...diary.map((entry) => entry.round));
  const read = person?.threadsRead ?? { round: last - 1, date: "", played: true };
  const since = (date) => { const days = read.date ? diffGameDays(read.date, date) : 1; return read.played ? days > 0 : days >= 0; };
  return {
    pages: diary.filter((entry) => entry.round > read.round),
    played: read.played ? [] : diary.filter((entry) => entry.round <= read.round && entry.round >= read.round - 1 && list(entry.lines).some((line) => line.me)),
    talks: !read.date ? [] : list(person?.people).map((one) => ({ who: one.name, lines: list(one.talk).filter((line) => line.date && since(line.date)) })).filter((one) => one.lines.some((line) => line.me)),
  };
};
export const hasUnread = (person) => { const { pages, played, talks } = unreadOf(person); return pages.length + played.length + talks.length > 0; };

// Those whose day comes in these days, or has gone by without a word.
export const dueThreads = (person, { from, to }) => list(person?.threads).filter((one) => one.due && compareGameDates(one.due, to) <= 0)
  .map((one) => ({ ...one, on: compareGameDates(one.due, from) > 0 ? one.due : addGameDays(from, 1) })).sort((a, b) => compareGameDates(a.on, b.on));
// The one that has been left alone for longest, long enough to come up again; or null.
export const quietThread = (person, { date }) => list(person?.threads).filter((one) => !one.due && one.touched && ((diffGameDays(one.touched, date) ?? 0) >= QUIET_DAYS || (diffGameDays(one.opened, date) ?? 0) >= OLD_DAYS)).sort((a, b) => compareGameDates(a.touched, b.touched))[0] ?? null;

// A settled matter is gone for good. Others whose day was told can still
// have consequences. Those left out keep their day for the next turn.
export const withDayTold = (person, ids, date, verdicts = []) => {
  const over = new Set(verdicts.filter(one => one.is === "over").map(one => one.id));
  const threads = list(person.threads).filter(one => !over.has(one.id)).map(one => ids.includes(one.id)
    ? { ...one, ...(one.due ? { pastDue: one.due } : {}), due: "", else: "", opened: date, touched: date }
    : one);
  return { ...person, threads };
};

// `found` (AI/personThreads.js readThreads): { old: { id: { over, moved, stands, due, else? } }, fresh: [{ what, who, due, else }] }, or null
// where nothing could be read: then they stay as they are, and are gone through the next time. `round`, `date`: up to where was read.
export const withThreadsRead = (person, found, { round, date, played = false }) => {
  if (!found) return person;
  const kept = list(person.threads).flatMap((one) => {
    const now = found.old?.[one.id];
    if (now?.over) return [];
    // (A day that has gone by while something was done about it is no day any more.)
    // An untouched obligation keeps its original date, even when overdue.
    // A model filling a day field must not renew it just by mentioning it.
    const due = (now?.moved && now.due) || (one.due && (!now?.moved || compareGameDates(one.due, date) > 0) ? one.due : "");
    const who = one.who || (list(person.people).find((other) => fold(one.what).includes(fold(other.name).split(" ")[0]))?.name ?? "");
    return [{ ...one, who, due, ...(!due && one.due ? { pastDue: one.due } : {}), else: one.else || now?.else || "", ...(now?.moved ? { touched: date, ...(now.stands ? { stands: now.stands } : {}) } : { touched: one.touched || date }), opened: one.opened || date }];
  });
  const fresh = list(found.fresh).map((one, index) => ({ stands: "", ...one, id: `t${round}${played ? "p" : ""}-${index + 1}`, opened: date, touched: date }));
  // (Too many: the one without a day that nobody has touched for longest goes first.)
  const all = [...kept, ...fresh];
  const least = [...all].sort((a, b) => Number(Boolean(a.due)) - Number(Boolean(b.due)) || compareGameDates(a.touched, b.touched)).slice(0, Math.max(0, all.length - THREADS_MOST));
  return { ...person, threads: normalizeThreads(all.filter((one) => !least.includes(one))), threadsRead: { round, date, ...(played ? { played: true } : {}) } };
};

// Each in one line, for whoever writes or speaks. (`else` is not told: it would happen on the next page.) `day`: how a date is said.
export const threadLines = (person, { day = (date) => date, date = "" } = {}) => list(person?.threads).map((one) => {
  const deadline = one.due || one.pastDue;
  const expired = date && deadline && compareGameDates(deadline, date) < 0;
  const when = expired ? ` (the deadline of ${day(deadline)} has passed)` : one.due ? `, by ${day(one.due)}` : "";
  return `${one.what.replace(/[.\s]*$/, "")}${one.who && !fold(one.what).includes(fold(one.who).split(" ")[0]) ? ` (${one.who})` : ""}${when}.${one.stands ? ` So far: ${one.stands}` : ""}`;
});

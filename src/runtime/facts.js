/*! Open Historia — what is so in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/facts.test.js
//
// A silver key was with the teacher who had asked for it, lost by the boy who had given it back, and in the crop of his owl, all within a
// week; a brother owed a doctor on one page and a bank on the next (played by hand, 2026-12-25). The pages know the last six before them and
// nothing for certain. So what is settled is written down, a line each, and held against the pages after them (AI/personFacts.js): who has
// what and where it is, what is broken, sold or lost, what somebody is going through, who knows what.
import { compareGameDates } from "./gameDates.js";

export const FACTS_MOST = 14;
const list = (value) => (Array.isArray(value) ? value : []);
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim();

// [{ id, of, is, since }]: of what or whom, and what is so. Those that were settled or changed last stand at the end.
export const normalizeFacts = (raw) => {
  const seen = new Set();
  return list(raw).map((one, index) => ({ id: clean(one?.id, 30) || `f-${index + 1}`, of: clean(one?.of, 70), is: clean(one?.is, 170), since: clean(one?.since, 20) })).filter((one) => one.of && one.is && !seen.has(one.id) && seen.add(one.id)).slice(-FACTS_MOST);
};
// "the silver key" and "Flitwick's silver key" are one thing.
const partsOf = (value) => String(value ?? "").toLowerCase().replace(/['’]s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !["the", "your", "his", "her", "and", "for", "from", "with"].includes(word));
export const sameOf = (one, other) => { const [a, b] = [partsOf(one), partsOf(other)]; const less = Math.min(a.length, b.length); return less ? a.filter((word) => b.includes(word)).length >= Math.max(1, Math.ceil(less * 0.67)) : String(one).toLowerCase() === String(other).toLowerCase(); };
// `found` (AI/personFacts.js readFacts): { old: { id: { gone } or { is } }, fresh: [{ of, is }] }, or null where nothing could be read.
export const withFacts = (person, found, { round, date }) => {
  if (!found) return person;
  const kept = list(person.facts).flatMap((one) => { const now = found.old?.[one.id]; return now?.gone ? [] : [now?.is ? { ...one, is: now.is, since: date } : one]; });
  const all = [...kept, ...list(found.fresh).map((one, index) => ({ ...one, id: `f${round}-${index + 1}`, since: date }))].sort((a, b) => compareGameDates(a.since, b.since));
  return { ...person, facts: normalizeFacts(all) };
};
// In a line each, for whoever writes. `about`: only those that name one of these people, for somebody who can know no others.
export const factLines = (person, { about = null } = {}) => list(person?.facts).map((one) => `${one.of}: ${one.is}`).filter((line) => !about || about.some((name) => line.toLowerCase().includes(String(name).toLowerCase().split(" ")[0])));

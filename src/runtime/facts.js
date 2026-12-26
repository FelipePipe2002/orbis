/*! Open Historia — what is so in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/facts.test.js
//
// A silver key was with the teacher who had asked for it, lost by the boy who had given it back, and in the crop of his owl, all within a
// week; a brother owed a doctor on one page and a bank on the next (played by hand, 2026-12-25). The pages know the last six before them and
// nothing for certain. So what is settled is written down, a line each, and held against the pages after them (AI/personFacts.js): who has
// what and where it is, what is broken, sold or lost, what somebody is going through, who knows what.
import { compareGameDates } from "./gameDates.js";
import { WEEKDAYS } from "./week.js";

// Kept, and shown at once to whoever writes. (With fourteen in all, a key given in September was forgotten by November.)
export const FACTS_MOST = 60;
const SHOWN_MOST = 14;
const list = (value) => (Array.isArray(value) ? value : []);
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim();

// [{ id, of, is, since }]: of what or whom, and what is so. Those that were settled or changed last stand at the end.
export const normalizeFacts = (raw) => {
  const seen = new Set();
  return list(raw).map((one, index) => ({
    id: clean(one?.id, 30) || `f-${index + 1}`, of: clean(one?.of, 70), is: clean(one?.is, 170), since: clean(one?.since, 20),
    ...(["name", "promise", "owner"].includes(one?.kind) ? { kind: one.kind, by: clean(one.by, 60), to: clean(one.to, 60) } : {}),
  })).filter((one) => one.of && one.is && !seen.has(one.id) && seen.add(one.id)).slice(-FACTS_MOST);
};
// "the silver key" and "Flitwick's silver key" are one thing.
const partsOf = (value) => String(value ?? "").toLowerCase().replace(/['’]s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !["the", "your", "his", "her", "and", "for", "from", "with"].includes(word));
export const sameOf = (one, other) => { const [a, b] = [partsOf(one), partsOf(other)]; const less = Math.min(a.length, b.length); return less ? a.filter((word) => b.includes(word)).length >= Math.max(1, Math.ceil(less * 0.67)) : String(one).toLowerCase() === String(other).toLowerCase(); };
// A promise in the opposite direction is another fact, as is the ownership
// of a borrowed object. Its present holder can change without either changing.
export const sameFact = (a, b) => {
  if (a.kind !== b.kind) return false;
  if (!a.kind) return sameOf(a.of, b.of);
  if (a.kind === "promise" && (a.by !== b.by || a.to !== b.to)) return false;
  return a.of.toLowerCase() === b.of.toLowerCase();
};
export const factText = (one) => {
  if (one.kind === "promise") return `${one.by} promised ${one.to} to ${one.of}. ${one.is}`;
  if (one.kind === "owner") return `${one.of} belongs to ${one.by}. ${one.is}`;
  if (one.kind === "name") return `${one.of}: ${one.is}${one.by ? ` (named by ${one.by})` : ""}${one.to ? ` with ${one.to}` : ""}`;
  return `${one.of}: ${one.is}`;
};
// `found` (AI/personFacts.js readFacts): { old: { id: { gone } or { is } }, fresh: [{ of, is }] }, or null where nothing could be read.
export const withFacts = (person, found, { round, date }) => {
  if (!found) return person;
  const kept = list(person.facts).flatMap((one) => { const now = found.old?.[one.id]; return now?.gone ? [] : [now?.is ? { ...one, ...now, since: date } : one]; });
  const all = [...kept, ...list(found.fresh).map((one, index) => ({ ...one, id: `f${round}-${index + 1}`, since: date }))].sort((a, b) => compareGameDates(a.since, b.since));
  return { ...person, facts: normalizeFacts(all) };
};
// In a line each, for whoever writes. `about`: only those that name one of these people, for somebody who can know no others. `to`: what it is
// about just now (plans, what comes up): what has a word in common with that comes first, and then what was settled last.
export const factLines = (person, { about = null, to = "", most = SHOWN_MOST } = {}) => {
  const now = new Set(partsOf(to));
  const all = list(person?.facts).filter((one) => !about || about.some((name) => one.kind
    ? one.by === name || one.to === name
    : factText(one).toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(String(name).toLowerCase().split(" ")[0])));
  const shown = new Set(all.map((one, index) => ({ one, near: partsOf(factText(one)).filter((word) => word.length > 3 && now.has(word)).length + partsOf(one.of).filter((word) => now.has(word)).length * 2, index })).sort((a, b) => b.near - a.near || b.index - a.index).slice(0, most).map(({ one }) => one));
  return all.filter((one) => shown.has(one)).map((one) => factText(asAgreed(person, one)));
};

// An earlier promise can still carry the old weekday in its subject even
// after the detail was updated. The writer sees these as current facts.
// Apply a changed day only for this pair and named weekly meeting, without
// altering the historical record or what undoing a talk will bring back.
const weekly = new RegExp("\\b(every|each) (" + WEEKDAYS.join("|") + ")\\b", "gi");
const words = (value) => String(value).toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";
const asAgreed = (person, fact) => {
  if (fact.kind !== "promise" || !person.week) return fact;
  const partner = fact.by === person.name ? fact.to : fact.to === person.name ? fact.by : "";
  if (!partner || !/\bmeet\b/i.test(fact.of)) return fact;
  const subject = " " + words(fact.of + " " + fact.is) + " ";
  const matches = person.week.hours.filter((hour) => hour.meeting && hour.with === partner && subject.includes(" " + words(hour.meeting) + " "));
  if (matches.length !== 1) return fact;
  const day = WEEKDAYS[matches[0].days[0]];
  const current = (value) => value.replace(weekly, (_, often) => often + " " + day);
  return { ...fact, of: current(fact.of), is: current(fact.is) };
};

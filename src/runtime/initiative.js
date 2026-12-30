/*! Open Historia — who comes to the player of their own accord © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/initiative.test.js
//
// What the others might come with is thought up for the chosen interval (AI/personInitiative.js), more of it than is needed. Dice say how
// many of them come in the next days, who, and when: a week in which nobody comes is one, too.
import { addGameDays, diffGameDays } from "./gameDates.js";
import { PARTS, isPart } from "./lifeClock.js";
import { castOf, isAlive, isFar, isLost, termAt } from "./lifeWorld.js";

export const IDEAS_MOST = 8;
const LATELY_MOST = 8;
// So long an idea keeps: after that they have other things in their heads.
const FRESH_DAYS = 12;
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => String(value ?? "").toLowerCase();
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim();

// { since, all: [{ who, is?, why, does, along, spirit, part }] }, or null.
export const normalizeIdeas = (raw) => {
  const all = list(raw?.all).map((one) => ({ who: clean(one?.who, 60), ...(clean(one?.is, 90) ? { is: clean(one.is, 90) } : {}), why: clean(one?.why, 200), does: clean(one?.does, 300), along: clean(one?.along, 80), spirit: clean(one?.spirit, 20) || "warm", part: isPart(one?.part) ? one.part : PARTS[2] })).filter((one) => one.who && one.does).slice(0, IDEAS_MOST);
  return raw && clean(raw.since, 20) ? { since: clean(raw.since, 20), all } : null;
};
export const ideasDue = (person, date) => !person.ideas || Math.abs(diffGameDays(person.ideas.since, date) ?? FRESH_DAYS) >= FRESH_DAYS;
// What they came with, the last ones: [{ who, what, spirit, date }].
export const normalizeApproached = (raw) => list(raw).map((one) => ({ who: clean(one?.who, 60), what: clean(one?.what, 200), spirit: clean(one?.spirit, 20), date: clean(one?.date, 20) })).filter((one) => one.who && one.what).slice(-LATELY_MOST);
export const withApproached = (person, acts) => { const came = list(acts).filter((act) => act.idea); return came.length ? { ...person, approached: normalizeApproached([...list(person.approached), ...came.map((act) => ({ who: act.who, what: act.idea.does, spirit: act.idea.spirit, date: act.date }))]) } : person; };

const howMany = (days, roll) => (days < 1 ? 0 : days < 3 ? (roll < 0.25 * days + 0.2 ? 1 : 0) : days < 7 ? (roll < 0.12 ? 0 : roll < 0.45 ? 1 : 2) : days < 14 ? (roll < 0.4 ? 2 : 3) : days < 28 ? 3 : 4);
// Plan once, for the actual interval after today's talks. A forecast left
// by an older save is usable once. Keep the history of actual visits, not
// unused proposals for a future turn whose length the player has not chosen.
export const visitsFor = async (person, { from, days, hours, busy, roll, life, storyNow }, plan) => {
  if (hours) return { person, coming: [], fallback: false };
  const { ideas, ...rest } = person;
  // Each proposal assumes the people and places of one stay. A visit
  // proposed at school cannot be spread across the following holidays.
  const placed = life?.stages?.place && person.entered && !person.company;
  const inTerm = date => Boolean(termAt(life, person, date));
  const first = placed && addGameDays(from, 1);
  const date = placed && inTerm(first) !== inTerm(from) ? first : from;
  if (placed) {
    const school = inTerm(first);
    for (let offset = 2; offset <= Math.min(days, 367); offset += 1) {
      if (inTerm(addGameDays(from, offset)) !== school) { days = offset - 1; break; }
    }
  }
  const many = roll("many");
  if (!howMany(days, many)) return { person: rest, coming: [], fallback: false };
  const fresh = ideas && !ideasDue(person, date) && (!placed || inTerm(ideas.since) === inTerm(date));
  const ready = fresh ? person : await plan(rest, { date, days: date === from ? days : days - 1 });
  if (!ready?.ideas?.all.length) return { person: rest, coming: [], fallback: true };
  const coming = whoComes(ready, { from, days, busy, roll: (key) => key === "many" ? many : roll(key) });
  const present = (name, on) => {
    const one = list(person.people).find(other => fold(other.name) === fold(name)) ?? castOf(life, name);
    return !one || (!one.away && !isFar(life, person, one, on, storyNow) && !isLost(life, person, one, on, storyNow)
      && isAlive(castOf(life, name), on, storyNow));
  };
  return { person: rest, coming: placed ? coming.filter(visit =>
    [visit.who, ...String(visit.idea.along || "").split(/[,、，&]|\band\b/iu)].every(name => present(name.trim(), visit.date))) : coming, fallback: false };
};

// Those who come between `from` and `days` later: [{ who, date, idea }]. `busy`: who is somewhere else or in these days already; `roll`: (of) => 0..1.
// (Unkindness is part of a life and not all of it: once at most in these days, and not by the same one as the last time.)
export const whoComes = (person, { from, days = 1, busy = [], roll = () => 0.5 } = {}) => {
  const taken = new Set(busy.map(fold));
  const last = list(person.approached).at(-1);
  const open = list(person.ideas?.all).map((idea, index) => ({ idea, at: roll(`idea:${index}`) + (last && fold(last.who) === fold(idea.who) ? 0.5 : 0) })).sort((a, b) => a.at - b.at).map(({ idea }) => idea);
  const found = [];
  for (const idea of open) {
    if (found.length >= howMany(days, roll("many"))) break;
    if (taken.has(fold(idea.who)) || (idea.spirit === "spite" && (found.some((one) => one.spirit === "spite") || (last?.spirit === "spite" && fold(last.who) === fold(idea.who))))) continue;
    found.push(idea);
    taken.add(fold(idea.who));
  }
  const span = Math.max(1, Math.floor(days));
  return found.map((idea, index) => ({ who: idea.who, date: addGameDays(from, 1 + Math.min(span - 1, Math.floor(((index + roll(`day:${index}`)) / found.length) * span))) || from, idea }));
};

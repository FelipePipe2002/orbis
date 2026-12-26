/*! Open Historia — how far somebody has read in their new days © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeReading.test.js
//
// "It would be good to show one event at a time when we advance, instead of everything, because I have to scroll down to find where it
// started" (a player, 2026-12-24). What the last days brought is read from its first page on, one at a time. How far, is this device's
// to know, and not the save's.
import { hasLived, openPages } from "./person.js";

const KEY = "oh-life-read";
const LIVES_KEPT = 20;

// A chapter can span rounds. Reread the original pages, not a chapter's summary.
export const pagesForRound = (diary, round) => {
  const all = diary.filter((entry) => entry.round === round);
  // (A line that says they have come a level further is no page to turn to: three of them stood at the end of a month.)
  const told = all.filter((entry) => !["skill", "raise"].includes(entry.kind));
  return told.length ? told : all;
};

// The pages of the days that have just passed, the first first; none before the first day has.
export const newPages = (person) => {
  if (!person || !hasLived(person)) return [];
  const open = openPages(person);
  return pagesForRound(open, open.at(-1)?.round ?? 0);
};
const lifeOf = (person) => `${person.name}|${person.diary[0]?.date ?? ""}`;
// (By its title too: a turn taken back and lived again has the same ids and other days.)
export const markOf = (page) => `${page?.id}|${page?.title}`;
const kept = (storage) => { try { const all = JSON.parse(storage?.getItem(KEY) ?? "[]"); return Array.isArray(all) ? all : []; } catch { return []; } };

// Which of them is open: 0 for the first, up to the last.
export const readingAt = (storage, person, pages) => {
  if (pages.length < 2) return 0;
  const [, mark] = kept(storage).find((one) => one?.[0] === lifeOf(person)) ?? [];
  return Math.max(0, pages.findIndex((page) => markOf(page) === mark));
};
export const keepReading = (storage, person, page) => {
  const life = lifeOf(person);
  try { storage?.setItem(KEY, JSON.stringify([[life, markOf(page)], ...kept(storage).filter((one) => one?.[0] !== life)].slice(0, LIVES_KEPT))); } catch { /* It is only a place in a book. */ }
};

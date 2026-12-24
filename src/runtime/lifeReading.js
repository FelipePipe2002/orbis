/*! Open Historia — how far somebody has read in their new days © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeReading.test.js
//
// "It would be good to show one event at a time when we advance, instead of everything, because I have to scroll down to find where it
// started" (a player, 2026-12-24). What the last days brought is read from its first page on, one at a time. How far, is this device's
// to know, and not the save's.
import { hasLived, openPages } from "./person.js";

const KEY = "oh-life-read";
const LIVES_KEPT = 20;

// The pages of the days that have just passed, the first first; none before the first day has.
export const newPages = (person) => {
  if (!person || !hasLived(person)) return [];
  const open = openPages(person);
  const last = open.at(-1)?.round ?? 0;
  return open.filter((entry) => entry.round === last);
};
const lifeOf = (person) => `${person.name}|${person.diary[0]?.date ?? ""}`;
// (By their titles too: a turn taken back and lived again has the same ids and other days.)
export const daysOf = (pages) => [pages[0]?.round, pages.length, pages[0]?.title, pages.at(-1)?.title].join("|");
const kept = (storage) => { try { const all = JSON.parse(storage?.getItem(KEY) ?? "[]"); return Array.isArray(all) ? all : []; } catch { return []; } };

// Which of them is open: 0 for the first, up to the last.
export const readingAt = (storage, person, pages) => {
  if (pages.length < 2) return 0;
  const [, days, at] = kept(storage).find((one) => one?.[0] === lifeOf(person)) ?? [];
  return days === daysOf(pages) && Number.isInteger(at) ? Math.max(0, Math.min(pages.length - 1, at)) : 0;
};
export const keepReading = (storage, person, pages, at) => {
  const life = lifeOf(person);
  try { storage?.setItem(KEY, JSON.stringify([[life, daysOf(pages), at], ...kept(storage).filter((one) => one?.[0] !== life)].slice(0, LIVES_KEPT))); } catch { /* It is only a place in a book. */ }
};

/*! Open Historia — what people notice about somebody new among them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// `person.odd`: { of, since, list: [{ what, talk }] } — what is unusual about them where they are, as anybody there sees it, and what
// people make of it (AI/personNext.js buildOddRequest). `of` is what they were when it was asked. After some weeks it is old news.
import { diffGameDays } from "./gameDates.js";

export const ODD_MOST = 3;
const ODD_DAYS = 60;
const list = (value) => (Array.isArray(value) ? value : []);
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most);

export const normalizeOdd = (raw) => (clean(raw?.of, 300) ? { of: clean(raw.of, 300), since: clean(raw.since, 20), list: list(raw.list).map((one) => ({ what: clean(one?.what, 180), talk: clean(one?.talk, 220) })).filter((one) => one.what && one.talk).slice(0, ODD_MOST) } : null);
// What it hangs on: another school, other work, a line of what is set down of them.
export const oddOf = (person) => clean([person?.work, person?.term?.town ?? "", ...list(person?.sheet).map((line) => line.value)].join("|"), 300);
export const oddDue = (person) => Boolean(person?.ready) && person.odd?.of !== oddOf(person);
export const oddTold = (person, date) => (!person?.odd?.list?.length || (diffGameDays(person.odd.since, date) ?? 0) > ODD_DAYS ? "" : `[What is unusual about ${person.name} there, as anybody can see]\n${person.odd.list.map((one) => `- ${one.what} ${one.talk}`).join("\n")}\nIt is new to people: they look, whisper, suppose or ask, each in their own way, where it fits, and those who dislike it or like it show it. Not every page is about it, and whoever has had an answer does not ask again.`);

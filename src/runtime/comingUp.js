/*! Open Historia — what a person must not forget © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/comingUp.test.js
//
// "I forgot about Oliver's meet at dawn, because I played it a few days later: how can I know about it without having to simulate, notice it,
// go back and write an action about it?" (a player, 2026-12-27). The game has kept what is open with its day (threads.js), and told nobody.
// Here is what the player's person knows of it, in one row: what is agreed, what is open, who waits for an answer.
// What comes of it if nothing is done (`else`) is not among it: that is for the days to tell.
import { addGameDays, compareGameDates, diffGameDays, formatGameDateReadable } from "./gameDates.js";
import { alsoPlanned, PLANS_MOST } from "./person.js";
import { weekdayAt } from "./week.js";

import { visibleRecord } from "./recordVisibility.js";

const list = (value) => (Array.isArray(value) ? value : []);
const visible = value => list(value).filter(visibleRecord);
const fold = (value) => String(value ?? "").toLowerCase();
const firstOf = (name) => fold(name).split(" ")[0];
const wordsOf = (told) => new Set(fold(told).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3).map((word) => word.slice(0, 6)));
// The same thing under two heads: with the same one, and on one day or in much the same words.
const isOne = (one, other) => {
  if (!one.who || !other.who || firstOf(one.who) !== firstOf(other.who)) return false;
  if (one.day && one.day === other.day) return true;
  const [a, b] = [wordsOf(one.what), wordsOf(other.what)];
  return [...a].filter((word) => b.has(word)).length >= Math.max(2, Math.min(a.size, b.size) * 0.4);
};

// { id, kind: "agreed" | "open" | "asked", what, who, day, so, left, planned }: `left`, how many days are left (below 0: it has gone by; null:
// no day); `planned`: they have set out to do it, or will be there by themselves (what is agreed is kept unless they call it off). What
// comes first stands first, and what has no day last.
export const comingUp = (person, { date = "" } = {}) => {
  const all = [
    ...visible(person?.agreed).filter((one) => !one.broken).map((one) => ({ id: one.id, kind: "agreed", what: one.text, who: one.who, day: one.day || "", so: "" })),
    ...visible(person?.threads).map((one) => ({
      id: one.id, kind: "open", what: one.what, who: one.who, day: one.due || "", so: one.stands || "",
      // Preserve the date for display without putting it back on the calendar.
      ...(!one.due && one.pastDue ? { pastDue: one.pastDue } : {}),
    })),
    ...visible(person?.asks).map((one, index) => ({ id: `ask-${index}-${one.date}`, kind: "asked", what: one.text, who: one.who, day: "", so: "" })),
  ];
  const kept = all.filter((one, index) => !all.slice(0, index).some((other) => isOne(other, one)));
  return kept.map((one) => ({
    ...one, left: one.day && date ? diffGameDays(date, one.day) ?? null : null,
    ...(one.kind === "open" && list(person.plans).length >= PLANS_MOST ? { planListFull: true } : {}),
    planned: one.kind === "agreed" || list(person?.plans).length > 0 && one.kind === "open" && alsoPlanned(person, { text: one.what, who: one.who }),
  })).sort((a, b) => Number(!a.day) - Number(!b.day) || (a.day && b.day ? compareGameDates(a.day, b.day) : 0));
};
// Those whose day falls into the next `days`, or has gone by, and for which nothing is planned: what one would be sorry to have forgotten.
export const forgotten = (person, { date, days }) => comingUp(person, { date }).filter((one) => one.day && !one.planned && compareGameDates(one.day, addGameDays(date, Math.max(1, Math.ceil(days))) || date) <= 0);

// Said to the player as "you", it is written down by them as "I": "You must return the key" is "I return the key". (English; elsewhere, and
// where it begins otherwise, their own words follow it.) `on`: its day, as a plan is read ("Saturday 16 November").
const OBJECT = /\byou(?= (?:a|an|the|about|how|what|to|with|his|her|their|some|and|or|for|at|in|on|by|if)\b|\s*[,.;:]|\s*$)/g;
const mine = (told) => told.replace(/\byourself\b/gi, "myself").replace(/\byours\b/gi, "mine").replace(/\byour\b/gi, (word) => (word[0] === "Y" ? "My" : "my")).replace(/\byou are\b/gi, "I am").replace(/\byou were\b/gi, "I was").replace(/^You\b/, "I").replace(OBJECT, "me").replace(/\byou\b/gi, "I");
export const asPlan = (one, on = "") => {
  const what = String(one.what ?? "").trim().replace(/[.\s]+$/, "");
  const must = /^You (?:must|have to|need to|should|are to|(?:have )?(?:promised|agreed) to|are (?:expected|scheduled|invited|supposed) to) (.+)$/i.exec(what)?.[1];
  const [, who, asked] = /^(\p{Lu}[^,]*?) (?:expects|wants|asks|asked|has asked|needs|invites|has invited|invited) you to (.+)$/u.exec(what) ?? [];
  const said = must ? `I ${mine(must)}` : asked ? `I ${mine(asked)}, as ${who} asked` : `I see to this: ${mine(what)}`;
  const day = on.toLowerCase().split(" ")[0];
  return `${said}${on && !said.toLowerCase().includes(day) ? `, on ${on}` : ""}`.slice(0, 300);
};
// The day as a plan names it: "Saturday 16 November", as whoever judges the plan reads it.
const DAYS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
export const weekdayName = (date) => DAYS[weekdayAt(date)] ?? "";
export const dayInWords = (date) => [weekdayName(date), formatGameDateReadable(date, "D MMMM") || date].filter(Boolean).join(" ");

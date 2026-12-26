/*! Open Historia — what code can see of a page that is wrong © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personFacts.test.js
//
// A day that is not that day, and somebody who is there and is somewhere else. (Of 266 pages of two years, one had a wrong date, two asked on
// a Tuesday for a thing "by Tuesday", and on one a sister of eight stood in a tower she had never been to: few, and each of them ends the spell.)
import { diffGameDays } from "../../runtime/gameDates.js";
import { weekdayOf } from "./personRequest.js";

const list = (value) => (Array.isArray(value) ? value : []);
const DAYS = "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DATED = new RegExp(`\\b(${DAYS})(,? (?:the )?)(\\d{1,2})((?:st|nd|rd|th)?(?: of)? )(${MONTHS.join("|")})\\b`, "g");
const BY = new RegExp(`\\b([Bb]y|[Uu]ntil|[Bb]efore) (${DAYS})\\b`, "g");
// The day of the week that belongs to a date; and "by Tuesday", said on a Tuesday, is the next one. (English names of days only.)
export const rightDays = (told, date) => {
  const year = Number(String(date).slice(0, 4));
  return String(told)
    .replace(DATED, (all, day, gap, number, of, month) => {
      const on = [year, year + 1, year - 1].map((one) => `${String(one).padStart(4, "0")}-${String(MONTHS.indexOf(month) + 1).padStart(2, "0")}-${number.padStart(2, "0")}`).sort((a, b) => Math.abs(diffGameDays(date, a) ?? 9999) - Math.abs(diffGameDays(date, b) ?? 9999))[0];
      const right = weekdayOf(on);
      return right && right !== day ? `${right}${gap}${number}${of}${month}` : all;
    })
    .replace(BY, (all, word, day) => (day === weekdayOf(date) ? `${word} next ${day}` : all));
};
const firstOf = (name) => String(name).split(" ")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Those who are somewhere else (`away`: names) and speak or do something on a page that has no letter and no call in it. (English only. By a
// list of deeds, a mother who searched the rug of a common room was let through; and by "notes", one at a kitchen table far away.)
const FROM_AFAR = /\b(?:letters?|wrote|writes|written|phone[sd]?|telephone|calls? (?:you|from|at|on)|on the line|hangs? up|postcard|telegram|e-?mail|text(?:s|ed)? you|voice message|remember\w*|dream\w*|imagin\w*)\b/i;
export const thereWrongly = (told, away) => {
  const page = String(told);
  return FROM_AFAR.test(page) ? [] : list(away).filter((name) => { const first = firstOf(name); return first.length > 2 && new RegExp(`(?:[”"],? \\p{Ll}+s ${first}(?![\\p{L}'’]))|(?:(?<!\\p{L})${first}(?: \\p{Lu}\\p{L}+)?(?:, [^.“”]{3,60},)? (?:is|was|has|does|\\p{Ll}{2,}s)(?!\\p{L}))`, "u").test(page); });
};
// What is thought up for a day, with whoever is named in it and is somewhere else marked as such: on the page they come by letter or not at all.
export const withAwayMarked = (events, away) => events.map((event) => {
  const named = event.of ? [] : list(away).filter((name) => firstOf(name).length > 2 && new RegExp(`(?<!\\p{L})${firstOf(name)}(?!\\p{L})`, "u").test(event.happens ?? ""));
  return named.length ? { ...event, happens: `${event.happens} (${named.join(" and ")} ${named.length > 1 ? "are" : "is"} far away in these days, and not in the room: only in a letter, on the phone or in what you remember.)` } : event;
});

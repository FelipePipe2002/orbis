/*! Open Historia — reading what is open in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personThreads.test.js
//
// What the last pages have done with everything that is open (runtime/threads.js). Asked for the list anew, the 35B copied the old one, five
// lines of five. Asked of each by itself, and first what the pages do with it, it knew that the key was back with the teacher, that the
// debt still stood, and that a carved present was due on Friday.
import { addGameDays, compareGameDates } from "../../runtime/gameDates.js";
import { pageTold } from "../../runtime/person.js";
import { unreadOf } from "../../runtime/threads.js";
import { toYou } from "./personChain.js";
import { deadlineOf } from "./personDeadlines.js";
import { COMPACT_FORM, dayName, inLanguage, pick, record, text, whole, words } from "./personRequest.js";

export const PERSON_THREADS_TASK = "personThreads";
export const PERSON_DUE_TASK = "personDue";
const list = (value) => (Array.isArray(value) ? value : []);
const FRESH_MOST = 3;
const FRESH_ASKED = 5;
const DAYS_NAMED = 14;
const PAGES_MOST = 12;

const NOW = Object.freeze({ same: "they do not touch it", moved: "it has moved on", over: "it is over: done, given back, answered, or come to nothing" });
const NO_DAY = "no day";
const LATER = "later than these";
const sourceDays = (unread) => [...new Set([
  ...[...unread.pages, ...unread.played].slice(-PAGES_MOST).map((page) => page.date),
  ...unread.talks.flatMap((talk) => talk.lines.slice(-10).map((line) => line.date)),
].filter(Boolean))];
// (By its name alone, "on Sunday" was the Sunday after.)
const daysFrom = (date) => Array.from({ length: DAYS_NAMED }, (_, index) => { const on = addGameDays(date, index + 1); return [`${dayName(on)} (${index ? `in ${index + 1} days` : "tomorrow"})`, on]; });
const nothing = (said) => /^\W*(?:nothing|none|nobody|n\/a|no more)\b/i.test(said) || said.length < 12;
const SMALL = new Set(["you", "your", "the", "and", "his", "her", "him", "she", "for", "with", "that", "this", "has", "have", "must", "will", "are", "was", "still", "from", "back", "some", "their", "them"]);
export const wordsOf = (told) => [...new Set(String(told).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((word) => word.length > 2 && !SMALL.has(word)).map((word) => word.slice(0, 5)))];
// (George's charm was open, and came back as a new thing in other words.)
export const isSame = (one, other) => { const [a, b] = [wordsOf(one.what), wordsOf(other.what)]; const both = a.filter((word) => b.includes(word)).length; const less = Math.min(a.length, b.length); return less > 1 && (both >= less * 0.6 || (both > 1 && Boolean(one.due) && one.due === other.due)); };

// `unread`: what was lived since (runtime/threads.js unreadOf). `date`: today. `only`: "old" or "new", for a small model: with the open
// ones in view it gave them again as new, and a sister's dragon had no place left. (What is there already is left out by readThreads.)
export const buildThreadsRequest = (person, unread, { date = "", language = "", only = "", asked = FRESH_ASKED } = {}) => {
  const threads = only === "new" ? [] : list(person.threads);
  const sources = sourceDays(unread);
  const day = pick([NO_DAY, ...daysFrom(date).map(([name]) => name), LATER], "Only a new future deadline set by the pages or talks. Count from the date someone actually spoke. For an unchanged or elapsed deadline, choose no day. Never push it into a new week.");
  const pages = [...unread.pages, ...unread.played].slice(-PAGES_MOST);
  return {
    tool: { name: "submit_threads", description: "What has become of everything that is open, and what is newly open.", schema: record({
      ...Object.fromEntries(threads.map((_, index) => [`open${index + 1}`, record({
        did: words(4, 200, `What the pages and talks do with it, in one sentence, with who does what. "Nothing" where they do not touch it.`),
        now: pick(Object.values(NOW), "What that makes of it."),
        stands: words(4, 200, "How it stands now, in one short sentence, to the player as \"you\". A day by its name, never \"tomorrow\" or \"tonight\"."),
        day,
      })])),
      ...Object.fromEntries(Array.from({ length: only === "old" ? 0 : asked }, (_, index) => [`new${index + 1}`, record({
        what: words(4, 180, `${index ? "The next" : "Something"} that they open and that has to come back one day: a promise, a debt, an invitation, a task, a quarrel, a riddle. The weightiest first. One sentence to the player as "you", with who and what. Nothing that is open already, and nothing that was over on the same page. "Nothing" where there is ${index ? "no more" : "none"}.`),
        who: words(0, 60, "Who waits for it or is behind it, by name. Empty if nobody."),
        ...(sources.some((on) => on !== date) ? { source: pick(["", ...sources], "Which page or conversation first gives this task? Give the date it was said. Empty if unclear.") } : {}),
        day,
        else: words(4, 220, "What comes of it if you do nothing: what somebody then does or says, or what is lost. One sentence. It fits how weighty it is: a forgotten coffee ends no friendship."),
      })])),
    }) },
    systemPrompt: [
      `You keep account, for a life game, of what is open in the life of ${person.name}, who is "you" on its pages. It is ${dayName(date)}.`,
      person.people.length ? `[The people]\n${person.people.map((one) => `- ${one.name}, ${one.is}${one.animal ? ", an animal" : ""}`).join("\n")}` : "",
      list(person.agreed).length ? `[Agreed for a day. That is kept elsewhere, and is nothing new here]\n${person.agreed.map((one) => `- With ${one.who}${one.day ? `, ${dayName(one.day)}` : ""}: ${text(one.text, 160)}`).join("\n")}` : "",
      COMPACT_FORM,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      threads.length ? `[Open before]\n${threads.map((one, index) => `${index + 1}. ${one.what}${one.who ? ` (${one.who})` : ""}${one.due ? `, by ${dayName(one.due)}` : ""}${one.stands ? ` So far: ${one.stands}` : ""}`).join("\n")}` : "",
      pages.length ? `[What was lived since]\n${pages.map((page) => `${dayName(page.date)}. ${page.title}\n${pageTold(page, 1200)}`).join("\n\n")}` : "",
      ...unread.talks.map((talk) => `[Said between you and ${talk.who} since]\n${talk.lines.slice(-10).map((line) => `${line.date ? dayName(line.date) + ". " : ""}${line.me ? "You" : talk.who}: ${text(line.text, 300)}`).join("\n")}`),
      only === "old" ? "What has become of each?" : threads.length ? "What has become of each, and what is newly open?" : "What is open after this, for the days to come?",
    ].filter(Boolean).join("\n\n"),
  };
};
export const readThreads = (answer, person, { date = "" } = {}) => {
  if (!answer || typeof answer !== "object") return null;
  const dates = new Map(daysFrom(date));
  const sources = sourceDays(unreadOf(person));
  const threads = list(person.threads);
  // ("Tomorrow at four", kept as it was said, was tomorrow with every turn: a rival waited at his board for three weeks.)
  const named = (told, on) => told.replace(/\b(?:on )?tomorrow\b/gi, (_, at) => `${at ? "on" : "On"} ${dayName(addGameDays(on, 1))}`).replace(/\btonight\b/gi, `on the evening of ${dayName(on)}`);
  const toPlayer = (told, on = date) => named(toYou(told.replace(/\bthe player\b/gi, person.name), person), on);
  const old = Object.fromEntries(threads.flatMap((one, index) => {
    const said = answer[`open${index + 1}`];
    if (!said) return [];
    const over = said.now === NOW.over;
    const moved = said.now === NOW.moved;
    return [[one.id, { over, moved, stands: nothing(text(said.stands)) ? "" : toPlayer(whole(said.stands, 200)), due: moved ? dates.get(said.day) ?? "" : "" }]];
  }));
  const fresh = [];
  // (One that has just ended does not begin again, either.)
  for (let index = 1; index <= FRESH_ASKED && fresh.length < FRESH_MOST; index += 1) {
    const said = answer[`new${index}`];
    const source = sources.includes(said?.source) ? said.source : "";
    const what = toPlayer(whole(said?.what, 180), source || date);
    if (nothing(what)) continue;
    const original = source ? deadlineOf(what, source) : "";
    const next = { what, who: nothing(`${text(said.who, 60)}            `) ? "" : text(said.who, 60), due: original || dates.get(said.day) || "", else: nothing(text(said.else)) ? "" : toPlayer(whole(said.else, 220)) };
    // (What it says of one that is there already belongs to that one.)
    const there = threads.find((one) => isSame({ ...one, due: old[one.id]?.due || one.due }, next));
    if (there && old[there.id]?.moved) Object.assign(old[there.id], { ...(there.else ? {} : { else: next.else }), due: old[there.id].due || next.due });
    if (!there && !fresh.some((one) => isSame(one, next))) fresh.push(next);
  }
  return { old, fresh };
};

// ---- When its day has come --------------------------------------------------------------------------------

const DONE = "it has been seen to already, and is only given, shown or told on that day";
const PLANNED = "one of these plans is about it, and it is told with that plan";
const NOT = "nothing has been done for it";
const LET_BE = "there is nothing more to it";
// `plans`: what the player sets out to do in these days, judged.
export const buildDueRequest = (person, due, { plans = [], date = "", language = "" } = {}) => ({
  tool: { name: "submit_due", description: "Whether it was seen to.", schema: record(Object.fromEntries(due.map((_, index) => [`due${index + 1}`, record({
    by: words(4, 160, "What shows that it was seen to: something done before, or a plan, by its number. \"Nothing\" where there is no such thing."),
    is: pick([DONE, PLANNED, NOT, LET_BE], "What that makes of it. To mean to do something is not to do it."),
  })]))) },
  systemPrompt: [`You keep account, for a life game, of what is open in the life of ${person.name}, who is "you". It is ${dayName(date)}.`, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[Whose day comes now]\n${due.map((one, index) => `${index + 1}. ${one.what}, by ${dayName(one.due)}.${one.stands ? ` So far: ${one.stands}` : " Nothing has been told of it since."}`).join("\n")}\n\n[What ${person.name} sets out to do in these days]\n${plans.map((plan, index) => `${index + 1}. ${text(plan.text, 200)}`).join("\n") || "Nothing of their own."}\n\nWas each of them seen to?`,
});
export const readDue = (answer, due) => due.map((one, index) => ({ ...one, is: { [DONE]: "done", [PLANNED]: "planned", [LET_BE]: "over" }[answer?.[`due${index + 1}`]?.is] ?? "not" }));

// The pages they ask for, as what is certain in these days (personChain.js beatsOf). `due`: readDue. `quiet`: one that nobody has spoken of
// for weeks, or null, and the day it comes up.
const afar = (person, who) => { const one = who && person.people.find((other) => other.name.toLowerCase().includes(who.toLowerCase())); return one && (one.far || one.away) ? ` (${one.name} is somewhere else: by letter, by phone or by what others tell.)` : ""; };
// (Over a light bulb not paid for, a landlord put them out of the flat.)
export const threadBeats = (person, { due = [], quiet = null, on = "" } = {}) => [
  ...due.filter((one) => one.is === "done" || (one.is === "not" && one.else)).map((one, index) => ({
    id: `t${index}`, date: one.on,
    told: one.is === "done" ? `This is the day for something that was open: ${one.what} You have seen to it${one.stands ? ` (${one.stands})` : ""}, and now it comes to pass, before those it is about.${afar(person, one.who)}`
      : `The day has come and gone for something that was open: ${one.what} You have not done it. So this happens now: ${one.else} It is as big as the thing itself and no bigger: over something small nobody weeps or breaks with you, and it can be told with a wink.${afar(person, one.who)}`,
  })),
  ...(quiet ? [{ id: `t${due.length}`, date: on, told: `Something comes up again of which nobody has spoken for weeks: ${quiet.what}${quiet.stands ? ` ${quiet.stands}` : ""} On this page it takes a step or comes to its end, by what somebody does.${afar(person, quiet.who)}` }] : []),
].sort((a, b) => compareGameDates(a.date, b.date));

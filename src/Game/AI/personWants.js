/*! Open Historia — whether those the player's person knows have got what they wanted © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personWants.test.js
//
// What somebody wants changed only by what was done or said with them. A father
// wanted his son to find work for a week after the son had it, since it was the
// mother who had gone along; a recruiter asked again for what she had been
// shown (a player's game, 2026-12-24). So once something was done, everybody's
// wish is held against it: what has come of it first, then whether it still
// stands. What they want instead is asked by itself, of those who have had
// theirs: beside the judging it stayed empty.
//
// When it is asked, and what it changes: runtime/person.js wantsDue, withWants.

import { isFamily } from "../../runtime/lore.js";
import { feelingWord, hash, pageTold, splitWords } from "../../runtime/person.js";
import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_WANTS_TASK = "personWants";
export const PERSON_NEXT_WANTS_TASK = "personNextWants";

const PAGES = 8;
const fold = (value) => String(value ?? "").toLowerCase();
const STANDS = Object.freeze({ open: "it has not happened: they still want it", met: "it has happened, wholly or in what matters", gone: "it can never happen any more" });
const NOWHERE = "none of them";
export const wishers = (person) => person.people.filter((one) => one.wants && !one.animal);

// Those whose wish anything of these days can have to do with: whoever was in it, was named in it or talked with, and the family. (Asked
// of all of them each time, it took longer with every friend: seventy-six seconds of a month at school.) `fixed`: whose wish is their
// author's, and not to be had: one of the scenario's own.
const ASKED_MOST = 8;
export const wishersNow = (person, { plans = [], since = "", fixed = () => false } = {}) => {
  const pages = person.diary.filter((entry) => !since || entry.date >= since).slice(-PAGES);
  const said = fold(JSON.stringify([plans.map((plan) => [plan.text, plan.who, plan.comes]), pages.map((entry) => [entry.who, entry.plan, entry.title, entry.text, entry.lines])]));
  const near = (one) => said.includes(fold(one.name).split(" ")[0]) || one.talk?.some((line) => line.me && (!since || line.date >= since));
  const all = wishers(person).filter((one) => !fixed(one));
  return [...all.filter(near), ...all.filter((one) => !near(one) && isFamily(one))].slice(0, ASKED_MOST);
};

// `plans`: what has just come of what they set out to do (personRequest.js readPlans), not in the diary yet.
export const buildWantsRequest = (person, { plans = [], after = {}, country = "", date = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const others = wishers(person);
  const did = (plan) => splitWords(plan.plan ?? plan.text).filter(({ kind }) => kind !== "note").map((part) => part.text).join(" ");
  const happened = [
    `${name} now:${after.workNow || person.work ? ` Work: ${after.workNow || person.work}.` : ""}${person.lives ? ` Home: ${after.homeNow || person.lives}` : ""}`,
    // An ordinary page can finish a job, often in its last sentence. A
    // partial view of just the plans left people asking for it once more.
    ...person.diary.filter((entry) => ["plan", "people", "start", "story", "next", "opening"].includes(entry.kind) || (entry.kind === "days" && (entry.you || entry.lines?.length))).slice(-PAGES).map((entry) => `${entry.date} ${entry.plan ? `${name} set out to: ${text(did(entry), 160)} (${entry.went === "done" ? "done" : entry.went === "part" ? "done in part" : entry.went === "going" ? "under way" : "it came to nothing"}). ` : ""}${pageTold(entry, 1200)}`),
    ...plans.map((plan) => `${plan.date} ${name} set out to: ${text(did(plan), 160)} (${plan.went}). ${text(plan.comes, 260)}`),
    ...others.flatMap((one) => one.memory.slice(-3).map((entry) => `${entry.date} ${one.name} remembers: ${entry.text}`)),
  ];
  return {
    tool: { name: "submit_wishes", description: "What has become of each wish.", schema: record(Object.fromEntries(others.map((one, index) => [`wish${index + 1}`, record({
      // (The plain fact first: asked at once whether it still stands, everything did. And where it is written: a
      // phone nobody had bought was bought.)
      where: pick([NOWHERE, ...happened.map((_, at) => `${at + 1}`)], `The number of the line that shows that ${name} has done or has now what ${one.name} wants, or a part of it.`),
      so: words(8, 200, `What that line says of it, in one short sentence that begins with "${name}". "Nothing" where there is none.`),
      stands: pick(Object.values(STANDS), `Whether what ${one.name} wants has come about by that, whoever else was there when it was done.`),
    })]))) },
    systemPrompt: [
      `You keep account, in a life-simulation game, of what the people around ${name} want of ${name}, and of whether they have had it.`, worldLine({ country, date, rules }),
      `[What has happened]\n${happened.map((line, at) => `${at + 1}. ${line}`).join("\n")}`,
      `Go by what is written and by nothing else. What was done counts as done for everybody, and who lives or works with ${name} has heard of it.`, inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: others.map((one, index) => `wish${index + 1}. ${one.name}, ${one.is}${one.animal ? " (an animal)" : ""}, who ${feelingWord(one.feels).replace("them", name)}, wants: ${one.wants}`).join("\n"),
  };
};

// Of those whose wish no longer stands: [{ who, met, so }].
export const readWants = (answer, person) => wishers(person).flatMap((one, index) => {
  const said = answer?.[`wish${index + 1}`];
  if (![STANDS.met, STANDS.gone].includes(said?.stands) || said.where === NOWHERE) return [];
  return [{ who: one.name, met: said.stands === STANDS.met, so: whole(said.so, 200, 230) }];
});

// What each of them wants now. The old wish is not shown: told of it, the 9B wished for the same in other
// words. What kind of thing it is, the dice say, for no two the same.
const KINDS = Object.freeze([
  "help with something they cannot do alone", "an hour together, at something they like", "to be listened to about a matter of their own", "something fetched, lent or put right", "to come along somewhere, or meet somebody", "an honest word about something between the two of them",
  "to take over a duty of theirs for a while", "advice in something the other knows better",
]);
// `settled`: what readWants found.
export const buildNextWantsRequest = (person, settled, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const first = Math.floor(hash(`${name}:${date}:wish`) * KINDS.length);
  return {
    tool: { name: "submit_new_wishes", description: "What they want now.", schema: record(Object.fromEntries(settled.map(({ who }, index) => [`wish${index + 1}`, words(20, 150, `The end of the sentence "${who} wants ${name} …", beginning with "to": one certain thing, with what, where or whom, that ${name} can do within weeks and that is then done.`)]))) },
    systemPrompt: [`You know the people around ${name} in a life-simulation game. Each wants one thing of ${name}, out of their own life: small and certain, nothing that goes on for ever, and nothing about ${name}'s work or character.`, worldLine({ country, date, facts, rules }), person.town ? `They live in or near ${person.town}.` : "", inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: settled.map(({ who }, index) => { const one = person.people.find((other) => other.name === who); return `wish${index + 1}. ${who}, ${one.is}${one.animal ? " (an animal)" : ""}, who ${feelingWord(one.feels).replace("them", name)}.${one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""}${one.own?.length && !one.own.at(-1).secret ? ` In the life of ${who}, lately: ${one.own.at(-1).text}` : ""} What ${who} wants now: ${KINDS[(first + index * 3) % KINDS.length]}.`; }).join("\n\n"),
  };
};
export const withNextWants = (settled, answer) => settled.map((one, index) => ({ ...one, wants: whole(answer?.[`wish${index + 1}`], 150, 190).replace(/[\s,;:…]+$/, "") }));

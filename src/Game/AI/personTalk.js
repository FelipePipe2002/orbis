/*! Open Historia — talking with somebody the player's person knows © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personTalk.test.js
//
// One request for each thing said: what goes through the other's head, whether
// they agree, the words, and what is settled by them. They are told what they
// can know and no more: their own part in this life, what anybody sees of it,
// and what the papers write. How the others feel, and what the player's person
// did without them, is left out, so that nobody lets slip what they never heard
// ("a teacher knew of a pupil's secret plan", 2026-12-23).
//
// What a talk leaves behind is worked out in runtime/person.js (withTalk).

import { FEELS, NEW_PAY, healthWord, sumNamed, wordsAsRead } from "../../runtime/person.js";
import { addGameDays } from "../../runtime/gameDates.js";
import { describeSkills } from "../../runtime/skills.js";
import { dayName, inLanguage, pick, record, text, words, worldLine } from "./personRequest.js";

export const PERSON_TALK_TASK = "personTalk";
export const PERSON_LINES_TASK = "personLines";

const LINES_READ = 10;
const DAYS_AHEAD = 10;
const NO_DAY = "no day was named";
const ANSWERS = Object.freeze(["was not asked for anything", "says yes", "says yes on a condition", "will think about it", "says no"]);
// What a talk has settled, asked by itself: "Saturday is fine" was a yes with a
// condition to the 9B, and the meeting was lost (2026-12-23).
const SETTLED = Object.freeze({ nothing: "nothing is settled yet", day: "they will meet or do something on a day both named", deed: "one of them will do or bring something" });
// How warm somebody is, by what they feel: without it a wife haggled over a gift.
const WARMTH = [[15, "You would rather not talk to them at all."], [35, "You are short with them, and give nothing away."], [55, "You are fair and a little careful, as with anybody."], [75, "You like them and are glad to help where it costs you little."], [101, "You love them: you listen first, you give without counting, and you are honest even when it hurts."]];

const list = (value) => (Array.isArray(value) ? value : []);
const daysAhead = (date) => new Map(Array.from({ length: DAYS_AHEAD }, (_, index) => addGameDays(date, index)).filter(Boolean).map((day, index) => [index === 0 ? `today, ${dayName(day)}` : dayName(day), day]));

// What this one knows of the other: what they lived through together, and what anybody sees.
const whatTheyKnow = (person, one) => [
  `[What ${one.name} knows of ${person.name}]`,
  [person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.lives ? `Home: ${person.lives}` : "", healthWord(person.health) === "well" ? "" : `Looks ${healthWord(person.health)}.`].filter(Boolean).join(" "),
  // (What anybody sees of them: what they have hardly begun to learn, nobody.)
  ...describeSkills(person.skills.map((skill) => ({ ...skill, practice: "", talent: "" })), { least: 30 }),
  ...one.memory.map((entry) => `- ${entry.date}: ${entry.text}`),
  ...person.diary.filter((entry) => entry.who === one.name && entry.text).slice(-2).map((entry) => `- ${entry.date}: ${text(entry.text, 320)}`),
  ...person.agreed.filter((entry) => entry.who === one.name).map((entry) => `- Agreed${entry.day ? ` for ${dayName(entry.day)}` : ""}: ${entry.text}`),
].filter(Boolean).join("\n");

const conversation = (person, one, said = "") => [...one.talk.slice(-LINES_READ).map((line) => (line.me ? wordsAsRead(line.text, person.name) : `${one.name}: ${text(line.text, 500)}`)), ...(said ? [wordsAsRead(said, person.name)] : [])].join("\n");

export const buildTalkRequest = (person, who, said, { country = "", date = "", facts = "", rules = "", language = "", papers = [] } = {}) => {
  const one = person.people.find((entry) => entry.name === who);
  const days = daysAhead(date);
  const named = talkedSum(person, one, said);
  return {
    tool: {
      name: "submit_reply", description: `What ${one.name} answers.`,
      schema: record({
        thinks: words(10, 220, `What goes through the head of ${one.name}, in one sentence. Nobody hears it.`),
        answer: pick(ANSWERS, `What ${one.name} makes of what was just asked or offered.`),
        says: words(8, 700, `The words of ${one.name}, as people talk: one to four sentences, "I" and "you", no quotation marks. What ${one.name} does with it, if anything, stands between asterisks: *opens the link and reads*.`),
        feels: pick(Object.keys(FEELS), `How ${one.name} feels about ${person.name} after these last words. Ordinary words change nothing.`),
        remembers: words(10, 170, `What ${one.name} will remember of this whole talk, in one sentence.`),
        wants: words(5, 160, `What ${one.name} wants of ${person.name} from now on. Whoever was given or shown what they wanted wants something else now.`),
        settled: pick(Object.values(SETTLED), "What both have now said yes to, by the words spoken so far."),
        agreed: words(0, 180, `That, in one sentence, with names and not "we": who does what, or where they meet. Empty when nothing is settled.`),
        new_work: words(0, 130, `Only if ${one.name} has now given ${person.name} work, or found it for them, for certain: the work, in one line. Else empty.`), pay: pick(Object.keys(NEW_PAY), "The pay for it, beside what is usual in the country."),
        day: pick([NO_DAY, ...days.keys()], "The day it is for."),
        ...(named ? { money: pick(["nothing changes hands now", `${person.name} hands it to ${one.name} now`, `${one.name} hands it to ${person.name} now`], "The sum of money they speak of.") } : {}),
      }),
    },
    systemPrompt: [
      `You are ${one.name} in a life-simulation game, talking with ${person.name}. To ${person.name} you are: ${one.is}. A player speaks for ${person.name}; you are yourself.`,
      worldLine({ country, date, facts, rules }),
      `${WARMTH.find(([most]) => one.feels < most)[1]} What you want of ${person.name}, where "him", "her" and "them" are ${person.name}: ${one.wants || "nothing in particular"}`,
      whatTheyKnow(person, one),
      papers.length ? `[In the papers, if it comes up]\n${papers.slice(-3).map((title) => `- ${text(title, 140)}`).join("\n")}` : "",
      `What stands in square brackets has really happened, here and before your eyes: what you were shown you have seen, opened and read with all it holds, what you were given you have. Say what you make of it. Never ask again for what you were given, and do not doubt it for the sake of doubting. What ${person.name} says of their work and skills is true, and shows in what you see.`,
      `Answer what was just said, as this one person would, with your own humour and temper. Say yes to what you would say yes to and no to what you would not; be hurt, tease, change the subject or end the talk as it comes. Small things are given freely; what is dear is not given only because it is asked. You know only what is written here and your own trade; what you do not know you do not know. Do not say again what was said already, and do not talk of prices and hard times unless ${person.name} does. Name no sums of money.`,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `${conversation(person, one, said)}\n\n(In the last line "I" is ${person.name} and "you" is ${one.name}.) What does ${one.name} answer?`,
  };
};

// The sum the last words are about: the one just named, else the one the other named before.
export const talkedSum = (person, one, said) => sumNamed(said, person.money.unit) || sumNamed([...list(one?.talk)].reverse().find((line) => !line.me)?.text ?? "", person.money.unit);

const plain = (value, name) => text(value, 700).replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*`, "i"), "").replace(/^["“”«]+|["“”»]+$/g, "").trim();

export const readTalk = (answer, person, who, said, { date = "" } = {}) => {
  const one = person.people.find((entry) => entry.name === who);
  const says = plain(answer?.says, who);
  if (!one || !says) return null;
  // (A deed somebody sets as their condition is not agreed on until the other has said yes to it.)
  const settled = (answer.settled === SETTLED.day && answer.answer !== "says no") || (answer.settled === SETTLED.deed && answer.answer === "says yes");
  const refused = answer.answer === "says no";
  const named = talkedSum(person, one, said);
  return {
    ...(text(answer.new_work).length > 7 ? { work: text(answer.new_work, 160), pay: answer.pay } : {}),
    says, feels: answer.feels in FEELS ? answer.feels : "the same", remembers: text(answer.remembers, 180), wants: text(answer.wants, 200), sum: named,
    ...(settled && text(answer.agreed, 200).length > 7 ? { agreed: { text: text(answer.agreed, 200), day: daysAhead(date).get(answer.day) ?? "" } } : {}),
    ...(named && !refused && String(answer.money ?? "").startsWith(`${person.name} hands`) ? { money: "gives" } : {}),
    ...(named && !refused && String(answer.money ?? "").startsWith(`${one.name} hands`) ? { money: "gets" } : {}),
  };
};

// ---- What the player could say ------------------------------------------------------------------------

// Three things to say, each another way to go; the player picks one, changes it or writes their own.
export const buildLinesRequest = (person, who, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const one = person.people.find((entry) => entry.name === who);
  const line = (description) => words(8, 260, `${description} One or two sentences, as spoken to ${one.name}: "I" and "you".`);
  const answering = one.talk.at(-1) && !one.talk.at(-1).me;
  return {
    tool: { name: "submit_lines", description: "Three things to say.", schema: record(answering
      ? { warm: line("Going along with what was just said, or part of it."), curious: line("Asking for more: why, how, on what terms."), firm: line("Saying no to it, or setting a limit.") }
      : { warm: line("Something for the other: about them, or what they want."), curious: line("A favour or a proposal of their own."), firm: line("Something difficult that should be said.") }) },
    systemPrompt: [`A player lives as ${person.name} in a life-simulation game and is talking with ${one.name}, ${one.is}. Suggest three things ${person.name} could say, which lead different ways.`, worldLine({ country, date, facts, rules }), whatTheyKnow(person, one), person.trouble ? `What weighs on ${person.name}: ${person.trouble}` : "", `${one.name} wants: ${one.wants || "nothing in particular"}`, inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: one.talk.length ? `${conversation(person, one)}\n\nWhat could ${person.name} say now?` : `Nothing has been said yet. How could ${person.name} begin?`,
  };
};

export const readLines = (answer, person) => [...new Set(["warm", "curious", "firm"].map((kind) => plain(answer?.[kind], person.name)).filter(Boolean))];

/*! Open Historia — stepping into what happens to the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personScene.test.js
//
// "The events that happen, i cant react to those or interrupt" (a player,
// 2026-12-23). A page of the diary can be stepped into: the player says or does
// something, those who are there answer, and after a few turns it has ended
// another way than it was told, or not. What is changed by it is written back
// to that page (runtime/person.js withSceneBeat).

import { SECRETS_KEPT, asCalled, loreTold, nameTold } from "../../runtime/lore.js";
import { describeSkills } from "../../runtime/skills.js";
import { oddTold } from "../../runtime/lifeOdd.js";
import { FEELS, NEW_PAY, splitWords, sumNamed, wordsAsRead } from "../../runtime/person.js";
import { couldField, readCould } from "./personDeeds.js";
import { learntField } from "./personLore.js";
import { inLanguage, linesOf, pick, record, spoken, text, words, worldLine } from "./personRequest.js";

export const PERSON_SCENE_TASK = "personScene";
// After so many turns of the player's a scene comes to its end.
export const SCENE_MOST = 7;
const NOBODY = "nobody they know";
const NEWCOMER = "somebody who comes in now";
const ENDS = Object.freeze({ on: "it goes on", well: "it ends well for them", part: "it ends with a part of what they wanted", ill: "it ends badly for them" });

const STAYS = "yes, somebody is still there, or has just come";
const ALONE = "no, the last one has gone, or they have gone away from them";

export const buildSceneRequest = (person, entry, said, { luck = "even", behind = "", story = null, absent = [], lore = [], country = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  // (Free to, the 9B ended every second scene badly: only bad luck does.)
  const beats = (entry.lines ?? []).filter((line) => line.me).length;
  const last = beats + 1 >= SCENE_MOST;
  // (Nothing is settled by the first word: a job came of one sentence.)
  const first = beats === 0;
  // (`story`: { along }, a great moment of the scenario's, and those who go through it with them. It has a few turns at least.)
  const early = story && beats < 2;
  const along = (story?.along ?? []).filter((who) => !absent.includes(who));
  const known = person.people.map((one) => one.name);
  // (Given "the clerk" as an example of a name, the 9B had a clerk in every kitchen, who said the player's lines.)
  const here = whoIsHere(person, entry, said).filter((who) => !absent.includes(who));
  const sum = sumNamed(said, person.money.unit);
  const note = splitWords(said).some(({ kind }) => kind === "note");
  return {
    tool: { name: "submit_scene", description: "What happens now.", schema: record({
      // (Told that nobody holds them back, his friends held him back: where it has moved to is asked before anybody speaks.)
      ...(story ? {
        doubts: words(0, 120, "What somebody there has against it, in a few words. Empty if nobody has."),
        then: words(20, 220, `Where ${name} is now, after doing what they have just said or done, and who is with them there. What ${name} does has been done, doubts or no doubts: whoever runs has run, and is where they were running to.`),
      } : {}),
      // (Asked what they would pay for such an evening, eight guests looked for the dishwasher.)
      answer: words(0, 200, `What those who are there answer to what ${name} has just said, asked or done, in one line: the plain answer, yes or no, how much. Empty only if it calls for none.`),
      scene: { type: "array", minItems: 1, maxItems: 5, description: `${story ? "It plays there, where they are now, with what is met there. " : ""}What the others say and do now, in the order it goes: that answer first, in their own words, then what follows from it. Nothing that was said before. Never a word or a deed of ${name}.`, items: record({
        who: pick([...here, NEWCOMER, "-"], "Who speaks. \"-\" for a line of what happens. Whoever comes in is no one the player knows already."), does: words(0, 150, "What they do with it, as it is seen by others: \"looks at the screen\". In ten words at most. Empty most of the time."), says: words(4, 300, "Only the words that leave their mouth, without quotation marks; or, for \"-\", one or two sentences of what happens."),
      }) },
      // (She had gone, and shut the door behind her, and the player was still asked what they say: "how do I stop it?", 2026-12-24.)
      left: pick([STAYS, ALONE], `Whether anybody at all, with a name or without one, is still there with ${name} after the last of these lines.`),
      stands: pick(first || early ? [ENDS.on] : [...(last ? [] : [ENDS.on]), ENDS.well, ENDS.part, ...(luck === "against" ? [ENDS.ill] : [])], `How it stands after that for ${name}. It ends when what it is about is settled, or somebody leaves.`),
      changed: words(0, 220, `What is different now from how the page was written, in one sentence. Empty while nothing is.`),
      ...learntField(person, "somebody there", `What somebody there has just been told, or found out, of what ${name} keeps hidden: who, and what, in one sentence. Ordinary things of ${name} are not hidden.`),
      who: pick([NOBODY, ...known], "Whom it is mostly with."), feels: pick(Object.keys(FEELS), `How that person feels about ${name} now.`),
      ...(first ? {} : { new_work: words(0, 130, `Only if one of these very lines tells ${name} in so many words that the work is theirs: the work, in one line. An interest, a test or a promise is none. Else empty.`), pay: pick(Object.keys(NEW_PAY), "The pay for it, beside what is usual in the country.") }),
      ...(sum ? { money: pick(["nothing changes hands", `${name} pays it`, `${name} is given it`], "The sum just named.") } : {}),
      wants: words(0, 160, `What that person wants of ${name} from now on, if it is something else. Else empty.`),
      ...(last ? {} : couldField(name, language)),
      ask: words(0, 200, `The question that is left for ${name} to answer now, only the words they say. Else empty.`),
    }) },
    systemPrompt: [
      `You lead a scene of a life-simulation game. A player is ${name} and has stepped into what the diary told; you are everybody else, and the place. Only those are here who were on the page already, or who come in now with a reason.`, worldLine({ country, date: entry.date, facts, rules }),
      [`[${name}]`, person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.about ? `In the player's words: ${text(person.about, 900)}` : "", nameTold(person)].filter(Boolean).join(" "),
      lore.length ? `[Of the story behind ${name}, in the player's words: it is true]\n${loreTold(lore).join("\n")}\n${SECRETS_KEPT}` : "",
      oddTold(person, entry.date),
      // (Given how it ends, the 9B ended it with the first word: a troll was beaten before it had come in.)
      behind ? `[For you alone: what is really so, and how it would go by itself. Nobody says or shows it who would not. Nothing of it that the page does not tell has happened yet${last ? "" : `: it comes one step at a time, never the end of it at once, and ${name} is in the middle of it`}]\n${text(behind, 1500)}` : "",
      // (With his friends told to be people, a boy who shouted that they had to go was held on his chair until the exam was over.)
      story ? `This is a great moment. It moves with every line ${name} says or does: where they run, the scene runs with them, to the next place if they go there. If they go the way it would go by itself, whoever goes with them there comes along now, with a word of doubt at most; nobody holds them back, sends them to somebody else or asks them to wait. If they go another way, it goes that way, and has its price.` : "",
      describeSkills(person.skills).join("\n"),
      known.length ? `[People ${name} knows]\n${person.people.map((one) => `- ${one.name}, ${one.is}${one.animal ? ", an animal, which does not speak" : ""}.${one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""} Wants: ${one.wants || "nothing in particular"}${one.name === entry.who && describeSkills(one.skills).length ? ` Good or bad at: ${describeSkills(one.skills).map((line) => line.slice(2)).join(" ")}` : ""}`).join("\n")}` : "",
      `What stands in square brackets has really happened, there and before their eyes: who was shown something has seen it with all it holds, who was given something has it. Nobody asks again for what they were given, or says again what was said. What ${name} can do is true and shows. A good answer moves people, a clumsy one costs; they are neither walls nor servants. The page was how it would have gone without this: now it can go another way.`,
      note ? "What the player says is so, is so." : "", inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `[The page: ${text(entry.title, 140)}]\n${sceneSoFar(person, entry)}\n\n${wordsAsRead(said, name)}${story && !first && along.length ? `\n[${along.join(", ")} ${along.length > 1 ? "are" : "is"} in it with ${name}, whatever ${name} does now. What they had against it has been said, and nobody says it again.]` : ""}\n\nWhat happens now?`,
  };
};

// Those a page has: who it is about, who has spoken on it, and whom the player calls in.
const whoIsHere = (person, entry, said) => {
  const own = person.name.toLowerCase();
  const called = person.people.filter((one) => String(said).toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(one.name.toLowerCase().split(" ")[0])).map((one) => one.name);
  const all = [entry?.who, ...(entry?.lines ?? []).filter((line) => !line.me).map((line) => line.who), ...called].map((who) => text(who, 40)).filter((who) => who && who.toLowerCase() !== own && who !== NEWCOMER);
  return all.filter((who, index) => all.findIndex((other) => other.toLowerCase() === who.toLowerCase()) === index);
};

export const sceneSoFar = (person, entry) => (entry.lines?.length
  ? entry.lines.slice(-14).map((line) => (line.me ? wordsAsRead(line.says, person.name) : line.who ? `${line.who}: ${line.says}` : line.says)).join("\n")
  : text(entry.text, 1400));

// { lines, ends: "" | "well" | "part" | "ill", changed, who, feels, work, pay, money, sum, ask }, or null.
export const readScene = (answer, person, said, entry = null) => {
  // (Not the player's own words, nor those of people they know who are not there.)
  const here = [entry?.who, ...(entry?.lines ?? []).map((line) => line.who)].map((who) => String(who ?? "").toLowerCase());
  // (Nor what is told in the first person, which is the player's voice again: "I have work here that cannot wait.")
  const lines = linesOf(answer).filter(({ who, says }) => who || !/^I\b/.test(says)).filter(({ who }) => { const name = who.toLowerCase(); return name !== person.name.toLowerCase() && (!entry || here.includes(name) || String(said).toLowerCase().includes(name.split(" ")[0]) || !person.people.some((one) => one.name.toLowerCase() === name)); });
  // (Nor what the page already has, word for word, nor the player's words given back.)
  const bare = (line) => splitWords(line.says).filter(({ kind }) => kind === "says").map((part) => part.text.toLowerCase()).join(" ") || line.says.toLowerCase();
  const before = new Set([...(entry?.lines ?? []), { says: said }].map(bare));
  const fresh = lines.filter((line) => !before.has(bare(line))).map((line) => (line.who === NEWCOMER ? { ...line, who: "A newcomer" } : line)).map((line) => (line.who ? { ...line, says: asCalled(person, person.people.find((one) => one.name === line.who) ?? { name: line.who }, line.says, [...(entry?.lines ?? []).filter((other) => other.me).map((other) => other.says), said].join(" ")) } : line));
  if (!fresh.length) return null;
  // (Where they are by now is told first, so that the next line begins there.)
  const then = text(answer?.then, 260);
  if (then && !before.has(then.toLowerCase())) fresh.unshift({ who: "", says: then });
  const ends = Object.keys(ENDS).find((key) => ENDS[key] === answer.stands) ?? "on";
  const sum = sumNamed(said, person.money.unit);
  return {
    lines: fresh, ends: ends === "on" ? "" : ends, ...(ends === "on" && answer.left === ALONE ? { alone: true } : {}), changed: text(answer.changed, 260), who: person.people.some((one) => one.name === answer.who) ? answer.who : "", feels: answer.feels in FEELS ? answer.feels : "the same",
    ...(text(answer.new_work).length > 7 && ["well", "part"].includes(ends) ? { work: text(answer.new_work, 160), pay: answer.pay } : {}), sum, ...(sum && /pays it$/.test(answer.money ?? "") ? { money: "gives" } : sum && /given it$/.test(answer.money ?? "") ? { money: "gets" } : {}),
    ...(text(answer.learnt).length > 7 ? { learnt: text(answer.learnt, 240) } : {}), wants: text(answer.wants, 200), ask: ends === "on" ? spoken(answer.ask) : "", ...(ends === "on" ? { could: readCould(answer.could) } : {}),
  };
};

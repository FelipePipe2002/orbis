/*! Open Historia — the first scene of a life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personOpening.test.js
//
// "Maybe a starting scenario? so it starts the game and the AI knows where we are" (a player, 2026-12-25). What they wrote of where
// and how it begins becomes the first page of their diary, open for them to step into (personScene.js). It stops where they would act.

import { asCalled, loreTold, nameTold, SECRETS_KEPT } from "../../runtime/lore.js";
import { splitWords } from "../../runtime/person.js";
import { describeSkills } from "../../runtime/skills.js";
import { couldField, readCould } from "./personDeeds.js";
import { dayName, inLanguage, linesOf, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_OPENING_TASK = "personOpening";
export const OPENING_ID = "life-opening";
const NOBODY = "nobody in particular";

// `named`: those of the scenario's cast whom the player puts there and does not know yet; `ahead`: what comes that day by itself.
export const buildOpeningRequest = (person, { named = [], ahead = [], lore = [], country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const known = [...person.people, ...named];
  return {
    tool: { name: "submit_opening", description: "The first page.", schema: record({
      where: words(2, 80, `The town it begins in or nearest to, as "town, country".`),
      title: words(6, 80, "A headline for this page."),
      opens: words(160, 620, `Where ${name} is and what is seen, heard and smelled there, in three to five sentences, in the present tense and never as "I": ${name} is told of by name. All the player has written of it, and true details of the place and the day beside it.`),
      talk: { type: "array", minItems: 0, maxItems: 5, description: `What the others there say, in the order it goes. Empty where ${name} is alone. ${name} has not said a word yet: no line answers, thanks or agrees with ${name}.`, items: record({
        who: words(1, 40, `Who speaks, by the name given above, or by what they do there. Never ${name}.`), says: words(4, 240, "Their very words, without quotation marks."),
      }) },
      closes: words(20, 260, `The last thing that happens before ${name} would have to say or do something, as it is seen.`),
      who: pick([NOBODY, ...known.map((one) => one.name)], "Whom it is mostly with."),
      ...couldField(name, language),
    }) },
    systemPrompt: [
      `You write the first page of a life-simulation game. In whatever is told and is not said by somebody, ${name} is "you", in the present tense. A player is ${name}, and ${person.opening ? "has written where and how it begins. What the player wrote is so." : "has left it to you where and how it begins: in the middle of an ordinary hour of this very day, in a place that belongs to this life, a moment before something begins."}`, worldLine({ country, date, facts, rules }),
      [`[${name}]`, person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.about ? `In the player's words: ${text(person.about, 1200)}` : "", nameTold(person)].filter(Boolean).join(" "),
      describeSkills(person.skills, { least: 45 }).slice(0, 8).join("\n"),
      lore.length ? `[Of the story behind ${name}, in the player's words: it is true]\n${loreTold(lore).join("\n")}\n${SECRETS_KEPT}` : "",
      person.people.length ? `[People ${name} knows]\n${person.people.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""}`).join("\n")}` : "",
      named.length ? `[Others who are named, and whom ${name} has not met yet]\n${named.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${one.manner}` : ""}`).join("\n")}` : "",
      ahead.length ? `[For you alone: what comes about by itself on this day or the next. It has not happened yet and nobody speaks of it; nothing you write goes against it, but for what the player wrote]\n${ahead.map((one) => `- ${text(one, 420)}`).join("\n")}` : "",
      `Only those are there who belong there. People talk as people talk, each in their own way. Never what ${name} feels, thinks, answers or decides: that is the player's. Whoever has not met ${name} does not know the name.`, inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `[Where and how it begins, on the morning of ${dayName(date)}, in the player's words, where "I" is ${name}]\n${splitWords(person.opening).map((part) => part.text).join(" ") || text(person.opening, 1500) || "(Nothing was written of it.)"}`,
  };
};

// { where, entry }, or null. (Nothing the player's person is made to say; and what somebody asks there is answered there: put beside the
// people to talk with, it was "a weird chat at the start, but we did not even start the year", a player, 2026-12-24.)
export const readOpening = (answer, person, { date = "", named = [] } = {}) => {
  const own = person.name.toLowerCase();
  const lines = linesOf({ ...answer, closes: text(answer?.closes, 300) }).filter((line) => line.who.toLowerCase() !== own)
    .map((line) => (line.who ? { ...line, says: asCalled(person, person.people.find((one) => one.name === line.who) ?? { name: line.who }, line.says) } : line));
  if (text(answer?.opens).length < 40) return null;
  const who = [...person.people, ...named].some((one) => one.name === answer.who) ? answer.who : "";
  // (What is seen first is longer than a line of a scene.)
  lines[0] = { who: "", says: whole(answer.opens, 620, 700) };
  return {
    where: text(answer.where, 80),
    entry: { id: OPENING_ID, date, round: 0, kind: "opening", title: text(answer.title, 100) || "Where it begins", text: "", lines, could: readCould(answer.could), ...(who ? { who } : {}) },
  };
};

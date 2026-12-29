/*! Open Historia — others have the idea, and come to the player © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personInitiative.test.js
//
// "I loved that Harry and Ron asked him to find Hermione, that is exactly what I want: the world acting on its own, and him being part of the
// group", "not forcing it: let the AI take the initiative, some random day somebody invites you to study, or Malfoy comes and bullies you
// because of who you are, or somebody wants a duel, or a picnic" (a player, 2026-12-26). Who came by of their own accord was drawn by dice,
// and so was what they came with. Now it is asked who of all those around would come up to this very person, why, and with what: more of
// them than are needed. Dice only say how many come and which, so that no two weeks are alike, and what comes of it is the player's.
import { PARTS } from "../../runtime/lifeClock.js";
import { feelingWord, sharedNews } from "../../runtime/person.js";
import { whoTold } from "./personChain.js";
import { isSame } from "./personThreads.js";
import { COMPACT_FORM, dayName, inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_INITIATIVE_TASK = "personInitiative";
const list = (value) => (Array.isArray(value) ? value : []);
const ASKED = 8;
const NEW = "somebody they do not know yet";
const SPIRIT = Object.freeze({
  warm: "they like them, or want to know them better", fun: "for fun, out of boredom or mischief", need: "they need something, or cannot do it alone", matter: "something is going on, and they want them in it",
  contest: "to measure themselves with them", spite: "they look down on them, envy them or are angry, and mean to hurt or to scare",
});
// Give the six meanings once. Older replies spell out the whole meaning on every idea.
const spirits = Object.keys(SPIRIT);
const spiritOf = (value) => spirits.find((key) => key === value || SPIRIT[key] === value) ?? "warm";

// `others`: those who are there and whom they do not know, or hardly. `lately`: what somebody came with before, [{ who, what, date }].
export const buildInitiativeRequest = (person, { others = [], lately = [], country = "", date = "", to = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const near = person.people.filter((one) => !one.far);
  const joint = near.flatMap(one => sharedNews(one).filter(entry => entry.together && near.some(other => other.name === entry.together.with))
    .map(entry => `- ${entry.date}: ${entry.together.text}. With ${name}, ${one.name}: ${one.moment?.kind || feelingWord(one.feels)}.`));
  return {
    tool: { name: "submit_ideas", description: `Who might come up to ${name}, and with what.`, schema: record(Object.fromEntries(Array.from({ length: ASKED }, (_, index) => [`idea${index + 1}`, record({
      who: pick([...near.map((one) => one.name), ...others.map((one) => one.name), NEW]),
      new_one: words(0, 90),
      why: words(8, 180),
      does: words(20, 280),
      along: words(0, 80),
      spirit: pick(spirits),
      part: pick(PARTS),
    })]))) },
    systemPrompt: [
      `You are all the others in the life of ${name}: everybody around them has a head of their own, plans, friends, likes and dislikes, and does not wait to be spoken to. You say who of them might come up to ${name} in these days of their own accord, and with what. It is what these very people would do, in this place and time and at their age, and to this very person. Some go about together, and ask ${name} in or leave them out. Not everybody is nice: there is who teases, provokes or despises, where ${name} or the world gives them a reason, and who does not say why.`,
      worldLine({ person, country, date, facts, rules }), whoTold({ ...person, trouble: "" }),
      joint.length ? `[What friends have gone through together, already known to ${name}]\n${joint.slice(0, 4).join("\n")}\nIf they are still on good terms they may come together or invite ${name} along. Respect a quarrel or a loss of trust.` : "",
      // (In few words: with all that is known of them in view, everybody came with their own misery.)
      `[Whom they know]\n${near.map((one) => `- ${one.name}, ${one.is}: ${feelingWord(one.feels)}.${one.manner || one.portrait ? ` ${text(one.manner || one.portrait, 170)}` : ""}${one.lasting?.length ? ` Has never forgotten: ${text(one.lasting.at(-1).text, 130)}` : ""}${one.animal ? " An animal: it shows what it wants, and says nothing." : ""}`).join("\n") || "Hardly anybody yet."}`,
      others.length ? `[Who else is there]\n${others.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${text(one.manner, 130)}` : ""}`).join("\n")}` : "",
      list(person.week?.hours).length ? `[Where one meets ${name} in an ordinary week]\n${person.week.hours.map((hour) => `- ${hour.what} (${hour.where})`).join("\n")}` : "",
      list(lately).length ? `[What somebody came with lately. Nobody comes with the like again now]\n${lately.map((one) => `- ${one.who}: ${text(one.what, 170)}`).join("\n")}` : "",
      `[In each idea]\nwho — Whose idea it is.\nnew_one — Give a local name and role only for "${NEW}". Otherwise leave empty.\nwhy — One personal reason in 5–9 words. Why pick ${name}? Draw on their plans, feelings, shared history or what anyone can see.\ndoes — In one sentence of 12–18 words tell where they turn up and what they ask, propose, dare, demand or start. Include a concrete detail. Leave ${name}'s answer open.\nalong — Name companions or leave empty.\npart — Time of day.\nspirit — Choose the word that fits.\n${spirits.map((key) => `- ${key} — ${SPIRIT[key]}`).join("\n")}`,
      COMPACT_FORM,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `It is ${dayName(date)}${to && to !== date ? `, and these are the days up to ${dayName(to)}` : ""}. ${ASKED} ideas, by ${ASKED} different people as far as there are so many, each of another kind and as different as people are: great and small, sensible and mad, for right now and for a day to come. At least half are for pleasure, for the fun of it or out of sheer daring, and something would be missed by whoever said no. One at most asks for help or advice, and one at most is about work or learning.`,
  };
};
// `open`: what comes up by itself (runtime/threads.js), and is no idea of anybody's.
export const readInitiative = (answer, person, { others = [], open = [] } = {}) => {
  const known = [...person.people, ...others];
  return Array.from({ length: ASKED }, (_, index) => answer?.[`idea${index + 1}`]).flatMap((one) => {
    const does = whole(one?.does ?? "", 280);
    const [, called = "", is = ""] = /^\s*([^,:;(–—-]{2,50}?)\s*(?:[,:;(–—-]\s*(.*?)\)?\s*)?$/u.exec(one?.who === NEW ? text(one.new_one, 90) : "") ?? [];
    const who = one?.who === NEW ? called.trim() : known.find((other) => other.name === one?.who)?.name ?? "";
    if (does.length < 20 || !who || who === person.name || open.some((thread) => isSame(thread, { what: does }))) return [];
    return [{ who, ...(one.who === NEW ? { is: is || "somebody from there" } : {}), why: whole(one.why ?? "", 180), does, along: /^(?:nobody|none|alone)?$/i.test(text(one.along, 80)) ? "" : text(one.along, 80), spirit: spiritOf(one.spirit), part: PARTS.includes(one.part) ? one.part : PARTS[2] }];
  });
};

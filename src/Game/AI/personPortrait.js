/*! Open Historia — who the people around somebody are © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personPortrait.test.js
//
// "I want to be able to role-play a person" (a player, 2026-12-26). In a life played by hand a flatmate "moves quietly, avoids eye contact,
// keeps to her own schedule", and so she did, on every page and in every talk: "It was acceptable." Asked for a line in a form, the model
// gives the line of a form. So each is asked for once more, in plain words, as one would tell a friend about them: what they have lived
// through, what one likes about them, what drives one mad, and what they keep to themselves. (Asked for a habit and a thing they always have
// with them, a flatmate clicked her keychain on every page.)
import { feelingWord, inTheirWords } from "../../runtime/person.js";
import { inLanguage, text, whole, worldLine } from "./personRequest.js";

export const PERSON_PORTRAIT_TASK = "personPortrait";
const PORTRAITS_AT_ONCE = 6;
const list = (value) => (Array.isArray(value) ? value : []);

// (The scenario's own people are as their author has written them; and an animal is what it is.)
export const lackingPortraits = (person, { fixed = () => false } = {}) => person.people.filter((one) => !one.portrait && !one.animal && !fixed(one)).slice(0, PORTRAITS_AT_ONCE);

export const buildPortraitRequest = (person, others, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => ({
  systemPrompt: [
    "You invent the people around somebody for a life game that is played for months. Real people, whom one would miss: each with a way of being funny, a warmth of their own, a sore point, and something they are up to. Most of them are good company; one may be hard to bear, and has a reason. No two alike. Nobody is defined by hard times, by being tired or by keeping to themselves: whoever is shy or curt is so in a way one can like.",
    worldLine({ country, date, facts, rules }), `[${person.name}, whom the player lives as]\n${inTheirWords(person, 1600) || person.work}`, inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `${others.map((one, index) => `${index + 1}. ${one.name}, ${one.is}. ${feelingWord(one.feels)}.${one.wants ? ` Wants: ${text(one.wants, 160)}` : ""}`).join("\n")}\n\nTell me about each of them, as one tells a friend who will meet them tomorrow. What the player has written of them stays true. Answer with nothing but the numbered list, and for each exactly three lines, the second and the third beginning with their word and a colon:\n1. Two or three short sentences, 50 words at most, as one says them across a table, none built like those of another and none about what they carry or do with their hands. In them is something they have really done or been through, what one comes to like in them, and what is hard to bear; told, and not given as reasons: no \"because\", no \"it is good to have them around\".\nTalks: how they are to talk to, in a few words: what they laugh about, what they ask others, what they do not joke about. No quotation.\nHides: one thing they have told nobody, small or large, which could come out one day.`,
});
// (A phrase they are known by was said by them on every page, and twice in a scene: "You see the object, I see the story.")
const manner = (talks) => String(talks ?? "").replace(/[,;:]?\s*(?:(?:and|or)\s+)?(?:(?:often|frequently|always|usually)\s+)?(?:saying|says|mutters|muttering|with an?(?: \p{L}+)?|like)?,?\s*["“][^"”]{2,120}["”]/giu, "").replace(/\s+([,.;])/g, "$1").trim();
// { [name]: { portrait, talks, hides } }
export const readPortraits = (answer, others) => {
  const said = String(answer ?? "").replace(/\r|\*/g, "");
  const found = [...said.matchAll(/^[ \t]*#*[ \t]*(\d{1,2})[.)][ \t]*/gm)];
  return Object.fromEntries(others.flatMap((one, index) => {
    const at = found.findIndex((mark) => Number(mark[1]) === index + 1);
    if (at < 0) return [];
    let [told, talks = "", hides = ""] = said.slice(found[at].index + found[at][0].length, found[at + 1]?.index).split(/(?:^|(?<=[.!?…”"]\s+))[ \t]*(?:Talks|Hides)[ \t]*:[ \t]*/im);
    // (Now and then it is all in one paragraph: "She talks with clipped precision … She hides the fact that …")
    if (!hides) {
      const all = told.match(/[^.!?]+[.!?]+["”’]*\s*/g) ?? [];
      const [secret, speech] = [/\b(?:hides|hiding|never (?:says|admits)|keeps to|ha(?:s|ve)(?: not|n[’']t) (?:yet )?told|has told nobody)\b/i, /\b(?:talks|speaks|often says|frequently says)\b/i].map((what) => all.filter((one) => what.test(one)));
      if (secret.length) { hides = secret.join(""); talks ||= speech.filter((one) => !secret.includes(one)).join(""); told = all.filter((one) => !secret.includes(one) && !talks.includes(one)).join(""); }
    }
    const portrait = whole(told.trim().replace(new RegExp(`^${one.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[^\\n]{0,260}\\n|[^\\n]{0,60}?:)\\s*(?=\\S)`), ""), 460, 520);
    return portrait.length > 40 ? [[one.name, { portrait, ...(text(manner(talks)).length > 5 ? { talks: whole(manner(talks), 190, 230) } : {}), ...(text(hides).length > 9 ? { hides: whole(hides, 190, 230) } : {}) }]] : [];
  }));
};
export const withPortraits = (person, found) => ({ ...person, people: list(person.people).map((one) => { const drawn = found[one.name]; return drawn && !one.portrait ? { ...one, portrait: drawn.portrait, ...(drawn.hides ? { hides: drawn.hides } : {}), ...(drawn.talks ? { voice: { ...one.voice, way: drawn.talks } } : {}) } : one; }) });

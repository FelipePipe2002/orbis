/*! Open Historia — who may know the story behind the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personLore.test.js
//
// What a player writes of their person's past stays in their words (runtime/lore.js). A model is asked two things of
// it: who may know each passage, and what somebody would take this person for who knew none of the secrets.

import { quotedIn } from "./recordEvidence.js";
import { NAME_TOLD, hasSecrets, isFamily, saysTrueName } from "../../runtime/lore.js";
import { splitWords } from "../../runtime/person.js";
import { addGameDays } from "../../runtime/gameDates.js";
import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_LORE_TASK = "personLore";
// So many passages are judged at once.
export const LORE_AT_ONCE = 6;

const OPEN = "no: anybody may know it, or could find it out";
const HIDDEN = "yes: it is hidden from the world";
const FAMILY = "the family knows it";
const ALONE = "not even the family knows it";
// What is hidden by the player's own words, whatever is made of them: who alone knows it is said, or the name nobody may hear stands
// in it. (Of a war of which "only three men know", the 35B once said that anybody may know it.)
const SAID_HIDDEN = /\b(?:only|nobody|no one|none|not even|apart from|outside)\b[^.!?]{0,140}\bknows?\b|\bknows?\b[^.!?]{0,40}\bonly\b|\bknown only\b|\b(?:told|tell) (?:nobody|no one)\b/i;
export const isSaidHidden = (person, passage) => SAID_HIDDEN.test(passage.text) || saysTrueName(person, passage.text);
// `hidden`: that they are secrets is certain; asked is only who knows them.
export const buildLoreRequest = (person, passages, { hidden = false, before = "", country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_lore", description: "Who may know each passage.", schema: record(Object.fromEntries(passages.map((passage, index) => [`passage${index + 1}`, record({
    title: words(3, 60, "What it is about, in two to six words."),
    // (Asked in one who knows it, the world, some or nobody, "the world believes the line has ended" was known to nobody, not to the
    // family whose line it is.)
    secret: pick(hidden || person.setupFacts?.isolated ? [HIDDEN] : [OPEN, HIDDEN], "Whether it is a secret, by what the player wrote, here or before. Whatever only makes sense together with a secret is one too."),
    ...(person.setupFacts?.isolated ? { evidence: words(0, 300, "Copy the exact phrase in this passage showing who witnessed this or was told. Empty if nobody else is established to know.") } : {}),
    family: pick([FAMILY, ALONE], `What the family is, has done, owns or plans, the family knows, and what it has taught or told ${text(person.name, 40)}. Not even the family: only what ${text(person.name, 40)} hides from them as well.`),
    who: words(0, 200, "If some know it: who else but the family, by the names given, with commas between them. Only those of whom it is written that they know it or were told, or who did it together with them. Else empty."),
  })]))) },
  systemPrompt: [
    person.setupFacts?.isolated ? "This person began in isolation. Memories are private. Even family may know only what they witnessed or were actually told." : "",
    `A player has written the story behind ${person.name}, the person they live as. You say of each passage who may know it. What is said in one passage holds for the others: a family that hides hides all that would give it away.`, worldLine({ country, date, rules }), person.trueName ? `${person.name} is not their real name: that is ${person.trueName}.` : "", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `${before ? `[Written before]\n${text(before, 5000)}\n\n` : ""}[The passages]\n${passages.map((passage, index) => `passage${index + 1}. ${passage.text}`).join("\n\n")}`,
});
// `nameOf(said)`: the full name of somebody the scenario knows, or what was said.
const NOBODY = /^(?:none|nobody|no one|empty|n\/a|the family|his family|her family|their family|family)[.!]?$/i;
// One-time correction for an old isolated start. Never discard individual
// disclosures recorded during play, including partial knowledge.
export const privateStartingLore = (person, passages = person.lore) => person.setupFacts?.isolated && Array.isArray(passages)
  ? passages.map(passage => passage.known === "all" ? { ...passage, known: "none", family: false, who: [] } : passage)
  : passages;
// `own`: the names of the player's person, who knows it anyway.
export const readLore = (answer, passages, { person, nameOf = (said) => said, own = [] } = {}) => passages.map((passage, index) => {
  const one = answer?.[`passage${index + 1}`] ?? {};
  const isolated = person?.setupFacts?.isolated;
  const witnessed = !isolated || (one.secret === HIDDEN && quotedIn(one.evidence, passage.text));
  const who = witnessed ? String(one.who ?? "").split(/,|;|\band\b/).map((name) => text(name, 60).replace(/^(?:only|also|the late)\s+/i, ""))
    .filter((name) => name.length > 2 && !NOBODY.test(name) && (!isolated || quotedIn(name, one.evidence)))
    .map(nameOf).filter((name) => !own.some((mine) => mine && [mine, mine.split(" ")[0]].some((said) => said.toLowerCase() === name.toLowerCase()))) : [];
  const family = witnessed && one.family === FAMILY;
  const known = !isolated && one.secret !== HIDDEN ? "all" : family || who.length ? "some" : "none";
  return { ...passage, title: text(one.title, 80) || text(passage.text, 40), known, who: known === "some" ? [...new Set(who)] : [], family: known === "some" && family };
});

// ---- What of it has been told --------------------------------------------------------------------------

// Asked of whoever answers, beside the answer: that there are secrets is not said. Only where this names something is the
// question below asked at all.
export const learntField = (person, whose, asked = `What ${whose} has just been told, or found out, about ${text(person.name, 40)}, the family or the past of ${text(person.name, 40)}, that ${whose} did not know before: that alone, in one sentence.`) => (hasSecrets(person) ? { learnt: words(0, 200, `${asked} Empty if there was nothing of the kind.`) } : {});

export const TOLD_AT_ONCE = 6;
const NOT_A_WORD = "not a word of it";
const HINTED = "only a hint: they may wonder, and do not know";
const IN_PART = "a part of it, and the rest stays hidden";
const WHOLLY = "yes, all that matters in it";
const HEARD = "heard it";
const MISSED = "was not there, or did not hear it";
const NAME_NOT = "no";
const NAME_SAID = "yes, they know now that it is the real name";
const KEEPS = "keeps it";
const CONFIDES = "tells one person, whom they trust or have to tell";
const NOBODY_ELSE = "nobody";
// `ears`: those who may have heard it; `words`: what was said and done; `others`: whom somebody could pass it on to.
export const buildToldRequest = (person, { ears, passages, name = false, words: said, learnt = "", others = [] }, { country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_told", description: "What has been given away.", schema: record({
    ...Object.fromEntries(passages.map((_passage, index) => [`secret${index + 1}`, record({
      by: words(0, 220, `The words or deeds that give away something of secret${index + 1}, copied from below. Empty if none do: to meet somebody, like them and learn ordinary things of them gives no secret away.`),
      witnessed: pick(["neither", "spoken", "shown"], "Only the player's actual words spoken aloud or something visibly demonstrated. For a deed between asterisks, quote the entire deed. Thoughts, recollections, plans, narrator notes and other speakers are neither."),
      told: pick([NOT_A_WORD, HINTED, IN_PART, WHOLLY], `What these words and deeds have given away of secret${index + 1}.`),
    })])),
    ...(name ? { name: pick([NAME_NOT, NAME_SAID], `Whether they have learnt that the real name of ${text(person.name, 40)} is ${text(person.trueName, 60)}. That the name was spoken of is not enough.`) } : {}),
    ...Object.fromEntries(ears.flatMap((one, index) => [
      ...(ears.length > 1 ? [[`heard${index + 1}`, pick([HEARD, MISSED], text(one.name, 60))]] : []),
      ...(others.length ? [[`then${index + 1}`, record({
        does: pick([KEEPS, CONFIDES], `What ${text(one.name, 60)} does with it in the weeks after, by who they are, how they feel about ${text(person.name, 40)}, and whether they were asked to keep it. Most people keep what a friend asked them to keep.`),
        whom: pick([NOBODY_ELSE, ...others], "Whom they tell."),
      })]] : []),
    ])),
  }) },
  systemPrompt: [
    `A player lives as ${person.name}, who has secrets. You are told what has just been said and done, and say of each secret what of it has been given away. Only what was really said or shown counts, not what somebody could work out; what is a lie or a joke gives nothing away.`, worldLine({ country, date, rules }),
    `[Those who may have heard it]\n${ears.map((one) => `- ${one.name}${one.is ? `, ${one.is}` : ""}.${one.manner ? ` ${one.manner}` : ""}`).join("\n")}`, inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `[The secrets]\n${passages.map((passage, index) => `secret${index + 1}. ${text(passage.text, 700)}`).join("\n\n") || "The real name."}\n\n[What was said and done]\n${String(said).slice(0, 5000)}${learnt ? `\n\n[What was learnt by it, as it was put down]\n${text(learnt, 300)}` : ""}`,
});
// [{ id, who, part, passes }] for runtime/lore.js withSecretsTold. `roll`: 0..1 by a word, for the day it is passed on.
const sayings = (value) => [...new Set(String(value).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3))];
export const readTold = (answer, { ears, passages, words, byPlayer, name = false, learnt = "", others = [] }, { date = "", roll = () => 0.5 } = {}) => {
  // Keep each speech or deed separate. Joining fragments across a private
  // note can turn a denial into an apparent disclosure.
  const direct = splitWords(byPlayer ?? words, { most: 5000 });
  const told = passages.map((passage, index) => ({ ...answer?.[`secret${index + 1}`], passage }))
    .filter(one => one.witnessed !== "neither" && quotedIn(one.by, words)
      && direct.some(part => quotedIn(one.by, part.text) && (part.kind === "says"
        || (part.kind === "does" && one.witnessed === "shown" && quotedIn(part.text, one.by)))));
  const whole = told.filter((one) => one.told === WHOLLY);
  // (What they know of a part is what they said they had learnt: whoever wrote it down knowing the rest told of the rest, too, "but not
  // that he is the heir". It stands with the one secret it is nearest to.)
  const said = new Set(sayings(learnt));
  const part = whole.length || text(learnt).length < 8 ? null : told.filter((one) => one.told === IN_PART).map((one) => ({ ...one, near: sayings(one.passage.text).filter((word) => said.has(word)).length })).sort((one, other) => other.near - one.near)[0];
  const given = [...whole.map((one) => ({ id: one.passage.id })), ...(part ? [{ id: part.passage.id, part: text(learnt, 300) }] : []), ...(name && answer?.name === NAME_SAID ? [{ id: NAME_TOLD }] : [])];
  return ears.flatMap((one, index) => {
    if (ears.length > 1 && answer?.[`heard${index + 1}`] !== HEARD) return [];
    const then = answer?.[`then${index + 1}`];
    const on = date ? addGameDays(date, 3 + Math.floor(roll(one.name) * 12)) : "";
    // (Nobody passes on to their friend what the friend has just heard beside them; and a family keeps to itself.)
    const passes = then?.does === CONFIDES && others.includes(then.whom) && on && !isFamily(one) ? { to: then.whom, on } : null;
    return given.map((entry) => ({ ...entry, who: one.name, ...(passes ? { passes } : {}) }));
  });
};

export const buildSeemsRequest = (person, { language = "" } = {}) => ({
  tool: { name: "submit_seems", description: "What people take them for.", schema: record({
    hides: words(4, 200, "What nobody may notice, in a few words."),
    seems: words(60, 380, `What somebody who has just met ${person.name} takes them for: age, looks and manner, where they say they come from and what they say they do. Two or three sentences. Nothing of what is hidden, and no hint that something is.`),
  }) },
  systemPrompt: [`You describe ${person.name} as strangers see them.${person.age ? ` Age ${person.age} years. Keep this age even if appearance, confidence or physical ability seems unusual.` : ""}${person.trueName ? ` That is the only name anybody hears; "${person.trueName}" is hidden.` : ""}`, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: person.setupFacts?.isolated ? "[Visible appearance only] " + text(person.setupFacts.appearance, 340)
    : `[In the player's words] ${text(person.about, 4000)}\n\n[Of the story behind them, what is hidden]\n${(person.lore ?? []).filter((one) => one.known !== "all").map((one) => `- ${text(one.text, 260)}`).join("\n").slice(0, 5000) || "- Nothing"}\n\n[And what is not]\n${(person.lore ?? []).filter((one) => one.known === "all").map((one) => `- ${text(one.text, 260)}`).join("\n").slice(0, 3000) || "- Nothing more"}`,
});
// (A name that must not be heard does not stand in it either.)
export const readSeems = (answer, person) => {
  // Use only authored appearance for an isolated person. A generated age
  // based on strength would also go stale as soon as a birthday passed.
  const seems = person.setupFacts?.isolated ? text(person.setupFacts.appearance, 340) : whole(answer?.seems, 380, 420);
  const last = String(person.trueName ?? "").split(/\s+/).at(-1);
  return last && last.length > 2 && !person.name.includes(last) && seems.toLowerCase().includes(last.toLowerCase()) ? "" : seems;
};

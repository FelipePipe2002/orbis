/*! Open Historia — who may know the story behind the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personLore.test.js
//
// What a player writes of their person's past stays in their words (runtime/lore.js). A model is asked two things of
// it: who may know each passage, and what somebody would take this person for who knew none of the secrets.

import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_LORE_TASK = "personLore";
// So many passages are judged at once.
export const LORE_AT_ONCE = 6;

const OPEN = "no: anybody may know it, or could find it out";
const HIDDEN = "yes: it is hidden from the world";
const FAMILY = "the family knows it";
const ALONE = "not even the family knows it";
export const buildLoreRequest = (person, passages, { before = "", country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_lore", description: "Who may know each passage.", schema: record(Object.fromEntries(passages.map((passage, index) => [`passage${index + 1}`, record({
    title: words(3, 60, "What it is about, in two to six words."),
    // (Asked in one who knows it, the world, some or nobody, "the world believes the line has ended" was known to nobody, not to the
    // family whose line it is.)
    secret: pick([OPEN, HIDDEN], "Whether it is a secret, by what the player wrote, here or before. Whatever only makes sense together with a secret is one too."),
    family: pick([FAMILY, ALONE], `What the family is, has done, owns or plans, the family knows, and what it has taught or told ${text(person.name, 40)}. Not even the family: only what ${text(person.name, 40)} hides from them as well.`),
    who: words(0, 200, "If some know it: who else but the family, by the names given, with commas between them. Only those of whom it is written that they know it or were told, or who did it together with them. Else empty."),
  })]))) },
  systemPrompt: [
    `A player has written the story behind ${person.name}, the person they live as. You say of each passage who may know it. What is said in one passage holds for the others: a family that hides hides all that would give it away.`, worldLine({ country, date, rules }), person.trueName ? `${person.name} is not their real name: that is ${person.trueName}.` : "", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `${before ? `[Written before]\n${text(before, 5000)}\n\n` : ""}[The passages]\n${passages.map((passage, index) => `passage${index + 1}. ${passage.text}`).join("\n\n")}`,
});
// `nameOf(said)`: the full name of somebody the scenario knows, or what was said.
const NOBODY = /^(?:none|nobody|no one|empty|n\/a|the family|his family|her family|their family|family)[.!]?$/i;
// `own`: the names of the player's person, who knows it anyway.
export const readLore = (answer, passages, { nameOf = (said) => said, own = [] } = {}) => passages.map((passage, index) => {
  const one = answer?.[`passage${index + 1}`] ?? {};
  const who = String(one.who ?? "").split(/,|;|\band\b/).map((name) => text(name, 60).replace(/^(?:only|also|the late)\s+/i, "")).filter((name) => name.length > 2 && !NOBODY.test(name)).map(nameOf).filter((name) => !own.some((mine) => mine && [mine, mine.split(" ")[0]].some((said) => said.toLowerCase() === name.toLowerCase())));
  const known = one.secret !== HIDDEN ? "all" : one.family === ALONE && !who.length ? "none" : "some";
  return { ...passage, title: text(one.title, 80) || text(passage.text, 40), known, who: known === "some" ? [...new Set(who)] : [], family: known === "some" && one.family !== ALONE };
});

export const buildSeemsRequest = (person, { language = "" } = {}) => ({
  tool: { name: "submit_seems", description: "What people take them for.", schema: record({
    hides: words(4, 200, "What nobody may notice, in a few words."),
    seems: words(60, 380, `What somebody who has just met ${person.name} takes them for: age, looks and manner, where they say they come from and what they say they do. Two or three sentences. Nothing of what is hidden, and no hint that something is.`),
  }) },
  systemPrompt: [`You describe ${person.name} as strangers see them.${person.trueName ? ` That is the only name anybody hears; "${person.trueName}" is hidden.` : ""}`, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[In the player's words] ${text(person.about, 2000)}\n\n[Of the story behind them, what is hidden]\n${(person.lore ?? []).filter((one) => one.known !== "all").map((one) => `- ${text(one.text, 260)}`).join("\n").slice(0, 5000) || "- Nothing"}\n\n[And what is not]\n${(person.lore ?? []).filter((one) => one.known === "all").map((one) => `- ${text(one.text, 260)}`).join("\n").slice(0, 3000) || "- Nothing more"}`,
});
// (A name that must not be heard does not stand in it either.)
export const readSeems = (answer, person) => {
  const seems = whole(answer?.seems, 380, 420);
  const last = String(person.trueName ?? "").split(/\s+/).at(-1);
  return last && last.length > 2 && !person.name.includes(last) && seems.toLowerCase().includes(last.toLowerCase()) ? "" : seems;
};

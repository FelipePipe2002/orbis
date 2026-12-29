/*! Open Historia — going through the player's own rules for a game, and keeping their records © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/keptRequest.test.js
//
// Two questions (runtime/kept.js). Of a rule just written: does it only hold, or does it ask for something to be written
// down, and what stands in that today? And of the records, after a talk or a turn: what of it belongs in them?

import { supportedChange } from "./recordEvidence.js";
import { RECORD_MOST, RULE_MOST } from "../../runtime/kept.js";
import { inLanguage, pick, record, text, words } from "./personRequest.js";

export const KEPT_TASK = "keptRules";

const HOLDS = "it holds as it stands: how things are, or how the story is to be told";
const RECORDS = "it asks for something to be written down and kept up to date: a list, a count, what somebody knows, has or owes";
const OPEN = "nothing hidden: debts, points, promises, dates, how things are";
const HIDDEN = "something hidden: a secret, a real name, who knows of it, who suspects, what somebody is really after";
const NOTHING = /^(?:nothing|none|empty|nobody|no one|n\/a)(?: yet| so far| new)?[.!]?$/i;
const lines = (value, max) => String(value ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim().slice(0, max);

export const buildSortRequest = (rule, { known = "", player = "", language = "" } = {}) => ({
  tool: { name: "submit_rule", description: "What the player's rule asks for.", schema: record({
    parts: { type: "array", minItems: 1, maxItems: 4, description: "One part, unless the player asks for several different things in it.", items: record({
      what: words(3, RULE_MOST, "This part as a rule of its own, in the player's own words."),
      kind: pick([HOLDS, RECORDS]),
      record: words(0, 120, "If something is to be written down: what, in a few words. Else empty."),
      seen: pick([HIDDEN, OPEN], "What this rule and its record are about."),
      now: words(0, 700, "If something is to be written down: all that belongs in it today by what is known below, with names and figures; of a count, also each thing that was counted. Empty where nothing below belongs in it."),
    }) },
  }) },
  systemPrompt: [`A player${player ? `, who plays ${text(player, 60)},` : ""} has written a rule of their own for their game. You say what it asks for, and begin the record where it asks for one. You add nothing that is not known.`, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[What is known today]\n${String(known).slice(0, 9000) || "Nothing yet."}\n\n[The rule]\n${rule.what}`,
});
const wordsOf = (value) => String(value).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);
// (The player's words stay theirs: a part that was put in others is not taken, and the rule stays whole.)
const isOf = (part, whole) => { const own = new Set(wordsOf(whole)); const said = wordsOf(part); return said.length > 0 && said.filter((word) => own.has(word)).length >= said.length * 0.6; };
export const readSort = (answer, rule) => {
  const parts = (Array.isArray(answer?.parts) ? answer.parts : []).map((one) => {
    const keeps = one?.kind === RECORDS;
    const now = lines(one?.now, RECORD_MOST);
    return { what: text(one?.what, RULE_MOST), record: keeps ? text(one.record, 160) || text(one.what, 160) : "", secret: keeps && one.seen === HIDDEN, now: keeps && !NOTHING.test(now) ? now : "" };
  }).filter((one) => one.what);
  if (!parts.length) return [];
  if (parts.length === 1 || !parts.every((one) => isOf(one.what, rule.what))) {
    const kept = parts.find((one) => one.record);
    return [{ ...(kept ?? parts[0]), what: rule.what }];
  }
  return parts;
};

const NO_WORDS = "none of it: it stands as it is";
const SOME_WORDS = "something new belongs in it";
const IS_OVER = "something that stands in it is over, paid or true no more";
// (`facts`: what the game itself knows for certain. Asked only what was new, the 35B had whoever was talked with know the secret.)
export const buildKeepingRequest = (records, happened, { player = "", facts = "", language = "" } = {}) => ({
  tool: { name: "submit_records", description: "The records, gone through by what has happened.", schema: record(Object.fromEntries(records.map((one, index) => [`record${index + 1}`, record({
    words: words(0, 220, `The words of what has happened that show something new for "${text(one.record, 120)}", copied from below. Empty if no words there speak of it.`),
    belongs: pick([NO_WORDS, SOME_WORDS, IS_OVER], "Whether something of what has happened belongs in this record. That somebody was there, or was talked with of something else, is none of it."),
    found: words(0, 400, `What has happened that belongs in "${text(one.record, 120)}" and does not stand there yet, or makes something in it untrue. Only what is told below as having happened, or was said to somebody. Empty if there is nothing.`),
    now: words(0, 900, "Only if something was found: the whole record as it stands now, the old and the new. What still holds stays in it, word for word; each thing once, in few words. Else empty."),
  })]))) },
  systemPrompt: [`You keep the records a player${player ? `, who plays ${text(player, 60)},` : ""} has asked for in their game. Copy a continuous exact excerpt only from What has happened. No rule, background fact, silence, guess or character mention is evidence that a person learned anything. For private knowledge require actual disclosure to that person. Keep only the change to this subject, never a recap. Most events change no record.`, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[The records]\n${records.map((one, index) => `record${index + 1}. ${one.record}\nThe player's rule: ${one.what}\nIt stands so: ${one.now || "nothing yet"}`).join("\n\n")}\n\n${facts ? `[What is certain, whatever is said below]\n${facts}\n\n` : ""}[What has happened]\n${happened}`,
});
// [{ id, now }]: only those that are another now.
export const readKeeping = (answer, records, happened) => records.map((one, index) => {
  const said = answer?.[`record${index + 1}`];
  const [found, now] = [lines(said?.found, 400), lines(said?.now, RECORD_MOST)];
  if (![SOME_WORDS, IS_OVER].includes(said?.belongs) || !lines(said?.words, 220) || !found || NOTHING.test(found)) return null;
  // (Something was found, and the whole not written: it is put at the end.)
  const next = now && !NOTHING.test(now) ? now : [one.now, found].filter(Boolean).join("\n").slice(-RECORD_MOST);
  if (next === one.now || !supportedChange(one, { words: said.words, found, now: next }, happened)) return null;
  return { id: one.id, now: next };
}).filter(Boolean);

// What has happened, in pieces that can be read at once.
export const NEWS_AT_ONCE = 8000;
export const inPieces = (news) => news.reduce((pieces, one) => {
  const last = pieces.at(-1);
  const told = `${one.date ? `${one.date}: ` : ""}${one.text}`;
  if (last && last.text.length + told.length < NEWS_AT_ONCE) { last.text += `\n\n${told}`; last.ids.push(one.id); } else pieces.push({ text: told, ids: [one.id] });
  return pieces;
}, []);

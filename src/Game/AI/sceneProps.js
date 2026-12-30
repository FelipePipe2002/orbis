/*! Orbis — handling an object is temporary, damage lasts, AGPL-3.0-or-later (see LICENSE). */
import { gameDateDayNumber } from "../../runtime/gameDates.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const plain = value => publicText(value).normalize("NFKC").toLowerCase().replace(/’/gu, "'").replace(/\s+/gu, " ");
const suggestion = /\b(?:if|unless|will|would|could|might|should|shall|never|not|without|until|almost|nearly|imagine|remember|was once|refus\w*|asks?|hopes?|wants?|tries|try|plans?)\b|n't\b|[?？]/u;
const contains = (text, item) => (" " + plain(text).replace(/[^\p{L}\p{M}\p{N}'-]+/gu, " ") + " ").includes(" " + item + " ");
const physical = value => plain(value).replace(/“[^”]*”|"[^"]*"|«[^»]*»|\{[^}]*\}/gu, " ")
  .split(/(?<=[.!?;。！？])\s+/u).filter(line => !suggestion.test(line));
const words = page => list(page.lines).length ? page.lines.filter(publicRecord).flatMap(line => line.me || line.who
  ? [...publicText(line.says).matchAll(/\*([^*]+)\*/gu)].map(match => (line.me ? "you " : line.who + " ") + match[1].replace(/^I /iu, ""))
  : [line.says]) : [page.text];

function history(person, date, prior) {
  const day = gameDateDayNumber(date);
  if (day == null) return [];
  return [...list(person?.diary), ...list(prior)].filter(publicRecord).flatMap(page => {
    const then = gameDateDayNumber(page.date);
    return then == null || then > day ? [] : [{ ago: day - then, lines: words(page).flatMap(physical) }];
  }).sort((a, b) => b.ago - a.ago);
}

const repair = /\b(?:repair(?:s|ed)?|mend(?:s|ed)?|fix(?:es|ed)?|replac(?:e[ds]?|ing))\b/u;
const works = /\b(?:perfectly|flawlessly|normally|as good as new|as usual|without a hitch|works? again|good working order|undamaged|unbroken)\b/u;
const condition = /\b(?:the|your|his|her|their|[\p{L}-]+'s) (?:(?:broken|faulty|cracked|damaged|defective|jammed) ([\p{L}-]+(?: [\p{L}-]+){0,2}?)(?=[.,;!?]|$| (?:and|but|as|to|in|on|for|at|from|when|that|which|with|is|was|has|backfir\w*|misfir\w*|fails?)\b)|([\p{L}-]+(?: [\p{L}-]+){0,2}?) (?:is|was|remains?) (?:still )?(?:broken|cracked|damaged|faulty|jammed)\b)/gu;
function brokenItems(pages) {
  const damaged = new Map();
  for (const page of pages) for (const line of page.lines) {
    for (const found of line.matchAll(condition)) {
      const noun = found[1] || found[2];
      if (/^(?:heart|promise|silence|record|news|voice|rule|spirit)\b/u.test(noun)) continue;
      const owner = found[0].split(" ")[0];
      const label = ["the", "his", "her", "their"].includes(owner) ? noun : owner + " " + noun;
      damaged.set(label, { noun, label });
    }
    if (!repair.test(line)) continue;
    for (const [key, { noun, label }] of damaged) {
      if (contains(line, label) || contains(line, "the " + noun) && [...damaged.values()].filter(one => one.noun === noun).length === 1) damaged.delete(key);
    }
  }
  return [...damaged.values()];
}

export function propGuide(person, date, prior = []) {
  const damaged = brokenItems(history(person, date, prior));
  return [
    "Ownership, carrying and active use differ. Put props down between unrelated scenes. Keep each named copy's owner, condition and abilities separate.",
    damaged.length ? "Still damaged unless visibly repaired or replaced: " + damaged.slice(-5).map(row => row.label).join(", ") + ". Show the consequences of trying to use it." : "",
  ].filter(Boolean).join("\n");
}

const pickup = /\b(?:take|took|get|got|unpack|retrieve|retrieved|pick(?:ed)? up|fetch|find|found|pull|draw|catch|caught|grab|collect|receive|return(?:s|ed)?|pass(?:es|ed)?|handed|give[sn]?|gave|brought|bring|buy|bought|another|new|spare|different|replacement)\b/u;
const oldUse = /\b(?:in(?:to)? your (?:hand|palm|fist|grip)|gave|give|placed|places|handed|returned|put away|left behind)\b/u;

// Match the exact noun phrase, including a second object held alongside
// the first. A bag is not a hand. A dated plan and a fresh pickup can
// explain why something has come out again.
function poses(line) {
  const objects = [];
  const capture = /\b(?:the|your) ((?:[\p{L}-]+ ){0,3}?[\p{L}-]+) (?:(?:is|still|now|rests|sits|lies|clutched|held|tightly) ){0,3}in your (?:(?:right|left|open) )?(?:hand|palm|fist|grip)\b/gu;
  for (const match of line.matchAll(capture)) objects.push(match[1].split(/\band (?:the|your) /u).at(-1));
  for (const match of line.matchAll(/\b(?:you (?:still |are )?(?:hold|grip|clutch)|you[^.!?]{1,100}, (?:still )?holding) (?:the|your) ([\p{L}-]+(?: [\p{L}-]+){0,3}?)(?=[,.;!?]|$| (?:and|in|on|under|near|by|against|as|while|tightly|close|still)\b)/gu)) objects.push(match[1]);
  return objects;
}

export function staleProp(person, { date, told, text }, prior = []) {
  if (!text || !/\b(?:hold|holding|grip|clutch|in your)\b/iu.test(text) && !works.test(plain(text))) return false;
  const lines = physical(text);
  const claims = lines.flatMap(line => poses(line).map(item => ({ line, item })));
  const worksNow = lines.some(line => works.test(line));
  if (!claims.length && !worksNow) return false;
  const pages = history(person, date, prior);
  if (worksNow && brokenItems([...pages, { lines }]).some(({ label }) => lines.some(line => works.test(line) && contains(line, label)))) return true;
  for (const { item, line } of claims) {
    if (!item || /\b(?:hands?|fists?|breath|steady|tight|straps?)\b/u.test(item)) continue;
    const resumed = /\bstill hold|\b(?:left|right) hand\b/u.test(line);
    if (!item.includes(" ") && !resumed) continue;
    if (contains(told, item) || lines.slice(0, lines.indexOf(line) + 1).some(part => pickup.test(part) && contains(part, item))) continue;
    const last = pages.findLast(page => page.lines.some(value => contains(value, item)));
    if (!resumed && !last?.lines.some(value => contains(value, item) && oldUse.test(value))) continue;
    if (last && last.ago >= 2 && !last.lines.some(value => contains(value, item) && /\b(?:always|every day|continually|at all times)\b/u.test(value))) return true;
  }
  return false;
}

/*! Orbis — check physical continuity before accepting a page, AGPL-3.0-or-later (see LICENSE). */
import { gameDateDayNumber } from "../../runtime/gameDates.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";
import { staleProp } from "./sceneProps.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => publicText(value).normalize("NFKC").toLowerCase().replace(/\s+/gu, " ");
const quote = value => value.replace(/[.*+?^$()|[\]{}\\]/gu, "\\$&");
const uncertain = /\b(?:if|unless|never|not|would|might|could|will|should|imagine|remember|recall|dream|wish|suppose|pretend|wonder|hope|try|plan|tries|asks?|wants?|expects?|refuses?)\b|n['’]t\b/u;
// A suggestion, a question or a character's claim is not an observation.
const prose = value => (fold(value).replace(/“[^”]*”|"[^"]*"|«[^»]*»|‘[^’]*’|(?<!\p{L})'[^']+'(?!\p{L})/gu, " ")
  .match(/[^;.!?。！？]+[;.!?。！？]*/gu) || []).filter(line => !/[?？]/u.test(line) && !uncertain.test(line)).join(" ");

function recent(person, soFar, day) {
  return [...list(person?.diary).slice(-24), ...list(soFar)].reverse().filter(publicRecord).flatMap(page => {
    const then = gameDateDayNumber(page.date);
    if (then == null || then > day) return [];
    const lines = list(page.lines);
    const body = lines.length ? lines.filter(line => publicRecord(line) && !line.me && !line.who).map(line => line.says).join(". ") : page.text;
    const actions = lines.filter(line => publicRecord(line) && line.me).flatMap(line =>
      [...publicText(line.says).matchAll(/\*([^*]+)\*/gu)].map(match => fold(match[1]))).join(". ");
    return [{ ago: day - then, body: prose(body), actions }];
  }).sort((a, b) => a.ago - b.ago);
}

// Allow a hand-off back to the player, a replacement or a recovery.
// The intended action can supply that context even when prose skips it.
const regained = /\b(?:(?:you|i) (?:retrieve|recover|find|found|get|got|(?:take|took) (?:[\p{L}-]+ ){0,5}(?:back|from)|pick up|catch|receive|borrow|buy|collect|reclaim|fetch)|(?:hands?|gives?|gave|passes?|passed|throws?|returns?|lends?|offers?) (?:it |the (?:[\p{L}-]+ ){1,4})?(?:back )?(?:to )?(?:you|me)|another|replacement|a second|different)\b/u;
function reversed(body) {
  for (const match of body.matchAll(/\b(?:takes?|took|taking) the ((?:[\p{L}-]+ ){1,4})back\b/gu)) {
    const before = body.slice(0, match.index).split(/[.!?]/u).at(-1);
    if (/\byou\b[^,;]*,?\s*$/u.test(before) || /\b(?:ask|wish|suggest|before|about)\b/u.test(before)) continue;
    const after = body.slice(match.index + match[0].length);
    const item = quote(match[1].trim());
    const stash = new RegExp("\\byou (?:pocket the " + item + "\\b|(?:slip|tuck|put|slide|stuff|drop) the " + item + " (?:back )?into your\\b)", "u").exec(after);
    if (stash && !regained.test(after.slice(0, stash.index))) return true;
  }
  return false;
}

// Weight alone tells us nothing. Require contents, an explicit empty
// state of that same container, and no unloading or second container.
function emptied(body) {
  const unloaded = /\b(?:unload\w*|unpack\w*|empt(?:y|ied|ies|ying)|spill\w*|spilt|dump\w*|pour\w*|remov\w*|(?:take\w*|took) (?:[^.!?]{1,32} )?out|contents|everything|all|vanish\w*|disappear\w*|(?:roll|fall|tumble|slide|fell|tumbled|rolled|slid) out|another|a second|other|different)\b/u;
  for (const match of body.matchAll(/\bthe ([\p{L}-]+) (?:is |was )?[^.!?]{0,48}?\b(?:filled|packed|loaded|full) (?:with|of) [^.!?]+/gu)) {
    const item = quote(match[1]);
    const after = body.slice(match.index + match[0].length);
    const empty = new RegExp("\\bthe (?:empty " + item + "|" + item + " is (?:now )?empty)\\b", "u").exec(after);
    if (empty && !unloaded.test(match[0] + after.slice(0, empty.index))) return true;
  }
  return false;
}

function carried(body, told, history) {
  for (const match of body.matchAll(/\bthe ((?:[\p{L}-]+ ){1,4}?)(?:is )?(still )?(?:heavy |warm |cold )?in your (hand|palm|fist|pocket|bag|satchel)\b/gu)) {
    const name = match[1].trim();
    if (!/\b(?:still|is|heavy|warm|cold)\b/u.test(match[0])) continue;
    if (regained.test(body.slice(0, match.index)) || regained.test(told)) continue;
    const item = quote(name);
    const same = new RegExp("\\b(?:the|an?) " + item + "\\b", "u");
    const prior = history.find(page => same.test(page.body));
    if (!prior) continue;
    const left = new RegExp("\\byou (?:(?:left|leave) the " + item + " behind|(?:slip|slide|slid|push|shove) the " + item + " under the (?:[\\p{L}-]+ ){0,2}(?:door|gate)|(?:give|gave|hand|return) the " + item + " (?:back )?to )\\b", "u");
    const departure = left.exec(prior.body);
    if (departure && !regained.test(prior.body.slice(departure.index + departure[0].length))) return true;
    // "Still in your hand" resumes a pose. An overnight cut can be
    // immediate. Days later require an actual reason for continuity.
    if (!match[2] || prior.ago < 2 || !/^(?:hand|palm|fist)$/u.test(match[3])) continue;
    const noun = item.split(" ").at(-1);
    if (new RegExp("\\byou (?:are holding|hold|catch|grip) the (?:[\\p{L}-]+ ){0,3}" + noun + "\\b", "u").test(prior.body)
      && !/\b(?:keep|kept|always|every day|safekeeping|for days)\b/u.test(prior.body + " " + told)) return true;
  }
  return false;
}

// A narrator can leave an object under another person's luggage, then
// the very next speaker can put it in the player's pocket. Keep explicit
// observations in dialogue for this check, but not questions, suggestions
// or a request to look for the object. A retrieval must precede the claim.
function leftUnder(text, told, history) {
  const words = fold(text);
  for (const claim of words.matchAll(/\b(?:the|your) ((?:[\p{L}-]+ ){1,4}?)(?:(?:is|still|now|heavy|cold) ){0,3}in your (?:pocket|hand|bag|satchel|coat|pack)\b/gu)) {
    const start = words.slice(0, claim.index);
    const sentence = start.split(/[.!?…“”]/u).at(-1) + words.slice(claim.index).split(/[.!…“”]/u)[0];
    if (uncertain.test(sentence) || /[?？]|\b(?:look|looking|search|check|thought|guess|looks like|mistake|mistaken|maybe)\b/u.test(sentence)) continue;
    const label = claim[1].trim();
    const item = /\s/u.test(label) ? quote(label) : "(?:[\\p{L}-]+ ){0,2}" + quote(label);
    const named = new RegExp("\\b(?:the|your|my|a|an) " + item + "\\b", "u");
    const stranded = new RegExp("\\b(?:the|your) " + item + " (?:(?:rolls?|rolled|falls?|fell|slides?|slips?|slid) [^.!?]{0,90}?)?(?:is |lies |comes to rest |rests |remains |gets stuck |is trapped |is wedged )?(?:under|beneath|behind) (?!your (?:arm|coat|seat|shirt|jacket)\\b)[^.!?]{1,80}", "u");
    const retrieved = new RegExp("\\b(?:(?:retrieve|recover|collect|pick up|fetch|take back|find|return|hand|give|pass)(?:s|ed)? (?:you |me |back )?(?:(?:the|your|my) " + item + "|it)\\b|(?:got|get|has|have|had) (?:it |(?:the|your|my) " + item + " )?back\\b|(?:another|replacement|a second) " + item + "\\b)", "u");
    if (retrieved.test(prose(start)) || retrieved.test(prose(told))) continue;
    for (const page of [{ body: prose(start) }, ...history]) {
      if (retrieved.test(page.actions || "")) break;
      if (!named.test(page.body)) continue;
      const left = stranded.exec(page.body);
      if (left && !retrieved.test(page.body.slice(left.index + left[0].indexOf(" ")))) return true;
      break;
    }
  }
  return false;
}

// Don't re-date an old, recorded return as yesterday's loan. The owner
// having the object today, or recalling the original exchange, is fine.
function redated(person, day, body, told, history) {
  return list(person?.facts).some(fact => {
    if (!publicRecord(fact) || fact.kind !== "owner" || !fact.of || !fact.by || fact.by === person.name || fact.to) return false;
    const then = gameDateDayNumber(fact.origin?.date || fact.since);
    if (then == null || day - then < 2 || !/\b(?:took .* back|returned|handed .* back)\b/u.test(fold(fact.is))) return false;
    const item = quote(fold(fact.of));
    const replay = new RegExp("\\btook the " + item + " back from you(?: yesterday\\b|[^.!?]{0,160}\\byou (?:had )?held it yesterday\\b)", "u");
    if (!replay.test(body)) return false;
    const same = new RegExp("\\b" + item + "\\b", "u");
    return !same.test(told) && !history.some(page => page.ago <= 1 && same.test(page.body));
  });
}

export function contradictsCustody(person, { date, told, text }, soFar = []) {
  if (staleProp(person, { date, told, text }, soFar)) return true;
  if (!/\b(?:empty|back|in your)\b/iu.test(text)) return false;
  const body = prose(text);
  if (body.includes("back") && reversed(body) || body.includes("empty") && emptied(body)) return true;
  const day = gameDateDayNumber(date);
  if (day == null || !/\b(?:(?:the|your) (?:[\p{L}-]+ ){1,7}in your (?:hand|palm|fist|pocket|bag|satchel|coat|pack)|back from you[^.!?]{0,165}yesterday)\b/iu.test(text)) return false;
  const history = recent(person, soFar, day);
  return leftUnder(text, told, history) || carried(body, fold(told), history) || redated(person, day, body, fold(told), history);
}

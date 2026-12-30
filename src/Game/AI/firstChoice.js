/*! Orbis — the player's part in the first scene, AGPL-3.0-or-later (see LICENSE). */
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { splitWords } from "../../runtime/person.js";

export const OPENING_RULE = [
  "This is the opening. The premise is authoritative. In the player's prose I, me, my and mine belong to the player. Preserve the speaker in quotations.",
  "Keep the owner, current holder and intended use of each object distinct. Finding or holding someone's property does not make it yours. Do not invent a different purpose for it.",
  "A wish, an intention or a request leaves the choice open. Describe the situation and what the other people do. If a question or request is already there, let that person put it to the player and stop. Never write an extra line of speech, nod, decision, promise, refusal, handoff or follow-through for the player.",
].join(" ");

const words = value => String(value ?? "").normalize("NFKC").toLowerCase().replaceAll("’", "'")
  .replace(/\b(?:you|i)(?:'ll| will)\b/g, "i will").replace(/\b(?:you|i)\b/g, "i")
  .replace(/\b(?:your|my)\b/g, "my").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const has = (body, phrase) => Boolean(phrase) && (" " + body + " ").includes(" " + phrase + " ");
const quoted = /“([^”]*)”|"([^"]*)"|«([^»]*)»|「([^」]*)」|‘([^’]*)’|(?<!\p{L})'([^'\n]+)'(?!\p{L})/gu;
const narration = value => String(value ?? "").replace(quoted, " ");
const playerSays = /\byou (?:say|said|ask|reply|answer|whisper|shout|tell|told|mutter|add|call|promise|agree|respond|repeat|insist|protest|suggest|explain)\b/iu;
const decision = /\byou (?:finally |quietly |quickly |also |just |immediately )?(?:promise|promised|agree|agreed|accept|accepted|refuse|refused|decline|choose|sign|decide|decided|offer|volunteer|nod|nodded|shake your head|give|gave|lend|lent|loan|hand|handed|pass|return|pack|pocket|retrieve|fetch|consent|commit|swear|let (?:her|him|them))\b/giu;
const direct = (line, body) => {
  const action = words(line).replace(/^i /, "");
  return has(body, "i " + action);
};

export function playerSpeaker(person, who) {
  const name = words(who);
  if (!name) return false;
  if (name === "i" || name === words(person.name) || name === words(person.trueName)) return true;
  return name === words(person.name?.split(" ")[0]) && !person.people?.some(one => words(one.name?.split(" ")[0]) === name);
}

// First-person wishes in the player's own narration belong to them. A
// speaker can quote a line from the supplied dialogue, or have a distinct
// wish. They can't claim the same intent with "it" in place of the object.
export function takesWish(speech, premise) {
  const wishes = value => [...String(value || "").matchAll(/\bI (?:want|need|hope|plan|intend) to ([^.!?;\n”"]+)/giu)]
    .map(match => words(match[1]));
  const own = wishes(narration(premise));
  const supplied = [...String(premise || "").matchAll(quoted)].flatMap(match => wishes(match[0]));
  return own.length > 0 && wishes(speech).some(wish => !supplied.includes(wish)
    && own.some(action => action === wish && action.includes(" ") ||
      /^(?:take|bring|carry|keep) it (?:home )?with me$/u.test(wish)
      && action.startsWith(wish.split(" ")[0] + " ") && action.endsWith(" with me")));
}

// Check attribution outside quotes. "Will you promise?" belongs to the
// questioner. A choice already written into the premise is allowed.
export function takesDecision(prose, premise = "", person = null) {
  // A structured scene can be in third person even when normal pages use "you".
  if (person?.name) {
    const first = person.name.split(" ")[0];
    for (const name of [person.name, first].filter(name => playerSpeaker(person, name))) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const actor = new RegExp("(?<![\\p{L}\\p{N}])" + escaped + " (promises|agrees|accepts|refuses|declines|hands|lends|gives|nods|says|asks|answers|replies|tells|decides)\\b", "gu");
      prose = prose.replace(actor, (_, verb) => "you " + (verb === "replies" ? "reply" : verb.slice(0, -1)));
    }
  }
  const source = words(narration(premise));
  const body = narration(prose);
  const given = words(premise);
  for (const found of body.matchAll(decision)) {
    const start = body.slice(0, found.index).split(/[.!?;]/u).at(-1);
    if (/\b(?:if|unless|whether|before|until|when|would|will|can|could|did|do|should|might)\s*$/iu.test(start)) continue;
    const clause = body.slice(found.index).split(/[.!?,;]|\s+(?:but|and|then)\s+/iu)[0];
    if (!direct(clause, source)) return true;
  }
  for (const quote of String(prose ?? "").matchAll(quoted)) {
    if (takesWish(quote[0], premise)) return true;
    const left = prose.slice(0, quote.index).trim().split(/[.!?;]/u).at(-1);
    const right = prose.slice(quote.index + quote[0].length).trim().replace(/^,\s*/, "");
    if (!(playerSays.test(left) && /[,:\s]$/u.test(left)) && !(playerSays.test(right) && /^you /iu.test(right))) continue;
    if (!has(given, words(quote[0])) || !playerSays.test(narration(premise).replace(/\bI\b/g, "you"))) return true;
  }
  return [...body.matchAll(/\byou (?:say|said|reply|answer|explain|tell|told|ask|whisper|shout|respond)\b/giu)]
    .some(hit => !has(source, words(hit[0])));
}

// If the player has already written the question and stopped there, it is
// the scene. Asking a narrator to restage it risks reversing the request.
export const isPendingOpening = value =>
  /(?:\?|？)[”’"»」']?\s*$/u.test(value) ||
  /\b(?:asks?|asked) (?:me (?:to|for)|(?:if|whether) I (?:will|would|can|could)|to borrow)\b[^.!?]*[.!]?\s*$/iu.test(value)
    && !/\b(?:and|but|so|then) I\b/iu.test(value.split(/[.!?]\s+/u).at(-1)) ||
  /\b(?:I (?:have not|haven['’]t|had not|hadn['’]t|never) (?:answered|replied|decided)|(?:waits?|waiting) for my (?:answer|reply|decision))[^.!?]*[.!]?\s*$/iu.test(value);

export const reviewFailed = (answer, page, premise = "") => answer?.opening_check === "contradiction"
  && words(answer.evidence).length >= 5 && [page, premise].some(value => has(words(value), words(answer.evidence)));

// Compare with player actions only. A request to lend a tool does not
// mean it was lent. Avoid repeating the start of a multi-part choice.
export function freshOptions(options, entry, said = "") {
  if (!options?.length) return [];
  const history = [narration(entry?.text), ...[...(entry?.lines ?? []), ...(said ? [{ me: true, says: said }] : [])]
    .filter(line => visibleRecord(line) && (line.me || !line.who || line.who === "-"))
    .flatMap(line => line.me ? splitWords(line.says).filter(part => part.kind !== "note").map(part => "I " + part.text.replace(/^I\s+/i, "")) : [narration(line.says)])];
  const seen = new Set();
  const done = history.flatMap(text => text.split(/[.!?;\n]/u)).filter(text => !/\b(?:would|could|if|whether|before|until) you\b/iu.test(text)).map(words);
  return options.filter(option => {
    const key = words(option);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    const action = option.split(/\s+(?:and then|and|then)\s+|[,;]/iu)[0];
    return !done.some(body => direct(option, body) || (words(action).length >= 4 && direct(action, body)));
  });
}

// Ignore stage directions when a writer repeats an entire spoken line.
export const spokenKey = line => splitWords(line.says).filter(part => part.kind === "says").map(part => part.text)
  .join(" ").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function openingChoice(entry) {
  if (entry?.kind !== "opening") return "";
  const lines = (entry.lines ?? []).filter(line => line.me && visibleRecord(line))
    .flatMap(line => splitWords(line.says).filter(part => part.kind !== "note").map(part => part.text));
  return lines.length
    ? "The player's actual words and actions in this opening, in order: " + lines.join(" / ") +
      ". Continue from their latest choice. A refusal stands. Keep the same owner and recipient. A promise is not a completed transfer. Begin after the last response. Do not replay words, handoffs or gestures from that exchange or ask again for an answer already given."
    : "No reply has been submitted to the opening yet. Preserve choices written in the premise. Do not invent consent, refusal, a promise or a transfer on the player's behalf.";
}

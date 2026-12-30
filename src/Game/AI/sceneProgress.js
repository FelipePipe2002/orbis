/*! Orbis — carry the last exchange forward, AGPL-3.0-or-later (see LICENSE). */
import { spokenKey } from "./firstChoice.js";
import { contradictsEnding } from "./personStory.js";

const fold = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const spoken = line => line.who && line.who !== "-" && !line.me;
const declined = /^(?:no\b|never\b|not (?:now|today|again)\b|i (?:refuse|won t|can t|will not|cannot)\b|we (?:refuse|won t|can t|will not|cannot)\b)/u;
export const refusal = words => declined.test(fold(words));
const acting = /\b(?:hand|return|throw|toss|drop|release|catch|grab|hide|leave|arrive|run|flee|dive|escape|offer|accept|agree|sign|change|lower|withdraw|cancel|break|pay|call|reach|block|shut|lock|unlock|open|strike|move away|step aside|walk away)(?:s|es|ed)?\b/iu;
const position = /\b(?:raise|lift|hold|hover|swing|climb|move|float)(?:s|d|ed|ing)?\b.{0,80}\b(?:higher|above|out of reach|overhead|high|aloft)\b/iu;
const groups = [
  /\b(?:provok\w*|bait|satisfaction|rise to it|ignore (?:him|her|them)|wind you up)\b/iu,
  /\b(?:put it down|give (?:it|that) back|hand it over|let (?:it|them) go|drop it|that s enough)\b/iu,
  /\b(?:catch (?:me|it)|game|reach (?:me|it)|too (?:slow|short)|better than me)\b/iu,
];
const terms = value => new Set(value.split(" ").filter(word => word.length > 2));
function echoed(a, b) {
  if (!a || !b || refusal(b)) return false;
  if (a === b) return b.length >= 12;
  // A new price or deadline can change the meaning of an otherwise
  // identical offer. A changed polarity can be the whole reply.
  const changes = value => value.match(/\b(?:\d+|never|no|not|can t|won t|don t|now|tomorrow|today)\b/gu)?.join(" ");
  if (changes(a) !== changes(b)) return false;
  const left = terms(a), right = terms(b);
  return Math.min(left.size, right.size) >= 4
    && [...right].filter(word => left.has(word)).length >= Math.max(left.size, right.size) * 0.8;
}

export function progressGuide(entry) {
  if (entry?.turned) return "The recorded ending stands. Begin after it. Give the narrator one consistent result even if a witness is mistaken. Never replay an earlier threat as the current situation.";
  if (!entry?.lines?.some(line => line.me)) return "";
  return "React to the latest tactic. Let it change a person's actions, position, terms or options. A refusal can stand. Do not repeat the same warnings in different words or move an object slightly farther away again.";
}

// Compare a speaker only with their own most recent response, never
// another person's reply, a proposal, or a line on a discarded branch.
export function stalledExchange(entry, lines) {
  const earlier = entry?.lines || [];
  const start = earlier.findLastIndex(line => line.me);
  if (start < 0) return false;
  const previous = earlier.slice(start + 1);
  const speakers = new Map(previous.filter(spoken).map(line => [fold(line.who), spokenKey(line)]));
  const replies = lines.filter(spoken);
  if (!speakers.size || !replies.length) return false;
  let similar = 0, repeated = 0;
  for (const line of replies) {
    const old = speakers.get(fold(line.who)), next = spokenKey(line);
    if (!old || !next) continue;
    if (echoed(old, next)) repeated++;
    else if (groups.some(group => group.test(old) && group.test(next))) similar++;
  }
  const action = lines.map(line => [line.does, !spoken(line) ? line.says : line.says.match(/\*[^*]+\*/gu)?.join(" ")].filter(Boolean).join(" ")).join("\n");
  if (acting.test(action)) return false;
  if (repeated && repeated === replies.length) return true;
  // Several speakers rephrasing the same warnings around the same
  // non-event is a loop even if no sentence was copied verbatim.
  return repeated + similar >= 2 && position.test(action) && previous.some(line => position.test(line.says));
}

const found = /\b(?:caught|catch(?:es|ing)|retriev(?:ed|es|ing)|recover(?:ed|s)|found|got back|safe in|back with)\b/iu;
// A recap that says the search is still on, followed only by another
// search, rewinds the scene even when no one says the object is lost.
export function reopenedSearch(entry, lines, wish) {
  if (!found.test(entry?.turned || "") || !/\b(?:what happened|find out|finds? out|was it|did they|did he|did she)\b/iu.test(wish)) return false;
  const visible = lines.map(line => line.says).join(" ");
  const facts = visible.replace(/[^.!?]*\?/gu, "").replace(/\b(?:never|not|hasn't|hasn’t|didn't|didn’t) [^.!?]+/giu, "");
  if (found.test(facts) || /\b(?:returns?|comes? back|brings? back|gives? back|land(?:s|ed)|hands? (?:it|the)|in (?:his|her|their) hands?)\b/iu.test(facts)) return false;
  const prose = lines.filter(line => !spoken(line)).map(line => line.says).join(" ");
  return /\b(?:disappeared|vanished|last seen|still (?:searching|looking|waiting|chasing|missing)|in pursuit|no sign of|where .* went|which way|confirmation of|account of|direction|treeline|no word|the search)\b/iu.test(prose);
}

export function opposesResult(entry, lines) {
  const narration = lines.filter(line => !line.me && !spoken(line)).map(line => line.says)
    .join("\n").replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ");
  return contradictsEnding(entry?.turned, narration);
}

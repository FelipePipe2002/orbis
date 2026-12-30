/*! Orbis — authored challenge rules and a chance to react, AGPL-3.0-or-later (see LICENSE). */
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const clean = value => publicText(value).trim().slice(0, 100);
const plain = value => " " + String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
const phrases = raw => [...new Set(list(raw).map(clean).filter(Boolean))].slice(0, 12);
const includes = (value, phrase) => plain(value).includes(plain(phrase));
export function storyChallenge(raw) {
  if (!publicRecord(raw)) return;
  const rules = publicText(raw.rules).trim().slice(0, 540);
  const result = rules ? { rules } : {};
  for (const key of ["forbidden", "danger", "safe"]) {
    const words = phrases(raw[key]);
    if (words.length) result[key] = words;
  }
  const requires = list(raw.requires).filter(publicRecord).map(pair => ({ action: clean(pair.action), after: clean(pair.after) }))
    .filter(pair => pair.action && pair.after).slice(0, 8);
  if (requires.length) result.requires = requires;
  if (Object.keys(result).length) return result;
}

export function challengeGuide(point) {
  const challenge = storyChallenge(point?.challenge);
  if (!challenge) return "";
  return [
    "Rules of this challenge. Keep the people and their roles straight. The player can change the result through a valid move.",
    challenge.rules,
    ...list(challenge.requires).map(pair => "Before “" + pair.action + "” actually show “" + pair.after + "”."),
    challenge.forbidden?.length && "These cannot happen: " + challenge.forbidden.join(", ") + ".",
    "If anyone is in immediate danger, stop at the hazard so the player can act before moving on.",
  ].filter(Boolean).join("\n");
}

const quoted = /“[^”]*”|"[^"]*"|«[^»]*»/gu;
const claims = /[?？]|\b(?:if|unless|would|could|should|may|might|before|until|will|never|not|cannot|without|avoids?|prevents?|plans?|hopes?|tries|try|attempts?|refuses?|suggests?|claims?|denies|pretends?|fails?|imagines?|asks?|wonders?)\b|n['’]t\b/u;
const observed = source => (Array.isArray(source) ? source.filter(line => publicRecord(line) && !line.me).map(line => {
  const value = publicText(line.says);
  return line.who && line.who !== "-" ? [...value.matchAll(/\*([^*]+)\*/gu)].map(match => line.who + " " + match[1]).join(". ") : value;
}).join("\n") : publicText(source)).replace(quoted, " ").split(/[.!。！;\n]+|(?<=[?？])\s*|,?\s+(?:but|yet|whereas)\s+/iu).map(value => value.trim()).filter(value => value && !claims.test(value.toLowerCase()));
const before = (entry, candidate) => publicRecord(entry)
  ? [entry.text, entry.lines].filter(value => value && value !== candidate).flatMap(observed).join(" ") : "";

// A proposal, a command or an opponent's bluff is not a completed move.
// A step earned earlier in the same paragraph can unlock the next one.
export function challengeProblem(point, entry, candidate) {
  const challenge = storyChallenge(point?.challenge);
  if (!challenge) return "";
  const text = observed(candidate).join(" ");
  if (list(challenge.forbidden).some(phrase => includes(text, phrase))) return "That move violates the challenge rules. Show a legal move or an unsuccessful attempt.";
  const earlier = before(entry, candidate);
  for (const pair of list(challenge.requires)) {
    const at = plain(text).indexOf(plain(pair.action));
    if (at < 0 || includes(earlier, pair.after) || includes(plain(text).slice(0, at), pair.after)) continue;
    return "The action needs its prerequisite first: " + pair.after + ". Show how that happens or keep the action open.";
  }
  return "";
}

// Do not let a turn limit close the panel on a fresh injury. This check
// concerns the new reply only. Passing time remains the player's choice.
export function immediateDanger(point, lines) {
  const challenge = storyChallenge(point?.challenge);
  const danger = new Set();
  for (const sentence of observed(lines)) {
    const name = sentence.match(/^(?:Then |Now )?(\p{Lu}[\p{L}-]*)\b/u)?.[1]?.toLowerCase() || "";
    const subject = /^(?:he|she|they|it)$/u.test(name) && danger.size === 1 ? [...danger][0] : name;
    if (list(challenge?.danger).some(phrase => includes(sentence, phrase))
      || /\b(?:collapses?|falls? unconscious|lies? (?:motionless|unconscious)|begins? to drown|is trapped|is bleeding|is badly hurt|is knocked out|stops? breathing)\b/iu.test(sentence)) danger.add(subject);
    if (/\b(?:help arrives|takes? over (?:care|the rescue))\b/iu.test(sentence)) danger.clear();
    else if (list(challenge?.safe).some(phrase => includes(sentence, phrase))
      || /\b(?:is safe|regains? consciousness|wakes? up|out of danger|breathes? (?:again|normally))\b/iu.test(sentence)) danger.delete(subject);
  }
  return danger.size > 0;
}

/*! Orbis — separate a visitor's proposal from a player's decision, AGPL-3.0-or-later (see LICENSE). */
import { PARTS } from "../../runtime/lifeClock.js";
import { WEEKDAYS, weekdayAt } from "../../runtime/week.js";

const words = text => String(text || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const quote = /“[^”]*”|"[^"]*"|«[^»]*»/gu;
const decision = /\byou (?:agreed?(?: to)?|promised?|accept(?:ed)?|declined?|refused?|chose|choose|decided? to|sign(?:ed)?(?: up)?|commit(?:ted)? to)\b/giu;
// Don't block a seat chosen at lunch, a package receipt, or an account
// of a decision in the past. Do keep looking for the next actual choice.
const commitment = /^you (?:promise|agree(?: to|(?=[,.!;]|$))|sign (?:up|(?:the|an?) (?:contract|agreement|deal))|commit to|(?:accept|decline|refuse) (?:the|an?|their|his|her|[\p{L}]+[’']s) (?:offer|invitation|deal|job|position|proposal|bet|challenge))\b/iu;
const verb = value => words(value).split(" ")[1]?.replace(/^(accept|sign)ed$/u, "$1")
  .replace(/^(agree|promise|decline|refuse|decide)d$/u, "$1").replace(/^chose$/u, "choose").replace(/^committed$/u, "commit");
const subject = value => words(value.split(/[.,;!?]/u)[0]).split(" ").filter(word => word.length > 2 && !/^(?:the|and|you|your|her|his|this|that|their|them|our|its|for|with|from)$/u.test(word));

function unchosen(value, event, active = false) {
  const prose = value.replace(quote, match => " ".repeat(match.length));
  const required = String(event.told || "");
  for (const match of prose.matchAll(decision)) {
    if (active && !commitment.test(prose.slice(match.index))) continue;
    const lead = prose.slice(0, match.index).split(/[.!?;\n]/u).at(-1);
    if (/\b(?:if|unless|would|could|should|whether|what|why|how|can|will|did|do|before|after|until|once|remember|recall|yesterday|last week)\b/iu.test(lead)) continue;
    if (/^\s*(?:\?|with\b|that\b|your name on (?:a|the) (?:package|receipt))/iu.test(prose.slice(match.index + match[0].length))) continue;
    const action = verb(match[0]), terms = subject(prose.slice(match.index + match[0].length));
    const decided = required.split(/[.!?]+/u).some(line => {
      if (/\b(?:asks?|wants?|if|unless|whether|might|could|would|hopes?|wish)\b/iu.test(line)) return false;
      const direct = line.match(/\b(?:i|you) (?:agreed?|promised?|accepted|accept|declined?|refused?|chose|choose|decided?|sign(?:ed)?|commit(?:ted)?)\b/iu);
      if (!direct || verb(direct[0]) !== action || /^i\b/iu.test(direct[0]) && /^(?:a|o|n)\d/u.test(event.of)) return false;
      const chosen = subject(line.slice(direct.index + direct[0].length));
      return !terms.length || !chosen.length || terms.some(word => chosen.includes(word));
    });
    if (!decided) return match;
  }
}

export function openOutline(value, event) {
  const match = unchosen(value, event);
  if (!match) return value;
  // Keep the request and any intervening action. Its invented answer
  // and consequences cannot become premises for later pages.
  const lead = value.slice(0, match.index).replace(/\b(?:and so|and then|and|so|but|then|finally|instead)\s*$/iu, "").replace(/[,;:\s]+$/u, "").trim();
  return lead && !/[.!?]$/u.test(lead) ? lead + "." : lead;
}

export function wroteDecision(value, event) {
  return Boolean(unchosen(value, event, true));
}

export function exposedMotive(value, event) {
  if (!event.motive) return false;
  const motive = words(event.motive);
  if (motive.length < 12 || words(event.told).includes(motive)) return false;
  return (" " + words(value) + " ").includes(" " + motive + " ");
}

export function rightMeetingTime(page, meeting, part) {
  if (!meeting) return true;
  const day = WEEKDAYS[weekdayAt(page.date)];
  const narration = page.text.replace(quote, "");
  if (day && WEEKDAYS.some(other => other !== day && (
    new RegExp("\\b" + other + "\\b", "iu").test(page.title)
    || new RegExp("\\b(?:today is|it is|it[’']s) (?:already |still )?" + other + "\\b", "iu").test(narration)))) return false;
  return !part || !PARTS.some(other => other !== part && new RegExp("\\b(?:(?:it is|it[’']s) (?:already |still )?" + other + "|the " + other + " is)\\b", "iu").test(narration));
}

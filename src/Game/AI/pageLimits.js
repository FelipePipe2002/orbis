/*! Orbis — equipment the player left behind, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { asPublic } from "../../runtime/lore.js";
import { planIntent } from "./personDeeds.js";

const list = value => Array.isArray(value) ? value : [];
// A later page cannot silently undo this round's explicit decisions.
// Keep only the item names, not the rest of the plan or its predicted outcome.
export function practiceLimits(person, event, plans) {
  const away = new Set();
  const orders = list(plans).filter(plan => visibleRecord(plan) && isGameDate(plan.date)
    && compareGameDates(plan.date, event.date) <= 0 && !["impossible", "turned down"].includes(plan.went))
    .sort((a, b) => compareGameDates(a.date, b.date));
  for (const plan of orders) {
    const intent = asPublic(person, planIntent(plan.text)).toLowerCase();
    for (const clause of intent.split(/[.!?;,\n]|\s+(?:and|then|but)\s+/u)) {
      const choice = clause.trim().replace(/^(?:i|we)\s+/u, "");
      const stowed = /^(?:keep|leave|put) (?:my |our |the )?([\p{L} -]{2,50}?) (?:packed away|stowed|locked up|at home|behind|away)\b/u.exec(choice);
      const refused = /^(?:(?:do not|don['’]t|will not|won['’]t) use|avoid using) (?:my |our |the )?([\p{L} -]{2,50})$/u.exec(choice);
      if (stowed || refused) away.add((stowed || refused)[1].trim());
      else for (const item of away) {
        if (new RegExp("^(?:unpack|retrieve|use|take out|unlock) (?:my |our |the )?" + item + "(?!\\p{L})", "u").test(choice)) away.delete(item);
      }
    }
  }
  const use = away.size && new RegExp("\\byou (?:reach for|grab|use|pick up|take out|unpack|draw|play|rest|lift|hold|raise|wear|fire|practi[cs]e with) (?:your |the |a |an )?(?:" + [...away].join("|") + ")(?!\\p{L}| (?:diagram|movement|arc|sketch|picture|case|manual)\\b)", "iu");
  return {
    guide: away.size ? "The player chose to leave these out of use. Leave them put away. Describe the work with other tools. No handling or use of these items: " + [...away].join(", ") + "." : "",
    blocks: prose => Boolean(use && String(prose || "").split(/[.!?;\n]/u).some(sentence => use.test(sentence)
      && !/\b(?:if|unless|when|whether|could|should|will|before|until) you\b/iu.test(sentence))),
  };
}

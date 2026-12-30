/*! Orbis — what actually happened during a performed action, AGPL-3.0-or-later (see LICENSE). */
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => " " + String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim() + " ";
const quoted = /“[^”]*”|"[^"]*"|«[^»]*»/gu;
const uncertain = /\b(?:if|unless|may|might|could|would|will|nearly|almost|fear|pretend|imagine|remember|warns?|never|not|avoid|without|before|risk|danger of|last time)\b|n['’]t\b|[?？]/iu;
const wrong = /\b(?:misfir(?:e[sd]?|ing)|backfir(?:e[sd]?|ing)|goes? (?:wide|wrong|astray)|went (?:wide|wrong|astray)|wrong (?:target|person|end)|ricochets?|strikes? .{1,70} instead|hits? .{1,70} instead|accidentally|by mistake|slips? (?:off|out of|from)|kicks? back)\b/iu;
const harm = /\b(?:burn(?:s|t|ed|ing)|sing(?:es?|ed|ing)|scald(?:s|ed|ing)|scorch(?:es|ed|ing)|injur(?:es?|ed|ing)|wound(?:s|ed|ing)|cut(?:s|ting)?|bruise[sd]?|break(?:s|ing)|shatter(?:s|ed|ing)|crush(?:es|ed|ing)|smash(?:es|ed|ing)|strik(?:es|ing)|hit(?:s|ting)?)\b/iu;
const own = /\byou (?:try|attempt|test|cast|repeat|practi[cs]e|use|operate|apply|run|kick|throw|swing|pull|press|push|cut|drill|fire|shoot|hit|perform|turn|make|complete|finish|aim|serve|release|strike|start|do|succeed)\b/iu;
const refer = /\byou (?:try|attempt|cast|repeat|use|perform|do|apply|make)(?: to \w+)? (?:it|that|the same|again)\b/iu;
const correction = /\byou (?:try again|start over|redo|correct|succeed|recover|win|score|finish|pass|master)\b/iu;

export function misfire(line) {
  if (uncertain.test(line)) return false;
  return wrong.test(line) || /\b(?:slips?|twitche[sd]|skids?|splits?|snaps?|jams?|hits? .{1,50} instead)\b/iu.test(line) && harm.test(line);
}

// A brief command can name the move just demonstrated. Only resolve
// "you try it" after an actual demonstration, never a free-standing
// request, suggestion, quote about a different lesson or pending plan.
export function failedDemonstration(value) {
  const rows = publicText(value).split(/(?<=[.!?])\s+|\n+/u);
  for (const [index, line] of rows.entries()) {
    const attempt = line.replace(quoted, " ");
    if (!refer.test(attempt) || !misfire(attempt)) continue;
    const before = rows.slice(Math.max(0, index - 3), index).join(" ");
    const names = [...before.matchAll(quoted)];
    const move = names.at(-1);
    if (!move || !/^[\p{L}\p{M} '-]{2,50}[,.!]?$/u.test(move[0].slice(1, -1))) continue;
    const demo = before.slice(move.index + move[0].length);
    if (uncertain.test(demo) || !/\b(?:shows?|demonstrates?|lands?|shoots?|springs?|flashes?|flies|strikes?|hits?|cuts?|folds?|moves?)\b/iu.test(demo)) continue;
    return { name: move[0].slice(1, -1), detail: move[0] + " " + attempt.trim() };
  }
}

// Keep the affected person or object and the immediate consequence
// together. Do not replace a later recovery with an earlier accident.
export function performedAction(story, outline, life) {
  if (!story || !outline || story === outline) return;
  const lines = publicText(story).replace(quoted, " ").split(/(?<=[.!?])\s+|\n+/u).map(line => line.trim()).filter(Boolean);
  const demo = failedDemonstration(story);
  const techniques = list(life?.subjects).filter(publicRecord).flatMap(row => list(row.lessons).filter(publicRecord));
  const names = value => techniques.filter(row => [row.name, ...list(row.aliases)].some(alias => alias && fold(value).includes(fold(alias))));
  const expected = names(outline);
  for (const [index, line] of lines.entries()) {
    if (uncertain.test(line) || !own.test(line)) continue;
    const next = lines[index + 1] || "";
    const error = misfire(line) || /^(?:it|the|your)\b/iu.test(next) && misfire(next);
    const actual = expected.length ? names(line) : [];
    if (!error && (!actual.length || expected.some(row => actual.includes(row)))) continue;
    const detail = demo && demo.detail.endsWith(line) ? demo.detail : line;
    const effect = next && !uncertain.test(next) && (misfire(next) || harm.test(next) || /^(?:it|the|your)\b/iu.test(next)) ? " " + next : "";
    const recovered = lines.slice(index + 1).find(value => !uncertain.test(value) && correction.test(value));
    return { failed: error && !recovered, detail: (detail + effect + (recovered && (!effect || recovered !== next) ? " " + recovered : "")).slice(0, 400) };
  }
}

/*! Orbis — outcomes of scheduled events and what a witness actually saw, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/storyOutcomes.test.js
import { AS_WRITTEN } from "./castProfile.js";
import { compareGameDates, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const clean = (value, max) => typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, max) : "";
const publicLine = value => typeof value === "string" ? clean(publicText(value), 260) : "";
const phrases = values => [...new Set(list(values).map(value => clean(value, 100)).filter(Boolean))].slice(0, 12);
const fold = value => String(value ?? "").normalize("NFKC").toLowerCase()
  .replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, " $1 ")
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const has = (text, words) => Boolean(fold(words)) && (" " + fold(text) + " ").includes(" " + fold(words) + " ");
const mentions = (text, words) => list(words).some(word => has(text, word));

// All phrase lists are alternatives, never author-supplied regular expressions.
// "result" and "revisit" describe observable facts. Keep the explanation in
// point.truth. A missing first result cannot promote a conditional alternative.
export function storyOutcomes(raw) {
  if (!publicRecord(raw?.[0]) || !publicLine(raw[0].result)) return [];
  const seen = new Set();
  return list(raw).slice(0, 6).flatMap((row, index) => {
    const id = clean(row?.id, 60) || "outcome-" + (index + 1);
    const result = publicLine(row?.result), revisit = publicLine(row?.revisit);
    if (!publicRecord(row) || !result || seen.has(id) || index && !phrases(row.when).length) return [];
    seen.add(id);
    const fields = ["about", "names", "places", "evidence", "conflicts", "secrets", ...(index ? ["when"] : [])];
    return [{ id, result, ...(revisit ? { revisit } : {}),
      ...Object.fromEntries(fields.map(key => [key, phrases(row[key])]).filter(([, values]) => values.length)) }];
  });
}

// observation is independent of how. The result can be just as written
// while the player is away. Never fill witnessed from the private outline.
export function recordedOutcome(raw) {
  const observation = raw?.observation;
  if (observation === "unresolved") return { observation };
  if (observation !== "observed" && observation !== "missed") return {};
  const outcome = clean(raw.outcome, 60);
  const witnessed = observation === "observed" && typeof raw.witnessed === "string" && excerpt(publicText(raw.witnessed));
  return { observation, ...(outcome ? { outcome } : {}), ...(witnessed ? { witnessed } : {}) };
}

const sentences = text => String(text || "").split(/(?<=[.!?。！？])\s*|\n/gu).map(s => s.trim()).filter(Boolean);
function excerpt(value) {
  const line = clean(value, 600);
  if (line.length <= 260) return line;
  return "…" + line.slice(-259).replace(/^[^\s]*\s+/u, "");
}
// An instruction, question, failed attempt or denied claim cannot establish
// a new result. Test only the clause leading to the matched phrase.
function stated(sentence, phrase) {
  if (!has(sentence, phrase) || /[?？]/u.test(sentence)) return false;
  for (const clause of sentence.split(/[,;]|\b(?:but|yet|instead)\b/iu)) {
    const words = " " + fold(clause) + " ";
    const start = words.indexOf(" " + fold(phrase) + " ");
    if (start < 0) continue;
    const before = words.slice(0, start);
    if (/\b(?:if|unless|whether|perhaps|never|no|not|without|isn t|wasn t|doesn t|didn t|hasn t|cannot|can t|couldn t|won t|would|should|might|could|will|may|wish(?:es|ed)?|imagin(?:es?|ed)|dream(?:s|ed)?|hop(?:es?|ed)|tr(?:y|ies|ied)|attempt(?:s|ed)?|fail(?:s|ed)?|plans?|planned|wants?|wanted|claims?|claimed|doubts?|doubted|den(?:y|ies|ied))\b/iu.test(before)) continue;
    if (/\b(?:ask(?:s|ed)?|discuss(?:es|ed)?|wonder(?:s|ed)?|search(?:es|ed|ing)?|seek(?:s|ing)?|sought|scan(?:s|ned|ning)?|look(?:s|ed|ing)? for|any sign of|in search of|in hopes? of)\b/iu.test(before)) continue;
    if (/\b(?:to|before|until|only if)$/iu.test(before) || /\b(?:in vain|without success|failed|a lie|was wrong)\b/iu.test(words.slice(start))) continue;
    return true;
  }
  return false;
}
const asserts = (sentence, words) => list(words).some(word => stated(sentence, word));
const atOrBefore = (date, day) => !isGameDate(date) || !isGameDate(day) || compareGameDates(date, day) <= 0;
const visibleLines = page => publicRecord(page) ? list(page.lines).filter(line => publicRecord(line) && !line.me) : [];
const quoted = /[“"][^”"]*[”"]|«[^»]*»/gu;

// Only established facts can select another result. A plan, proposed
// response or line spoken by the player is neither an action nor evidence
// that it worked. Nor may the proposed ending create its own permission.
function changes(point, { page, fallen, storyNow, candidate }) {
  const narration = publicRecord(page) && atOrBefore(page.date, point.date)
    ? [page.text !== candidate ? page.text : "", ...visibleLines(page).filter(line => !line.who || line.who === "-").map(line => line.says)] : [];
  const prior = list(storyNow?.fallen).filter(row => list(point.needs).includes(row?.fact));
  return [...narration, ...[...prior, ...list(fallen)].filter(row => publicRecord(row) && atOrBefore(row.date, point.date)).map(row => row.words)]
    .flatMap(text => sentences(publicText(text).replace(quoted, " ")));
}

function select(point, ctx) {
  const all = storyOutcomes(point?.outcomes);
  if (!all.length) return {};
  const now = ctx.storyNow?.points?.[point.id] || point.now;
  if (now?.standing === "off") return {};
  const prior = all.find(one => one.id === now?.outcome);
  const facts = all.length > 1 ? changes(point, ctx) : [];
  const chosen = prior || all.slice(1).find(one => facts.some(sentence => asserts(sentence, one.when))) || all[0];
  // Preserve earlier changes made by the calendar's prerequisite checks.
  // Their new path may be outside the outcomes anticipated by the author.
  if (!prior && chosen === all[0] && now?.how && now.how !== AS_WRITTEN) return {};
  return { chosen, all, how: chosen === all[0] ? AS_WRITTEN : visible(chosen.result, all) };
}

// Only the selected public consequence is needed in the scene. In
// particular, an unearned alternative is not a suggestion to the writer.
export function selectedResult(point, ctx = {}) {
  const { chosen, all } = select(point, ctx);
  return chosen && visible(chosen.result, all) || "";
}

const privateWords = all => all.flatMap(one => list(one.secrets));
const visible = (text, all) => mentions(text, privateWords(all)) ? "" : publicText(text);
// Unlike a discovery the cast can piece together from clues, a term
// marked secret must stay out even when no one names the event itself.
export const outcomeSecret = (life, text) => Boolean(text) && list(life?.story).some(point =>
  list(point?.outcomes).some(row => mentions(text, row?.secrets)));
const keepPrivate = "Leave out the unseen cause and private details.";
const away = (point, ctx) => (ctx.near || point.near) === "far";
const expected = (point, ctx) => !away(point, ctx) && (ctx.observed ?? ((ctx.near || point.near || "mine") === "mine" && !point.fetched));
const placeLine = chosen => chosen.places?.length ? "Keep the setting at " + chosen.places.join(" or ") + "." : "";

export function outcomeGuide(point, ctx = {}) {
  if (!point || away(point, ctx)) return "";
  const { chosen, all } = select(point, ctx);
  if (!chosen) return "";
  const result = visible(chosen.result, all);
  return visible([
    placeLine(chosen),
    chosen.names && "Keep this result with " + chosen.names.join(" / ") + ".",
    result && "Observable result, when reached: " + result,
    ctx.ending && expected(point, ctx)
      ? "Show the result in this ending." + (chosen.evidence ? " Use one of these signs: " + chosen.evidence.join(" / ") + "." : "")
      : "Do not force the result into an opening, a choice still in progress or a scene the player misses.",
    "Show only what the player perceives. Do not explain a hidden cause or give another person's experience to the player.",
  ].filter(Boolean).join(" "), all);
}

// Count a result from a visible line, including an earlier line of this
// exchange. Never accept a near match about somebody else, or a prediction.
function testimony(chosen, text, ctx) {
  const { person, page } = ctx;
  const names = list(chosen.names).map(name => name.replaceAll("{name}", person?.name ?? ""));
  if (names.length && mentions(person?.name, names)) names.push("you", "your");
  const accounts = [{ says: text, who: ctx.speaker }];
  if (publicRecord(page) && atOrBefore(page.date, ctx.date)) accounts.push(...visibleLines(page).reverse(), { says: page.text });
  for (const account of accounts) {
    const words = sentences(publicText(account.says));
    for (let index = words.length - 1; index >= 0; index--) {
      const sentence = words[index];
      if (asserts(sentence, chosen.conflicts)) return "";
      const previous = words[index - 1];
      for (const clause of sentence.split(/\b(?:while|whereas|although|but|yet)\b|\band\s+(?=\p{Lu})/u)) {
        if (!asserts(clause, chosen.evidence || [chosen.result])) continue;
        const continued = previous && /^(?:he|she|they|his|her|their|it|its)\b/iu.test(clause.trim()) && mentions(previous, names);
        const firsthand = mentions(account.who, names) && /\b(?:i|me|my|mine|we|our|ours)\b/iu.test(clause);
        if (names.length && !firsthand && !mentions(clause, names) && !continued) continue;
        return (continued ? previous + " " : "") + sentence;
      }
    }
  }
  return "";
}

const RETURN = /\b(?:return(?:s|ed|ing)? to|revisit(?:s|ed|ing)?|(?:go|went|come|came|head|headed|walk|walked|hurry|hurried) back (?:to|into))\b/iu;
function discrepancy(chosen, all, text) {
  if (mentions(text, privateWords(all))) return keepPrivate;
  for (const sentence of sentences(text)) {
    if (asserts(sentence, chosen.conflicts)) return "This contradicts the established result. Keep the visible consequence or leave out what was unseen.";
    if (chosen.places && RETURN.test(sentence) && !mentions(text, chosen.places)) return "Use the established location for this return. " + placeLine(chosen);
  }
  return "";
}

export function outcomeProblem(point, text, ctx = {}) {
  if (outcomeSecret({ story: [point] }, text)) return keepPrivate;
  const { chosen, all } = select(point, { ...ctx, candidate: text });
  if (!chosen) return "";
  const wrong = discrepancy(chosen, all, text);
  if (wrong) return wrong;
  if (ctx.ending && expected(point, ctx) && !visible(testimony(chosen, text, { ...ctx, date: point.date }), all)) {
    return "Give visible evidence of the result for the right person. An attempt or a question is insufficient.";
  }
  return "";
}

export function outcomeRecord(point, text, ctx = {}) {
  if (!point || (ctx.storyNow?.points?.[point.id] || point.now)?.standing === "off") return {};
  if (ctx.page && !publicRecord(ctx.page) && text === ctx.page.text) text = "";
  if (outcomeSecret({ story: [point] }, text)) return { observation: "unresolved" };
  const { chosen, all, how } = select(point, { ...ctx, candidate: text });
  if (!chosen) {
    // Older scenarios have no author-specified evidence to enforce.
    if (away(point, ctx)) return { observation: "missed" };
    return publicText(text) ? recordedOutcome({ observation: "observed", witnessed: text }) : {};
  }
  if (!how || discrepancy(chosen, all, text)) return { observation: "unresolved" };
  const witnessed = !away(point, ctx) && visible(testimony(chosen, text, { ...ctx, date: point.date }), all);
  if (!witnessed && expected(point, ctx)) return { observation: "unresolved" };
  return { how, ...recordedOutcome({ outcome: chosen.id, observation: witnessed ? "observed" : "missed", witnessed }) };
}

// During a multi-page advance we have the earlier pages but have not
// committed the calendar yet. A preview never mutates a save or survives undo.
export function afterOutcome(storyNow, point, record) {
  const previous = storyNow?.points?.[point.id];
  if (!point.id || previous?.standing === "off" || previous?.standing === "done" || record.observation === "unresolved") return storyNow;
  return { ...storyNow, open: storyNow?.open === point.id ? "" : storyNow?.open,
    points: { ...storyNow?.points, [point.id]: { ...previous, standing: "done", date: point.date, ...record } } };
}

// Re-use a finished occurrence, never a point simply because it is on the
// calendar. Match the subject of the visit, not every mention of an actor.
function revisits(life, storyNow, focus, date) {
  if (!focus || !storyNow?.points) return [];
  const found = [];
  for (const [id, record] of Object.entries(storyNow.points)) {
    if (id === storyNow.open || record?.standing !== "done" || !record.outcome || !atOrBefore(record.date, date)) continue;
    const point = list(life?.story).find(one => one.id === id || one.yearly && one.id === id.split("@")[0]);
    const all = storyOutcomes(point?.outcomes);
    const chosen = all.find(one => one.id === record.outcome);
    if (!chosen || !mentions(focus, chosen.about || chosen.places)) continue;
    if (record.observation === "missed" || record.observation === "observed") found.push({ chosen, all, record });
  }
  return found.slice(-4);
}

export function revisitGuide(life, storyNow, focus, date = "") {
  return revisits(life, storyNow, focus, date).map(({ chosen, all, record }) => visible([
    placeLine(chosen),
    chosen.revisit,
    record.observation === "observed" && record.witnessed
      ? "What you witnessed then: " + record.witnessed
      : "You did not witness the outcome. Show only what can be discovered now.",
    "Do not replay the original discovery or explain what was hidden.",
  ].filter(Boolean).join(" "), all)).filter(line => line && !outcomeSecret(life, line)).join("\n");
}

export function revisitProblem(life, storyNow, text, focus = "", date = "") {
  if (outcomeSecret(life, text)) return keepPrivate;
  for (const { chosen, all } of revisits(life, storyNow, [focus, text].join(" "), date)) {
    const problem = discrepancy(chosen, all, text);
    if (problem) return problem;
  }
  return "";
}

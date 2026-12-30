/*! Orbis — participants, news and inferences, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { arrived, cameSo, castOf, isAlive } from "./castProfile.js";
import { nearness } from "./lifeWorld.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { conditionHistory } from "./storyConditions.js";
import { outcomeSecret } from "./storyOutcomes.js";
import { wasThere } from "./person.js";

const list = values => Array.isArray(values) ? values : [];
const fold = value => String(value ?? "").normalize("NFKC").toLowerCase()
  .replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, " $1 ")
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const matches = (value, phrase) => fold(phrase) && (" " + fold(value) + " ").includes(" " + fold(phrase) + " ");

// The writers need a time and a visible setup. Titles and explanations
// can identify the culprit before anyone in the scene has a clue.
export function visibleSetup(life, point) {
  const visible = value => {
    const shown = publicText(value);
    return publicRecord(point) && !outcomeSecret(life || { story: [point] }, shown) ? shown : "";
  };
  return { where: visible(point.where), seen: visible(point.seen), opens: visible(point.opens),
    news: visible(point.headline || point.title) ? visible(point.public) : "" };
}

// Use the game's participant test. A friend can be called into a
// scene, but can never rely on a relationship alone to see the opening.
export function audiencePreview(life, point) {
  const names = list(point.who).map(name => castOf(life, name)).filter(one => one &&
    (!isGameDate(point.date) || arrived(one, point.date) && isAlive(one, point.date)));
  const eligible = names.some(one => nearness(point, { ...one.play, name: one.name }, life) === "mine")
    || (point.own && list(point.for).length && nearness(point, { tags: point.for }, life) === "mine");
  const { seen, opens, news } = visibleSetup(life, point);
  return {
    participant: eligible ? [seen, opens].filter(Boolean).join(" ") : "",
    invited: Boolean(names.length && point.opens && !point.yearly),
    friend: news, stranger: news, emptyPause: Boolean(point.opens && !eligible),
  };
}

// Existing presets sometimes identify a private discovery only in
// narration. Recognise explicit identifications, never a list of every
// word unique to the author's notes. Authored alternatives work in any language.
function answersOf(point) {
  const answers = list(point.answers).filter(answer => typeof answer === "string" && fold(answer));
  if (answers.length) return answers;
  return [...String(point.truth || "").matchAll(/\b(?:understood|realised|realized|discovered|deduced|learned|figured out) that (?:it|this|the \p{L}+) (?:is|was) (?:a|an|the) ([\p{L}-]{5,})(?=[.,;! ]|$)/giu)]
    .map(match => match[1]).filter(term => !matches(point.seen, term));
}
export const privateDiscovery = point => Boolean(point && answersOf(point).length);

const knownAt = (entry, date) => publicRecord(entry) && (!date || isGameDate(entry.date) && compareGameDates(entry.date, date) <= 0);
const spoken = text => publicText(text).replace(/\*[^*]*\*|\{[^}]*\}/gu, " ");
const evidenceFor = (person, who, date, life, storyNow, published, said) => {
  const one = conditionHistory(life, storyNow, date, list(person?.people).find(contact => contact.name === who));
  const eligible = list(person?.diary).filter(row => knownAt(row, date) && wasThere(row, who, person));
  const rows = conditionHistory(life, storyNow, date, { name: who, memory: eligible }).memory;
  // The prose on a stepped page can contain a summary for the player.
  // Prefer what was actually spoken. A question or a guess is not proof.
  const heard = [
    spoken(said),
    ...list(one?.talk).filter(line => line.me && !line.declined && knownAt(line, date)).map(line => spoken(line.text)),
    ...rows.flatMap(row => list(row.lines).length
      ? row.lines.filter(publicRecord).map(line => spoken(line.says)) : [spoken(row.text)]),
  ].flatMap(value => value.match(/[^.!?。！？\n]+[.!?。！？]?/gu) || [])
    .filter(sentence => !/[?？]|\b(?:maybe|perhaps|possibly|guess|might|could|whether|not|never|no)\b|n['’]t\b/iu.test(sentence));
  return [publicText(published), ...heard].filter(Boolean);
};

export function discoveryFor(person, who, { life, date, storyNow, published, said } = {}, reply = "") {
  let evidence;
  const found = [], blocked = [];
  for (const point of list(life?.story)) {
    if (!point) continue;
    const answers = answersOf(point);
    if (!answers.length || reply && !answers.some(answer => matches(reply, answer))) continue;
    evidence ??= evidenceFor(person, who, date, life, storyNow, published, said);
    const supports = phrase => evidence.some(line => matches(line, phrase));
    const inTime = !isGameDate(point.date) || (isGameDate(date) && compareGameDates(point.date, date) <= 0);
    const solved = inTime && publicRecord(point) && cameSo(point.id, storyNow)
      && list(point.clues).length && point.clues.every(supports);
    for (const answer of answers) {
      if ((solved || supports(answer)) && !outcomeSecret(life, answer)) found.push(answer);
      else blocked.push(answer);
    }
  }
  return {
    guide: found.length ? "From evidence available to you, you can infer: " + [...new Set(found)].join(", ") + ". Do not claim to have witnessed the discovery." : "",
    reveals: blocked.some(word => matches(reply, word) && !found.some(item => fold(item) === fold(word))),
  };
}

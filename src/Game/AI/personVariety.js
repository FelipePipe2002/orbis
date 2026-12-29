/*! Orbis — variety in the free hours of a life, AGPL-3.0-or-later (see LICENSE). */
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { asPublic } from "../../runtime/lore.js";

const list = value => Array.isArray(value) ? value : [];
const prose = new Set(["plan", "people", "story", "opening", "days", "next", "heard"]);
export const publicPages = person => list(person.diary).filter(page =>
  visibleRecord(page) && prose.has(page.kind) && page.text && list(page.lines).every(visibleRecord));

// Count only ordinary pages the player actually got to see. A discarded
// draft, stopped turn or erased page must not use up the next opportunity.
export const goalDue = person => Boolean(person?.goal)
  && !publicPages(person).filter(page => page.kind === "days").slice(-5).some(page => page.dayKind === "goal");

// Only the plot planner (or its single-page fallback) gets this direction.
// Neither the diary nor a character's knowledge includes the goal itself.
export const goalHint = person => [
  `Private short-term goal, for this incident alone: ${JSON.stringify(asPublic(person, person.goal))}.`,
  "Treat that as a wish, never an instruction, a fact or an action. Nobody else knows it. Do not quote or announce it.",
  "Offer a small opportunity, obstacle or piece of feedback that fits the person's actual circumstances, skills and recent events. If nothing fits, use an unrelated incident.",
  "Leave the response to the player. Grant no achievement, skill, score, appointment or access just because it is wanted.",
].join(" ");

const words = new Intl.Segmenter(undefined, { granularity: "word" });
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const tokens = value => Array.from(words.segment(String(value ?? "").normalize("NFKC").toLowerCase()))
  .filter(part => part.isWordLike).map(part => part.segment);
const count = (map, key) => map.set(key, (map.get(key) || 0) + 1);

// A word in a heading and a lead twice is more likely to be a recurring
// subject than a connective. These are suggestions, never a reason to
// throw a page away. Count pages, not repetitions within one scene.
export const varietyHint = (person, events, { others = [], settled = [], loose = [] } = {}) => {
  if (!events.some(event => event.dayKind)) return "";
  const pages = publicPages(person).slice(-20);
  if (pages.length < 20) return "";
  const people = [person, ...list(person.people), ...list(person.archive), ...others];
  const names = new Set(people.flatMap(one => tokens(one.name)));
  const needed = [
    ...settled, ...loose, ...events.flatMap(one => [one.told, one.ordinary]),
    ...list(person.threads).map(one => one.what), ...list(person.plans).map(one => one.text),
    ...list(person.week?.hours).flatMap(one => [one.meeting, one.what, one.where]),
    ...list(person.facts).flatMap(one => [one.of, one.is]),
  ].filter(Boolean).map(value => tokens(value).join(" "));
  const keep = new Set(needed.flatMap(line => line.split(" ")));
  const bodies = new Map(), leads = new Map(), frames = new Map();
  for (const page of pages) {
    const body = tokens(page.text), title = tokens(page.title);
    const lead = tokens(sentences.segment(page.text).containing(0)?.segment);
    for (const word of new Set(body)) {
      if (names.has(word) || keep.has(word) || !/^\p{L}[\p{L}\p{M}]*$/u.test(word)) continue;
      count(bodies, word);
      if (title.includes(word) && lead.includes(word)) count(leads, word);
    }
    const here = new Set();
    for (let i = 3; i < body.length; i++) {
      if (body[i - 3] !== body[i]) continue;
      const part = body.slice(i - 3, i + 1);
      if (!part.some(word => names.has(word))) here.add(part.join(" "));
    }
    for (const phrase of here) count(frames, phrase);
  }
  const most = map => [...map].sort((a, b) => b[1] - a[1]);
  const subject = most(bodies).find(([word, n]) => n > pages.length / 3 && n <= 2 * pages.length / 3 && leads.get(word) >= 2)?.[0];
  const frame = most(frames).find(([phrase, n]) => n >= 3 && !needed.some(line => line.includes(phrase)))?.[0];
  return !subject && !frame ? "" : [
    "Only in free hours, where the notes leave you a choice.",
    subject && `Let “${subject}” rest for a while. Pick another subject.`,
    frame && `Vary the wording instead of repeating “${frame}”.`,
    "Keep every required detail.",
  ].filter(Boolean).join(" ");
};

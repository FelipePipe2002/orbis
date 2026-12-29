/*! Orbis — variety in the free hours of a life, AGPL-3.0-or-later (see LICENSE). */
import { asPublic } from "../../runtime/lore.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { hash, pageTold } from "../../runtime/person.js";

const list = value => Array.isArray(value) ? value : [];
const prose = new Set(["plan", "people", "story", "opening", "days", "next", "heard"]);
export const publicPages = person => list(person.diary).filter(page =>
  visibleRecord(page) && prose.has(page.kind) && page.text && list(page.lines).every(visibleRecord));

export const sceneTail = (text, limit) => text.length <= limit ? text : "… " + text.slice(-limit).replace(/^\S{1,32}\s+/, "");

// A page can start with a problem the player solved by stepping in. Keep
// the last exchange together, even when the opening or the reply was long.
export const recentPages = person => publicPages(person).slice(-6).map(entry => {
  const lines = list(entry.lines).map(line => ({ ...line, says: publicText(line.says) }));
  const title = publicText(entry.title);
  const page = { ...entry, title, text: publicText(entry.text), lines, turned: publicText(entry.turned) };
  const at = lines.findLastIndex(line => line.me);
  const text = pageTold(page, 1400);
  if (at < 0) return { date: entry.date, title, text };
  const outcome = lines.slice(at + 1).map(line => line.who && line.says ? `${line.who}: ${line.says}` : line.says).concat(page.turned).filter(Boolean).join(" ");
  const ending = ["Player: " + lines[at].says.slice(0, 600), outcome && "Outcome: " + sceneTail(outcome, 420)].filter(Boolean).join("\n");
  return { date: entry.date, title, text, ending: asPublic(person, ending) };
});

// Count distinct turns in the visible diary. Ten events in a busy round,
// a continued conversation and a discarded draft cannot hurry the next
// reminder. A rewind removes the same evidence that started the wait.
const turnOf = page => page.round || page.date;
const turns = person => publicPages(person).filter(page => page.kind !== "next" && page.kind !== "opening");
const opportunity = page => page.kind === "days" && page.dayKind === "goal";

export function goalDue(person) {
  if (!person?.goal) return false;
  const pages = turns(person);
  const at = pages.findLastIndex(opportunity);
  if (at < 0) return true;
  const last = pages[at];
  const since = new Set(pages.slice(at + 1).map(turnOf).filter(Boolean));
  since.delete(turnOf(last));
  // Leave three or four intervening rounds. Vary the gap without rolling
  // again when the player reopens the game or changes a draft.
  return since.size >= 3 + Math.floor(hash(`goal:${last.id}:${last.date}`) * 2);
}

// The on-demand Ideas panel can always help. Automatic recap suggestions
// should only follow up an opportunity that actually reached this round.
export function goalInRecap(person) {
  if (!person?.goal) return false;
  const pages = turns(person);
  const last = pages.findLast(opportunity);
  return !pages.length || Boolean(last && turnOf(last) === turnOf(pages.at(-1)));
}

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

/*! Orbis — distinct headings for new diary pages, AGPL-3.0-or-later (see LICENSE). */
import { publicText, visibleRecord } from "./recordVisibility.js";

// Pay, votes and skill notices use the title as a label, sometimes as the
// name of a person or skill. Only a narrative heading may be rewritten.
const narrative = new Set(["opening", "plan", "people", "story", "days", "heard", "news", "next"]);
const clean = value => String(value ?? "").replace(/\s+/gu, " ").trim().slice(0, 140);
const shown = page => visibleRecord(page) && narrative.has(page.kind) && clean(page.title);
const key = value => clean(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{S}]/gu, "");
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

// In a sentence fragment, we can be left with half a quotation. Count
// families separately, allowing both „…“ and “…” conventions.
export function unpairedQuotes(value) {
  const odd = marks => (value.match(marks)?.length ?? 0) % 2 !== 0;
  return (odd(/["“”„‟]/gu) && !/\d"/u.test(value)) || odd(/[«»]/gu) || odd(/[「」]/gu);
}

// A pair around the whole heading is decoration. A quotation inside
// a heading, even at the very start or end, belongs to the story.
export function trimHeadline(value) {
  const title = clean(value).replace(/[.。]+$/u, "").trimEnd();
  const wrap = /^(?:“([^“”]+)”|"([^"]+)"|«([^«»]+)»|「([^「」]+)」)$/u.exec(title);
  return wrap ? wrap.slice(1).find(Boolean).trim().replace(/[.。]+$/u, "") : title;
}

// Reusing an entire headline with a new clause appended is still a
// repeat. Don't match a shared name, a short label or a few opening words.
function repeated(value, used) {
  if (used.has(key(value))) return true;
  for (const split of value.matchAll(/[,;:、，；：–—]|\s-\s/gu)) {
    const first = value.slice(0, split.index);
    if ((first.match(/[\p{L}\p{M}\p{N}]+/gu)?.length >= 4 || /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]{7}/u.test(first))
      && used.has(key(first))) return true;
  }
  return false;
}

// A newspaper can repeat both halves of its own headline. Compare whole
// phrases only. "Time and Time Again" and "Lee and Lee" may be intentional.
export function singleHeadline(value) {
  const title = clean(value);
  for (const join of title.matchAll(/\s+(?:and|et|y|e|und|or|&|[-–—])\s+|\s*[,;:、，；：–—|]\s*|\s+/giu)) {
    const left = title.slice(0, join.index);
    if (!/\p{L}\s+\p{L}/u.test(left) && !/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]{3}/u.test(left)) continue;
    if (key(left) === key(title.slice(join.index + join[0].length))) return left;
  }
  return title;
}

// A short line from what the player can already read works in the language
// of the story. A pending outcome, a narrator's instruction or an unused
// draft of the prose behind a conversation must never become the heading.
function excerpt(page, reserved, concrete = false) {
  const parts = Array.isArray(page.lines) && page.lines.length ? page.lines.filter(visibleRecord).map(line => line.says) : [page.text];
  for (const part of parts) {
    for (const { segment } of sentences.segment(publicText(part))) {
      if (/[{}[\]<>]/u.test(segment)) continue;
      const line = trimHeadline(segment);
      const title = line.length <= 70 ? line : line.split(/[,;，；、]|\s[–—]\s/u, 1)[0].trim();
      if (title.length < 6 || title.length > 70 || !/\p{L}/u.test(title)) continue;
      if (unpairedQuotes(title)) continue;
      const short = singleHeadline(title);
      if (!repeated(short, reserved)) return short;
    }
  }
  if (concrete) {
    for (const part of parts) {
      const line = publicText(part).split(/[.!?。！？\n]/u).find(value => /\p{L}/u.test(value) && !/[{}[\]<>]/u.test(value));
      if (!line) continue;
      const excerpt = trimHeadline(line).slice(0, 65).replace(/\s+\S*$/u, "").trimEnd();
      if (excerpt && !unpairedQuotes(excerpt) && !repeated(excerpt, reserved)) return excerpt + "…";
    }
  }
  // The model can even repeat the whole paragraph. Keep both events and
  // distinguish them without inventing a fact or cutting a Unicode pair.
  const base = clean(page.title).slice(0, 125).replace(/[\uD800-\uDBFF]$/u, "").trimEnd();
  for (let i = 2; ; i++) {
    const title = base + " · " + i;
    if (!reserved.has(key(title))) return title;
  }
}

// Called once in reading order, after the surviving batches, scheduled
// scenes and fallback stories have come together. Neither the old diary
// nor a later page's original, unique title should change on a replay.
// Compare a classroom headline with the finished page, never the outline
// or the proposed plan. A reader should be able to find a concrete detail
// from that headline in the lesson or assessment they just read.
const tokens = value => (value.normalize("NFKC").toLowerCase().match(/\p{L}{4,}/gu) || [])
  .filter(word => !/^(?:this|that|your|with|from|when|where|after|before|just|against|into|behind|again|over|their|they|what|then|first|last|does|have|there|about|only|will|would|never|than|some|back)$/u.test(word))
  .map(word => word.slice(0, 5));

function unrelatedHeading(page, life) {
  if (!life?.subjects?.length || !page.title || !["opening", "days", "plan", "story", "next", "people"].includes(page.kind)) return false;
  const body = (page.lines?.length ? page.lines.filter(visibleRecord).map(line => line.says) : [page.text])
    .map(value => publicText(value)).join(" ");
  if (!body || !/\b(?:class|lesson|practi[cs]\w*|train(?:ing|ee)|assessment|exams?|examination|exercise|workshop|apprentice|tutor|teacher|professor|instructor|coach|drill|revision|assignments?)\b/iu.test(body)) return false;
  if (/\b(?:passed|success|mastery|perfect|victory|triumph)\b/iu.test(page.title)
    && /\b(?:failed|cannot finish|could not finish|not yet|only partly|did not pass|no credit)\b/iu.test(body)) return true;
  const terms = tokens(page.title);
  const words = new Set(tokens(body));
  return terms.length >= 2 && words.size >= 6 && !terms.some(word => words.has(word));
}

export function distinctDiaryTitles(diary, pages, life) {
  const used = new Set(diary.filter(shown).map(page => key(page.title)));
  const reserved = new Set([...used, ...pages.filter(shown).map(page => key(singleHeadline(page.title)))]);
  return pages.map(page => {
    if (!shown(page)) return page;
    const short = singleHeadline(page.title);
    if (short !== clean(page.title)) page = { ...page, title: short };
    const drifted = unrelatedHeading(page, life);
    if (!repeated(short, used) && !drifted) {
      used.add(key(short));
      return page;
    }
    const title = excerpt(page, reserved, drifted);
    reserved.add(key(title));
    used.add(key(title));
    return { ...page, title };
  });
}

/*! Orbis — distinct headings for new diary pages, AGPL-3.0-or-later (see LICENSE). */
import { publicText, visibleRecord } from "./recordVisibility.js";

// Pay, votes and skill notices use the title as a label, sometimes as the
// name of a person or skill. Only a narrative heading may be rewritten.
const narrative = new Set(["opening", "plan", "people", "story", "days", "heard", "news", "next"]);
const clean = value => String(value ?? "").replace(/\s+/gu, " ").trim().slice(0, 140);
const shown = page => visibleRecord(page) && narrative.has(page.kind) && clean(page.title);
const key = value => clean(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{S}]/gu, "");
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

// A short line from what the player can already read works in the language
// of the story. A pending outcome, a narrator's instruction or an unused
// draft of the prose behind a conversation must never become the heading.
function excerpt(page, reserved, concrete = false) {
  const parts = Array.isArray(page.lines) && page.lines.length ? page.lines.filter(visibleRecord).map(line => line.says) : [page.text];
  for (const part of parts) {
    for (const { segment } of sentences.segment(publicText(part))) {
      if (/[{}[\]<>]/u.test(segment)) continue;
      const line = segment.trim().replace(/\s+/gu, " ").replace(/^[“"«「]|[”"»」]$/gu, "").replace(/[.。]$/u, "");
      const title = line.length <= 70 ? line : line.split(/[,;，；、]|\s[–—]\s/u, 1)[0].trim();
      if (title.length < 6 || title.length > 70 || !/\p{L}/u.test(title)) continue;
      if (!reserved.has(key(title))) return title;
    }
  }
  if (concrete) {
    for (const part of parts) {
      const line = publicText(part).split(/[.!?。！？\n]/u).find(value => /\p{L}/u.test(value) && !/[{}[\]<>]/u.test(value));
      if (!line) continue;
      const excerpt = line.trim().replace(/^[“"«「]/u, "").slice(0, 65).replace(/\s+\S*$/u, "").trimEnd();
      if (excerpt && !reserved.has(key(excerpt))) return excerpt + "…";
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
  const reserved = new Set([...used, ...pages.filter(shown).map(page => key(page.title))]);
  return pages.map(page => {
    if (!shown(page)) return page;
    const heading = key(page.title);
    const drifted = unrelatedHeading(page, life);
    if (!used.has(heading) && !drifted) {
      used.add(heading);
      return page;
    }
    const title = excerpt(page, reserved, drifted);
    reserved.add(key(title));
    return { ...page, title };
  });
}

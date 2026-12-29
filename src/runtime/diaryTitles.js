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
function excerpt(page, reserved) {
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
export function distinctDiaryTitles(diary, pages) {
  const used = new Set(diary.filter(shown).map(page => key(page.title)));
  const reserved = new Set([...used, ...pages.filter(shown).map(page => key(page.title))]);
  return pages.map(page => {
    if (!shown(page)) return page;
    const heading = key(page.title);
    if (!used.has(heading)) {
      used.add(heading);
      return page;
    }
    const title = excerpt(page, reserved);
    reserved.add(key(title));
    return { ...page, title };
  });
}

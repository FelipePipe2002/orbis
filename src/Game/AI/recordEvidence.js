/*! Orbis — evidence for character memories. AGPL-3.0-or-later (see LICENSE). */

// A model may quote its instructions, the existing record or even its own
// summary. Check the quotation against the exchange we actually submitted.
// Ignore typography, but keep word boundaries, digits and negations.
const tokens = value => String(value ?? "").normalize("NFKC").toLowerCase()
  .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const phrase = value => tokens(value).join(" ");
const compact = value => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(value);
export const quotedIn = (quote, source) => {
  const said = phrase(quote);
  if (said.length < 3 && !compact(said)) return false;
  const actual = phrase(source);
  return compact(said) ? actual.includes(said) : (" " + actual + " ").includes(" " + said + " ");
};

const terms = value => new Set(tokens(value).flatMap(word => {
  if (compact(word)) return word.length > 1
    ? Array.from(word.slice(1), (_, i) => word.slice(i, i + 2)) : [word];
  return word.length >= 3 || /\d/u.test(word) ? [word] : [];
}));
const shared = (left, right) => [...left].filter(word => right.has(word));
const denial = /\b(?:unaware|unknown|never|not|nothing|nobody|hasn't|haven't|doesn't|didn't|no|without|would|could|might|perhaps|if)\b|[?？]/iu;

// Do not change a private record merely because its owner spoke to
// someone. Require the subject in the evidence. The topic is the short
// label, not the player biography or all the people in the old record.
export function supportedChange(record, { words, found, now }, source) {
  if (!quotedIn(words, source)) return false;
  const quote = terms(words);
  const topic = terms(record.record);
  const before = terms(record.now);
  const claim = terms(found);
  const added = [...terms(now)].filter(word => !before.has(word));
  if (record.secret && topic.size && !shared(topic, quote).length) return false;
  if (record.secret) {
    // Quoting only the subject of a question or denial drops the meaning.
    const excerpt = phrase(words);
    if (compact(excerpt) ? excerpt.length < 3 : tokens(words).length < 2) return false;
    const excerpts = String(source).match(/[^\n.!?。！？]+[.!?。！？]*/gu) ?? [];
    const matches = excerpts.filter(sentence => quotedIn(words, sentence));
    if (!denial.test(found) && (denial.test(words) || (matches.length && matches.every(sentence => denial.test(sentence))))) return false;
  }
  // A model sometimes copies a valid quote then invents a change to a
  // different subject. A number in a replacement total can be computed,
  // but the reported event must still have support in the quoted text.
  if (!shared(claim, quote).length && !quotedIn(found, words)) return false;
  if (added.length && !added.some(word => quote.has(word) || claim.has(word))) return false;
  if (record.secret && added.some(word => !quote.has(word) && !claim.has(word))) return false;
  return true;
}

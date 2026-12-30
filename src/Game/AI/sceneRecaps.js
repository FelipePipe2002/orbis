/*! Orbis — compare a recap with the speakers on the page, AGPL-3.0-or-later (see LICENSE). */
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";
import { compareGameDates } from "../../runtime/gameDates.js";

const plain = value => publicText(value).normalize("NFKC").toLowerCase().replace(/’/gu, "'").replace(/[^\p{L}\p{N}\p{M}']+/gu, " ").trim();
const has = (body, part) => part && (" " + body + " ").includes(" " + part + " ");
const speech = /“[^”]*”|"[^"]*"|«[^»]*»|(?<!\p{L})['‘](?:[^'’]|['’](?=\p{L}))*['’](?!\p{L})/gu;
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const verb = /\b(apologi[sz](?:e[sd]?|ing)|said sorry|says? sorry|promis(?:e[sd]?|ing)|insult(?:s|ed|ing)?|mock(?:s|ed|ing)?|call(?:s|ed|ing)?|said|says?|shout(?:s|ed)?|told|tells?)\b/iu;
const uncertain = /\b(?:if|may|might|would|could|should|will|never|not|refuses?|wants?|asks?|asked|claims?|denies|accuses?|accused|demands?|demands? that|about|without|heard|hears)\b|n['’]t\b/iu;
const act = word => /^apolo|sorry/iu.test(word) ? "sorry" : /^prom/iu.test(word) ? "promise" : /^(?:insult|mock|call)/iu.test(word) ? "insult" : "";
const statement = text => /\b(?:i(?:'m| am)? (?:really |so )?(?:sorry|apologi[sz]e)|apologi[sz]es?|sorry)\b/u.test(text) ? "sorry"
  : /\b(?:i promise|i swear|promises?)\b/u.test(text) ? "promise"
  : /\byou(?:'re| are) (?:such )?an? \p{L}/u.test(text) ? "insult" : "";

// Track who actually gave each undertaking or said the quoted phrase.
// A lone unambiguous first name or surname is sufficient. Missing or
// shared names cannot establish a contradiction.
export function checkedRecap(value, person, page) {
  if (!value || !person?.name || !publicRecord(page) || !Array.isArray(page.lines)) return value;
  const lines = page.lines.filter(line => publicRecord(line) && (line.who || line.me));
  const names = [...new Set([person.name, ...lines.filter(line => !line.me).map(line => line.who)])];
  if (names.length < 2) return value;
  const aliases = names.flatMap(name => {
    const words = plain(name).split(" ");
    return [plain(name), words[0], words.at(-1)].map(alias => ({ name, alias }));
  });
  aliases.push({ name: person.name, alias: "you" }, { name: person.name, alias: "i" });
  const unique = aliases.filter(row => !aliases.some(other => row.name !== other.name && row.alias === other.alias))
    .sort((a, b) => b.alias.length - a.alias.length);
  const speaker = (words, end = false) => unique.find(({ alias }) => end
    ? (" " + words).endsWith(" " + alias) : (words + " ").startsWith(alias + " "))?.name;
  const said = lines.flatMap(line => {
    const who = line.me ? person.name : line.who;
    const evidence = publicText(line.says).replace(/\{[^}]*\}/gu, "").replace(speech, " ");
    return evidence.split(/[.!?*]+/u).flatMap(block => {
      const words = plain(block);
      if (!words || uncertain.test(words.replace(/^i promise\b/u, ""))) return [];
      const kind = statement(words);
      const vocatives = block.split(",").map(plain);
      const named = unique.find(row => row.name !== who && !["you", "i"].includes(row.alias)
        && (vocatives.includes(row.alias) || has(words, "to " + row.alias)));
      const target = named?.name || (names.length === 2 ? names.find(name => name !== who) : "");
      return [{ who, words, kind, target }];
    });
  });
  if (!said.length) return value;
  function contradicted(sentence) {
    const quotes = [...sentence.matchAll(speech)].map(match => plain(match[0].slice(1, -1)));
    const prose = sentence.replace(speech, " ");
    const tag = verb.exec(prose);
    if (!tag) return false;
    const start = plain(prose.slice(0, tag.index));
    const after = plain(prose.slice(tag.index + tag[0].length));
    const passive = /\b(?:was|is|were|are|got)$/u.test(start);
    if (uncertain.test(start) || /\bto$/u.test(start) || passive && !after.startsWith("by ")) return false;
    const actor = passive ? speaker(after.slice(3)) : speaker(start || after) || speaker(start, true);
    if (!actor) return false;
    const target = passive ? speaker(start) : speaker(after.replace(/^to /u, ""));
    for (const quote of quotes.filter(words => words.includes(" "))) {
      const sources = said.filter(row => has(row.words, quote));
      if (sources.length && !sources.some(row => row.who === actor)) return true;
    }
    const kind = act(tag[0]);
    if (!kind || /^call/iu.test(tag[0]) && !/\ban?\b/u.test(after)) return false;
    const evidence = said.filter(row => row.kind === kind);
    if (!evidence.length) return false;
    const own = evidence.filter(row => row.who === actor);
    if (own.length) return Boolean(target && own.every(row => row.target && row.target !== target));
    return evidence.some(row => row.target === actor && (!target || target === row.who));
  }
  return Array.from(sentences.segment(value), ({ segment }) => contradicted(segment) ? "" : segment).join("").trim();
}

// A borrowed proper name is often the only difference between a sound
// description and a different object with its own history and powers.
// Preserve the ordinary exchange, never the unsupported identification.
export function talkRecap(value, person, one, said, says, date) {
  if (!value) return "";
  const recent = (one.talk || []).filter(line => publicRecord(line) && !line.declined && (!line.date || !date || compareGameDates(line.date, date) <= 0))
    .slice(-6).map(line => ({ who: line.me ? person.name : one.name, me: line.me, says: line.text }));
  const lines = [...recent, { me: true, says: said }, { who: one.name, says }];
  const actual = plain([said, says].join(" "));
  const summary = checkedRecap(value, person, { lines });
  for (const match of summary.matchAll(/(\p{Lu}[\p{L}\p{M}-]+)[’']s (\p{Lu}[\p{L}\p{M}-]+)/gu)) {
    if (!has(actual, plain(match[0])) && has(actual, plain(match[2]))) return "";
  }
  for (const fact of person.facts || []) {
    if (!publicRecord(fact) || fact.kind !== "owner" || date && fact.since && compareGameDates(fact.since, date) > 0) continue;
    const item = plain(fact.of).replace(/^(?:the|a|an) /u, "");
    const noun = item.split(" ").at(-1);
    if (noun === item || !has(actual, noun) || has(actual, item)) continue;
    if (has(plain(summary), item)) return "";
    // The name can be omitted, but a borrowed attribute cannot.
    const terms = plain(fact.is).split(" ");
    for (let i = 0; i + 2 < terms.length; ++i) {
      const phrase = terms.slice(i, i + 3).join(" ");
      if (phrase.length >= 15 && has(plain(summary), phrase) && !has(actual, phrase)) return "";
    }
  }
  return summary;
}

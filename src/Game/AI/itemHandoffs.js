/*! Orbis — date and parties of a handover in a life, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, diffGameDays, formatGameDateReadable, isGameDate, parseGameDate } from "../../runtime/gameDates.js";
import { wasThere } from "../../runtime/person.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => publicText(value).normalize("NFKC").toLowerCase().replace(/’/gu, "'").trim();
const plain = value => fold(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const has = (body, name) => Boolean(name) && (" " + plain(body) + " ").includes(" " + plain(name) + " ");
const noun = value => plain(fold(value).replace(/^.*?'s\s+/u, "")).replace(/^(?:the|a|an|my|your|her|his|their|our|loose) /u, "");
const transfer = /\b(hand(?:s|ed)?|give[sn]?|gave|pass(?:es|ed)?|return(?:s|ed)?|gift(?:s|ed)?|lend(?:s|ing)?|lent|loan(?:s|ed)?|borrow(?:s|ed)?)\b/u;
const uncertain = /\b(?:if|unless|might|can|could|would|will|shall|should|may|never|not|without|promise[sd]?|refuse[sd]?|offer(?:s|ed)?|tr(?:y|ies|ied)|remember(?:s|ed)?|recall(?:s|ed)?|tell[s]?|told|said|says?|had|earlier|ago|yesterday|last (?:week|month|year)|hope[sd]?|want(?:s|ed)?)\b|n't\b|'ll\b|[?？]/u;
const loan = /^(?:lend|lent|loan|borrow)/u;
const match = (a, b) => {
  const left = noun(a).split(" "), right = noun(b).split(" ");
  return left.at(-1) === right.at(-1) && (left.every(word => right.includes(word)) || right.every(word => left.includes(word)));
};

// Short names are only usable when unambiguous. A pronoun in the
// narration needs one identifiable person besides the player.
function parties(person, page) {
  const names = [...new Set([person.name, page.who, ...list(page.lines).filter(line => !line.me).map(line => line.who),
    ...[...list(person.people), ...list(person.archive)].filter(publicRecord).map(one => one.name)].filter(Boolean))];
  const nearby = names.filter(name => name !== person.name && wasThere(page, name, person));
  return (clause, end = false) => {
    const words = plain(clause);
    const matches = name => end ? (" " + words).endsWith(" " + name) : (words + " ").startsWith(name + " ");
    if (matches("you")) return { name: person.name, word: "you" };
    const full = names.filter(name => matches(plain(name))).sort((a, b) => b.length - a.length)[0];
    if (full) return { name: full, word: plain(full) };
    const short = names.flatMap(name => plain(name).split(" ").filter(matches).map(word => ({ name, word })));
    if (short.length === 1) return short[0];
    const pronoun = ["she", "he", "her", "him", "them", "they"].find(matches);
    if (pronoun && nearby.length === 1) return { name: nearby[0], word: pronoun };
    return null;
  };
}

const physical = page => {
  const lines = list(page.lines);
  if (!lines.every(publicRecord)) return "";
  if (!lines.length) return publicText(page.text);
  return lines.flatMap(line => {
    if (!line.who && !line.me) return [publicText(line.says)];
    const name = line.me ? "You" : line.who;
    return [...publicText(line.says).matchAll(/\*([^*]+)\*/gu)].map(one => {
      const body = one[1].trim().replace(/^(?:I|she|he|they) /iu, "");
      return name + " " + (line.me && page.who ? body.replace(/\byou\b/iu, page.who) : body);
    });
  }).join(". ");
};

function moves(person, page) {
  const source = physical(page).replace(/“[^”]*”|"[^"]*"|«[^»]*»|\{[^}]*\}/gu, " ");
  if (!transfer.test(fold(source)) && !/\btake[sn]?\b/iu.test(source)) return [];
  const party = parties(person, page);
  const result = [];
  for (const sentence of source.match(/[^.!?;]+[.!?;]*/gu) || []) {
    const body = fold(sentence);
    if (uncertain.test(body)) continue;
    const action = transfer.exec(body);
    if (!action) continue;
    const actor = party(body.slice(0, action.index), true);
    if (!actor) continue;
    const object = plain(body.slice(action.index + action[0].length)).replace(/^(?:back|over) /u, "");
    const borrowed = action[1].startsWith("borrow");
    const [thing, recipient] = object.split(borrowed ? / from /u : / (?:back )?to (?!keep\b)/u);
    const other = party(recipient || thing);
    if (!other || actor.name === other.name) continue;
    const label = recipient ? thing : thing.slice(other.word.length).trim();
    if (label === "back" || /^(?:it|them|him|her|this|that|some|nothing|everything|a hand)\b/u.test(label)) continue;
    const item = noun(label.split(/ (?:for|before|after|and|to keep|back|at|as|with|in|on) /u)[0].replace(/ (?:back|to keep)$/u, ""));
    if (!item || item.split(" ").length > 5) continue;
    const kind = loan.test(action[1]) ? "loan" : /\b(?:gift(?:s|ed)?|to keep|as a present|for good|permanently)\b/u.test(body) ? "gift" : "hand";
    const [from, to] = borrowed ? [other.name, actor.name] : [actor.name, other.name];
    result.push({ item, from, to, kind, date: page.date, page: page.id, text: sentence.trim() });
  }
  // An offered object is only in the player's hands after acceptance.
  // Requiring the final physical observation avoids upgrading an offer.
  const held = /\b(?:the )?([\p{L}-]+) (?:rests|lies|is) in your (?:hand|palm)\b/u.exec(fold(source));
  if (held && /\b(?:holds?|held) it out\b[^.!?]*[.!?]\s*you (?:take|accept) it\b/iu.test(source)) {
    const who = party("them")?.name;
    if (who) result.push({ item: held[1], from: who, to: person.name, kind: "hand", date: page.date,
      page: page.id, text: "You take the " + held[1] + " from " + who + "." });
  }
  return result;
}

const originOf = move => move.contact ? { date: move.date, contact: move.contact } : { date: move.date, page: move.page };
const chatMoves = (person, one, line) => {
  if (!publicRecord(line) || line.declined || !isGameDate(line.date) || !line.text?.includes("*")) return [];
  const action = { me: line.me, who: line.me ? "" : one.name, says: line.text };
  return moves(person, { date: line.date, who: one.name, lines: [action] }).map(move => ({ ...move, contact: one.name }));
};

// Existing titles need evidence of the actual parties, not merely their
// names somewhere in the same passage. The reader may omit a clear loan.
// Ordinary handling never reassigns title.
export function reviewHandoffs(person, pages, talks, old, fresh) {
  const owners = list(person.facts).filter(one => publicRecord(one) && one.kind === "owner");
  const newOwners = fresh.filter(one => one.kind === "owner");
  if (!owners.length && !newOwners.length) return;
  const sources = pages.filter(page => publicRecord(page) && page.id && isGameDate(page.date))
    .sort((a, b) => compareGameDates(a.date, b.date));
  const heard = talks.flatMap(talk => {
    if (!publicRecord(talk) || talk.declined || !talk.text?.includes("*")) return [];
    const me = talk.speaker === person.name;
    const contact = me ? talk.listener : talk.speaker;
    const one = [...list(person.people), ...list(person.archive)].find(candidate => candidate.name === contact && publicRecord(candidate));
    const line = list(one?.talk).find(row => row.date === talk.date && Boolean(row.me) === me && row.text === talk.text);
    return line ? chatMoves(person, one, line) : [];
  });
  const actions = [...heard, ...sources.flatMap(page => moves(person, page))]
    .sort((a, b) => compareGameDates(a.date, b.date));
  const all = [...owners, ...newOwners];
  const applies = (move, one) => match(move.item, one.of) && all.filter(other => match(move.item, other.of)).length === 1;
  for (const one of newOwners) {
    const move = actions.findLast(row => row.kind !== "hand" && applies(row, one)
      && (row.kind === "gift" ? row.to : row.from) === one.by);
    if (!move || (one.origin?.date && compareGameDates(one.origin.date, move.date) > 0)) continue;
    one.origin = originOf(move);
    one.to = move.kind === "gift" ? "" : move.to;
    one.is = move.text;
  }
  for (const one of owners) {
    const proposed = old[one.id];
    if (proposed?.gone) continue;
    const last = one.origin?.date || one.since;
    const relevant = actions.filter(move => applies(move, one) && (!isGameDate(last) || compareGameDates(move.date, last) >= 0));
    if (proposed && (proposed.to !== one.to || proposed.by !== one.by || transfer.test(fold(proposed.is)))) {
      const source = sources.find(page => page.id === proposed.origin?.page);
      const buy = source && /\b(?:bought|buys?|won|wins?|purchased?|inherits?|inherited)\b/iu.exec(physical(source));
      if (!buy || parties(person, source)(buy.input.slice(0, buy.index), true)?.name !== proposed.by) delete old[one.id];
    }
    let current = one;
    for (const move of relevant) {
      if (move.from !== (current.to || current.by)) continue;
      if (move.to !== current.by && (move.kind === "hand" || current.to)) continue;
      const by = move.kind === "gift" ? move.to : current.by;
      const to = move.to === by ? "" : move.to;
      if (by === current.by && to === current.to) continue;
      current = { by, to, is: move.text, origin: originOf(move) };
    }
    if (current !== one && (!old[one.id]?.origin || compareGameDates(old[one.id].origin.date, current.origin.date) <= 0)) old[one.id] = current;
  }
}

function witnessed(person, one, date) {
  if (!one || one.animal) return [];
  const handoffs = [];
  const add = move => {
    const old = handoffs.findIndex(row => match(row.item, move.item));
    if (old >= 0 && compareGameDates(handoffs[old].date, move.date) > 0) return;
    if (old >= 0) handoffs.splice(old, 1);
    handoffs.push(move);
  };
  for (const page of list(person.diary)) {
    if (!publicRecord(page) || !isGameDate(page.date) || (date && compareGameDates(page.date, date) > 0)
      || !wasThere(page, one.name, person)) continue;
    moves(person, page).forEach(add);
  }
  for (const line of list(one.talk)) {
    if (!date || compareGameDates(line.date, date) <= 0) chatMoves(person, one, line).forEach(add);
  }
  return handoffs.sort((a, b) => compareGameDates(a.date, b.date));
}

const mentioned = (words, move) => {
  const terms = move.item.split(" ");
  return has(words, move.item) || has(words, "the " + terms.at(-1))
    || (terms.length >= 2 && terms.every(term => has(words, term)));
};
// The recipient may hold an item belonging to somebody else. Only a
// gift, or a public ownership fact sourced to this very handover, can
// establish the owner here. A later unseen transfer stays private.
function witnessedOwner(person, move) {
  if (move.kind === "gift") return move.to;
  const records = list(person.facts).filter(row => publicRecord(row) && row.kind === "owner" && publicRecord(row.origin) && row.origin.date === move.date
    && (move.page ? row.origin.page === move.page : row.origin.contact === move.contact)
    && (row.to || row.by) === move.to && match(row.of, move.item));
  return records.length === 1 && [move.from, move.to].includes(records[0].by) ? records[0].by : "";
}

function handoffNote(person, one, move) {
  const owner = witnessedOwner(person, move);
  const recipient = move.to === one.name;
  const what = move.kind === "gift" ? "A permanent gift." : move.kind === "loan" ? "A loan, to be returned." : "";
  return [
    "- " + move.date + ": " + move.from + (move.kind === "loan" ? " lent the " : " handed the ") + move.item + " to " + move.to + ".",
    what, "Last witnessed transfer. If asked when, use " + formatGameDateReadable(move.date) + ". Do not invent another date, source or transfer.",
    move.to + " holds it." + (owner ? " " + owner + " owns it." : " Do not infer ownership."),
    (recipient || move.from === one.name) && ("Speaking as " + one.name + ", " + (recipient ? "you received it" : "you no longer hold it or handle it")
      + (owner ? (owner === one.name ? " and it belongs to you." : " and it belongs to " + owner + ".") : ".")),
  ].filter(Boolean).join(" ");
}

export function rememberedItems(person, one, date) {
  const latest = witnessed(person, one, date);
  const notes = list(one?.memory).filter(row => publicRecord(row) && (!date || !row.date || compareGameDates(row.date, date) <= 0))
    .filter(row => /^They talked:/u.test(row.text) || !/\b(?:hand(?:s|ed)?|return(?:s|ed)?|puts?|gave|gives?|lent|lends?|passes?)\b/iu.test(row.text)
      || !latest.some(move => mentioned(row.text, move) && row.date !== move.date));
  return [
    ...notes.map(entry => "- " + entry.date + ": " + publicText(entry.text)),
    ...latest.slice(-4).map(move => handoffNote(person, one, move)),
  ];
}

const months = "january february march april may june july august september october november december".split(" ");
function wrongDate(line, move, date) {
  if (!/\b(?:gave|handed|lent|borrowed|put|returned|passed|got|received|accepted|gifted)\b/u.test(line)) return false;
  const ago = diffGameDays(move.date, date);
  if (/\byesterday\b/u.test(line) && ago !== 1 || /\blast week\b/u.test(line) && ago > 13) return true;
  const iso = /\b\d{4}-\d\d-\d\d\b/u.exec(line)?.[0];
  if (iso && isGameDate(iso)) return iso !== move.date;
  const named = /\b([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?\b/u.exec(line);
  const dayFirst = /\b(\d{1,2})(?:st|nd|rd|th)? (?:of )?([a-z]+)(?:,? (\d{4}))?\b/u.exec(line);
  const found = named && months.includes(named[1]) ? named : dayFirst && [null, dayFirst[2], dayFirst[1], dayFirst[3]];
  if (!found || !months.includes(found[1])) return false;
  const { year, month, day } = parseGameDate(move.date);
  return month !== months.indexOf(found[1]) + 1 || day !== Number(found[2]) || Boolean(found[3] && year !== Number(found[3]));
}

// A reply can be just "It's mine". Bind a pronoun only to the single
// object the speaker was asked about, or one they just named themselves.
export function contradictsHandoff(person, one, date, words, said = "") {
  const text = fold(words);
  if (!text || !isGameDate(date)) return false;
  const latest = witnessed(person, one, date);
  const asked = latest.filter(move => mentioned(said, move));
  let subject = asked.length === 1 ? asked[0] : null;
  for (const line of text.replace(/\.\s+and /gu, " and ").match(/[^.!?;]+[.!?;]*/gu) || []) {
    const named = latest.filter(move => mentioned(line, move));
    if (named.length) subject = named.length === 1 ? named[0] : null;
    if (!subject || (!named.length && !/\b(?:it|that|this|yours|mine)\b/u.test(line))) continue;
    if (uncertain.test(line.replace(/\b(?:last week|yesterday|i've had|i have had)\b/gu, ""))
      || /\b(?:another|other|different|replacement)\b/u.test(line)) continue;
    if (wrongDate(line, subject, date)) return true;
    const owner = witnessedOwner(person, subject);
    const claim = /\b(?:it|this|that)(?:'s| is) (?:still )?(mine|yours)\b/u.exec(line)?.[1]
      || (named.length && /\bis (?:still )?(mine|yours)\b/u.exec(line)?.[1]);
    if (owner && claim && owner !== (claim === "mine" ? one.name : person.name)) return true;
    if (subject.from === one.name && subject.to === person.name && !/\b(?:back|returned)\b/u.test(line)
      && /\b(?:still in my (?:hand|pocket|bag)|i (?:still )?have (?:it|the|that|your)|i'm holding|i (?:am holding|hold|pick up|take) |(?:i )?pick it up|in my possession|i(?:'ve| have) had it since|still got it)\b/u.test(line)) return true;
    if (subject.to === one.name && subject.from === person.name
      && /\b(?:you (?:still )?have it|you(?:'re| are) holding it|it's in your possession)\b/u.test(line)) return true;
  }
  return false;
}

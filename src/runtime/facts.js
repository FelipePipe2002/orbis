/*! Open Historia — what is so in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/facts.test.js
//
// A silver key was with the teacher who had asked for it, lost by the boy who had given it back, and in the crop of his owl, all within a
// week; a brother owed a doctor on one page and a bank on the next (played by hand, 2026-12-25). The pages know the last six before them and
// nothing for certain. So what is settled is written down, a line each, and held against the pages after them (AI/personFacts.js): who has
// what and where it is, what is broken, sold or lost, what somebody is going through, who knows what.
import { compareGameDates, isGameDate } from "./gameDates.js";
import { privacyOf } from "./recordVisibility.js";
import { meetingKey, meetingTold, WEEKDAYS } from "./week.js";

// Kept, and shown at once to whoever writes. (With fourteen in all, a key given in September was forgotten by November.)
export const FACTS_MOST = 60;
const SHOWN_MOST = 14;
const list = (value) => (Array.isArray(value) ? value : []);
const clean = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim();

// An account may have a source, but never another account nested inside
// it. Even after many corrections there is just one live fact and at most
// one previous account, outside the notes shown to the storyteller.
const account = one => {
  const { page, contact, date } = one?.origin ?? {};
  const traced = isGameDate(date) && Boolean(page) !== Boolean(contact);
  return {
    of: clean(one?.of, 70), is: clean(one?.is, 170), since: clean(one?.since, 20),
    ...(["name", "promise", "owner", "permission"].includes(one?.kind) ? {
      kind: one.kind, by: clean(one.by, 60),
      to: one.kind === "owner" && clean(one.by, 60) === clean(one.to, 60) ? "" : clean(one.to, 60),
    } : {}),
    ...privacyOf(one),
    ...(one?.kind === "promise" && one.saidOn ? { saidOn: clean(one.saidOn, 20) } : {}),
    ...(one?.kind === "permission" && one.revoked === true ? { revoked: true } : {}),
    // Absent means an old save. Explicit null means no witness was verified.
    ...(traced ? { origin: { date: clean(date, 20), ...(page ? { page: clean(page, 80) } : { contact: clean(contact, 60) }) } }
      : one?.origin !== undefined ? { origin: null } : {}),
  };
};

// [{ id, of, is, since }]: of what or whom, and what is so. Those that were settled or changed last stand at the end.
export const normalizeFacts = (raw) => {
  const seen = new Set();
  const facts = list(raw).map((one, index) => ({
    id: clean(one?.id, 30) || `f-${index + 1}`, ...account(one),
    ...(one?.previous?.of && one.previous.is ? { previous: account(one.previous) } : {}),
  })).filter((one) => one.of && one.is && !seen.has(one.id) && seen.add(one.id));
  // Old saves may already name two owners. Keep the latest statement.
  // A loan or an item's whereabouts still have their own ordinary note.
  const owners = [];
  return facts.reverse().filter((fact) => {
    if (fact.kind !== "owner") return true;
    if (owners.some((one) => sameFact(one, fact))) return false;
    owners.push(fact);
    return true;
  }).reverse().slice(-FACTS_MOST);
};
// "the silver key" and "Flitwick's silver key" are one thing.
const partsOf = (value) => String(value ?? "").toLowerCase().replace(/['’]s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !["the", "your", "his", "her", "and", "for", "from", "with"].includes(word));
export const sameOf = (one, other) => { const [a, b] = [partsOf(one), partsOf(other)]; const less = Math.min(a.length, b.length); return less ? a.filter((word) => b.includes(word)).length >= Math.max(1, Math.ceil(less * 0.67)) : String(one).toLowerCase() === String(other).toLowerCase(); };
// Owners need a stricter match than the general note search. A brass key
// and an iron one are two things. A change from "her brass key" to
// "the brass key" alone must not manufacture a second owner.
const itemOf = (name) => {
  const parts = name.normalize("NFKC").toLowerCase().split(/['’]s\s+/u);
  const words = (value) => (value.match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
  const item = words(parts.pop()).replace(/^(?:a|an|the|my|your|his|her|their|our|its) /, "")
    .replace(/^(?:broken|repaired|fixed|damaged|mended) /u, "");
  return { item, whose: words(parts.join(" ")).replace(/^(?:the|an?) /u, "") };
};
export const sameItem = (a, b, ownerA = "", ownerB = "") => {
  const left = itemOf(a), right = itemOf(b);
  // A bare noun cannot identify a named object. A distinguishing
  // description can survive the omission of its owner's name.
  if (Boolean(left.whose) !== Boolean(right.whose) && !left.item.includes(" ")) {
    const owner = left.whose ? ownerA : ownerB;
    if (!((owner || "").toLowerCase() + " ").startsWith((left.whose || right.whose) + " ")) return false;
  }
  return left.item === right.item && (!left.whose || !right.whose || left.whose === right.whose
    || left.whose.startsWith(right.whose + " ") || right.whose.startsWith(left.whose + " "));
};
// A promise in the opposite direction is another fact, as is the ownership
// of a borrowed object. Its present holder can change without either changing.
export const sameFact = (a, b) => {
  if (a.kind !== b.kind) return false;
  // A note on a person must not overwrite one about their belongings
  // just because their full name occurs in both.
  if (!a.kind) {
    const left = itemOf(a.of), right = itemOf(b.of);
    const sameHead = left.item.split(" ").at(-1) === right.item.split(" ").at(-1);
    return left.whose || right.whose || sameHead ? sameItem(a.of, b.of) : sameOf(a.of, b.of);
  }
  if (a.kind === "owner") return sameItem(a.of, b.of, a.by, b.by);
  if ((a.kind === "promise" || a.kind === "permission") && (a.by !== b.by || a.to !== b.to)) return false;
  return a.of.toLowerCase() === b.of.toLowerCase();
};
export const factText = (one) => {
  if (one.kind === "permission" && one.revoked) return `${one.by} withdrew permission. ${one.to} may no longer ${one.of}.`;
  if (one.kind === "permission") return `${one.by} gave ${one.to} permission to ${one.of}. ${one.is}`;
  if (one.kind === "promise") return `${one.by} promised ${one.to} to ${one.of}. ${one.is}`;
  if (one.kind === "owner") return `${one.of} belongs to ${one.by}. ${one.is}`;
  if (one.kind === "name") return `${one.of}: ${one.is}${one.by ? ` (named by ${one.by})` : ""}${one.to ? ` with ${one.to}` : ""}`;
  return `${one.of}: ${one.is}`;
};
// `found` (AI/personFacts.js readFacts): { old: { id: { gone } or { is } }, fresh: [{ of, is }] }, or null where nothing could be read.
export const withFacts = (person, found, { round, date }) => {
  if (!found) return person;
  // The batch may land weeks after the transaction. Witnesses and the
  // property record use the date of the actual exchange.
  const since = (one, origin) => one.kind === "owner" && isGameDate(origin?.date) ? origin.date : date;
  const kept = list(person.facts).flatMap((one) => {
    let now = found.old?.[one.id];
    // A played page may be reviewed again on the following advance.
    // Its original day, not the day of review, determines precedence.
    const last = one.origin?.date || one.since;
    if (isGameDate(now?.origin?.date) && isGameDate(last) && compareGameDates(now.origin.date, last) < 0) return [one];
    // Silence left the referee free to apply a different grant to the
    // same person. A withdrawal is a fact until access is granted again.
    if (now?.gone && one.kind === "permission") {
      now = { revoked: true, is: "Access withdrawn.", origin: now.origin };
    }
    if (now?.gone) return [];
    if (!now?.is) return [one];
    // Repeating the same state does not erase which version a witness saw.
    // Never let an update inherit its predecessor's audience by spreading it.
    const current = account({ ...one, ...now, origin: now.origin ?? null, since: since(one, now.origin) });
    if (["is", "by", "to", "revoked", "saidOn"].every(key => current[key] === one[key])) return [one];
    return [{ id: one.id, ...current, previous: account(one) }];
  });
  // Older saves can lack dates. A new transfer still takes precedence.
  const all = [...kept, ...list(found.fresh).map((one, index) => ({ ...one, id: `f${round}-${index + 1}`, since: since(one, one.origin) }))].sort((a, b) => Number(!!a.since) - Number(!!b.since) || compareGameDates(a.since, b.since));
  // An older save may describe the same object both as property and
  // as an ordinary note. If both updates now say exactly the same
  // thing keep the ownership, without losing a distinct condition.
  const facts = normalizeFacts(all);
  const owners = facts.filter(one => one.kind === "owner");
  return { ...person, facts: facts.filter(one => one.kind || !owners.some(owner =>
    owner.private === one.private && owner.is === one.is && sameItem(owner.of, one.of))) };
};
// Older notes can name a person in prose. Use a whole name when the
// first name also belongs to the player or a current or archived contact.
export const factAbout = (person, one, name) => {
  if (one.kind) return one.by === name || one.to === name;
  const words = value => " " + String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
  const line = words(factText(one));
  const full = words(name);
  const first = full.trim().split(" ")[0];
  if (full.trim() !== first && line.includes(full)) return true;
  return first && line.includes(" " + first + " ") && ![person, ...list(person.people), ...list(person.archive)]
    .some(other => other?.name && other.name !== name && words(other.name).trim().split(" ")[0] === first);
};
// In a line each, for whoever writes. `about`: only those that name one of these people, for somebody who can know no others. `to`: what it is
// about just now (plans, what comes up): what has a word in common with that comes first, and then what was settled last.
export const factLines = (person, { about = null, to = "", most = SHOWN_MOST, render = (line) => line } = {}) => {
  const now = new Set(partsOf(to));
  const all = list(person?.facts).filter((one) => !about || about.some((name) => factAbout(person, one, name)));
  const current = all.map((one) => asAgreed(person, one));
  const shown = new Set(current.map((one, index) => ({ one, near: partsOf(factText(one)).filter((word) => word.length > 3 && now.has(word)).length + partsOf(one.of).filter((word) => now.has(word)).length * 2, index })).sort((a, b) => b.near - a.near || b.index - a.index).slice(0, most).map(({ one }) => one));
  return current.filter((one) => shown.has(one)).map((one) => render(factText(one), one));
};

// The referee can confuse two things belonging to the same person. Point
// to the exact subject of this plan, never a hit on the person's name or
// an incidental word in the account. A returned item is still relevant.
export function factsForPlan(person, plan) {
  const words = new Set(partsOf(plan));
  let best = 0;
  const matches = [];
  for (const fact of list(person?.facts)) {
    if (fact.private || !(fact.kind === "owner" || (fact.kind === "permission" && fact.to === person.name))) continue;
    const subject = [...new Set(partsOf(fact.of))];
    const hits = subject.filter(word => words.has(word));
    if (!hits.length) continue;
    // For a grant, the leading action alone does not identify the object.
    if (fact.kind === "permission" && subject.length > 1 && hits.length === 1 && hits[0] === subject[0]) continue;
    // A shared time or place at the end of a grant is weaker than
    // its subject. Prefer an earlier match, then the fraction matched.
    const score = hits.length / subject.length - subject.indexOf(hits[0]);
    if (matches.length && score < best) continue;
    if (score > best) matches.length = 0;
    best = score;
    matches.push(fact);
  }
  return matches.length > 2 ? [] : matches.map(factText);
}

// A named weekly arrangement can turn up twice, as a calendar hour and an
// older note. Only the hour knows its current day, place and activity. Avoid
// matching a name inside another word, or revising a separate one-off favour.
const weekly = new RegExp("\\b(?:weekly|every|each|(?:" + WEEKDAYS.join("|") + ")s)\\b", "i");
const weekday = new RegExp("\\b(?:" + WEEKDAYS.join("|") + ")\\b", "i");
const namesMeeting = (line, key) => {
  const words = line.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words.some((word, i) => {
    while (word.length < key.length && i + 1 < words.length) word += words[++i];
    return word === key;
  });
};
const describesMeeting = (person, fact, hour) => {
  if (!hour?.meeting || fact.kind === "owner" || fact.kind === "permission") return false;
  if (fact.kind === "promise" && !((fact.by === person.name && fact.to === hour.with) || (fact.to === person.name && fact.by === hour.with))) return false;
  const name = meetingKey(hour.meeting);
  const line = fact.of + " " + fact.is;
  if (meetingKey(fact.of) === name) return weekly.test(fact.is) || weekday.test(fact.is);
  return weekly.test(line) && /\b(?:meet|meets|meeting|meetings|attend|gather)\b/i.test(line) && namesMeeting(line, name);
};
export const clearMeetingFacts = (person, hour) => {
  const facts = list(person.facts).filter((one) => !describesMeeting(person, one, hour));
  return facts.length === person.facts?.length || !person.facts ? person : { ...person, facts };
};
export const asAgreed = (person, fact) => {
  const matches = list(person.week?.hours).filter((hour) => describesMeeting(person, fact, hour));
  if (matches.length !== 1) return fact;
  const [hour] = matches;
  if (fact.kind !== "promise") return { ...fact, of: hour.meeting, is: meetingTold(hour) };
  const of = "meet every " + WEEKDAYS[hour.days[0]] + " " + hour.part + (hour.where ? " at " + hour.where : "");
  return { ...fact, of, is: hour.meeting + ": " + hour.what };
};

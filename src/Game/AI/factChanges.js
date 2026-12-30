/*! Orbis — observed returns and recoveries in a person's records, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/’/g, "'").trim();
const words = value => fold(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const uncertain = /\b(?:will|would|might|could|if|unless|never|not|won't|didn't|doesn't|tries|tried|wants?|hopes?|plans?|refuses?|refused|pretends?|pretended|claims?|claimed)\b/;
const missing = /\b(?:lost|missing|misplaced|stolen|loses|misplaces)\b/i;
const sentences = value => publicText(value).match(/[^.!?。！？]+[.!?。！？]*/gu)?.filter(line => !/[?？]/u.test(line)) ?? [];

// A remark, the heading, and the generated summary can all disagree
// with the last action. Only use visible narration for physical changes.
const observations = pages => pages.flatMap(page => {
  if (!visibleRecord(page) || !page.id || !isGameDate(page.date) || !list(page.lines).every(visibleRecord)) return [];
  const lines = page.lines?.length ? page.lines.filter(line => !line.me && !line.who).map(line => line.says) : [page.text];
  const prose = lines.map(line => publicText(line).replace(/[“"][^”"]*[”"]|(?<!\p{L})['‘](?:[^’']|['’](?=\p{L}))*['’](?!\p{L})/gu, " ")).join(" ");
  return [{ origin: { page: page.id, date: page.date }, body: " " + words(prose) + " ", lines: sentences(prose).map(line => line.trim()) }];
}).sort((a, b) => compareGameDates(a.origin.date, b.origin.date));

// A surname alone is common in narration. Don't infer a return to a
// specific owner where that same name could mean two different people.
const namesFor = (person, name, player = true) => {
  const full = words(name);
  const other = [person, ...list(person.people), ...list(person.archive)]
    .map(one => words(one.name)).filter(other => other && other !== full);
  const short = full.split(" ").filter(part => part.length > 1 && !other.some(other => other.split(" ").includes(part)));
  return "(?:" + [...new Set([full, ...short, ...(player && name === person.name ? ["you"] : [])])].join("|") + ")";
};
const itemName = name => words(fold(name).replace(/^.*?'s\s+/u, "")).replace(/^(?:a|an|the|your|my|his|her|their) /, "");
function possession(person, fact, facts, pages) {
  const item = itemName(fact.of);
  if (!item || !words(fact.by)) return;
  const short = item.split(" ").at(-1);
  const unique = item !== short && !facts.some(other => other !== fact && other.kind === "owner" && itemName(other.of).split(" ").at(-1) === short);
  const owner = namesFor(person, fact.by);
  const holder = namesFor(person, fact.to || fact.by);
  const subject = "(?:" + owner + "|" + holder + ")";
  const object = "(?:(?:a|an|the|your|my|his|her|their) )?(?:" + item + (unique ? "|" + short : "") + ")(?= |$)";
  const returned = new RegExp("^" + owner + " (?:takes?|took|taking|accepts?|accepted) (?:back " + object + "|" + object + " back\\b)");
  const takingBack = new RegExp("^(" + owner + ") .{1,95} taking ");
  const given = new RegExp("^" + holder + " (?:returns?|returned|(?:hands?|handed|gives?|gave)(?: back)?) " + object + "(?: back)? to " + owner + "(?= |$)");
  const stored = new RegExp("^" + owner + " (?:puts?|stores?|stored) (?:his|her|their|your) " + item + " away(?= |$)");
  const lost = new RegExp("^(?:" + subject + " (?:lost|loses|misplaced|misplaces) " + object + "|" + object + " (?:is|was|has been) (?:lost|missing|stolen)\\b)");
  const found = new RegExp("^" + owner + " (?:finds?|found|recovers?|recovered|retrieves?|retrieved) " + object);
  let result;
  for (const { origin, body, lines } of pages) {
    if (!body.includes(" " + item + " ")) continue;
    for (const line of lines) {
      if (uncertain.test(fold(line))) continue;
      const action = words(line);
      // "Kim stops at the desk, taking the vial back." Preserve the
      // subject. A mention near a different person's action is not enough.
      const taking = /,\s+taking /iu.test(line) ? action.replace(takingBack, "$1 taking ") : action;
      if (!returned.test(taking) && !(fact.to && (given.test(action) || stored.test(action))) && !lost.test(action)
          && !(missing.test(result?.is ?? fact.is) && found.test(action))) continue;
      result = { by: fact.by, to: "", is: line.slice(0, 150), origin };
    }
  }
  return result;
}

// A contact can correct a note about their own injury directly. A
// question about it, a general "I'm fine", another person's injury or a
// different limb cannot erase it. Keep the previous account otherwise.
const injury = /\b(?:broken|fractured|sprained|injured|dislocated|bruised|burned|wounded) (\p{L}+)\b/iu;
const healed = /\b(?:healed|recovered|mended|no longer|isn't broken|not broken|don't have|do not have)\b/;

// A subject mentioned as the observer is not the patient. Look at
// the person actually named at the injury, including a line's speaker.
export function injuryMatches(person, who, { body, speaker, listener }) {
  const condition = injury.exec(body);
  if (!condition) return true;
  if (healed.test(body) || uncertain.test(body)) return false;
  const before = words(body.slice(0, condition.index));
  const parties = new Set([who, person.name, ...list(person.people).map(one => one.name)]);
  let last = -1;
  let patient;
  for (const name of parties) {
    const names = [namesFor(person, name, false), ...(speaker === name ? ["i", "my"] : []), ...(listener === name ? ["you", "your"] : [])];
    for (const match of before.matchAll(new RegExp("(?:^| )(?:" + names.join("|") + ")(?= |$)", "gu"))) {
      if (match.index > last) {
        last = match.index;
        patient = name;
      }
    }
  }
  return patient === who;
}

function recovered(person, fact, pages, talks) {
  const part = injury.exec(fact.is)?.[1];
  if (!part) return;
  const who = fact.of === "You" ? person : [person, ...list(person.people), ...list(person.archive)].find(one => one.name === fact.of);
  if (!who) return;
  const last = fact.origin?.date || fact.since;
  const recent = date => !isGameDate(last) || compareGameDates(date, last) >= 0;
  const reports = talks.filter(line => line.speaker === who.name && line.listener === person.name && !line.declined
    && visibleRecord(line) && isGameDate(line.date) && recent(line.date)
    && list(who.talk).some(other => visibleRecord(other) && !other.me && other.text === line.text && other.date === line.date))
    .map(line => ({ origin: { contact: who.name, date: line.date }, lines: sentences(line.text) }));
  const name = namesFor(person, who.name);
  const patient = new RegExp("^" + name + "(?= |$)");
  const their = new RegExp("^(?:" + name + " s" + (who === person ? "|your" : "") + ") ");
  let result;
  for (const { origin, lines } of [...pages, ...reports].sort((a, b) => compareGameDates(a.origin.date, b.origin.date))) {
    if (!recent(origin.date)) continue;
    for (const line of lines) {
      const body = fold(line);
      const text = words(line);
      if (!text.split(" ").includes(fold(part))) continue;
      const self = origin.contact ? /^i /.test(text) : patient.test(text);
      const limb = (origin.contact ? /^my /.test(text) : their.test(text)) && text
        .replace(origin.contact ? /^my / : their, "").replace(/^(?:left|right|broken|injured) /, "").startsWith(fold(part) + " ");
      if (self && /\b(?:have|has|suffered|sustained) (?:a |another )?/.test(body)
        && injury.exec(body)?.[1] === fold(part) && !uncertain.test(body) && !healed.test(body)) result = undefined;
      if (!healed.test(body) || /\b(?:not (?:yet )?(?:healed|mended|recovered)|\w+n't (?:yet )?(?:healed|mended|recovered)|never|might|could|would|will|if|wish|hope)\b/.test(body)) continue;
      if (limb || self && /\b(?:recovered from|no longer have|don't have|do not have)\b/.test(body)) result = origin;
    }
  }
  return result;
}

export function confirmedChanges(person, pages, talks, old, fresh) {
  const seen = observations(pages);
  const facts = [...list(person.facts), ...fresh].filter(visibleRecord);
  for (const fact of facts) {
    const previous = old[fact.id];
    if (previous?.gone || previous?.by && previous.by !== fact.by) continue;
    if (fact.kind === "owner") {
      const change = possession(person, fact, facts, seen);
      const last = previous?.origin?.date || fact.origin?.date || fact.since;
      if (!change || last && compareGameDates(change.origin.date, last) < 0) continue;
      if (fact.id) old[fact.id] = change;
      else Object.assign(fact, change);
    } else if (!fact.kind && !previous) {
      const origin = recovered(person, fact, seen, talks);
      if (origin && fact.id) old[fact.id] = { gone: true, origin };
      else if (origin && fresh.includes(fact)) fresh.splice(fresh.indexOf(fact), 1);
    }
  }
}

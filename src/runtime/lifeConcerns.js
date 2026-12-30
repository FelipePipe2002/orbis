/*! Orbis — a concern belongs to the moment that raised it, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const words = value => publicText(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const contains = (body, phrase) => (" " + body + " ").includes(" " + phrase + " ");
export const lastingConcern = text => /\b(?:grief|bereavement|mourning|trauma|nightmares?|panic attacks?|phobia|lifelong|persistent|ongoing|lasting|haunted|ever since|every time|again|return of|future|anxiety disorder)\b/u.test(words(text));
const offstage = /\b(?:phone|message|calls? from|letter|postcard|broadcast|photo|painting|portrait|recording|dream|picture|vision|hearsay|news|report|remember|recall|heard|hear that|think|wonder|hope|might|could|would|if|unless|before|until|tomorrow|will|apparently|rumou?r)\b/u;
const danger = /\b(?:disappears?|disappeared|ran away|runs away|missing|vanishes?|vanished|not returned|in danger|under attack|attacked|hurt|unconscious|bleeding|injured|wounded|trapped|dead)\b/u;

// A safe arrival cannot erase an open-ended worry or a second problem.
// Require a unique name (including across archived contacts).
function subject(person) {
  const topic = words(person.trouble);
  if (!topic || lastingConcern(topic) || /\b(?:and|or)\b/u.test(topic)) return null;
  const people = [...list(person.people), ...list(person.archive)].filter(publicRecord);
  const matches = people.flatMap(one => {
    const full = words(one.name), first = full.split(" ")[0];
    if (!first) return [];
    const aliases = [full];
    if (first !== full && !people.some(other => other !== one && words(other.name).split(" ")[0] === first)) aliases.push(first);
    const concerned = aliases.some(name => [name + " s safety", name + " s whereabouts", "safety of " + name,
      "whereabouts of " + name, name + " is missing", name + " has not returned", name + " went missing"]
      .some(phrase => contains(topic, phrase)));
    return concerned ? [aliases] : [];
  });
  return matches.length === 1 ? matches[0] : null;
}

// Look only at the visible narration and a person's own physical gestures.
// The player's assertions, a letter, and someone saying "she's fine" do
// not prove a reunion. On a stepped page keep the original line boundary.
function observations(page, from) {
  if (!publicRecord(page) || /^(?:n|o)\d/u.test(page.of) || ["heard", "news", "letter", "skill", "raise"].includes(page.kind)) return [];
  const lines = list(page.lines);
  const visible = lines.length ? lines.slice(from).filter(line => publicRecord(line) && !line.me)
    .flatMap(line => line.who ? [...publicText(line.says).matchAll(/\*([^*]+)\*/gu)].map(hit => line.who + " " + hit[1]) : [line.says])
    : from ? [] : [page.text];
  return visible.flatMap(line => publicText(line).replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, "")
    .match(/[^.!?;。！？]+[.!?;。！？]*/gu) || []).filter(line => !/[?？]/u.test(line)).map(words).filter(body => body && !offstage.test(body));
}

function together(body, name) {
  const [before, after] = (" " + body + " ").split(" " + name + " ");
  if (after === undefined || /\b(?:not|never|no|cannot|haven t|didn t|isn t|can t|find out|asks?|wants?)\b/u.test(body)) return false;
  return /^(?:(?:has )?(?:comes?|came) back|(?:has )?returned (?:home|safely|to|from)|returns? (?:home|safely|to|from)|arrives? (?:home|safely|at|with)|is (?:back|safe|found safe)|(?:sits?|stands?) (?:with|beside|next to) you|joins? you|hugs? you|takes? your hand|(?:walks?|strides?|runs?) (?:up to|towards?) you|hands? (?:you|[\p{L} ]{1,28} to you)|plays? (?:\w+ )?with you|and you (?:play|sit|study|walk|eat|practi[cs]e|train|work|talk))\b/u.test(after)
    || /\byou (?:and|sit (?:next to|beside|with)|study with|walk with|eat with|play (?:\w+ )?with|hug|embrace|reunite with|meet)\s*$/u.test(before)
      && (!before.endsWith(" and") || /^(?:play|sit|study|walk|eat|practi[cs]e|train|work|talk)\b/u.test(after));
}

export function reunited(person, date, proof) {
  const names = subject(person);
  if (!names) return false;
  const source = person.troubleSource;
  const pages = list(person.diary).filter(page => isGameDate(page?.date) && compareGameDates(page.date, date) <= 0);
  const start = source?.page ? pages.findIndex(page => page.id === source.page && page.date === source.date) : -1;
  let anchored = Boolean(source?.date), safe = false;
  for (const page of pages.slice(Math.max(0, start))) {
    const origin = source?.page === page.id && source?.date === page.date;
    if (source && !origin && compareGameDates(page.date, source.date) <= 0 && start < 0) continue;
    for (const body of observations(page, origin ? source.line || 1 : 0)) {
      if (!names.some(name => contains(body, name))) continue;
      if (danger.test(body)) {
        // An older save can lack a source. Only a witnessed disappearance
        // starts a search in that case, never a casual earlier encounter.
        anchored ||= /\b(?:disappear(?:s|ed)?|missing|vanish(?:es|ed)?|ran away|runs away|not returned)\b/u.test(body);
        safe = false;
      } else if (proof?.date === page.date && words(proof.quote) === body) {
        // A reviewed, witnessed return can anchor an older save. Continue
        // reading: a later attack or disappearance supersedes it.
        safe = true;
      } else if (anchored && names.some(name => together(body, name))) safe = true;
    }
  }
  return safe;
}

export function sceneSettlesConcern(person, page, line) {
  if (lastingConcern(person.trouble)) return false;
  if (!subject(person)) return true;
  const troubleSource = { page: page.id, date: page.date, line };
  return reunited({ ...person, diary: [page], troubleSource }, page.date);
}

// A request for a new concern is answered with visible narration, never
// an opinion invented by a reviewer. Match a full sentence, so "if the
// courier is missing" cannot be shortened into an actual disappearance.
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
export function newConcern(value, page) {
  const quote = publicText(value);
  if (!quote || quote.length > 180 || !publicRecord(page) || /^(?:n|o)\d/u.test(page.of)
    || ["heard", "news", "letter", "skill", "raise"].includes(page.kind)
    || /[?？]|[“”"«»「」]|\b(?:if|unless|might|could|would|imagine|remember|dream)\b/iu.test(quote)
    || passingTask(quote)) return "";
  const prose = page.lines?.length
    ? page.lines.filter(line => publicRecord(line) && !line.me && !line.who).map(line => line.says) : [page.text];
  for (const body of prose) {
    for (const { segment } of sentences.segment(publicText(body).replace(/“[^”]*”|"[^"]*"|«[^»]*»|「[^」]*」/gu, " "))) {
      if (segment.trim() === quote) return quote;
    }
  }
  return "";
}

export function currentConcern(before, after, date, pages = []) {
  if (!isGameDate(date) || (!after.trouble && !after.troubleSource)) return after;
  if (!after.trouble || after.trouble !== before.trouble) {
    const { troubleSource, ...rest } = after;
    if (!after.trouble) return rest;
    const page = pages.at(-1);
    return { ...rest, troubleSource: { date: page?.date || date, page: page?.id || "", line: list(page?.lines).length } };
  }
  if (!reunited(after, date)) return after;
  const { troubleSource, ...rest } = after;
  return { ...rest, trouble: "" };
}

// A live, minute-long task belongs in the scene. A recurring assignment,
// missing person, unresolved injury, promise or debt can outlast it.
export function passingTask(what) {
  const body = words(what);
  if (!/\b(?:for|in|within|over) (?:the )?(?:last |next )?(?:a |an |a few |several |another )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty)?\s*(?:seconds?|minutes?|moments?|hour)\b/u.test(body)) return false;
  if (/\b(?:every|each|daily|weekly|tomorrow|next week|again tomorrow|missing|disappeared|lost|wound|injur\w*|hospital|debt|owes?|loan|lent|borrowed|pay|stolen|repay|promis\w*|agreed|deadline|unresolved)\b/u.test(body)) return false;
  return /\b(?:watch\w*|follow\w*|guard\w*|stand\w*|wait\w*|stare\w*|staring|stay\w*|distract\w*|lookout|hide|hiding|patrol\w*|keep an eye|immediate threat|remain\w*)\b/u.test(body);
}

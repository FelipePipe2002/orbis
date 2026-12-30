/*! Orbis — the people you actually meet, AGPL-3.0-or-later (see LICENSE). */
import { asKnown, companionIdentity, isAlive, isLost } from "../../runtime/lifeWorld.js";
import { asPublic } from "../../runtime/lore.js";
import { splitWords, withMet } from "../../runtime/person.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";
import { possibleSpeakers } from "../../runtime/speakerOnPage.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => String(value || "").normalize("NFKC").toLowerCase().replace(/’/gu, "'").trim();
const declares = /(?:^|[.!?,;]\s+)(?:[Mm]y name(?: is|['’]s)|[Cc]all me|[Tt]hey call me|[Nn]ame['’]s|I am|I['’]m|[Mm]e llamo|[Mm]eu nome é|[Jj]e m['’]appelle|[Ii]ch heiße|[Mm]i chiamo|Меня зовут)\s+(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3})(?=[.,!;…]|$)/u;
const declared = value => {
  const name = declares.exec(value)?.[1] || "";
  return /^(?:Sorry|Alone|Here|Fine|Lost|Afraid|Ready|Safe|Nobody|Home|Tomorrow|OK|Okay|The|Not)$/iu.test(name) ? "" : name;
};
const speech = line => splitWords(publicText(line.says)).filter(part => part.kind === "says").map(part => part.text).join(" ");
export const introducedName = line => !line.who || line.who === "-" || line.me || !publicRecord(line) ? "" : declared(speech(line));

// Structured dialogue is already attributed. For prose, only count a
// pair of introductions involving the player, never isolated overheard
// speech. An untagged reply can follow "I'm Jo," you say.
const playerTag = /\byou (?:say|answer|reply|tell (?:him|her|them)|add|whisper|mutter|joke|repeat|tease|call|shout)\b/iu;
const unrelated = /\b(?:across the (?:room|hall)|overhear|to (?:each other|somebody else|someone else)|on (?:stage|screen|the radio)|rehears\w*|pretend\w*|remember\w*|dream\w*)\b/iu;
const speakerTag = /^,?\s*(?:(?:says|answers|replies|whispers|adds) (\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3})|(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3}) (?:says|answers|replies|whispers|adds)\b)/u;
function statements(page) {
  const lines = list(page.lines).filter(publicRecord);
  const text = publicText(page.text);
  if (text && !lines.some(line => !line.who && publicText(line.says) === text)) lines.unshift({ says: text });
  return lines.flatMap(line => {
    if (line.me || line.who && line.who !== "-") return [{ me: line.me, name: declared(speech(line)), was: line.who, direct: true }];
    const body = publicText(line.says);
    const quotes = [...body.matchAll(/“([^”]*)”|"([^"]*)"|«([^»]*)»/gu)];
    const turns = quotes.map((part, index) => {
      const previous = quotes[index - 1];
      const before = body.slice(previous ? previous.index + previous[0].length : 0, part.index);
      const after = body.slice(part.index + part[0].length, quotes[index + 1]?.index);
      const tag = playerTag.exec(before);
      const me = Boolean(tag && /^[,:]?\s*$/u.test(before.slice(tag.index + tag[0].length)))
        || playerTag.exec(after)?.index === after.search(/\p{L}/u) && !/[,:]\s*$/u.test(after);
      const speaker = speakerTag.exec(after);
      const name = declared((part[1] || part[2] || part[3] || "").trim());
      return { name, me, was: speaker?.[1] || speaker?.[2], separate: before.length > 100 || unrelated.test(before), elsewhere: unrelated.test(after.split(/[.!?]/u)[0]) };
    });
    const narration = body.replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ");
    for (const match of narration.matchAll(/(?:^|[.!]\s+)[Yy]ou (?:exchange names with (\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3})|and (\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3}) exchange names)(?=[.!]|$)/gu)) {
      turns.push({ name: match[1] || match[2], direct: true });
    }
    return turns;
  });
}

// Only a same-day continuation can complete the exchange on an earlier
// page. Other scenes on that date can be taking place somewhere else.
function previousPage(person, entry, previous) {
  if (entry.kind !== "next") return;
  const diary = list(person.diary);
  const index = diary.findIndex(page => page === entry || entry.id && page.id === entry.id);
  const before = previous || diary[index - 1];
  if (publicRecord(before) && entry.date === before.date && entry.round === before.round) return before;
}

function contact(person, entry, { name, was }, { life, storyNow, date = entry.date }) {
  if (!name || name.length > 50 || asPublic(person, name) !== name || [person.name, person.trueName].some(other => fold(other) === fold(name))) return;
  const cast = Object.values(life?.cast ?? {});
  const contacts = [...list(person.people), ...list(person.archive), ...list(person.lost)];
  const byName = new Map([...contacts, ...cast].map(one => [fold(one.name), one]));
  const candidates = [...byName.values()];
  // A non-preset speaker can give just their first name when their
  // full name already labels the line. Don't turn a role into a name.
  if (was && /^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){1,3}$/u.test(was)
    && fold(was).split(" ")[0] === fold(name)) name = was;
  let choices = possibleSpeakers(candidates, entry, name);
  if (was && fold(was) !== fold(name)) {
    const speakers = possibleSpeakers(candidates, entry, was);
    if (speakers.length === 1) {
      if (!choices.includes(speakers[0])) return;
      choices = speakers;
    }
  }
  if (choices.length > 1) return;
  const one = choices[0];
  const actual = one?.name || name;
  if (fold(actual) === fold(person.name) || asPublic(person, actual) !== actual
    || [...list(person.people), ...list(person.lost)].some(other => fold(other.name) === fold(actual))) return;
  if (one && (!publicRecord(one) || companionIdentity(one).animal || one.apart || !isAlive(one, date, storyNow) || isLost(life, person, one, date, storyNow))) return;
  const archived = list(person.archive).find(other => fold(other.name) === fold(actual));
  if (archived && (!publicRecord(archived) || archived.animal)) return;
  const label = was && fold(was) !== fold(actual) ? was : "";
  const known = archived || (cast.includes(one) ? asKnown(one, { life, storyNow, to: person.name, date }) : {
    name: actual, is: label ? label.replace(/^The /u, "the ").replace(/^A /u, "a ") : "somebody they have met",
  });
  return label ? { ...known, was: label } : known;
}

// The scene readers also need the first new speaker immediately, to
// replace a label such as "the visitor" before saving their next line.
export function introduction(person, lines, options = {}) {
  const entry = { ...options.entry, lines: [...list(options.entry?.lines), ...lines] };
  for (const line of lines) {
    const name = introducedName(line);
    if (!name) continue;
    const met = contact(person, entry, { name, was: line.who }, options);
    if (met) return met;
  }
  return options.reply ? contact(person, entry, options.reply, options) || null : null;
}

export function introductions(person, entry, options = {}) {
  if (!person || !publicRecord(entry) || ["news", "heard", "start"].includes(entry.kind)) return [];
  const before = previousPage(person, entry, options.previous);
  const scene = !before ? entry : { ...entry, text: [before.text, entry.text].join("\n"), lines: [...list(before.lines), ...list(entry.lines)] };
  const turns = statements(entry);
  const mine = [person.name, fold(person.name).split(" ")[0]].map(fold);
  const self = turn => turn?.me && mine.includes(fold(turn.name));
  const previous = before && statements(before).at(-1);
  const met = [];
  for (const [index, turn] of turns.entries()) {
    if (!turn.name || turn.me || turn.elsewhere) continue;
    const other = turns[index + 1];
    const replied = !turn.separate && self(turns[index - 1] || previous);
    if (!turn.direct && !replied && !(self(other) && !other.separate)) continue;
    const found = contact(person, scene, turn, options);
    if (found && !met.some(one => fold(one.name) === fold(found.name))) met.push(found);
  }
  return met;
}

export function withIntroductions(person, entry, options = {}) {
  const met = introductions(person, entry, options);
  const keep = [entry?.who, ...met.map(one => one.name)];
  return met.reduce((next, one) => withMet(next, one, { date: options.date || entry.date, keep }), person);
}

// The page reviewer also notices encounters without a formal exchange
// of names. It can suggest a person, but a label on its own, a sighting,
// or the name of someone mentioned in a conversation proves nothing.
const quote = value => value.replace(/[.*+?^$()|[\]{}\\]/gu, "\\$&");
function addressed(person, page, names) {
  const lines = list(page.lines).filter(publicRecord);
  if (lines.some(line => !line.me && names.some(name => fold(name) === fold(line.who)) && speech(line))) return true;
  const name = "(?<![\\p{L}\\p{M}])(?:" + names.map(quote).join("|") + ")(?![\\p{L}\\p{M}])";
  const action = new RegExp("\\b(?:you|I) (?:meet|met|greet|join|help|talk to|speak to|work with|chat with|sit (?:next to|beside|with)|introduce (?:yourself|myself) to) " + name
    + "|" + name + " (?:meets|greets|joins|helps|thanks|approaches|introduces [\\p{L}]+ to|talks to|speaks to|offers|hands|asks|tells|replies to|turns to|sits beside) (?:you|me)\\b", "iu");
  const called = quote(person.name.split(" ")[0]);
  const address = new RegExp('(?:[“"]' + called + '[,!?.][^”"]{0,100}[”"],?\\s*(?:says|calls|asks|answers) ' + name
    + "|" + name + " (?:says|calls|asks|answers)[,:]?\\s*[“\"]" + called + "[,!?.])", "iu");
  const body = [page.text, ...lines.filter(line => !line.me && !line.who).map(line => line.says)].map(value => publicText(value)).join("\n");
  if (address.test(body) && !unrelated.test(body)) return true;
  const narrative = body.replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ");
  return narrative.split(/(?<=[!?])\s+|\n|\.(?=\s+\p{Lu})/u).some(line => !unrelated.test(line)
    && !/\?|\b(?:if|never|not|might|would|should|wish|hope|dream|plan|try|could|want|will|remember|imagine)\b/iu.test(line) && action.test(line));
}

export function reviewedContacts(person, pages, suggestions, options = {}) {
  const known = list(person?.people);
  const rows = suggestions.filter(one => /^\p{Lu}/u.test(one.name) && one.is && one.name !== person?.name);
  if (!rows.length) return [];
  if (!pages.length || !person) return rows.filter(one => !known.some(other => other.name.split(" ")[0] === one.name.split(" ")[0])).slice(0, 2);
  const contacts = new Map();
  const usable = pages.filter(page => publicRecord(page) && !/^[no]\d/u.test(page.of) && !["news", "heard", "start"].includes(page.kind));
  const people = [...new Map([...known, ...list(person.archive), ...Object.values(options.life?.cast || {})]
    .map(one => [fold(one.name), one])).values()];
  for (const row of rows) {
    const matches = new Map();
    for (const page of usable) {
      const found = contact(person, page, row, options);
      if (!found) continue;
      const record = people.find(one => one.name === found.name);
      const names = [found.name];
      if (record) for (const alias of [found.name.split(" ")[0], ...list(record.aliases)]) {
        const choices = possibleSpeakers(people, page, alias);
        if (choices.length === 1 && choices[0] === record) names.push(alias);
      }
      if (!addressed(person, page, names) && !introductions(person, page, options).some(one => one.name === found.name)) continue;
      if (!matches.has(found.name)) matches.set(found.name, { ...row, name: found.name, ...(record ? found : {}), met: page.date, since: page.date });
    }
    // An unqualified first name can refer to different people on
    // different pages. Keep the definite introductions separately.
    if (matches.size === 1) {
      const [one] = matches.values();
      contacts.set(one.name, one);
    }
  }
  return [...contacts.values()].slice(0, 2);
}

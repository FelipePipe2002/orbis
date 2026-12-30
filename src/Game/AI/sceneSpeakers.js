/*! Orbis — keep each reply with the person actually on the page, AGPL-3.0-or-later (see LICENSE). */
import { publicRecord } from "../../runtime/recordVisibility.js";
import { isLost } from "../../runtime/lifeWorld.js";
import { possibleSpeakers } from "../../runtime/speakerOnPage.js";
import { actsHere, evidence, namesOf, spoken } from "./personContact.js";
import { introducedName } from "./personIntroductions.js";

const fold = value => String(value || "").normalize("NFKC").trim().toLowerCase();
const escape = value => value.replace(/[.*+?^$()|[\]{}\\]/gu, "\\$&");
const named = names => new RegExp("(?<![\\p{L}\\p{M}])(?:" + [...names].sort((a, b) => b.length - a.length).map(escape).join("|") + ")(?![\\p{L}\\p{M}])", "giu");

// Old saves can lack aliases now present in the preset. Use the cast for
// spelling, not to decide who is present or whom the player has met.
function identities(person, life) {
  const all = new Map();
  for (const one of [...(person.people || []), ...(person.archive || []), ...Object.values(life?.cast || {})]) {
    if (!one?.name || !publicRecord(one)) continue;
    const key = fold(one.name);
    const other = all.get(key);
    all.set(key, other ? { ...other, aliases: [...new Set([...(one.aliases || []), ...(other.aliases || [])])] } : one);
  }
  return [...all.values()];
}

// A cast list, a name in the review and a remark *about* somebody are
// not evidence that they replied. Read only the lines left after filtering.
export function respondingContact(person, entry, lines, who, { life } = {}) {
  if (!who) return "";
  const all = identities(person, life);
  const page = { ...entry, lines: [...(entry?.lines || []), ...lines] };
  const answers = possibleSpeakers(all, page, who);
  if (answers.length !== 1 || !person.people?.some(one => one.name === answers[0].name)) return "";
  for (const line of lines) {
    if (!line.who || line.who === "-" || !line.says?.trim() || line.me || !publicRecord(line)) continue;
    const actors = possibleSpeakers(all, page, line.who);
    if (actors.length === 1 && actors[0] === answers[0]) return answers[0].name;
  }
  return "";
}

// A structured speaker label is stronger than a role inferred from prose.
// In prose, look for the person already talking or addressed by the player,
// not job descriptions from the cast. Do not guess between two candidates.
function addressedRole(entry, said) {
  const last = spoken(entry).at(-1)?.who;
  const labels = new Map();
  for (const line of spoken(entry)) {
    if (/^(?:the|an?|el|la|le|les|un|une|der|die|das|o|uma?)\s/iu.test(line.who)) labels.set(fold(line.who), line.who);
  }
  const speaking = new Set();
  const role = /\b(?:the|an?) ((?:[\p{L}'’-]+ ){0,2}?[\p{L}'’-]+) (says|asks|answers|replies|whispers|calls|shouts|adds|sits|stands|steps|waits|takes|walks|hands|holds|looks|turns|leans)\b/giu;
  for (const [, description, verb] of evidence(entry).matchAll(role)) {
    const label = "The " + description;
    if (!labels.has(fold(label))) labels.set(fold(label), label);
    if (/^(?:says|asks|answers|replies|whispers|calls|shouts|adds)$/iu.test(verb)) speaking.add(fold(label));
  }
  const addressed = [...labels].filter(([key]) => named([key]).test(said));
  if (addressed.length) return addressed.length === 1 ? addressed[0][1] : "";
  if (last) return labels.get(fold(last)) || "";
  return speaking.size === 1 ? labels.get([...speaking][0]) : "";
}

// A name used in a proposed paragraph cannot establish its own speaker.
// Where there is one clear addressee, keep the response and the action
// under that label throughout. Otherwise ask for another draft.
export function sceneSpeakers(person, entry, lines, { life, storyNow, here, near = [], there = [], absent = [], away = [], said = "", wish = "" } = {}) {
  if (!entry) return lines;
  const all = identities(person, life);
  const known = new Set((person.people || []).map(one => fold(one.name)));
  const present = new Set([...(here || []), ...near, ...there.map(one => one.name)].map(fold));
  const banned = new Set([...absent, ...away].map(fold));
  const address = said || wish;
  const narrating = line => !line.who || line.who === "-";
  const prose = lines.filter(narrating).map(line => line.says).join(" ");
  const addressed = addressedRole(entry, address);
  // A continuation can move to somebody else entirely. Only carry a
  // role across the page break when the new page still refers to it.
  const role = addressed && (here || named([addressed]).test(address + " " + prose)
    || lines.some(line => fold(line.who) === fold(addressed))) ? addressed : "";
  const given = new Set(spoken(entry).map(introducedName).map(fold).filter(Boolean));
  let guessed;
  for (const line of lines) {
    if (narrating(line)) continue;
    const key = fold(line.who);
    const name = introducedName(line);
    if (name) given.add(fold(name));
    if (banned.has(key)) return null;
    if (present.has(key) || key === fold(role) || given.has(key)) continue;
    const choices = possibleSpeakers(all, entry, line.who);
    if (choices.length > 1) return null;
    const actor = choices[0];
    if (actor && namesOf(actor).some(alias => banned.has(alias))) return null;
    if (actor && (present.has(fold(actor.name)) || actsHere(entry, actor) || given.has(fold(actor.name)))) continue;
    // An explicit invitation or recognition can use a title or an alias.
    const aliases = actor ? namesOf(actor) : [key];
    if (actsHere({ text: address }, { name: key, aliases }) ||
        aliases.some(alias => new RegExp("^(?:" + escape(alias) + ")[,:!?]", "iu").test(address.trim()))) continue;
    const familiar = actor && known.has(fold(actor.name));
    const proper = /^\p{Lu}[\p{L}\p{M}'’-]+(?: \p{Lu}[\p{L}\p{M}'’-]+){1,3}$/u.test(line.who);
    if (!role || !actor && !proper || /^(?:the|an?)\s/iu.test(line.who)) {
      if (here && familiar) return null;
      continue;
    }
    const arrival = new RegExp(named(aliases).source + " (?:arrives|enters|returns|comes in|walks in|steps in)\\b", "iu");
    if (arrival.test(prose)) continue;
    if (guessed && guessed.name !== (actor?.name || line.who)) return null;
    guessed = actor ? { ...actor, aliases: [...(actor.aliases || []), key] } : { name: line.who };
  }
  // A draft can label the line correctly but give the speaker a name
  // in the lead-in. Limit this to the person acting just before that line.
  if (!guessed && role && fold(lines.find(line => !narrating(line))?.who) === fold(role)) {
    const lead = lines.slice(0, lines.findIndex(line => !narrating(line))).map(line => line.says).join(" ").trim();
    const opening = fold(lead);
    const possible = all.filter(one => namesOf(one).some(alias => opening.startsWith(alias + " "))
      && !present.has(fold(one.name)) && !actsHere(entry, one) && !given.has(fold(one.name))
      && new RegExp("^" + named(namesOf(one)).source + " (?:takes|hands|looks|asks|says|replies|snatches|holds|passes|turns|pushes|slides|raises|nods)\\b", "iu").test(lead));
    if (possible.length > 1) return null;
    guessed = possible[0];
  }
  if (!guessed) return lines;
  if (namesOf(guessed).some(alias => banned.has(alias)) || life?.cast && entry.date && isLost(life, person, guessed, entry.date, storyNow)) return null;
  const aliases = namesOf(guessed).filter(alias => possibleSpeakers(all, entry, alias).length <= 1);
  const pattern = named(aliases);
  const replace = value => value.replace(pattern, (_, index, original) =>
    !index || /[.!?]\s+$/u.test(original.slice(0, index)) ? role : role.replace(/^The /u, "the "));
  return lines.map(line => ({
    ...line, who: aliases.includes(fold(line.who)) ? role : line.who,
    says: narrating(line) ? replace(line.says) : line.says.replace(/\*[^*]*\*/gu, replace),
  }));
}

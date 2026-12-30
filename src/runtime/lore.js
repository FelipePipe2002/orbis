/*! Open Historia — the story behind the player's person, and who knows it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lore.test.js
//
// "Is there a limit … i want to write for example lore about him, his family, secrets about his family … no one
// knows, only some people like Grindelwald himself, the minister at the time and Dumbledore" (a player,
// 2026-12-24). What they write is kept word for word, in passages; of each is set down who may know it
// (AI/personLore.js asks, the player corrects). Whoever tells a page is given the passages it has to do with, and
// beside each who knows it; whoever is talked with is given those that are theirs to know, and no word of the rest.
//
//   person.lore      [{ id, title, text, known: "all" | "some" | "none", who: [name], family, told: [TOLD] }]
//   person.nameTo    [TOLD]: whom they have told their real name
//   TOLD             { who, date, part, quiet, from, passes: { to, on } }: who has learnt it since; `part`, all they know of it;
//                    `from`, who told them, where it was not the player's person; `quiet`, that they do not know of it yet.
//   person.seems     what people take them for: the whole of it without its secrets
//   person.trueName  where they live under another name

import { visibleRecord } from "./recordVisibility.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 200).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);

// So much can be written of somebody, all in all: some 6,000 tokens.
export const LORE_MOST = 32000;
const PASSAGE = 520;
const PASSAGES_MOST = 80;
export const KNOWN = Object.freeze(["all", "some", "none"]);

// Of their own family: "his aunt", "her stern grandmother", "twin sister"; not "the mother of the seven children", nor "Lucius's wife".
const HOUSEHOLD = /^(?:(?:his|her|their|my|your|the)\s+)?(?:[\p{L}-]+\s+){0,2}?(?:step|half-|foster )?(?:mother|father|brother|sister|twin|grandmother|grandfather|grandson|granddaughter|uncle|aunt|cousin|wife|husband|guardian|son|daughter)\b(?!['’]s|\s+of\b)/iu;
export const isFamily = (one) => HOUSEHOLD.test(clean(one?.is, 80)) && !one?.animal;

const hashed = (value) => { let hash = 5381; for (const letter of value) hash = ((hash * 33) ^ letter.codePointAt(0)) >>> 0; return hash.toString(36); };
const ends = (value) => value.match(/[^.!?…]+(?:[.!?…]+["”»')]*|$)\s*/g) ?? [value];
// What was written, in passages: by its paragraphs, long ones cut where a sentence ends. Nothing is left out. (Short ones put
// together, a boy's wish that he had told nobody stood beside who had taught him, and his father was told of both.)
const HEADING = 40;
export const passagesOf = (written) => {
  const found = [];
  let open = "";
  const close = () => { if (clean(open, 9000)) found.push(clean(open, 9000)); open = ""; };
  for (const paragraph of String(written ?? "").slice(0, LORE_MOST).split(/\r?\n\s*\r?\n|\r?\n/)) {
    if (!paragraph.trim()) continue;
    // (Only a heading stays with what is under it.)
    if (clean(open).length > HEADING) close();
    for (const sentence of ends(paragraph.trim())) {
      if (open && open.length + sentence.length > PASSAGE) close();
      // (No sentence ends for a page: cut where a word does.)
      if (sentence.length > PASSAGE * 1.6) for (const part of sentence.match(new RegExp(`[\\s\\S]{1,${PASSAGE}}(?:\\s|$)|[\\s\\S]{1,${PASSAGE}}`, "g")) ?? []) { open = part; close(); }
      else open += `${open && !/\s$/.test(open) ? " " : ""}${sentence}`;
    }
    open += " ";
  }
  close();
  return found.slice(0, PASSAGES_MOST).map((text, index) => ({ id: `lore-${index}-${hashed(text)}`, text }));
};

const names = (value) => [...new Set(list(value).map((name) => clean(name, 60)).filter(Boolean))].slice(0, 12);
const DATE = /^-?\d{1,6}-\d{2}-\d{2}$/;
const TOLD_MOST = 24;
export const normalizeTold = (raw) => list(raw).map((one) => ({
  who: clean(one?.who, 60), date: DATE.test(one?.date) ? one.date : "", ...(clean(one?.part) ? { part: clean(one.part, 400) } : {}), ...(clean(one?.from) ? { from: clean(one.from, 60) } : {}), ...(one?.quiet === true ? { quiet: true } : {}),
  ...(clean(one?.passes?.to) && DATE.test(one.passes.on) ? { passes: { to: clean(one.passes.to, 60), on: one.passes.on } } : {}),
})).filter((one) => one.who).slice(-TOLD_MOST);
export const normalizeLore = (raw) => list(raw).map((one) => {
  const known = KNOWN.includes(one?.known) ? one.known : "all";
  return { id: clean(one?.id, 60), title: clean(one?.title, 80), text: clean(one?.text, 1200), known, who: known === "some" ? names(one?.who) : [], family: known === "some" && one?.family === true, ...(list(one?.told).length ? { told: normalizeTold(one.told) } : {}) };
}).filter((one) => one.id && one.text).slice(0, PASSAGES_MOST);

// Whether somebody knows a passage. (A family knows its own secrets; a name is the same by its last word, if there is one more to it.)
const isNamed = (who, name) => { const [a, b] = [fold(who), fold(name)]; return a === b || b.split(" ").includes(a) || a.split(" ").includes(b); };
const knewOf = (passage, one) => passage.known === "all" || (passage.known === "some" && ((passage.family && isFamily(one)) || passage.who.some((who) => isNamed(who, one?.name))));
const toldOf = (told, one) => list(told).find((entry) => isNamed(entry.who, one?.name)) ?? null;
// (All of it: who was told a part knows that part.)
export const knowsOf = (passage, one) => { const told = toldOf(passage.told, one); return knewOf(passage, one) || Boolean(told && !told.part); };
export const loreKnownTo = (person, one) => list(person?.lore).flatMap((passage) => {
  if (knewOf(passage, one)) return [passage];
  const told = toldOf(passage.told, one);
  return told ? [{ ...passage, ...(told.part ? { text: told.part } : {}), ...(told.from ? { from: told.from } : {}), ...(told.quiet ? { quiet: true } : {}) }] : [];
});
// A name can be confidential even when both names share a first or last word.
// A public word alone is never evidence that the private name was spoken.
const namePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+").replace(/['’]/g, "['’]");
const named = (pattern) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${pattern})(?![\\p{L}\\p{M}\\p{N}])`, "giu");
const sharedWord = (person, word) => fold(person.name).split(" ").includes(fold(word));
export const saysTrueName = (person, said) => {
  if (!person?.trueName || !said || sharedWord(person, person.trueName)) return false;
  const last = person.trueName.split(" ").at(-1);
  return named(namePattern(person.trueName)).test(said) || (!sharedWord(person, last) && named(`${namePattern(last)}s?`).test(said));
};
// Whether somebody knows who they really are: the family, whom the story behind them has know a secret, who has been told the name,
// and who has been told something with the name in it.
export const knowsTrueName = (person, one) => Boolean(person?.trueName) && (isFamily(one) || Boolean(toldOf(person.nameTo, one)) || loreKnownTo(person, one).some((passage) => passage.known !== "all" && (toldOf(passage.told, one) ? saysTrueName(person, passage.text) : passage.known === "some")));

// Their names: of the people they know, and of those the story behind them names.
export const knowTrueName = (person) => [...new Set([...list(person?.people).filter((one) => !one.animal && knowsTrueName(person, one)).map((one) => one.name), ...list(person?.lore).filter((passage) => passage.known === "some").flatMap((passage) => passage.who), ...list(person?.nameTo).map((one) => one.who)])];

// ---- Secrets that are told ----------------------------------------------------------------------------
//
// "If in roleplay i tell someone about the secret does the list of people who knows expands?" (a player, 2026-12-24.) Whoever was
// told knows it from then on; and some do not keep it (AI/personLore.js buildToldRequest judges both).
export const hasSecrets = (person) => Boolean(person?.trueName) || list(person?.lore).some((passage) => passage.known !== "all");
const withEar = (told, entry) => {
  const before = toldOf(told, { name: entry.who });
  // (Who knew one part, and is told another, knows both; who knows it all is told nothing new.)
  const both = before && { ...before, ...entry, date: before.date || entry.date, part: !before.part || !entry.part ? "" : before.part.includes(entry.part) ? before.part : `${before.part} ${entry.part}`, quiet: before.quiet && entry.quiet, passes: entry.passes ?? before.passes, from: before.from ?? entry.from };
  return normalizeTold(before ? list(told).map((one) => (one === before ? both : one)) : [...list(told), entry]);
};
// `given`: [{ id, who, part, passes }], `id` a passage's, or NAME_TOLD for the real name.
export const NAME_TOLD = "name";
export const withSecretsTold = (person, given, { date = "" } = {}) => list(given).reduce((next, { id, ...entry }) => (id === NAME_TOLD
  ? { ...next, nameTo: withEar(next.nameTo, { date, ...entry }) }
  : { ...next, lore: next.lore.map((passage) => (passage.id !== id || passage.known === "all" || knewOf(passage, { name: entry.who }) ? passage : { ...passage, told: withEar(passage.told, { date, ...entry }) })) }), person);
// What was not kept has reached the one it was passed on to by now; the player's person does not know that it has.
export const withSecretsPassed = (person, date) => {
  const over = (told, knows) => list(told).reduce((all, one) => {
    if (!one.passes || !date || one.passes.on > date) return all;
    const { passes, ...kept } = one;
    const rest = all.map((other) => (other === one ? kept : other));
    return knows(passes.to) || toldOf(rest, { name: passes.to }) ? rest : withEar(rest, { who: passes.to, date: passes.on, from: one.who, quiet: true, ...(one.part ? { part: one.part } : {}) });
  }, list(told));
  if (!person) return person;
  return { ...person, ...(person.nameTo ? { nameTo: over(person.nameTo, () => false) } : {}), ...(person.lore ? { lore: person.lore.map((passage) => (passage.told ? { ...passage, told: over(passage.told, (name) => knewOf(passage, { name })) } : passage)) } : {}) };
};
// Somebody has let them see what they know.
export const withKnowingShown = (person, who) => {
  const shown = (told) => list(told).map((one) => { const { quiet, ...rest } = one; return quiet && isNamed(one.who, who) ? rest : one; });
  return { ...person, ...(person.nameTo ? { nameTo: shown(person.nameTo) } : {}), ...(person.lore ? { lore: person.lore.map((passage) => (passage.told ? { ...passage, told: shown(passage.told) } : passage)) } : {}) };
};
// A talk that is begun anew: what was told in it was not told.
export const withNothingTold = (person, who, date) => {
  const without = (told) => list(told).filter((one) => !(one.date === date && !one.from && isNamed(one.who, who)));
  return { ...person, ...(person.nameTo ? { nameTo: without(person.nameTo) } : {}), ...(person.lore ? { lore: person.lore.map((passage) => (passage.told ? { ...passage, told: without(passage.told) } : passage)) } : {}) };
};
// What somebody has learnt of them on a day, as the player may see it: [title or "" for the real name].
export const learntOn = (person, who, date) => (!date ? [] : [
  ...list(person?.lore).filter((passage) => list(passage.told).some((one) => one.date === date && !one.quiet && isNamed(one.who, who))).map((passage) => passage.title),
  ...(list(person?.nameTo).some((one) => one.date === date && !one.quiet && isNamed(one.who, who)) ? [""] : []),
]);

// What may be repeated in front of strangers. Project a copy, never rewrite
// the player's words or the original diary. An unrelated person can share a
// first name with the player. Match whole names before their parts.
export const asPublic = (person, said, { plurals = true } = {}) => {
  if (!person?.trueName || !said || sharedWord(person, person.trueName)) return said;
  const [real, called] = [person.trueName, person.name].map((name) => name.trim().split(/\s+/));
  const names = new Map([[person.trueName, person.name]]);
  if (real.length > 1 && !sharedWord(person, real.at(-1))) {
    names.set(real.at(-1), called.at(-1));
    if (plurals) names.set(`${real.at(-1)}s`, `${called.at(-1)}s`);
  }
  if (real.length > 1 && !sharedWord(person, real[0]) && !list(person.people).some((one) => fold(one.name).split(" ")[0] === fold(real[0]))) names.set(real[0], called[0]);
  const key = (word) => fold(word).replace(/’/g, "'");
  const byName = new Map([...names].map(([from, to]) => [key(from), to]));
  return String(said).replace(named([...names.keys()].map(namePattern).join("|")), (word) => byName.get(key(word)) ?? word);
};

export const privateIdentity = (person) => person?.trueName
  ? `In public the only name is ${person.name}. Keep private thoughts and memories private. Even someone who can read them says nothing of them to the room. No announcements, hints, recognition or gossip about a hidden identity. An old page, a rumour or a note to the narrator gives nobody knowledge. Only what the player freely tells somebody can change what that person knows.`
  : "";

// What somebody says, with the name in it that they know: whoever does not know the real one cannot have said it. (Told that it was a
// secret, a small model had a teacher call the boy by it all the same.)
// `heard`: what the player's person has said to them; a name they named themselves can be spoken of.
export const asCalled = (person, one, said, heard = "") => {
  if (!person?.trueName || knowsTrueName(person, one) || saysTrueName(person, heard)) return said;
  return asPublic(person, said, { plurals: false });
};
// That somebody knows none of it, for a page they are in; nothing where they do, or there is nothing to know.
export const knowsNothing = (person, one) => {
  const secrets = list(person?.lore).filter((passage) => passage.known !== "all");
  if (!one || (!secrets.length && !person?.trueName) || secrets.some((passage) => knowsOf(passage, one)) || knowsTrueName(person, one)) return "";
  return ` ${one.name} knows no secret of ${person.name}, suspects none, and has only ever heard the name ${person.name}.`;
};

const keepers = (passage) => {
  const knowing = [passage.family ? "the family" : "", ...passage.who, ...list(passage.told).map((one) => `${one.who}${one.part ? ` (only this of it: "${one.part}")` : ""}`)].filter(Boolean);
  return knowing.length ? `a secret: known only to ${knowing.join(", ")}` : passage.known === "none" ? "a secret: nobody knows it" : "a secret: known only to very few";
};
// Passages as they are told to whoever writes the pages: [text], secrets marked.
export const loreTold = (passages) => list(passages).map((passage) => `- ${passage.known === "all" ? "" : `(${keepers(passage)}) `}${passage.text}`);
export const SECRETS_KEPT = "What is marked a secret is for you: nobody says it, guesses it, hints at it or acts as if they knew, but those named beside it, and they only alone with them: before others they too talk as if there were nothing, without a double meaning. What the player's person does because of it looks to everybody like something else.";
export const nameTold = (person) => (person?.trueName ? `Everybody calls them ${person.name}. Their real name is ${person.trueName}: a secret, which only the family and those who know of it use.${list(person.nameTo).length ? ` ${person.name} has let ${list(person.nameTo).map((one) => one.who).join(", ")} know it.` : ""}` : "");

// So few that they are all told, without asking which has to do with it.
export const LORE_WHOLE = 2600;
export const isShortLore = (passages) => list(passages).reduce((all, one) => all + one.text.length, 0) <= LORE_WHOLE;
// What anybody can be told of them, who does not know them.
export const seemsOf = (person) => clean(person?.seems || (list(person?.lore).length || person?.trueName || person?.setupFacts?.isolated ? "" : person?.about), 400);

// A contact can acknowledge giving their word without repeating the name
// or detail they were trusted with. Test against existing private notes,
// never copy somebody else's notes into the speaker's prompt.
const terms = value => String(value ?? "").normalize("NFKC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const wordsIn = values => new Set(values.flatMap(terms).map(fold));
export const confidences = (person, who, keeps = "", venue = "", { said = "", published = "" } = {}) => {
  const people = [...list(person?.people), ...list(person?.archive)];
  const speaker = people.find(one => one.name === who);
  const ordinary = wordsIn([person?.name, person?.town, who, speaker?.is, speaker?.manner, speaker?.portrait]);
  const contacts = wordsIn(people.filter(visibleRecord).map(one => one.name));
  const place = wordsIn([venue]);
  const publicNames = wordsIn([said, published].flatMap(value => terms(value).filter(token => /^\p{Lu}\p{L}+/u.test(token) && !place.has(fold(token)))));
  const checks = [];
  const personal = [];
  const protect = (value, owner, ownNote = false) => {
    if (typeof value !== "string" || !value) return;
    const capital = token => /^\p{Lu}\p{L}+/u.test(token ?? "");
    let shareable = ownNote;
    for (const sentence of ends(value.replace(/\b(\p{Lu}\p{Ll}{0,2})\.(?=\s+\p{Lu})/gu, "$1"))) {
      const names = new Set();
      const subject = owner === who ? new Set() : wordsIn([owner]);
      const details = new Set();
      const tokens = terms(sentence);
      for (const [index, token] of tokens.entries()) {
        const key = fold(token);
        if (ordinary.has(key) || /^(?:professor|teacher|doctor|captain|officer|mister|mistress|mrs|ensure|ensures|ensured|upcoming)$/u.test(key)) continue;
        if (contacts.has(key)) { subject.add(key); continue; }
        // A lone capital can be a weekday. A first and last name or a
        // title followed by a name is stronger evidence.
        if (token.length > 2 && capital(token) && (capital(tokens[index - 1]) || capital(tokens[index + 1]))) names.add(key);
        if ((key.length >= 6 && !/^(?:promis|confiden|secret|between|anyone|anybody)/.test(key)) || /\p{N}/u.test(key)) details.add(key);
      }
      if (names.size || subject.size) shareable = false;
      checks.push(spoken => {
        const named = [...subject].some(name => spoken.has(name));
        if (owner !== who && !named) return false;
        // A person's name in the question or today's public reports is
        // no secret. Naming them still cannot authorise a private detail.
        const mentions = [...names].filter(name => spoken.has(name));
        if (mentions.some(name => !publicNames.has(name))) return true;
        const overlap = [...details].filter(word => spoken.has(word) && !(publicNames.has(word) && names.has(word)));
        if (overlap.some(word => named || mentions.length || /\p{N}{3}/u.test(word))) return true;
        return overlap.length >= 2 && overlap.some(word => !place.has(word));
      });
    }
    if (shareable) personal.push(value);
  };
  protect(keeps, who, true);
  for (const one of people) {
    protect(one.hides, one.name, one === speaker);
    for (const entry of list(one.own)) if (!visibleRecord(entry)) protect(entry.text, one.name);
    if (one.matter && !visibleRecord(one.matter)) protect(one.matter.text, one.name);
  }
  return {
    personal: personal.join(" "),
    reveals: (...lines) => {
      if (!checks.length || !lines.some(Boolean)) return false;
      return ends(lines.filter(Boolean).join(" ")).some(sentence => {
        const spoken = wordsIn([sentence]);
        return checks.some(check => check(spoken));
      });
    },
  };
};

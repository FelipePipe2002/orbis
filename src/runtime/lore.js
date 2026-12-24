/*! Open Historia — the story behind the player's person, and who knows it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lore.test.js
//
// "Is there a limit … i want to write for example lore about him, his family, secrets about his family … no one
// knows, only some people like Grindelwald himself, the minister at the time and Dumbledore" (a player,
// 2026-12-24). What they write is kept word for word, in passages; of each is set down who may know it
// (AI/personLore.js asks, the player corrects). Whoever tells a page is given the passages it has to do with, and
// beside each who knows it; whoever is talked with is given those that are theirs to know, and no word of the rest.
//
//   person.lore      [{ id, title, text, known: "all" | "some" | "none", who: [name], family }]
//   person.seems     what people take them for: the whole of it without its secrets
//   person.trueName  where they live under another name

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 200).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);

// So much can be written of somebody, all in all: some 6,000 tokens.
export const LORE_MOST = 24000;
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
export const normalizeLore = (raw) => list(raw).map((one) => {
  const known = KNOWN.includes(one?.known) ? one.known : "all";
  return { id: clean(one?.id, 60), title: clean(one?.title, 80), text: clean(one?.text, 1200), known, who: known === "some" ? names(one?.who) : [], family: known === "some" && one?.family === true };
}).filter((one) => one.id && one.text).slice(0, PASSAGES_MOST);

// Whether somebody knows a passage. (A family knows its own secrets; a name is the same by its last word, if there is one more to it.)
const isNamed = (who, name) => { const [a, b] = [fold(who), fold(name)]; return a === b || b.split(" ").includes(a) || a.split(" ").includes(b); };
export const knowsOf = (passage, one) => passage.known === "all" || (passage.known === "some" && ((passage.family && isFamily(one)) || passage.who.some((who) => isNamed(who, one?.name))));
export const loreKnownTo = (person, one) => list(person?.lore).filter((passage) => knowsOf(passage, one));
// Whether somebody knows who they really are: whoever knows a secret of theirs that has the name in it, and the family.
export const knowsTrueName = (person, one) => Boolean(person?.trueName) && (isFamily(one) || loreKnownTo(person, one).some((passage) => passage.known === "some"));

// What somebody says, with the name in it that they know: whoever does not know the real one cannot have said it. (Told that it was a
// secret, a small model had a teacher call the boy by it all the same.)
// `heard`: what the player's person has said to them; a name they named themselves can be spoken of.
export const asCalled = (person, one, said, heard = "") => {
  if (!person?.trueName || knowsTrueName(person, one) || String(heard).toLowerCase().includes(fold(person.trueName.trim().split(/\s+/).at(-1)))) return said;
  const [real, called] = [person.trueName, person.name].map((name) => name.trim().split(/\s+/));
  const swap = (value, from, to) => value.replace(new RegExp(`(?<![\\p{L}])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "giu"), to);
  let told = swap(String(said ?? ""), person.trueName, person.name);
  if (real.length > 1 && fold(real.at(-1)) !== fold(called.at(-1))) told = swap(told, real.at(-1), called.at(-1));
  if (fold(real[0]) !== fold(called[0])) told = swap(told, real[0], called[0]);
  return told;
};
// That somebody knows none of it, for a page they are in; nothing where they do, or there is nothing to know.
export const knowsNothing = (person, one) => {
  const secrets = list(person?.lore).filter((passage) => passage.known !== "all");
  if (!one || (!secrets.length && !person?.trueName) || secrets.some((passage) => knowsOf(passage, one)) || knowsTrueName(person, one)) return "";
  return ` ${one.name} knows no secret of ${person.name}, suspects none, and has only ever heard the name ${person.name}.`;
};

const keepers = (passage) => (passage.known === "none" ? "a secret: nobody knows it" : `a secret: known only to ${[passage.family ? "the family" : "", ...passage.who].filter(Boolean).join(", ") || "very few"}`);
// Passages as they are told to whoever writes the pages: [text], secrets marked.
export const loreTold = (passages) => list(passages).map((passage) => `- ${passage.known === "all" ? "" : `(${keepers(passage)}) `}${passage.text}`);
export const SECRETS_KEPT = "What is marked a secret is for you: nobody says it, guesses it, hints at it or acts as if they knew, but those named beside it, and they only alone with them: before others they too talk as if there were nothing, without a double meaning. What the player's person does because of it looks to everybody like something else.";
export const nameTold = (person) => (person?.trueName ? `Everybody calls them ${person.name}. Their real name is ${person.trueName}: a secret, which only the family and those who know of it use.` : "");

// So few that they are all told, without asking which has to do with it.
export const LORE_WHOLE = 2600;
export const isShortLore = (passages) => list(passages).reduce((all, one) => all + one.text.length, 0) <= LORE_WHOLE;
// What anybody can be told of them, who does not know them.
export const seemsOf = (person) => clean(person?.seems || (list(person?.lore).length || person?.trueName ? "" : person?.about), 400);

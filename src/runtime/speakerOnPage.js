/*! Orbis — identify a speaker by the name used on a page, AGPL-3.0-or-later (see LICENSE). */
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => String(value || "").normalize("NFKC").toLowerCase().replace(/’/gu, "'").replace(/\s+/gu, " ").trim();
const quote = value => value.replace(/[.*+?^$()|[\]{}\\]/gu, "\\$&");
const matches = (one, key) => fold(one.name).split(" ")[0] === key || list(one.aliases).some(alias => fold(alias) === key);

// A full speaker label or an explicit encounter can distinguish two
// people called Sam. A mention in somebody's speech cannot.
const present = (entry, choices, key) => {
  const lines = list(entry?.lines).filter(publicRecord);
  const speakers = [entry?.who, ...lines.filter(line => !line.me).map(line => line.who)].map(fold);
  const prose = [entry?.text, ...lines.filter(line => !line.who && !line.me).map(line => line.says)]
    .map(value => publicText(value).replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ")).join("\n");
  const text = fold(prose);
  // Two newcomers may share a first name even in a world without a
  // preset cast. These are candidates for disambiguation only.
  const labels = [entry?.who, ...lines.filter(line => !line.me).map(line => line.who),
    ...prose.match(/\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){1,3}/gu) || []];
  const all = [...choices];
  for (const name of labels) {
    if (fold(name).startsWith(key + " ") && !all.some(one => fold(one.name) === fold(name))) all.push({ name });
  }
  return all.filter(one => {
    const name = fold(one.name);
    if (speakers.includes(name)) return true;
    const full = "(?<![\\p{L}\\p{M}])" + quote(name) + "(?![\\p{L}\\p{M}])";
    return new RegExp("(?:(?:says|asks|replies|answers|you (?:meet|greet|speak to|talk to|sit (?:beside|next to))) " + full
      + "|" + full + ",? (?:says|asks|answers|replies|greets you|speaks to you|sits (?:beside|next to) you|introduces (?:himself|herself|themselves)))", "u").test(text);
  });
};

// Keep an unresolved tie distinct from a genuinely new name. A caller
// creating contacts must not turn two possible Sams into a third Sam.
export function possibleSpeakers(people, entry, who) {
  const key = fold(who);
  if (!key || !publicRecord(entry)) return [];
  const exact = people.filter(one => fold(one.name) === key);
  if (exact.length) return exact;
  const choices = people.filter(one => matches(one, key));
  const here = present(entry, choices, key);
  return here.length ? here : choices;
}

export function speakerOnPage(person, entry, who) {
  const active = list(person?.people);
  const key = fold(who);
  if (!key || !active.some(one => fold(one.name) === key || matches(one, key))) return "";
  const names = possibleSpeakers([...active, ...list(person?.archive)], entry, who);
  return names.length === 1 && active.includes(names[0]) && publicRecord(names[0]) ? names[0].name : "";
}

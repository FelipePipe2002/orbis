/*! Orbis — the item in someone's hand during a scene, AGPL-3.0-or-later (see LICENSE). */
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => publicText(value).normalize("NFKC").toLowerCase().replace(/’/gu, "'").trim();
const movement = /\b(picks? up|picked up|catches|catch|caught|grabs?|grabbed|snatches|snatch|takes?|took|retrieves?|holds?|held|holding|grips?|clutches|clutch|carries|carry|hands?(?: over)?|gives?|gave|passes?|returns?|throws?|tosses|drops?|places?|lets? go of|releases?|puts?)\b/gu;
const holding = /^(?:holds?|held|holding|grips?|clutches|clutch|carries|carry)$/u;
const release = /^(?:hands?(?: over)?|gives?|gave|passes?|returns?|throws?|tosses|drops?|places?|lets? go of|releases?|puts?)$/u;
const uncertain = /\b(?:not|cannot|never|will|may|might|could|should|would|if|unless|tries|try|asks?|wants?|refuses?|offers?|pretends?|claims?|says?)\b|n't\b|[?？]/u;

// Name an actor only when the text can distinguish them. A gesture in
// a named speaker's line supplies its own subject, spoken words do not.
function speakerOf(person, entry, lines) {
  const actors = new Set([person?.name, entry?.who, ...lines.map(line => line?.who),
    ...list(person?.people).map(one => one.name)].filter(Boolean).map(fold));
  const aliases = new Map();
  for (const name of actors) {
    if (!name.includes(" ") && [...actors].some(other => other !== name && other.split(" ").includes(name))) continue;
    for (const word of name.split(" ")) aliases.set(word, aliases.has(word) ? "" : name);
  }
  return (before, speaker) => {
    if (speaker) return aliases.get(fold(speaker)) || fold(speaker);
    const words = fold(before).split(/,|\b(?:and|but|while|then)\b/u).at(-1).trim();
    if (/^(?:you|i)$/u.test(words)) return fold(person?.name) || "you";
    if (/^(?:he|she|they|it)$/u.test(words)) return "";
    for (const name of actors) if ((" " + words).endsWith(" " + name)) return aliases.get(name) || name;
    const last = words.split(" ").at(-1);
    if (aliases.has(last)) return aliases.get(last);
    if (/^the [\p{L}-]+$/u.test(words)) return words;
    return /^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)?$/u.test(before.trim()) ? words : "";
  };
}

function actions(line) {
  const says = publicText(line.says);
  const body = line.me || line.who
    ? [...says.matchAll(/\*([^*]+)\*/gu)].map(match => match[1]).join(". ")
    : says.replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ");
  return (body.match(/[^.!?;]+[.!?;]*/gu) || []).filter(sentence => !uncertain.test(fold(sentence)));
}

// Only compare explicit observations of the same object. A visible
// transfer, drop or new pickup can explain a different holder. A
// challenge or an offer to give it back leaves the holder unchanged.
export function abruptTransfer(person, entry, lines, said = "") {
  const past = list(entry?.lines).length ? entry.lines : [{ says: entry?.text }];
  const now = list(lines).filter(publicRecord);
  const earlier = [...past.filter(publicRecord), ...(entry?.turned ? [{ says: entry.turned }] : []), ...(said ? [{ me: true, says: said }] : [])];
  const who = speakerOf(person, entry, [...earlier, ...now]);
  const hands = new Map();
  for (const line of [...earlier, ...now]) {
    const speaker = line.me ? person?.name || "you" : line.who;
    for (const sentence of actions(line)) {
      const body = fold(sentence);
      for (const match of body.matchAll(movement)) {
        const actor = who(sentence.trim().slice(0, match.index), speaker);
        const rest = body.slice(match.index + match[0].length).trim();
        if (/^(?:another|a different|a second|a new) /u.test(rest)) continue;
        const label = rest.replace(/^(?:back |over )?(?:you |me )?(?:the |an? )?/u, "")
          .split(/[^\p{L}\p{N}' -]| (?:up|back|over|down|out|away|in|on|by|from|to|into|and|with|while|before|under|for|against|at|aloft|above|toward|towards|beneath|between|as)\b/u)[0].trim();
        if (!label || label.split(" ").length > 4 || /^(?:door|line|rail|wall|ground|breath|hands?|head|arm|gaze)$/u.test(label)) continue;
        const pronoun = /^(?:it|this|that)$/u.test(label);
        const item = pronoun && hands.size === 1 ? hands.keys().next().value : label;
        if (release.test(match[1])) {
          if (!actor || actor === hands.get(item)) hands.delete(item);
          continue;
        }
        if (!actor && !holding.test(match[1])) hands.delete(item);
        if (!actor || (pronoun && hands.size !== 1)) continue;
        if (holding.test(match[1]) && now.includes(line) && hands.has(item) && actor !== hands.get(item)) return true;
        hands.set(item, actor);
      }
    }
  }
  return false;
}

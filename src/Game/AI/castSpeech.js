/*! Orbis — checking attributed speech against a dated profile, AGPL-3.0-or-later (see LICENSE). */
import { castNow, castOf, rolesAt, TRUSTED } from "../../runtime/castProfile.js";
import { confidences } from "../../runtime/lore.js";
import { addressFor } from "../../runtime/person.js";

const lower = value => String(value ?? "").toLowerCase().trim();
const escape = value => value.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&");
const colours = "black|white|brown|blond[e]?|silver|golden|red|green|blue|hazel|auburn|gr[ae]y";
const colourOf = (text, part) => lower(text).match(new RegExp("\\b(" + colours + ") " + part + "\\b"))?.[1]?.replace("grey", "gray").replace("blonde", "blond");
const guardian = /\b(?:raised|brought up|cared for|looked after) by (?:\w+ ){0,3}(?:grand\w+|aunt|uncle|foster \w+|guardian)\b/i;
const parentGivingConsent = /\b(?:will|would|can|could|must) my (?:parents|mother|father|mum|mom|dad) (?:say|think|let|sign|punish|allow)\b/i;
const parentInCharge = /\b(?:my (?:parents|mum|mom|dad|mother|father)|mum and dad|mom and dad) (?:would|will|are going to|have to|must|might|won't|wouldn't|need to|shall|can) (?:say|think|sign|allow|let|ground|punish|scold|give (?:me )?permission|be (?:angry|furious|upset))\b/i;

// A short, distinctive phrase may have only one long word. Match pairs
// in order without treating a common word shared with a public fact as a leak.
const terms = value => lower(value).match(/[\p{L}\p{N}]+/gu) ?? [];
const repeatsPhrase = (words, hidden, publicText) => {
  const spoken = terms(words).join(" ");
  const visible = terms(publicText).join(" ");
  return terms(hidden).some((word, index, all) => {
    if (!index || word.length < 4 || all[index - 1].length < 4 || word.length + all[index - 1].length < 12) return false;
    const phrase = all[index - 1] + " " + word;
    return spoken.includes(phrase) && !visible.includes(phrase);
  });
};

// Apply narrow contradictions to the speaker alone. A relative can still
// exist, be missed or be mentioned without being the child's guardian.
export function fitsCastSpeech(person, who, words, { life, date, storyNow, direct = false } = {}) {
  const one = castOf(life, who);
  if (!one || !date || !words) return true;
  const contact = person?.people?.find(other => other.name === one.name);
  const { about, keeps } = castNow(one, date, storyNow, life);
  const privateText = [keeps];
  if (!direct || !(contact?.feels >= TRUSTED)) privateText.push(castNow({ about: one.friends }, date, storyNow, life).about);
  if (privateText.some(text => text && (repeatsPhrase(words, text, about) || confidences(person, one.name, text).reveals(words)))) return false;
  const speech = words.replace(/\*[^*]*\*/g, " ").replaceAll("’", "'");
  if ((guardian.test(about) || (one.guardian && !/\b(?:parents?|mother|father|mum|dad)\b/i.test(one.guardian))) && (parentInCharge.test(speech) || parentGivingConsent.test(speech))) return false;
  for (const part of ["hair", "eyes"]) {
    const known = colourOf(one.appearance || about, part);
    const claimed = speech.match(new RegExp("\\bmy (?:" + colours + ") " + part + "\\b", "i"));
    if (known && claimed && colourOf(claimed[0], part) !== known) return false;
  }
  if (one.voice?.calls && person?.name) {
    const call = lower(addressFor(one, person.name));
    for (const part of new Set([person.name.split(" ")[0], person.name.split(" ").at(-1)])) {
      if (part.length < 2 || call.split(" ").includes(lower(part))) continue;
      if (new RegExp("(?:^|[.!?,] +|^(?:hello|hi|dear|listen|now|please) +)" + escape(part) + "(?= *[,!?.]|$)", "iu").test(speech.trim())) return false;
    }
  }
  if (one.roles?.length) {
    const allowed = rolesAt(life, one, date, storyNow);
    for (const role of one.roles) {
      if (!role.text || allowed.some(item => lower(item.text) === lower(role.text))) continue;
      if (new RegExp("\\b(?:I am|I'm|as) (?:the |a |an )?" + escape(role.text) + "(?!\\p{L})", "iu").test(speech)) return false;
    }
  }
  return true;
}

// Only check a quote with a named speaker directly beside it. Do not
// assign the narration or a neighbouring person's words to that speaker.
export function fitsCastQuotes(person, text, context) {
  if (!context?.life?.cast || !text) return true;
  const verb = "(?:says|asks|replies|whispers|adds|answers|calls out)";
  const name = "([\\p{Lu}][\\p{L}’'\\-]*(?: [\\p{Lu}][\\p{L}’'\\-]*){0,3})";
  const before = new RegExp(name + " " + verb + "[,:]?\\s*$", "u");
  const after = new RegExp("^\\s*[,—]?\\s*(?:" + name + " " + verb + "|" + verb + " " + name + ")", "u");
  for (const quote of text.matchAll(/[“"]([^”"\n]+)[”"]/gu)) {
    const right = text.slice(quote.index + quote[0].length).match(after);
    const who = (right?.[1] || right?.[2] || text.slice(0, quote.index).match(before)?.[1])?.replace(/^(?:Then|And|But|Now|When) /u, "");
    if (who && !fitsCastSpeech(person, who, quote[1], context)) return false;
  }
  return true;
}

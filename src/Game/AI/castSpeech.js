/*! Orbis — checking attributed speech against a dated profile, AGPL-3.0-or-later (see LICENSE). */
import { castNow, castOf, rolesAt, TRUSTED } from "../../runtime/castProfile.js";
import { confidences } from "../../runtime/lore.js";
import { addressFor } from "../../runtime/person.js";
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { conditionProblem } from "../../runtime/storyConditions.js";
import { discoveryFor } from "../../runtime/storyAudience.js";
import { missingMail } from "./personContact.js";

const lower = value => String(value ?? "").toLowerCase().trim();
const escape = value => value.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&");
const colours = "black|white|brown|blond[e]?|silver|golden|red|green|blue|hazel|auburn|gr[ae]y";
const colourOf = (text, part) => lower(text).match(new RegExp("\\b(" + colours + ") " + part + "\\b"))?.[1]?.replace("grey", "gray").replace("blonde", "blond");
const guardian = /\b(?:raised|brought up|cared for|looked after) by (?:\w+ ){0,3}(?:grand\w+|aunt|uncle|foster \w+|guardian)\b/i;
const parentGivingConsent = /\b(?:will|would|can|could|must) my (?:parents|mother|father|mum|mom|dad) (?:say|think|let|sign|punish|allow)\b/i;
const parentInCharge = /\b(?:my (?:parents|mum|mom|dad|mother|father)|mum and dad|mom and dad) (?:would|will|are going to|have to|must|might|won't|wouldn't|need to|shall|can) (?:say|think|sign|allow|let|ground|punish|scold|give (?:me )?permission|be (?:angry|furious|upset))\b/i;
// A guardian, an absence or living apart do not establish a death. Only
// contradict a current delivery when the active biography says so explicitly.
const parentsDead = /\b(?:both (?:of )?(?:(?:his|her|their|my) )?parents|(?:his|her|their|my) parents) (?:are (?:both )?(?:dead|deceased)|(?:both )?(?:died|passed away|were killed))\b/iu;
const sentByParent = /\bmy (?:father|mother|dad|mum|mom|parents) (?:(?:has|have|just|recently) )*(?:sent|sends?|mailed|mails?|posted|posts?) (?:(?:me|us|you) )?(?:this|that|these|it|a (?:letter|parcel|package|card))\b/iu;
const historical = /\b(?:remember\w*|recall\w*|inherited|inheritance|in (?:his|her|their) will|before (?:he|she|they|my \w+) (?:died|passed away)|when (?:I was|we were|he was|she was|they were)|back then|used to|ago|as a child|once|in \d{4})\b/iu;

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

// A model may know a famous storyline. Compare only dated announcements,
// never the private outline. A name on its own does not claim the event.
function futureNews(words, life, date) {
  const claims = String(words).split(/[.!;\n]+/u).filter(line => !/[?？]|\b(?:if|unless|might|could|will|would|not|never|whether)\b|n['’]t\b/iu.test(line));
  const termsOf = phrase => [...new Set(terms(phrase).filter(word => word.length > 2 && !/^(?:and|the|for|was|are|has|from|with|this|that|into|over|after|have|been|they|their|will)$/u.test(word))
    .map(word => word.replace(/(?:ed|es|s)$/u, "")))];
  const stories = Array.isArray(life?.story) ? life.story.filter(row => row?.public && row.headline && isGameDate(row.date)) : [];
  for (const point of stories) {
    if (compareGameDates(point.date, date) <= 0) continue;
    const news = termsOf(point.headline);
    if (news.length < 3) continue;
    const names = termsOf(Array.isArray(point.who) ? point.who.join(" ") : "");
    const action = news.find(word => !names.includes(word));
    for (const line of claims) {
      const said = termsOf(line);
      const shared = news.filter(term => said.includes(term));
      if (shared.length < 3 || !shared.includes(action)) continue;
      const earlier = stories.some(item => compareGameDates(item.date, date) <= 0 && shared.every(word => termsOf(item.headline).includes(word)));
      if (!earlier) return true;
    }
  }
  return false;
}

// Apply narrow contradictions to the speaker alone. A relative can still
// exist, be missed or be mentioned without being the child's guardian.
export function fitsCastSpeech(person, who, words, { life, date, storyNow, direct = false, venue = "", said = "", published = "" } = {}) {
  if (words && date && (conditionProblem(life, storyNow, date, words, who) || futureNews(words, life, date) || missingMail(person, who, words, date))) return false;
  const one = castOf(life, who);
  if (words && discoveryFor(person, one?.name || who, { life, date, storyNow, published, said }, words).reveals) return false;
  if (!one || !date || !words) return true;
  const contact = person?.people?.find(other => other.name === one.name);
  const { about, keeps } = castNow(one, date, storyNow, life);
  const privateText = [keeps];
  if (!direct || !(contact?.feels >= TRUSTED)) privateText.push(castNow({ about: one.friends }, date, storyNow, life).about);
  const known = direct ? { said, published } : {};
  const names = known.said?.match(/\p{Lu}\p{L}+(?: \p{Lu}\p{L}+)+/gu);
  const visible = [about, known.published, ...(names || [])].join(" ");
  if (privateText.some(text => text && (repeatsPhrase(words, text, visible) || confidences(person, one.name, text, direct ? venue : "", known).reveals(words)))) return false;
  const speech = words.replace(/\*[^*]*\*/g, " ").replaceAll("’", "'");
  if (sentByParent.test(speech) && !historical.test(speech)
    && parentsDead.test(castNow({ about: one.about }, date, storyNow, life).about)) return false;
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

// "Ari holds out the parcel. 'My mother sent this,' she says." Only
// resolve that pronoun with a single clear subject immediately before it.
const senderOf = (lead, tail, words) => {
  if (!sentByParent.test(words) || !/^\s*[,—]?\s*(?:he|she|they) (?:says?|adds?|repl(?:ies|y)|whispers?)\b/iu.test(tail)) return "";
  const previous = lead.trim().split(/(?<=[.!?])\s+|\n/u).at(-1);
  const actor = /^(?:Then |Now )?(\p{Lu}[\p{L}’'-]*(?: \p{Lu}[\p{L}’'-]*){0,3}) (.+)$/u.exec(previous);
  if (!actor || /[\p{Lu}“”"]|\b(?:he|she|they|someone|another)\b/u.test(actor[2]) || historical.test(previous)) return "";
  return actor[1];
};

// Only check a quote with an attributable speaker. Do not assign narration
// or a neighbouring person's words to that speaker.
export function fitsCastQuotes(person, text, context) {
  if (!context?.life?.cast || !text) return true;
  const verb = "(?:says|asks|replies|whispers|adds|answers|calls out)";
  const name = "([\\p{Lu}][\\p{L}’'\\-]*(?: [\\p{Lu}][\\p{L}’'\\-]*){0,3})";
  const before = new RegExp(name + " " + verb + "[,:]?\\s*$", "u");
  const after = new RegExp("^\\s*[,—]?\\s*(?:" + name + " " + verb + "|" + verb + " " + name + ")", "u");
  for (const quote of text.matchAll(/[“"]([^”"\n]+)[”"]/gu)) {
    const lead = text.slice(0, quote.index), tail = text.slice(quote.index + quote[0].length);
    const right = tail.match(after);
    const who = (right?.[1] || right?.[2] || lead.match(before)?.[1] || senderOf(lead, tail, quote[1])).replace(/^(?:Then|And|But|Now|When) /u, "");
    if (who && !fitsCastSpeech(person, who, quote[1], context)) return false;
  }
  return true;
}

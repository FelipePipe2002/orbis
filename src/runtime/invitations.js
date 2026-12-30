/*! Orbis — one-off invitations from a diary page or a conversation, AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, compareGameDates, isGameDate } from "./gameDates.js";
import { isPart, PARTS } from "./lifeClock.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { speakerOnPage } from "./speakerOnPage.js";
import { WEEKDAYS, weekdayAt } from "./week.js";

const list = value => Array.isArray(value) ? value : [];
const clean = value => publicText(value).replace(/[’]/gu, "'").replace(/\s+/gu, " ").trim();
const spoken = value => clean(value).replace(/\{[^}]*\}|\*[^*]*\*/gu, " ").trim();
// Step In also offers first-person actions such as “I take the pen and
// say yes”. Only the player's actual response can supply this consent.
const playerWords = value => {
  const words = spoken(value) || clean(value).replace(/^\*([^*]+)\*$/u, "$1");
  if (/^i (?:[^.?!]{1,100} and )?(?:say no|tell (?:her|him|them) no|decline)\b/iu.test(words)) return "No.";
  if (/^i (?:[^.?!]{1,100} and )?(?:say yes|tell (?:her|him|them) yes|accept|agree|nod in agreement)\b/iu.test(words)
    && !/\b(?:never|not|if|unless|maybe|perhaps|might|don't|won't|can't|wish|would|pretend|could|hesitate|refuse)\b/iu.test(words)) return "Yes. " + words;
  return words;
};
const request = /\b(?:meet (?:me|us|you|up|there|here|at|in|by)|join (?:me|us)|come (?:over|by|along|to)|see you|let's (?!(?:not|see|hope|think|pretend|imagine|wait|try)\b)\p{L}+|(?:can|could|shall|should|will) we (?:meet|study|train|work|play|practi[cs]e|have|grab|go|rehearse|get together)|(?:go|study|walk|run|eat|work|read|train|play|ride|travel|practi[cs]e|rehearse) together|(?:would you like|(?:do you )?want) to (?:meet|study|train|work|play|come|practi[cs]e|have|grab|go|rehearse|join)|(?:study|practi[cs]e|train|work|play|eat|have \w+) (?:with (?:me|us)|together))\b/iu;
const uncertain = /\b(?:perhaps|maybe|someday|sometime|one day|every|each|weekly|unless|if|don't|won't|can't|cannot|not going to|used to|wish|might)\b/iu;
const negative = /^(?:no\b(?! problem)|sorry\b|not (?:today|tonight|now|this|tomorrow)|maybe\b)|\b(?:decline|can't(?! wait)|cannot(?! wait)|won't|don't want to|another time|not sure|instead|rain check|have to cancel|call it off|(?:might|may) not (?:come|make it|be there)|(?:would |works? |be )better (?:at|on)|works? better)\b/iu;
const yes = /^(?:yes|yeah|yep|sure|absolutely|definitely|okay|ok|brilliant|perfect|agreed|great|of course|sounds (?:good|great)|that (?:works|sounds good)|count me in|see you|let's do (?:that|it)|i(?:'ll| will) (?:be there|come|join|meet|see)|i(?:'d| would) love to|i accept)\b/iu;
const agreed = value => !negative.test(value) && !/\b(?:if|might|maybe|perhaps|probably|sometime|someday|only when)\b/iu.test(value)
  && yes.test(value) && !/^(?:yes|sure|okay|ok)\s*\?/iu.test(value);
const duration = value => value.match(/\b(?:half an hour|an hour|\d+ (?:minutes|hours))\b/iu)?.[0] || "";
const timeOf = value => value.match(/\b(?:at|around|by)\s+(?:[01]?\d|2[0-3])(?::[0-5]\d)?(?:\s*[ap]\.?m\.?)?(?![\d:])|\b(?:at|around|by)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: o'clock)?\b/iu)?.[0].replace(/\.$/u, "") || "";
const partOf = value => {
  const word = value.match(/\b(?:morning|midday|noon|afternoon|evening|tonight|night|after dinner|after supper)\b/iu)?.[0]?.toLowerCase();
  if (word) return isPart(word) ? word : word === "noon" ? "midday" : "evening";
  const hour = timeOf(value).match(/(\d+)(?::\d+)?\s*([ap])?\.?m?/iu);
  if (!hour || !hour[2] && !hour[0].includes(":") && Number(hour[1]) <= 12) return "";
  const n = hour[2] ? Number(hour[1]) % 12 + (hour[2].toLowerCase() === "p" ? 12 : 0) : Number(hour[1]);
  return n < 12 ? "morning" : n < 14 ? "midday" : n < 18 ? "afternoon" : n < 22 ? "evening" : "night";
};
const when = (value, date) => {
  if (!isGameDate(date)) return "";
  if (/\b(?:day after tomorrow)\b/iu.test(value)) return addGameDays(date, 2);
  if (/\btomorrow\b/iu.test(value)) return addGameDays(date, 1);
  if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/iu.test(value)) return date;
  const day = WEEKDAYS.findIndex(word => new RegExp("\\b" + word + "\\b", "i").test(value));
  if (day >= 0) return addGameDays(date, (7 + day - weekdayAt(date)) % 7 || 7);
  const iso = value.match(/\b\d{4}-\d\d-\d\d\b/u)?.[0];
  return isGameDate(iso) && compareGameDates(iso, date) >= 0 ? iso : "";
};

// Resolve "there" from the immediate setting, never from a contact's home
// town or the map marker at the end of the round.
function place(value, before = "") {
  const venue = /\b(?:at|in|on(?= (?:the|our) )|by|near|outside|inside|under|beside|to(?= (?:the|our) )|towards?) ((?:the |our )?[\p{L}][\p{L}’'-]*(?: [\p{L}][\p{L}’'-]*){0,5})/giu;
  const find = words => [...words.replace(timeOf(words), " ").matchAll(venue)].map(match => match[1].split(/ (?:at|in|with|by|this|on|next|and|tonight|tomorrow|today|to|after|before|for|where|or|if|when|as|so|then|from)\b/iu)[0]
    .replace(/ (?:door|entrance|window)$/iu, "").trim()).filter(part => part && !/^(?:the |our )?(?:noon|morning|afternoon|evening|night|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|me|you|him|her|us|them|do|study|work|meet|play|join|bring|come|train|help|be|see)\b/iu.test(part)).at(-1);
  return find(value) || (/\b(?:there|here)\b/iu.test(value) ? find(before.slice(-180)) : "") || "";
}

export const invitationVenue = value => request.test(clean(value)) ? place(spoken(value)) : "";

// A specific group in the invitation belongs to that meeting. A wish to
// ask someone later is not evidence that the person will be there.
function company(person, entry, who, clause) {
  const names = new Set();
  for (const match of clause.matchAll(/\b(?:[Ww]ith|[Mm]e and|[Uu]s and|[Jj]oin) (\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)?)/gu)) {
    const name = speakerOnPage(person, entry, match[1]);
    if (name && name !== who && !person.people.find(one => one.name === name)?.animal) names.add(name);
  }
  return [...names].join(", ");
}

function proposal(person, who, value, date, entry, before = "") {
  const text = spoken(value);
  if (!who || !text || !request.test(text)) return null;
  const addressed = text.match(/^(\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?),\s/u)?.[1];
  if (addressed && ![person.name, person.name.split(" ")[0], who, who.split(" ")[0]].includes(addressed)
    && speakerOnPage(person, entry, addressed)) return null;
  const clause = text.split(/(?<=[.!?])\s+/u).find(s => request.test(s));
  if (uncertain.test(clause) || /\b(?:ask|tell|told|invite) \p{L}+ to meet\b/iu.test(clause)) return null;
  const extra = text.slice(text.indexOf(clause) + clause.length).trim().split(/(?<=[.!?])\s+/u)[0];
  const day = when(clause, date) || (/^(?:today|tonight|tomorrow|this (?:morning|afternoon|evening))\b/iu.test(extra) && when(extra, date));
  if (!day) return null;
  const where = place(clause, before) || (/\bhere\b/iu.test(clause) ? clean(entry.where) : "");
  const others = company(person, entry, who, clause);
  const proposalText = clause.split(/,? or (?:do|would|will|are) you\b/iu)[0].replace(/[?.,!]+$/u, "");
  const part = partOf(clause) || (!when(clause, date) && partOf(extra));
  const time = timeOf(clause) || duration(clause);
  if (/\bsee you\b/iu.test(clause) && !where && !time && !/\b(?:for|to)\b/iu.test(clause)) return null;
  return { who, date, day, scene: entry.id, text: proposalText.slice(0, 220), ...(others ? { others } : {}), ...(where ? { where } : {}), ...(part ? { part } : {}), ...(time ? { time } : {}), accepted: false, declined: false };
}

// Put the activity on the agenda rather than a question with two choices.
// Details supplied only in the answer are stored separately for the diary,
// the plan writer and the Actions list.
export function agreedText(offer) {
  const action = offer.text.replace(/^.*?\b(?:(?:would you like|(?:do you )?want) to|(?:can|could|shall|should|will) we|let's)\s+/iu, "")
    .replace(/\b(?:(?:me|us) and |with me|with us|me|us|you|together)\b/iu, "").replace(/\s+/gu, " ").trim();
  return action.replace(/^\p{L}/u, letter => letter.toUpperCase());
}

function clarified(offer, words) {
  const part = partOf(words);
  const time = timeOf(words) || duration(words);
  const where = place(words);
  return { ...offer, ...(where && !offer.where ? { where } : {}),
    ...(time && !offer.time ? { time } : {}), ...(part && !offer.part ? { part } : {}) };
}

function response(offer, words, date = offer.date) {
  if (negative.test(words)) return { ...offer, declined: true };
  if (!agreed(words)) return offer;
  const day = when(words.split(/[.?]/u)[0], date);
  if (day && day !== offer.day) return { ...offer, declined: true };
  const details = words.split(/[.?!]\s+/u).filter((phrase, index) => !index || request.test(phrase)
    || duration(phrase) || /^(?:at|in|by)\b/iu.test(phrase)).join(". ");
  return clarified({ ...offer, accepted: true }, details);
}

// The nearest named speaker can carry a quotation across a dialogue tag.
// A bystander mentioned inside the quotation is never its author.
function dialogue(person, entry, value) {
  const turns = [];
  const text = clean(value);
  let at = 0;
  let last = "";
  for (const match of text.matchAll(/“([^”]+)”|"([^"]+)"|«([^»]+)»/gu)) {
    const before = text.slice(0, match.index);
    const prefix = before.slice(at);
    at = match.index + match[0].length;
    const suffix = text.slice(at).split(/[“"«.!?]/u)[0].trim();
    const says = match[1] || match[2] || match[3];
    const me = /^,?\s*(?:you (?:say|ask|reply|answer|agree|promise)|(?:say|ask|reply|answer) you)\b/iu.test(suffix)
      || /\byou (?:say|ask|reply|answer|agree|promise)[,:\s]*$/iu.test(prefix);
    if (me) { turns.push({ narration: true, says }); last = ""; continue; }
    const listener = prefix.match(/\b(?:asks|tells|says to|calls to|whispers to|turns to) (\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)?)[,:\s]*$/u)?.[1]
      || suffix.match(/^(?:says|calls|whispers) \p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)? to (\p{Lu}[\p{L}'-]*)/u)?.[1];
    if (listener && ![person.name, person.name.split(" ")[0]].includes(listener)) { last = ""; continue; }
    const tag = suffix.match(/^,?\s*(?:says|asks|answers|replies|whispers|adds|calls) (\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)?)/u)?.[1]
      || suffix.match(/^,?\s*(\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)?) (?:says|asks|answers|replies|whispers|adds|calls)\b/u)?.[1];
    const nearby = [...prefix.matchAll(/\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)?/gu)].reverse()
      .map(hit => hit[0]).find(name => speakerOnPage(person, entry, name));
    const who = speakerOnPage(person, entry, tag || nearby || last || entry.who);
    if (who && !tag && last === who && turns.at(-1)?.who === who && !prefix.replace(/,?\s*(?:he|she|they) (?:says|asks|replies|answers|adds|whispers)[.,\s]*/iu, "").trim()) {
      turns.at(-1).says += " " + says;
    } else turns.push({ who, says, before });
    last = who;
  }
  return turns;
}

// A continuation can open on the speaker waiting for an answer. Do
// not carry an offer into an unrelated encounter later on the same day.
function carriedOffer(person, entry, lines) {
  if (entry.kind !== "next" || !lines.some(line => line.me && publicRecord(line))) return null;
  const diary = list(person.diary);
  const previous = diary[diary.findIndex(page => page.id === entry.id) - 1];
  if (!previous || previous.round !== entry.round || previous.date !== entry.date) return null;
  const first = lines.findIndex(line => line.me);
  const speaker = lines.slice(first + 1).find(line => line.who && !line.me && publicRecord(line))?.who || entry.who;
  const who = speakerOnPage(person, entry, speaker);
  if (!who || lines.slice(0, first).some(line => /[?]/u.test(line.says))) return null;
  const last = sceneProposals(person, previous, false).at(-1);
  return last?.who === who && !last.accepted && !last.declined ? { ...last, scene: entry.id } : null;
}

export function sceneProposals(person, entry, continuation = true) {
  if (!publicRecord(entry) || !entry.date || !entry.id || !["next", "opening", "story", "plan", "days", "people"].includes(entry.kind)) return [];
  const lines = list(entry.lines).length ? entry.lines : [{ says: entry.text }];
  let open = continuation && carriedOffer(person, entry, lines);
  if (!open && !lines.some(line => request.test(clean(line.says)))) return [];
  const turns = lines.filter(publicRecord).flatMap(line => line.me ? [{ me: true, says: line.says }]
    : line.who ? [{ who: speakerOnPage(person, entry, line.who), says: line.says }]
    : dialogue(person, entry, line.says));
  const offers = open ? [open] : [];
  let player = null;
  let answered = null;
  for (const turn of turns) {
    const words = turn.me ? playerWords(turn.says) : spoken(turn.says);
    if (turn.narration) { open = null; continue; }
    if (turn.me) {
      answered = null;
      if (open) {
        const addressed = words.match(/^(\p{Lu}[\p{L}'-]+),\s/u)?.[1];
        const target = addressed && speakerOnPage(person, entry, addressed);
        if (!target || target === open.who) {
          Object.assign(open, response(open, words.replace(target ? addressed + "," : "", "").trim()));
          if (open.accepted) answered = open;
        }
      }
      player = !open?.accepted && request.test(words) ? words : null;
      open = null;
      continue;
    }
    if (!turn.who || person.people?.find(one => one.name === turn.who)?.animal) {
      if (words.includes("?")) open = null;
      player = null;
      continue;
    }
    const next = proposal(person, turn.who, words, entry.date, entry, turn.before);
    if (answered?.who === turn.who) {
      const day = when(words, entry.date);
      if (negative.test(words) || (day && day !== answered.day && (next || timeOf(words)))) {
        Object.assign(answered, { accepted: false, declined: true });
      } else if (agreed(words) || request.test(words)) {
        Object.assign(answered, clarified(answered, words.split(/[?!]/u)[0]));
        answered = null;
        continue;
      }
      answered = null;
    }
    if (player && agreed(words)) {
      const offer = proposal(person, turn.who, player, entry.date, entry);
      if (offer && (!next || next.day === offer.day)) {
        offers.push(clarified({ ...offer, accepted: true }, words));
        player = null;
        continue;
      }
    }
    player = null;
    if (next) { offers.push(next); open = next; }
    else if (words.includes("?")) open = null;
  }
  return offers;
}

// Reconstruct outstanding offers from the visible record. This lets a
// take-back remove its answer without keeping a second copy of the scene.
export function pendingInvitations(person, date) {
  if (!isGameDate(date)) return [];
  const offers = new Map();
  const consider = offer => {
    if (!offer || compareGameDates(offer.date, date) > 0 || compareGameDates(offer.day, date) < 0) return;
    if (offer.day === date && offer.part && PARTS.indexOf(offer.part) < PARTS.indexOf(person.clock)) return;
    if (offer.accepted || offer.declined) offers.delete(offer.who);
    else offers.set(offer.who, offer);
  };
  for (const entry of list(person.diary).slice(-32)) {
    if (entry.dayKind === "appointment" && entry.date === date && publicRecord(entry)) offers.delete(entry.who);
    for (const offer of sceneProposals(person, entry)) consider(offer);
  }
  for (const one of list(person.people)) {
    if (!publicRecord(one) || one.animal) continue;
    const history = list(one.talk).filter(publicRecord);
    const last = history.at(-1);
    if (!last) continue;
    const open = offers.get(one.name);
    if (open && history.some(line => line.me && line.date && compareGameDates(line.date, open.date) >= 0
      && (agreed(playerWords(line.text)) || negative.test(playerWords(line.text))))) offers.delete(one.name);
    if (!last.me && !last.declined && (!open || compareGameDates(last.date, open.date) >= 0)) {
      consider(proposal(person, one.name, last.text, last.date, { id: "chat-" + last.date, who: one.name }));
    }
  }
  return [...offers.values()].filter(offer => !list(person.agreed).some(one => one.who === offer.who && one.day === offer.day));
}
export const pendingInvitation = (person, who, date) => pendingInvitations(person, date).find(one => one.who === who) ?? null;

export function meetingDetails(value) {
  return Object.fromEntries(["where", "part", "time", "others", "scene"].flatMap(key => {
    const field = typeof value?.[key] === "string" ? value[key].trim() : "";
    return field && (key !== "part" || isPart(field)) ? [[key, field.slice(0, key === "scene" ? 160 : 100)]] : [];
  }));
}

export function sceneAgreements(person, entry, date) {
  const accepted = sceneProposals(person, entry).filter(one => one.accepted && compareGameDates(one.day, date) >= 0);
  if (!accepted.length) return person.agreed;
  const result = [...person.agreed];
  for (const offer of accepted) {
    if (result.some(one => one.who === offer.who && one.day === offer.day && (one.scene === entry.id || one.text === offer.text))) continue;
    result.push({ id: "scene-" + date + "-" + result.length + "-" + entry.id, date, who: offer.who, day: offer.day,
      text: agreedText(offer), ...meetingDetails(offer) });
  }
  return result;
}

// A chat may answer an invitation on the page just read. The model's
// summary is secondary to the actual exchange, including its source day.
export function talkAgreement(person, other, said, reply, date) {
  const offered = pendingInvitation(person, other.name, date);
  const words = playerWords(said);
  const answer = spoken(reply.says);
  if (reply.declined || negative.test(answer) || negative.test(words) || reply.meeting) return null;
  if (offered) {
    const taken = response(offered, words, date);
    if (taken.accepted) {
      const whenAnswered = when(answer, date);
      if (whenAnswered && whenAnswered !== taken.day && (request.test(answer) || timeOf(answer))) return null;
      const { scene: _, ...details } = meetingDetails(request.test(answer) ? clarified(taken, answer) : taken);
      return { day: taken.day, text: agreedText(taken), ...details };
    }
  }
  const player = proposal(person, other.name, words, date, { who: other.name });
  if (player && agreed(answer) && !uncertain.test(answer)) {
    const day = when(answer, date);
    if (day && day !== player.day) return null;
    return { day: player.day, text: reply.agreed?.text || agreedText(player), ...meetingDetails(clarified(player, answer)) };
  }
  // A new invitation from the speaker still awaits the player. A casual
  // wish with no date cannot acquire one from a generated summary.
  if (proposal(person, other.name, answer, date, { who: other.name }) || (request.test(words) && uncertain.test(words))) return null;
  return reply.agreed;
}

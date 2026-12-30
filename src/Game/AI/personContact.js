/*! Orbis — where a conversation takes place, AGPL-3.0-or-later (see LICENSE). */
import { asPublic } from "../../runtime/lore.js";
import { isFar, pointOf } from "../../runtime/lifeWorld.js";
import { possibleSpeakers } from "../../runtime/speakerOnPage.js";
import { publicRecord, publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { compareGameDates } from "../../runtime/gameDates.js";

const fold = s => String(s || "").trim().toLowerCase();
export const namesOf = one => [one.name, ...(one.aliases || [])].map(fold).filter(Boolean);
export const spoken = entry => (entry?.lines || []).filter(line => visibleRecord(line) && line.who && !line.me);
// The ending is on the page too. Someone can arrive after the last line
// the player wrote and before the next page begins.
export const ending = entry => visibleRecord(entry) ? entry.turned : "";
export const evidence = entry => [entry?.text, ...(entry?.lines || []).filter(line => visibleRecord(line) && !line.who && !line.me).map(line => line.says), ending(entry)]
  .filter(Boolean).join("\n").replace(/“[^”]*”|"[^"]*"|«[^»]*»|「[^」]*」/gu, " ");

// A plan can use more than one channel. Only apply postal interruptions
// to the part sent through the post, and keep a separate call or visit.
export const otherRoute = words => /\b(?:in person|face.to.face|hand.deliver|by hand|phone|telephone|e-?mail|video call|radio)\b/iu.test(words);
export const postalText = words => String(words || "").split(/[.!?;\n]|\b(?:and|but|then)\s+(?=(?:(?:then|I|you) )?(?:call|mail|write|send|post|deliver|phone|radio|meet|visit|e-?mail|hand))\b/iu)
  .filter(part => !otherRoute(part) && /\b(?:send\b[^.!?]{1,100}\bby|post|mail|write to|letter|parcel|postcard|envelope|courier)\b/iu.test(part)).join(" ");
export const byPost = words => Boolean(postalText(words));
export const receipt = words => !otherRoute(words) && !/\b(?:no|not|never|without|wait(?:s|ing)? for|hopes?|if|might|could|would|old|last week|await(?:s|ing)?|yet to)\b|n['’]t\b/iu.test(words)
  && /\b(?:(?:reply|response|answer|letter|postcard|message) (?:comes?|arrives?|came|arrived|returns?|from)|(?:writes?|wrote) back|repl(?:ies|ied) by (?:letter|post|mail)|(?:get|receive)s? (?:a|the) (?:reply|answer)|(?:receive[sd]?|reads?|opens?|gets?|got) (?:your|the) (?:letter|note|envelope|parcel|postcard|drawing))\b/iu.test(words);

// Reopening a route permits new correspondence. It does not retroactively
// give a correspondent knowledge of the earlier undelivered message.
export function missingMail(person, name, words, date) {
  if (!name || !/\b(?:i (?:received|read|opened|got|answered|replied to)|thanks? (?:you )?for) (?:your|the) (?:letter|envelope|parcel|postcard)\b/iu.test(words)
    || /\b(?:never|not|if|old|previous|earlier|just handed|in person|by hand)\b|n['’]t\b/iu.test(words)) return false;
  for (const page of list(person?.diary).slice().reverse()) {
    if (!publicRecord(page) || !page.date || date && compareGameDates(page.date, date) > 0) continue;
    if (list(page.unanswered).includes(name)) return true;
    if (page.who === name && /\b(?:letter|envelope|mail|postcard|parcel)\b/iu.test([page.plan, evidence(page)].join(" "))) return false;
  }
  return false;
}

// A speaker or a person seen acting on this page. Cast indexes also match
// aliases in dialogue, memories, a letter or a denial that someone is here.
const acts = /^(?:is (?:here|beside you|standing|seated)|steps|stands|sits|waits|approaches|walks|kneels|leans|enter(?:s|ed)|arriv(?:es|ed)|appear(?:s|ed)(?! to\b)|nods|greets|hands|takes|points|opens|looks|asks|says|whispers|replies|calls out|se acerca|está aquí|entra|dice|pregunta|dit|demande|steht|sagt)\b/iu;
const observed = /(?:^|\s)(?:(?:you|i|we) (?:meet|see|face|greet|sit beside|stand beside|run into|turn to)|(?:says|asks|replies|whispers|calls out|dice|pregunta|dit|sagt))\s*$/iu;
const hearsay = /\b(?:imagine|dream|remember|heard|hear about|think|wonder|recall|if|hope|rumour|rumor|letter|newspaper|yesterday|ago|picture|photograph)\b/iu;
const reported = /\b(?:announc(?:es|ed|ement)|report(?:s|ed)?|according to|headline|broadcast|article|flashback|memory|earlier|last (?:night|week|month|year)|letter|postcard|telegram|e-?mail|phone|on the line|recording)\b/iu;
const attribution = /^\s*(?:says|asks|replies|answers|adds|whispers|calls out|dice|pregunta|dit|demande|sagt)\s*$/iu;
export const actsHere = (entry, one, { acting = false, page = false } = {}) => {
  const aliases = namesOf(one);
  if (aliases.includes(fold(entry?.who)) || spoken(entry).some(line => aliases.includes(fold(line.who)))) return true;
  const withoutStops = value => value.replace(/\b(Mr|Mrs|Ms|Dr|Prof)\.(?=\s)/giu, "$1");
  const names = aliases.map(withoutStops);
  const prose = withoutStops(evidence(entry));
  return prose.split(/[\n.!?。！？]+/u).some(sentence => {
    if ((page && reported.test(sentence)) || hearsay.test(acting ? sentence.replace(/\bletter\b/giu, "") : sentence)) return false;
    // "Before you could leave, the captain arrived." The first clause
    // is uncertain, but the arrival is a fact.
    // A brief description can separate an animal's name from its movement.
    const narration = acting && one.animal ? sentence.replace(/,\s+(?:a|an|the) [^,;]{1,100},\s+/giu, " ") : sentence;
    return narration.split(/[,;]+/u).some(clause => {
      if (/\b(?:would|might|could)\b/iu.test(clause)) return false;
      const original = " " + clause.trim().replace(/[^\p{L}\p{N}'’-]+/gu, " ") + " ";
      const words = original.toLowerCase();
      return names.some(name => {
        const at = words.indexOf(" " + name + " ");
        if (at < 0) return false;
        // A surname alone is insufficient when a different given name
        // precedes it. Full names and authored titles still match directly.
        if (page && name !== names[0] && !name.includes(" ") && /\p{Lu}[\p{L}'’-]*$/u.test(original.slice(0, at))) return false;
        const verb = words.slice(at + name.length + 2);
        if (page && attribution.test(words.slice(0, at))) return true;
        // A visitor can see a silent patient without the patient doing anything.
        if (acting) return !/^is (?:here|beside you)\b/u.test(verb) &&
          (acts.test(verb) || /^(?:begins|starts|jumps|runs|launches|answers|agrees|refuses|speaks|writes|sends|joins|smiles|waves|responds)\b/u.test(verb)
            || (one.animal && /^(?:bats|leaps|pounces|follows|climbs|crawls|flies|hops|swims|licks|scratches|sniffs|nuzzles|growls|barks|hisses)\b/u.test(verb)));
        return acts.test(verb) || observed.test(words.slice(0, at));
      });
    });
  });
};

const key = value => String(value || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const list = value => Array.isArray(value) ? value : [];
const speakers = (entry, person, life, narration) => {
  const known = [...list(person.people), ...list(person.archive), ...Object.values(life?.cast ?? {})];
  const people = [...new Map(known.filter(publicRecord).map(other => [key(other.name), other])).values()];
  const labels = [entry.who, ...spoken(entry).map(line => line.who)];
  const here = new Set(labels.filter(Boolean).flatMap(who => {
    const choices = possibleSpeakers(people, entry, who);
    return choices.length === 1 ? [choices[0].name] : [];
  }));
  // A page can end with an invitation before it has structured speakers.
  // Check the actual narration, excluding words said by someone else.
  const lower = fold(narration);
  for (const one of people) {
    if (here.has(one.name) || !namesOf(one).some(name => lower.includes(name))) continue;
    const aliases = list(one.aliases).filter(name => lower.includes(fold(name)) && possibleSpeakers(people, entry, name).length === 1);
    if (actsHere({ text: narration }, { name: one.name, aliases }, { page: true })) here.add(one.name);
  }
  return [...here];
};

const sceneVenue = (entry, life) => {
  const id = entry.id?.replace(/^story-/u, "");
  const scheduled = pointOf(life, id) || list(life?.scenes).find(scene => id === "scene-" + scene.id + "-" + entry.date);
  const seen = entry.text?.match(/\byou (?:sit|stand|wait|are|meet|gather) (?:in|at|inside) ((?:the )?[\p{L} '-]{2,70}?)(?=[,.!?]| with | and | beside |$)/iu)?.[1];
  return publicText(entry.where || scheduled?.where || seen).trim().slice(0, 100);
};

// A shared town, an invitation and an old conversation are not evidence
// of a current visit. The latest scene must put this person here today.
export function talkSetting(person, one, { life, date, storyNow, letters, entry } = {}) {
  const page = entry || date && list(person.diary).findLast(item => item.date === date && item.kind !== "heard"
    && item.kind !== "news" && (item.text || item.lines?.length));
  const visible = publicRecord(page) && list(page.lines).every(publicRecord) && !page.alone;
  const narration = visible && publicText(evidence(page));
  const names = visible && (entry || page.you || page.who || page.lines?.length) ? speakers(page, person, life, narration) : [];
  const participating = entry ? visible && (names.length || page.who) : names.includes(one?.name);
  const distance = participating && narration && /\b(?:(?:on|over) the (?:phone|radio|line)|by (?:phone|letter|post|mail)|video call|(?:letter|call|message) (?:from|to|arrives)|writes? in (?:a|the|her|his|their) (?:letter|note))\b/iu.test(narration);
  const moved = page?.at && person.place && (page.at.lng !== person.place.lng || page.at.lat !== person.place.lat);
  const together = Boolean(participating && !distance && (entry || !moved));
  const remote = !together && Boolean(distance || letters || one?.away || one?.far || (one && life && date && isFar(life, person, one, date, storyNow)));
  const mail = remote && (letters || life?.letters) || "";
  const venue = together ? asPublic(person, sceneVenue(page, life)) : "";
  const guide = together
    ? "This conversation is face to face" + (venue ? " at " + venue : "") + ". Make arrangements directly. Do not suggest sending a message to someone here or back to this same room. An invitation to another person does not confirm their attendance."
    : remote ? "This exchange is at a distance. Keep plans for later separate from what can happen now. Neither person can see the other or hand anything over." : "";
  return { together, remote, letters: mail, venue, guide, delivery: life?.letters || "", here: together ? names : [] };
}

// Reject a needless trip back to the room, not ordinary correspondence
// with someone elsewhere or instructions for after the conversation.
export function wrongInvitation(text, setting) {
  if (!setting?.together || !text) return false;
  const room = key(setting.venue).replace(/^the /u, "").split(/ (?:of|in|and) /u)[0];
  const method = key(setting.delivery).split(" ").filter(word => word.length > 2 && !["the", "via"].includes(word));
  return text.split(/[.!?;\n]/u).some(sentence => {
    const line = key(sentence);
    if (/\b(?:later|tomorrow|next week|after (?:we|you|i) leave|when (?:we|you|i) get home|no need|don t|do not|instead of|already|yesterday)\b/u.test(line)) return false;
    const send = /\b(?:send|post|mail|dispatch|write|deliver)\b(.+)/u.exec(line)?.[1];
    if (!send || !(/\b(?:letter|note|invitation|message|postcard|courier|messenger|email|mail|post)\b/u.test(send)
      || method.some(word => (send + " ").includes(" " + word + " ")))) return false;
    const target = send.split(/\bto (?:the )?/u).at(-1).trim();
    return /^ (?:me|you) /u.test(send) || /^(?:me|you|this room|this very room|here)\b/u.test(target)
      || Boolean(room && (target + " ").startsWith(room + " "))
      || list(setting.here).some(name => (target + " ").startsWith(key(name) + " "));
  });
}

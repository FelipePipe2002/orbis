/*! Orbis — the people present in a scene, AGPL-3.0-or-later (see LICENSE). */
import { fitsCastQuotes, fitsCastSpeech } from "./castSpeech.js";
import { castNamed, castOf, isFar, isLost, termAt } from "../../runtime/lifeWorld.js";
import { asPublic } from "../../runtime/lore.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";

const fold = s => String(s || "").trim().toLowerCase();
const namesOf = one => [one.name, ...(one.aliases || [])].map(fold).filter(Boolean);
const spoken = entry => (entry?.lines || []).filter(line => visibleRecord(line) && line.who && !line.me);
// The ending is on the page too. Someone can arrive after the last line
// the player wrote and before the next page begins.
const ending = entry => visibleRecord(entry) ? entry.turned : "";
const evidence = entry => [entry?.text, ...(entry?.lines || []).filter(line => visibleRecord(line) && !line.who && !line.me).map(line => line.says), ending(entry)]
  .filter(Boolean).join("\n").replace(/“[^”]*”|"[^"]*"|«[^»]*»|「[^」]*」/gu, " ");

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
    return sentence.split(/[,;]+/u).some(clause => {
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
          (acts.test(verb) || /^(?:begins|starts|jumps|runs|launches|answers|agrees|refuses|speaks|writes|sends|joins|smiles|waves|responds)\b/u.test(verb));
        return acts.test(verb) || observed.test(words.slice(0, at));
      });
    });
  });
};

// castNamed deliberately leaves out the missing. Check their actual aliases
// here, including unacquainted cast, without treating a report as a visit.
export const absentOnPage = (person, entry, life, storyNow) => {
  if (!entry?.date || !life?.cast) return false;
  const cast = Object.values(life.cast);
  return cast.some(one => {
    if (one.name === person?.name) return false;
    const lost = (one.gone?.length || one.from || one.born) && isLost(life, person, one, entry.date, storyNow);
    // A classmate isn't at home with the player by default. A specific
    // meeting, a family member or a visit already on the page can put them there.
    if (!lost) {
      if (!entry.text || !one.school?.length || !life.stages?.place || !person?.entered || termAt(life, person, entry.date)) return false;
      const contact = person.people?.find(other => other.name === one.name) ?? one;
      if (!isFar(life, person, contact, entry.date, storyNow)) return false;
      if (entry.told && castNamed(life, entry.told, entry.date, storyNow).includes(one) && !/\b(?:letter|by post|elsewhere|far away|by phone)\b/iu.test(entry.told)) return false;
      if (person.diary?.some(page => page.date === entry.date && actsHere(page, one))) return false;
    }
    // The event itself can show someone leaving. Don't decide its outcome
    // before the player has finished that scene.
    if (lost && one.gone?.some(span => span.from === entry.date && span.by && storyNow?.open === span.by)) return false;
    const others = [...cast, ...(person?.people ?? [])].filter(other => other.name !== one.name);
    const aliases = (one.aliases ?? []).filter(alias => !others.some(other =>
      namesOf(other).includes(fold(alias)) || fold(other.name).split(" ").includes(fold(alias))));
    const actor = { name: one.name, aliases };
    if (lost) return actsHere(entry, actor, { acting: true, page: true });
    // Test each sentence. A memory in one does not explain a guest in the next.
    return entry.text.split(/(?<=[.!?])\s+/u).some(text =>
      !/\b(?:writ(?:es|ten)|in (?:her|his|their|the) note|by post|on the phone|on screen|over the radio)\b/iu.test(text)
      && actsHere({ text }, actor, { acting: true, page: true }));
  });
};

export const sceneCast = (life, entry, date, storyNow) => {
  if (!life?.cast) return [];
  const present = new Set();
  const lines = [entry?.who, ...spoken(entry).map(line => line.who), ...evidence(entry).split("\n")];
  for (const line of lines.filter(Boolean)) {
    for (const one of castNamed(life, line, date, storyNow)) if (actsHere(entry, one)) present.add(one);
  }
  return [...present];
};

// The wider simulation keeps the full news. A conversation gets local
// context and current conditions without a list of distant people.
const relevantSentences = (text, life, date, storyNow, relevant) => String(text || "").split(/(?<=[.!?。！？])\s+/u)
  .filter(line => castNamed(life, line, date, storyNow).every(relevant)).join(" ");
export const sceneFacts = (facts, life, person, date, storyNow) => {
  if (!life?.cast || !facts) return facts;
  const latest = person?.diary?.findLast(visibleRecord);
  const entry = !latest || latest.kind === "start" ? { text: person?.opening } : latest.date === date ? latest : null;
  return relevantSentences(facts, life, date, storyNow, one => fold(one.name) === fold(person?.name) || actsHere(entry, one));
};

// Retrieval can bring back a true passage precisely because it mentions a
// famous person. Keep the other facts without making that person the plot.
export const sceneLore = (lore, life, entry, words = "") => {
  if (!life?.cast || !lore.length) return lore;
  const relevant = new Set(castNamed(life, words, entry.date));
  return lore.flatMap(passage => {
    const text = relevantSentences(passage.text, life, entry.date, null, one => relevant.has(one) || actsHere(entry, one));
    return text ? [{ ...passage, text }] : [];
  });
};

// The ordinary two-pass writer returns free dialogue without reply.name.
// Only an introduction in that speaker's own words counts as a meeting.
const declares = /(?:^|[.!?,;]\s+)(?:[Mm]y name is|[Cc]all me|[Tt]hey call me|[Nn]ame['’]s|I am|I['’]m|[Mm]e llamo|[Mm]eu nome é|[Jj]e m['’]appelle|[Ii]ch heiße|[Mm]i chiamo|Меня зовут)\s+(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,3})(?=[.,!?;…]|$)/u;
const introducedName = line => {
  if (!line.who || line.who === "-" || line.me) return "";
  const said = String(line.says || "").replace(/\*[^*]*\*/gu, "").trim();
  const name = declares.exec(said)?.[1] || "";
  return /^(?:Sorry|Alone|Here|Fine|Lost|Afraid|Ready|Safe|Nobody|Home|Tomorrow|OK|Okay|The|Not)$/iu.test(name) ? "" : name;
};
export const introduction = (person, lines) => {
  for (const line of lines) {
    const name = introducedName(line);
    if (!name || name.length > 50 || fold(name) === fold(person.name) || asPublic(person, name) !== name) continue;
    const known = person.people || [];
    if (known.some(one => fold(one.name) === fold(line.who) || fold(one.name) === fold(name) || fold(one.name).split(" ")[0] === fold(name))) continue;
    const was = line.who !== name ? line.who : "";
    return { name, is: was ? was.replace(/^The /, "the ").replace(/^A /, "a ") : "somebody they have met", ...(was ? { was } : {}) };
  }
  return null;
};
export const namedLines = (lines, met) => !met?.was ? lines
  : lines.map(line => fold(line.who) === fold(met.was) ? { ...line, who: met.name } : line);

// In a scripted world, an unrelated cast member needs an actual way into
// the scene. Ordinary locals are still free to arrive and introduce themselves.
export const fitsScene = (lines, person, entry, { life, storyNow, near = [], there = [], absent = [], away = [], said = "", wish = "" } = {}) => {
  const barred = new Set([...absent, ...away].map(fold));
  const allowed = new Set([...near, ...there.map(one => one.name)].map(fold));
  const date = entry?.date;
  const requested = castNamed(life, wish, date, storyNow);
  const narration = lines.filter(line => !line.who || line.who === "-").map(line => line.says).join("\n");
  if (absentOnPage(person, { text: narration, date, told: [entry?.text, wish, said].join(" ") }, life, storyNow) || !fitsCastQuotes(person, narration, { life, date, storyNow })) return false;
  if (lines.some(line => !line.me && line.who && !fitsCastSpeech(person, line.who, line.says, { life, date, storyNow }))) return false;
  const witnesses = sceneCast(life, { text: narration }, date, storyNow);
  const actors = [...lines.map(line => line.who), ...lines.map(introducedName), ...witnesses.map(one => one.name)].filter(name => name && name !== "-");
  for (const name of actors) {
    if (fold(name) === fold(person.name)) continue;
    const one = castOf(life, name);
    if (one && date && isLost(life, person, one, date, storyNow)) return false;
    if (barred.has(fold(name)) || (one && namesOf(one).some(alias => barred.has(alias)))) return false;
    if (!one || allowed.has(fold(one.name)) || actsHere(entry, one) || requested.includes(one)) continue;
    const friend = person.people?.find(other => namesOf(one).includes(fold(other.name)));
    if (friend && !friend.far && !friend.away) continue;
    if (!actsHere({ text: said }, one)) return false;
  }
  if (!life?.cast) return true;
  // Background news is no reason for a stranger to be searching for a
  // missing person here. An established search or a player request stands.
  const search = /\b(?:(?:look|search|hunt)(?:ing|ed|s)? for|seek(?:s|ing)?|sought|track(?:ing)? down|vanished|disappeared|(?:gone|went|is|was|a) missing|(?:must|to|help me) find|have you seen|busc(?:o|amos|ando)|en busca de|procuro|cherch(?:e|ons)|suche|cercando)\b/iu;
  const claims = lines.map(line => String(line.says || ""));
  // A search often spans turns or sentences ("He disappeared. His
  // name is ..."). Check the whole answer, even if it only adds a name.
  if (![...claims, ...spoken(entry).map(line => line.says)].some(line => search.test(line))) return true;
  const mentioned = new Set([entry?.text, ending(entry), ...(entry?.lines || []).map(line => line.says), said, wish].flatMap(line => castNamed(life, line, date, storyNow)));
  return claims.every(line => castNamed(life, line, date, storyNow).every(one => mentioned.has(one) || allowed.has(fold(one.name))));
};

// Reactions depend on what this person can actually see or has heard.
export const reactionsTo = person => [
  "World history and news are background. A name in them supplies no visitor, disappearance, mission or motive. A person mentioned in conversation is not necessarily here.",
  "Continue from the last moment on the page. A person who left or was led away cannot act, hear or answer here unless a plausible return or a way to communicate is shown first. This holds even for someone listed in the cast or present at the start.",
  person.age > 0 && person.age < 18
    ? "When an adult discovers a child alone, hurt or in unusual circumstances, let that discovery change their priorities. Use simple words the child understands. Show a concrete response about safety or care before resuming an unrelated errand. A gesture or reassurance alone is not a response to long neglect. Respect existing caregivers and do not decide the child's answer."
    : "A discovery about someone's circumstances or vulnerability should change what a witness does next.",
  "People act from their own duties, limits, fears and interests. They may refuse, exploit, help or leave for a concrete reason. Let the player decide how to respond.",
].join(" ");

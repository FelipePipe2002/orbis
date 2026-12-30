/*! Open Historia — non-speaking animals in generated scenes. AGPL-3.0-or-later (see LICENSE). */
import { animalCast, animalPassage, descriptive, sceneOf } from "./animalIdentity.js";

// Check what was written before ordinary speech cleanup removes quotation
// marks, joins lines or throws away a sentence.
const key = value => String(value ?? "").trim().toLowerCase();
const names = one => [one.name, ...(Array.isArray(one.aliases) ? one.aliases : [])].filter(Boolean);

export const silentNames = (person, cast = [], event) => {
  const known = animalCast([...(person?.people ?? []), ...(person?.archive ?? []), ...cast.filter(Boolean)], [event]);
  const spoken = new Set(known.filter(one => one.speaks === true || one.animal === false).flatMap(names).map(key));
  const others = new Set([person?.name, ...known.filter(one => !one.animal || spoken.has(key(one.name))).flatMap(names)].filter(Boolean).map(name => key(name).split(" ")[0]));
  const mute = new Set();
  for (const one of known) {
    if (!one.animal || spoken.has(key(one.name))) continue;
    for (const name of names(one)) if (!spoken.has(key(name)) && (name === one.name || !others.has(key(name)))) mute.add(name);
  }
  // A shortened name is safe only if it cannot also mean a human.
  for (const name of [...mute]) {
    const first = name.split(" ")[0];
    if (first.length > 1 && !descriptive(name) && !others.has(key(first))) mute.add(first);
  }
  return [...mute];
};

export const sceneMutes = (mute, life, event) => {
  const scene = sceneOf(event);
  if (!scene) return mute;
  const locals = Object.values(life?.cast ?? {}).filter(one => one.requiredIn?.includes(scene));
  if (!locals.length) return mute;
  const speakers = new Set(locals.filter(one => !one.animal || one.speaks).flatMap(names).filter(descriptive).map(key));
  return [...new Set([...mute.filter(name => !speakers.has(key(name))), ...silentNames(null, locals, event)])];
};

export const ANIMAL_TURN = "Write only one short, visible animal action or natural sound between a single pair of asterisks. No words, quotes, thoughts, promises, messages or speaking for anyone.";
export const animalTurn = value => {
  const raw = String(value ?? "").trim();
  const inside = /^\*([^*\r\n]{1,240})\*$/u.exec(raw)?.[1].trim();
  if (!inside || !/\p{L}/u.test(inside) || /[“”"«»「」『』:：¿?？]/u.test(inside)) return "";
  if (/(?:^|[^\p{L}])(?:I|we|yes|no|hello|thanks|okay|sure|agrees?|promises?|says?|said|asks?|repl(?:y|ies)|whispers?|tells?|answers?|talks?|speaks?)(?!\p{L})/iu.test(inside)) return "";
  return raw;
};

const attribution = "(?:says?|said|asks?|asked|repl(?:y|ies|ied)|answers?|answered|whispers?|whispered|mutters?|muttered|adds?|added|calls?|called|shouts?|shouted|speaks?|spoke|tells?|told|dice|dijo|pregunta|preguntó|responde|respondió|dit|demande|répond|sagt|sagte|diz|disse|говорит|сказал[аи]?)";
const escaped = value => value.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
// The player is addressed as "you". In a visit with only silent
// companions, a third-person quote cannot be the player's reply.
const third = "(?:he|she|it|él|ella|il|elle|er|sie|ele|ela|он|она|оно)";
const speaker = "(?:" + third + "\\s+" + attribution + "|" + attribution + "\\s+" + third + ")";
const thirdPersonQuote = new RegExp("[”»\"’」』—–][, .!?…]*\\s*" + speaker + "(?!\\p{L})|(?<!\\p{L})" + speaker + "[, :：]*[“«\"‘「『]", "iu");
// A mixed scene may also contain a parent, a speaking device or the words
// on a letter. Require a nearby antecedent for a quote credited to "it".
const itSays = new RegExp("[“«\"]([^”»\"\\n]+)[”»\"][, .!?…]*\\s*(?:it\\s+" + attribution + "|" + attribution + "\\s+it)\\b|\\bit\\s+" + attribution + "[, :]*[“«\"]", "giu");
const speakingObject = /\b(?:letter|note|message|screen|recording|phone|radio|speaker|device|intercom)\s+(?:reads?|says?|speaks?|rings?|lights?|flashes|sounds?|crackles?|announces?|starts?|plays?|turns?|comes?|shows?|displays?)\b/iu;
const anonymousSpeech = (text, mute) => {
  const labels = mute.filter(descriptive);
  if (!labels.length) return false;
  const subject = new RegExp("(?<!\\p{L})(?:" + labels.map(escaped).join("|") + ")\\s+\\p{L}+(?!\\p{L})", "iu");
  for (const match of text.matchAll(itSays)) {
    const before = text.slice(0, match.index).trim().replace(/[.!?]+$/u, "").split(/[.!?\n]/u).at(-1);
    if (subject.test(before) && !speakingObject.test(before)) return true;
  }
  return false;
};
export const animalSpeech = (value, mute, silentVisit = false) => {
  if (!value || (!mute.length && !silentVisit)) return false;
  const text = String(value).replace(/\*\*/g, "").replace(/^[\t >#-]+/gm, "");
  if (silentVisit && thirdPersonQuote.test(text)) return true;
  if (!mute.length) return false;
  const name = "(?<![\\p{L}\\p{N}])(?:" + mute.map(escaped).join("|") + ")(?![\\p{L}\\p{N}])";
  const verb = attribution + "(?!\\p{L})";
  // “Wait,” says Pip. Pip whispers, “Wait.” Pip: Wait. A person speaking
  // to Pip, or Pip answering with a movement, is not a line spoken by Pip.
  const direct = new RegExp("(?:^|\\n)\\s*" + name + "\\s*[:：]\\s*([^\\r\\n]+)", "gimu");
  for (const line of text.matchAll(direct)) if (!animalTurn(line[1])) return true;
  const tag = new RegExp("(?:[”»\"’」』—–][, .!?…]*\\s*" + verb + "\\s+" + name + "(?!['’]s\\s+\\p{L})"
    + "|" + name + "\\s+(?:\\p{L}+ly\\s+)?" + verb + "(?!\\s+(?:with|by|in|nothing)\\b)"
    + "|" + name + "\\s+\\p{L}+[,：:]\\s*[“«\"「『])", "iu");
  return tag.test(text) || anonymousSpeech(text, mute);
};

export const animalInScene = (page, mute) => {
  if (!mute.length || !page) return false;
  const lines = [page.scene, page.talk].filter(Array.isArray).flat();
  if (page.by && page.line) lines.push({ who: page.by, says: page.line });
  return lines.some(line => mute.some(name => key(name) === key(line?.who)) && key(line?.says) && !animalTurn(line.says))
    || [page.opens, page.story, page.then, page.closes, page.comes, page.moment, page.stand, page.letter, ...lines.flatMap(line => [line?.says, line?.does])]
      .some(text => animalSpeech(text, mute));
};

// A batch can have a good page on either side of the one that needs
// rewriting. Retain their original positions and never ask for them twice.
export const fillMissing = async (events, accepted, ask) => {
  const pages = [];
  for (const event of events) {
    const kept = accepted.find(page => page.nr === event.nr);
    const page = kept ?? await ask(event, pages);
    if (page) pages.push(page);
  }
  return pages;
};

// The structured fallback calls its first page in each group plan1,
// act1, etc., even when that page originally had a different number.
export const animalSafeStories = async (pages, mute, ask, animals, life) => {
  const answer = await ask(pages);
  if (!answer || (!mute.length && !animals && !life?.cast)) return answer;
  const rejected = async (page, item) => animalInScene(page, sceneMutes(mute, life, item))
    || (page && animals && !await animals.accepts(animalPassage(page), item));
  const result = { ...answer };
  for (const [group, prefix] of [["plans", "plan"], ["acts", "act"], ["points", "story"], ["news", "news"], ["ordinary", "days"]]) {
    const single = group === "ordinary";
    const members = single ? [pages.ordinary] : pages[group] ?? [];
    for (const [index, item] of members.entries()) {
      const key = single ? prefix : prefix + (index + 1);
      if (!item || !await rejected(answer[key], item)) continue;
      const retry = await ask({ [group]: single ? item : [item] });
      const replacement = retry?.[single ? prefix : prefix + "1"];
      if (await rejected(replacement, item)) delete result[key];
      else result[key] = replacement;
    }
  }
  return result;
};

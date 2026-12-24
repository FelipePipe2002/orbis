/*! Open Historia — what goes on in the country and the world, as it reaches ordinary days © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personTimes.test.js
//
// A player's country was at war and cut off by a blockade, and in the life lived
// there nobody ever said a word of it (2026-12-24). "It should not be only war …
// small events like a treaty the character might not notice and that is right,
// unless he is a diplomat, but things that are more important like wars, the
// country defaulting or hyperinflation could affect him and that should appear in
// his life" (the player).
//
// So once the world has moved, whatever is going on is gathered (mattersOf: wars,
// figures out of the ordinary, unrest, the events at home and the great ones
// abroad), and the model says of each what somebody there notices who reads no
// paper, and only then how far it reaches. What changes ordinary days is given
// its signs, stays with the life until it is over (runtime/person.js withTimes),
// and shows in its pages, talks, purse and mood. What does not is left to the
// question of whom it reaches by their work (personRequest.js buildNewsRequest).

import { CALLED_UP, TOUCHES, hash } from "../../runtime/person.js";
import { diffGameDays, formatGameDateReadable } from "../../runtime/gameDates.js";
import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_TIMES_TASK = "personTimes";
export const PERSON_SIGNS_TASK = "personSigns";

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 400).toLowerCase();
const MATTERS_MOST = 11;
// How long what happened before a life began, or before this was asked, is still looked at.
const LOOK_BACK = 45;

// Everything that could weigh on life there: [{ id, title, about, since, event? }], what is lived with already first.
// `least`: how far it reaches at the least, by the game's own figures; `most`, at the most: what the world's log holds for a small
// thing is no more than talk (a check of customs papers had "changed ordinary days"). `figures`: { inflation, unemployment, growth, debt }, in per cent; `forces`: those at home whose patience is known.
export const mattersOf = ({ times = [], country = "", events = [], wars = [], figures = {}, forces = [], since = "", date = "" } = {}) => {
  const own = fold(country);
  const from = since || date;
  const recent = list(events).filter((event) => text(event?.title) && (since ? (diffGameDays(since, event.date) ?? 0) >= 0 : (diffGameDays(event.date, date) ?? 0) <= LOOK_BACK));
  const told = (event) => `${text(event.date, 20)}: ${text(event.title, 140)}. ${text(event.description, 260)}`;
  const mine = (war) => [...list(war.sideA), ...list(war.sideB)].some((side) => fold(side) === own);
  const found = [];
  const taken = new Set();
  for (const war of list(wars).filter((one) => mine(one) && ["active", "ceasefire"].includes(text(one.status)))) {
    const about = list(events).filter((event) => event.warId === war.id || (war.title && fold(event.title).includes(fold(war.title)))).slice(-3);
    about.forEach((event) => taken.add(event.id));
    const against = list(list(war.sideA).some((side) => fold(side) === own) ? war.sideB : war.sideA).join(", ");
    // (Named here: a blockade by China near the islands was "the Falklands War".)
    found.push({ id: `war:${war.id}`, name: `The war with ${against}`, least: text(war.status) === "ceasefire" ? 1 : 2, title: `${country} is at war with ${against}`, since: text(war.startedDate, 20), about: `${text(war.status) === "ceasefire" ? "The guns are silent for now. " : ""}${about.map(told).join(" ")}` });
  }
  const { inflation = null, unemployment = null, growth = null } = figures;
  // One matter, whatever is wrong with it: asked of prices, work and growth one by one, it was three crises.
  const wrong = [
    inflation !== null && inflation >= 25 ? `prices rise by ${Math.round(inflation)}% a year${inflation >= 200 ? ", and money loses its worth from one week to the next" : ""}` : "",
    unemployment !== null && unemployment >= 14 ? `${Math.round(unemployment)} in a hundred have no work` : "", growth !== null && growth <= -3 ? `the economy shrinks by ${Math.abs(Math.round(growth))}% a year` : "",
  ].filter(Boolean);
  if (wrong.length) found.push({ id: "economy", title: `In ${country} ${wrong.join("; ")}`, since: "", about: "", least: inflation >= 200 || unemployment >= 30 ? 3 : inflation >= 60 || unemployment >= 20 ? 2 : 1 });
  const street = list(forces).find((force) => force.kind === "street");
  if (street && street.patience < 22) found.push({ id: "street", title: "The streets have lost patience with the government", since: "", about: text(street.because || street.wants, 260) });
  const rest = recent.filter((event) => !taken.has(event.id));
  const home = rest.filter((event) => own && (event.playerRelated === true || fold(`${event.title} ${event.description}`).includes(own)));
  const great = rest.filter((event) => !home.includes(event) && (event.importance === "major" || event.notable));
  const asMatter = (event) => ({ ...(home.includes(event) ? {} : { abroad: true }), id: `event:${event.id || event.title}`, title: text(event.title, 160), since: text(event.date, 20), about: text(event.description, 300), event, ...(event.importance === "major" || event.notable ? {} : { most: 1 }) });
  // What is lived with is looked at again, with what has happened since; one that is found anew keeps its place.
  const kept = list(times).map((time) => ({ ...(found.find((one) => one.id === time.id) ?? { id: time.id, title: time.title, since: time.since, about: /^(?:war:|economy$|street$)/.test(time.id) ? "Nothing is heard of it any more: it has passed." : "Nothing new has been heard of it since.", ...(time.level < 2 ? { most: 1 } : {}) }), time }));
  const fresh = found.filter((one) => !kept.some((other) => other.id === one.id));
  const room = Math.max(3, MATTERS_MOST - kept.length - fresh.length);
  const events_ = [...home.slice(-Math.ceil(room * 0.6)), ...great.slice(-Math.floor(room * 0.4))].sort((a, b) => (diffGameDays(b.date, a.date) ?? 0)).map(asMatter);
  return [...kept, ...fresh, ...events_].slice(0, MATTERS_MOST).map((one) => ({ ...one, from }));
};

const REACH = Object.freeze({
  none: "nobody notices who does not deal with such things", talk: "people speak of it and live as before", days: "ordinary days are no longer as they were for many people there", all: "it turns everybody's life upside down",
});
const OVER = "it is over, or hardly felt any more";
const LEVEL_OF = Object.freeze({ [REACH.none]: 0, [REACH.talk]: 1, [REACH.days]: 2, [REACH.all]: 3 });

export const buildTimesRequest = (matters, { town = "", country = "", date = "", rules = "", language = "" } = {}) => {
  const place = [text(town, 60), text(country, 80)].filter(Boolean).join(", ");
  return {
    tool: { name: "submit_times", description: `What people in ${place} notice of each thing.`, schema: record(Object.fromEntries(matters.map((matter, index) => [`matter${index + 1}`, record({
      // (Asked at once how far it reached, everything was talked of and nothing felt.)
      seen: words(3, 170, `What an ordinary household in ${place} finds different by now because of it, who reads no news: what is missing or dear, who is without work or gone, what is closed, forbidden or feared. "Nothing" where there is nothing: most things in the news change no household.`),
      reach: pick([...Object.values(REACH), ...(matter.time ? [OVER] : [])], "How far it reaches, by that."),
      name: words(3, 44, `What one calls it at a counter there, in two to five plain words${language && fold(language) !== "english" ? ` of ${text(language, 40)}` : ", in English"}.`),
    })]))) },
    systemPrompt: [
      `You know how ordinary people in ${place} live. The news of the country and the world lies before you, and you say what of it arrives in their homes, and what does not.`, worldLine({ country, date, rules }),
      "A treaty, a summit, a visit, a statement, a sworn-in president abroad or a war between others changes nothing at home, unless something people there need comes from it. A war of their own country, a siege, a money that melts, a state that cannot pay, an epidemic, a disaster nearby, a coup or a curfew does. What is far from the town arrives there late and weaker.", inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: matters.map((matter, index) => `matter${index + 1}. ${matter.title}${matter.since ? ` (since ${formatGameDateReadable(matter.since, "D MMMM") || matter.since})` : ""}. ${matter.about}${matter.time ? ` Until now people there called it "${matter.time.name}", and ${Object.values(REACH)[matter.time.level]}.` : ""}`).join("\n\n"),
  };
};
// [{ id, title, name, since, level, seen, was, event? }]: `was`, how far it reached before; 0 where it is new. What reaches nobody
// and never did is left out.
export const readTimes = (answer, matters, { language = "" } = {}) => matters.flatMap((matter, index) => {
  const one = answer?.[`matter${index + 1}`];
  if (!one) return matter.time ? [{ ...matter.time, was: matter.time.level }] : [];
  const seen = whole(one.seen, 170, 200);
  const level = Math.max(matter.least ?? 0, Math.min(matter.most ?? 3, /^nothing\b/i.test(seen) ? Math.min(1, LEVEL_OF[one.reach] ?? 0) : LEVEL_OF[one.reach] ?? 0));
  const was = matter.time?.level ?? 0;
  if (!level && !was) return [];
  return [{ id: matter.id, title: matter.title, name: (/^(?:english)?$/i.test(text(language, 40)) && matter.name) || text(one.name, 60).replace(/^["“”']+|["“”'.]+$/g, "").replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()) || matter.title, since: matter.since || matter.from, level, seen: /^nothing\b/i.test(seen) ? "" : seen, was, signs: matter.time?.signs ?? [], ...(matter.time?.signed ? { signed: matter.time.signed } : {}), ...(matter.time?.them ? { them: matter.time.them } : {}), ...(matter.event ? { event: matter.event } : {}), ...(matter.abroad ? { abroad: true } : {}) }];
});

// What happens far away and is said to change ordinary days is asked about once more, alone: among ten others, a bombing in Kyiv
// had taken the rice off the tables of Tandil.
export const PERSON_AFAR_TASK = "personAfar";
const AFAR = Object.freeze({ no: "no: it would not know that anything had happened", hardly: "hardly: a few things cost a little more", yes: "yes, plainly: what everybody there needs is missing, forbidden, dangerous or twice as dear because of it" });
export const farAway = (times) => times.filter((time) => time.abroad && time.level >= 2 && !time.was);
export const buildAfarRequest = (far, { town = "", country = "", date = "", rules = "" } = {}) => ({
  tool: { name: "submit_afar", description: "Whether it is felt there.", schema: record(Object.fromEntries(far.map((time, index) => [`event${index + 1}`, record({
    way: words(5, 120, `By what way it could reach a household in ${[town, country].filter(Boolean).join(", ")}: what goods, people, illness or law come from there to here. "None" where there is none.`), felt: pick(Object.values(AFAR)),
  })]))) },
  systemPrompt: `You know what the people of ${[town, country].filter(Boolean).join(", ")} live from. ${worldLine({ country, date, rules })} Would a household there that never hears of the event see a difference at its own table, at work or in the street within the month? A battle or a bombing between others is not felt; a sea route that closes and leaves no fuel, a world-wide illness or a crash of the world's banks is.`,
  userMessage: far.map((time, index) => `event${index + 1}. ${time.title}. ${text(time.event?.description, 260)}`).join("\n\n"),
});
export const readAfar = (answer, times) => { const far = farAway(times); return times.map((time) => (far.includes(time) && answer?.[`event${far.indexOf(time) + 1}`]?.felt !== AFAR.yes ? { ...time, level: 1 } : time)); };


// What it looks like from day to day, and what it is to this one person: for what has begun to change ordinary days, or changes
// them more or less than before. `drafts`: whether the army may call them up now (the game's dice).
// Where one sees it: four of them for each, by the dice. (Left to it, every sign was "at the corner shop", "on the main street".)
const CORNERS = Object.freeze(["what is on the shelves, or is not", "a workplace, and somebody who is sent home from it or kept longer", "the street after dark", "a kitchen, and what is cooked now", "a school", "a queue, and what it is for", "somebody who is packing, or has gone", "a hospital or a chemist's", "a wall, a window or a notice on a door", "how one gets to work now", "an old thing that is used again", "what the neighbours do for each other, or no more"]);
const cornersOf = (time, date) => { const at = Math.floor(hash(`${time.id}:${date}:corners`) * CORNERS.length); return [0, 5, 10].map((by) => CORNERS[(at + by) % CORNERS.length]); };
export const buildSignsRequest = (person, changed, { country = "", date = "", facts = "", rules = "", drafts = false, language = "" } = {}) => ({
  tool: { name: "submit_signs", description: "How it shows from day to day.", schema: record(Object.fromEntries(changed.map((time, index) => [`time${index + 1}`, record({
    signs: record(Object.fromEntries(cornersOf(time, date).map((corner, at) => [`sign${at + 1}`, words(25, 170, `What anybody can see of it in ${text(person.town, 60) || "their town"}: ${corner}. Strangers and neighbours, never ${person.name} or their family. One plain sentence of at most twenty words, with a true detail.`)]))),
    them: words(20, 230, `What is different in an ordinary week of ${person.name} by it: a thing that is dearer, missing, later, longer or forbidden, at work or at table. At most twenty-five words. Nothing they or their family would have to decide: nobody has moved, sold, left or lost their work.`),
    does: pick([...Object.keys(TOUCHES), ...(drafts && time.id.startsWith("war:") ? [CALLED_UP] : [])], `What it does to the purse of ${person.name}.`),
  }, text(time.name, 60))]))) },
  systemPrompt: [
    `You know how people live in ${[person.town, country].filter(Boolean).join(", ")}, and see how what goes on in the world changes their days.`, worldLine({ country, date, facts, rules }),
    `[${person.name}]\n${[person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.lives ? `Home: ${person.lives}` : ""].filter(Boolean).join(" ")}`,
    "Small and exact, as somebody tells it who stood there: no headlines, no speeches, nothing about hope or fear. No sums of money.", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: changed.map((time, index) => `time${index + 1}. ${time.name}: ${time.title}. ${time.seen}${time.was ? ` It ${time.level > time.was ? "has become worse than it was" : time.level < time.was ? "has eased, but is not over" : "has lasted for weeks, and people have found ways to live with it"}.` : " It has just begun to be felt."}`).join("\n\n"),
});
export const readSigns = (answer, changed, { date = "" } = {}) => changed.map((time, index) => {
  const one = answer?.[`time${index + 1}`];
  const signs = Object.values(one?.signs ?? {}).map((sign) => whole(sign, 170, 200)).filter(Boolean);
  return { ...time, ...(signs.length ? { signs, signed: date } : {}), ...(text(one?.them) ? { them: whole(one.them, 230, 260) } : {}), ...(one?.does in TOUCHES || one?.does === CALLED_UP ? { does: one.does } : {}) };
});
// (What only passes needs no signs. What stays is seen in other things after some weeks: people get used to a queue.)
const WORN_DAYS = 18;
export const needsSigns = (time, date = "") => time.level >= 2 && (time.level !== time.was || Boolean(time.signed && date && (diffGameDays(time.signed, date) ?? 0) >= WORN_DAYS));
export const hasChanged = (time) => (time.level >= 2 && time.level !== time.was) || (time.was >= 2 && time.level < 2);

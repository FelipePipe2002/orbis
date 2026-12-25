/*! Open Historia — one person's days as one chain of events © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personChain.test.js
//
// "Check another game … that has really good events so you can compare to ours" (a player, 2026-12-25). There, the days of a boy at his
// new school were one chain: whom he had met on the train sat beside him at dinner, a boast grew from one page to the next, his
// father's carved knight stood on the shelf and turned its head, and the last page asked him something. Here every page was asked for by
// itself and knew nothing of the others, so nothing ever came back.
//
// So the days are laid out first, by the game (`layDays`): how many events, on which day and at what hour, which of them are certain (what
// came of a plan, who comes and why, what the scenario's story brings), and what goes into those between: somebody of an earlier page, a
// thing of their own, what they are bad at. Then they are told a few at a time, each with the pages before it in view. (Asked to plan them
// itself, the 35B took a minute for a list in which dinner came before the train; asked only to write, it wrote.)
import { addGameDays, compareGameDates } from "../../runtime/gameDates.js";
import { nameTold } from "../../runtime/lore.js";
import { feelingWord, inTheirWords, splitWords } from "../../runtime/person.js";
import { describeSkills } from "../../runtime/skills.js";
import { readCould } from "./personDeeds.js";
import { dayName, inLanguage, pick, record, spoken, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_PAGES_TASK = "personPages";
export const PERSON_LEFT_TASK = "personLeft";

const list = (value) => (Array.isArray(value) ? value : []);
const EVENTS_MOST = 12;
export const LOOSE_MOST = 5;
export const PERSON_IDEAS_TASK = "personIdeas";
export const PAGES_AT_ONCE = 3;

// How many events a stretch of days has: a day is not one page, and a month not thirty.
export const eventsFor = (days, given = 0) => Math.min(EVENTS_MOST, Math.max(given + (days <= 1 ? 2 : days <= 7 ? 3 : 4), days < 1 ? 2 : days <= 1 ? 5 : days <= 3 ? 7 : days <= 10 ? 8 : days <= 45 ? 9 : 11));

// Who they are, for whoever writes to "you".
const whoTold = (person) => [
  `[The player: ${person.name}, always "you", also where a note has the name]`, nameTold(person),
  [person.age ? `${person.age} years old.` : "", person.work ? `${person.work}.` : "", person.term ? `Lives now at ${person.term.lives || person.term.town}.` : person.lives ? `Home: ${person.lives}.` : "", list(person.sheet).map((line) => `${line.key}: ${line.value}.`).join(" "), person.trouble ? `On their mind: ${person.trouble}` : ""].filter(Boolean).join(" "),
  inTheirWords(person, 2200),
  describeSkills(person.skills).length ? `What they can do, as others would see it (never told as a level or a number):\n${describeSkills(person.skills).slice(0, 14).join("\n")}` : "",
].filter(Boolean).join("\n");
const castTold = (person, others) => {
  const known = person.people.map((one) => `- ${one.name}, ${one.is}: ${feelingWord(one.feels)}.${one.manner ? ` ${text(one.manner, 130)}` : ""}${one.voice?.way ? ` Speaks ${text(one.voice.way, 90)}.` : ""}${one.animal ? " An animal: it does not say a word." : ""}${one.far ? " Somewhere else in these days: writes at most." : ""}`);
  const rest = others.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${text(one.manner, 130)}` : ""}${one.says ? ` Speaks ${text(one.says, 90)}.` : ""}`);
  return [known.length ? `[Whom you know]\n${known.join("\n")}` : "", rest.length ? `[Who else is there; you have not met them, or hardly]\n${rest.join("\n")}` : ""].filter(Boolean).join("\n\n");
};

// ---- What is certain ------------------------------------------------------------------------------------

const wordsOnly = (value) => splitWords(value).filter(({ kind }) => kind !== "note").map(({ kind, text: said }) => (kind === "does" ? `*${said}*` : said)).join(" ").trim();
const notesOf = (value) => splitWords(value).filter(({ kind }) => kind === "note").map(({ text: said }) => said).join("; ");
const ENDS = Object.freeze({ done: "It comes off.", "done in part": "It comes off in part: you have something of it, and it is seen what is still missing.", "under way": "It is begun, and is not finished in these days.", "turned down": "It does not come off this time; but it brings something else, a thing found, a word, a way that is open.", impossible: "It cannot be; but it brings something else, a thing found, a word, a way that is open." });
const setOutTo = (plan) => `${plan.pursuit ? "What you began earlier comes back" : "You have set out to do this, in your own words"}: “${wordsOnly(plan.pursuit ? plan.origin : plan.text)}” ${plan.tell ? `So you want it told: ${text(plan.tell, 300)} ` : ""}${notesOf(plan.text) ? `This has come true, wholly: ${plan.so || notesOf(plan.text)} ` : ""}${plan.hangs ? `It goes up to the moment on which it hangs, and how it ends is not known.` : `What comes of it: ${plan.comes} ${ENDS[plan.went] ?? ""}`}`;
const isOf = (person, who) => list(person.people).find((one) => one.name === who)?.is ?? "";
// The player's own name is "you" in every note: where it stood, the pages told of an Elliot.
export const toYou = (told, { name }) => {
  const plain = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const own = [name, name.split(" ")[0]].filter((one) => one.length > 1).map(plain).join("|");
  if (!own) return String(told ?? "");
  return String(told ?? "").replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${own})(['’]s)?(?![\\p{L}\\p{N}])`, "gu"), (_, of) => (of ? "your" : "you")).replace(/(^|[.!?…] )(you)(?=[ r])/g, (_, gap) => `${gap}You`);
};
// What these days have to tell, each as a note: [{ id, kind, date, told, hour?, index }]. (`id` finds the way back: chainTold.)
export const beatsOf = (person, { plans = [], acts = [], news = [], points = [], letters = [] } = {}) => [
  ...letters.map((one, index) => ({ id: `o${index}`, date: one.date, told: `Word comes from ${one.who}${isOf(person, one.who) ? `, ${isOf(person, one.who)}` : ""}, by letter or as people there send word; you read it in the middle of something else, and some of it stands on the page: “${text(one.message, 300)}”` })),
  ...points.map((point, index) => ({ id: `s${index}`, date: point.date, ...(HOUR_OF[point.part] !== undefined ? { hour: HOUR_OF[point.part] } : {}), told: `${point.where ? `${text(point.where, 120)}. ` : ""}${point.joined ? `It happens to ${list(point.who).filter((who) => who !== person.name).slice(0, 4).join(", ")}, and you are beside them: what they have found, hold or are asked stays theirs. ` : point.near === "mine" ? "" : "You are there, or near: "}${text(point.sight || point.seen, 900)}${point.near === "mine" && point.opens && !point.holds ? ` ${text(point.opens, 400)}` : ""}${point.settled ? ` And so it is settled: ${point.settled}` : ""}${point.plan ? ` ${setOutTo(point.plan)}` : ""}` })),
  ...plans.map((plan, index) => ({ id: `p${index}`, date: plan.date, ...(plan.begins && plan.first ? { first: plan.first, begins: `You have set out to do this, in your own words: “${wordsOnly(plan.pursuit ? plan.origin : plan.text)}” This is the first try, and no more than that: ${plan.begins}` } : {}), told: `${setOutTo(plan)}${plan.who ? ` It is mostly with ${plan.who}.` : ""}` })),
  ...acts.map((act, index) => ({ id: `a${index}`, date: act.date, told: `${act.who}${isOf(person, act.who) ? `, ${isOf(person, act.who)},` : ""} ${act.because ? `is let down by you. ${act.because}` : act.letter ? `is somewhere else, and a letter comes from there, ${text(act.letter, 60)}: some of it is read, in their own words.` : "comes to you of their own accord, in the middle of something else."} It is about ${act.own ? `this, which has happened to them: ${act.own}` : `${act.about || "what they want"}${act.open ? `: “${text(act.open, 200)}”` : /^what this person wants/.test(act.about ?? "") ? `: ${text(list(person.people).find((one) => one.name === act.who)?.wants, 140)}` : ""}`}.${act.times ? ` What goes on there shows in it: ${act.times}` : ""}${act.back ? ` Something old between you is touched: ${act.back.text}` : ""}` })),
  ...news.map((piece, index) => ({ id: `n${index}`, date: piece.date, told: piece.time ? `${piece.time.level < 2 ? `It is over, or nearly: ${piece.time.name}. What was missing or closed is there again, bit by bit.` : `It is seen everywhere by now: ${piece.time.name}. ${piece.time.seen}`} Seen of it: ${list(piece.time.signs).join(" ")}${piece.time.them ? ` For you: ${piece.time.them}` : ""}` : `Word of this reaches you, ${piece.way}, in two or three versions of which one is exaggerated: ${text(piece.event.title, 160)}. ${text(piece.event.description, 260)}` })),
].map((beat) => ({ ...beat, told: toYou(beat.told, person), ...(beat.begins ? { begins: toYou(beat.begins, person) } : {}) })).sort((a, b) => compareGameDates(a.date, b.date) || (a.hour ?? 9) - (b.hour ?? 9));

// ---- How the days are laid out --------------------------------------------------------------------------

const HOUR_OF = Object.freeze({ morning: 0, midday: 1, afternoon: 2, evening: 3, night: 4 });
const HOURS = Object.freeze(["in the morning", "around midday", "in the afternoon", "in the evening", "late, before sleep"]);
// What goes into an event of nobody's making, each once before any comes again. `by`: { person, others, talk, roll }, and "" where it has nothing to give.
// What they have set out to do and goes on for some days has two pages: how it begins, and how far it has come. (In the other game a carved
// knight did not move the first night, and took half a step the second.)
export const inSteps = (beats, days) => (days < 2 ? beats : beats.flatMap((beat) => (!beat.begins || beat.date === beat.first ? [beat] : [{ ...beat, id: `${beat.id}+`, date: beat.first, step: true, told: `${beat.begins}` }, { ...beat, told: `${beat.told}\nIt was begun on an earlier page; this is how it goes on from there, and how far it has come by now.` }]))).sort((a, b) => compareGameDates(a.date, b.date));
const nth = (all, roll) => all[Math.min(all.length - 1, Math.floor(roll * all.length))];
const GOES_IN = Object.freeze({
  new: ({ others, roll }) => (others.length ? `${nth(others, roll).name} is in it, whom you have hardly met so far, and wants something of you or of somebody beside you.` : ""),
  weak: ({ person, roll }) => { const all = list(person.skills).filter((skill) => skill.value < 25); return all.length ? `You have to do something that asks for ${nth(all, roll).name}, and are bad at it. Somebody beside you is better, and it is not told kindly.` : ""; },
  thing: () => "One of the things you have with you matters in it: it is used, lost, borrowed, broken or found.",
  heard: ({ talk, roll }) => (talk.length ? `You hear people speak of this, half of it wrong, and in the middle of something else: ${text(nth(talk, roll), 200)}` : "You overhear the end of something that is not meant for you, and do not understand it."),
  strong: ({ person, roll }) => { const all = list(person.skills).filter((skill) => skill.value >= 25).sort((a, b) => b.value - a.value).slice(0, 3); return all.length ? `Something turns out to be easy for you, because of ${nth(all, roll).name}, or of what you know from home. Somebody notices.` : ""; },
  wrong: () => "Something ordinary goes wrong in it: a meal, a door, a shoe, a timetable, a sum of money.",
  home: ({ person }) => (list(person.people).some((one) => /mother|father|brother|sister|wife|husband|son|daughter|aunt|uncle|grand/i.test(one.is)) ? "Somebody of your family is in it, or a word of theirs that you remember at the wrong moment." : ""),
  odd: () => "Something very small happens in it that cannot be explained. Nobody explains it, and you are not sure you saw it.",
});
// `beats`: what is certain, the first first: [{ id, date, told, hour? }]. `roll`: (of) => 0..1. { of, date, hour, told, goes } each.
export const layDays = (person, beats, { count = 8, from = "", days = 1, others = [], talk = [], roll = () => 0.5, end = "" } = {}) => {
  const span = Math.max(1, Math.round(days));
  const extra = Math.max(0, count - beats.length);
  // (On the days that have least in them.)
  const load = new Map();
  for (const beat of beats) load.set(beat.date, (load.get(beat.date) ?? 0) + 1);
  const free = [];
  for (let index = 0; index < extra; index += 1) {
    const date = span <= 7
      ? Array.from({ length: span }, (_, day) => addGameDays(from, day + 1)).sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0) || compareGameDates(a, b))[0]
      : addGameDays(from, Math.max(1, Math.min(span, Math.round((index + 0.5) * span / extra))));
    load.set(date, (load.get(date) ?? 0) + 1);
    free.push({ of: "", date });
  }
  // What a day has, one after the other: what is certain keeps its order, and the others stand between.
  const laid = [...load.keys()].sort(compareGameDates).flatMap((date) => {
    const [sure, loose] = [beats.filter((beat) => beat.date === date).map((beat) => ({ of: beat.id, date, told: beat.told, ...(beat.hour !== undefined ? { at: beat.hour } : {}) })), free.filter((one) => one.date === date)];
    const all = [];
    while (sure.length || loose.length) { if (sure.length) all.push(sure.shift()); if (loose.length) all.push(loose.shift()); }
    let least = 0;
    return all.map(({ at, ...one }, index) => { least = Math.max(least, Math.min(HOURS.length - 1, at ?? Math.floor(((index + (all.length > 1 ? 0 : 0.4)) / Math.max(1, all.length - 0.5)) * HOURS.length))); return { ...one, hour: HOURS[least] }; });
  });
  // (Where the days stop in one of them, that one is the last.)
  const stop = end ? laid.findIndex((one) => one.of === end) : -1;
  if (stop >= 0) { const [holds] = laid.splice(stop, 1); laid.push({ ...holds, hour: laid.slice(stop).filter((one) => one.date === holds.date).at(-1)?.hour ?? holds.hour }); }
  const kinds = Object.keys(GOES_IN).map((kind) => [kind, roll(`goes:${kind}`)]).sort((a, b) => a[1] - b[1]).map(([kind]) => kind);
  let next = 0;
  const first = laid.findIndex((one) => !one.of);
  return laid.map((one, index) => {
    if (one.of) return one;
    let goes = "";
    for (let tries = 0; !goes && tries < kinds.length; tries += 1) { goes = GOES_IN[kinds[next % kinds.length]]({ person, others, talk, roll: roll(`what:${index}:${tries}`) }); next += 1; }
    // (What makes them a chain is asked for: left to itself, every page began anew.)
    return { ...one, goes: `${goes}${index > 1 && index !== first ? " Somebody or something of an earlier page is in it again, and has moved on since: a boast that has grown, a thing that has been missed, a favour that is asked back." : ""}` };
  });
};

// ---- What happens in them ------------------------------------------------------------------------------

const openTold = (loose) => (loose.length ? `[Still open from before: some of it moves on in these days, and what has a day comes on that day]\n${loose.map((one) => `- ${text(one, 170)}`).join("\n")}` : "");
// (Only how the last one ended: shown the whole of it, the first new page was that page once more, word for word.)
const lastTold = (before) => { const [last] = before.slice(-1); return last ? `[What has been, and does not happen again]\n${before.slice(-6, -1).map((page) => `- ${dayName(page.date)}. ${text(page.title, 120)}`).concat(`- ${dayName(last.date)}. ${text(last.title, 120)}. It ended so: … ${last.text.slice(-320)}`).join("\n")}` : ""; };
const sideways = "The great things of this world are seen from the side: through a door, across a room, in what somebody lets slip. You never see, learn or guess a secret.";
// Asked by itself what happens, and for nothing else, and in plain words. (Left to invent while it told, the 35B wrote of smells, light and
// pangs of sympathy. In fields, "what happens", "who says what", it filled them in with what one expects: a hat, a feast, a lesson. Asked
// for a list, and to throw away what comes to mind first, it had a page of his mother's notebook blown onto a boy's sleeve on the
// platform, saw it as a bookmark at dinner, and opened a door with it at night. Left to think before it answers, it thought for two
// minutes and never answered. Shown an example of an incident, a goat and forty cheeses, it had the cheeses at King's Cross.)
export const buildIdeasRequest = (person, events, { loose = [], before = [], others = [], country = "", from = "", facts = "", rules = "", language = "" } = {}) => ({
  systemPrompt: [
    "You invent the incidents for a funny, well-observed novel about the days of one person, who is \"you\". Each is small, concrete and a little absurd, as life is: people with a wish and a thing in their hands. Each could only happen to these people in this place, on this day. They hang together: whoever was in one turns up again in a later one, a thing goes from hand to hand, and what was said comes back twisted.",
    worldLine({ country, date: from, facts, rules }), whoTold(person), castTold(person, others), openTold(loose), lastTold(before),
    `${sideways} What would be a real decision of yours is not taken. Nobody is somewhere they cannot be: who is far away is there in a letter or a memory at most. Animals do not speak. Nothing you hope for is found to have been nothing: at worst it does not come off yet.`, inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `${events.map((event, index) => `${index + 1}. ${dayName(event.date)}, ${event.hour}. ${event.of ? `Certain, and it stands as it is here: ${event.told}` : event.goes}`).join("\n\n")}\n\nWhat happens in each of these ${events.length} events? Think of three possible incidents for each in a word or two, throw away what one would expect, and keep the one that surprises and that a later event can pick up again. One thing runs through at least four of them, always the same one: something of yours or of somebody there, which is lost, lent, mistaken, swapped or found again, and is not what it was at the end. What is certain stays as it is, and the incident happens within it. Call people by their names. No weather, no smells, no feelings. Answer with nothing but a numbered list, 1 to ${events.length}: for each, two or three plain sentences of what happens, with the one line somebody says in it.`,
});
// The items of a numbered list, by their number.
const itemsOf = (answer, mark) => {
  const found = [...String(answer ?? "").replace(/\r/g, "").matchAll(mark)];
  return new Map(found.map((one, index) => [Number(one[1]), String(answer).replace(/\r/g, "").slice(one.index + one[0].length, found[index + 1]?.index).trim()]).reverse());
};
export const readIdeas = (answer, events, person = null) => { const items = itemsOf(answer, /^[ \t]*(?:\*\*)?(\d{1,2})[.)][ \t]*/gm); return events.map((event, index) => ({ ...event, happens: toYou(text(String(items.get(index + 1) ?? "").replace(/\*+/g, ""), 700), person ?? { name: "-" }) })); };

// The places a page names, as they stand on it: whole names with a capital, inside a sentence, and nobody's own. (For the map, which goes
// where the page is: gameplay.js.)
export const placesIn = (told, names = []) => {
  const people = new Set(names.flatMap((name) => name.toLowerCase().split(/\s+/)));
  return [...new Set([...told.matchAll(/(?<=[\p{Ll},] )\p{Lu}[\p{L}’'-]{2,}(?: \p{Lu}[\p{L}’'-]+)?/gu)].map(([name]) => name.replace(/[’']s$/, "")).filter((name) => !name.toLowerCase().split(/\s+/).some((word) => people.has(word))))].slice(0, 6);
};

// ---- How they are told ---------------------------------------------------------------------------------

// (Shown one page of the kind, from a life that has nothing to do with this one, the 35B wrote sentences; told only how, it wrote rows of
// four words: "You try. You fall. Your knees hurt." Asked for one page after the other in a talk, it ended by copying itself.)
const EXAMPLE = `# 1. The Ferry Leaves Without the Cheese
Half an hour later the harbour has made up its mind to rain, and you stand under the awning of the ticket office with one suitcase, two sandwiches and a goat that is not yours. The boy who owns it, or says he does, is arguing with the ferryman about whether a goat is luggage. “She's got a name,” he says, “luggage hasn't got a name,” and the ferryman, who has plainly lost this argument before, writes something in his book and waves all three of you aboard. Nobody from the islands ever pays full price, they say in town; you count your change and find it true by exactly four coins. Behind you the crane lets go of a crate, and forty cheeses roll, quite slowly, into the sea.`;
// `events`: those to be told now, `at` the first of them (0 for the first of these days); `soFar`: the pages before them. `last`: with
// them the days are over; `holds`: the moment they stop in, where they do; else `cliff`: "asks", or "happens".
export const buildPagesRequest = (person, events, { at = 0, soFar = [], last = false, holds = "", cliff = "asks", loose = [], before = [], others = [], country = "", from = "", facts = "", rules = "", language = "" } = {}) => ({
  systemPrompt: [
    "You write the days of one person in a life game, page after page, as a good novelist with a dry sense of humour writes them. The player is \"you\"; all of it is told in the present tense. Each page is ONE paragraph of 100 to 160 words in five to eight sentences, most of them long and flowing, with several things going on in one of them; a short one may stand between them, never a row of them. Animals do not speak. One to three times somebody speaks, inside the sentences, short and natural, each in their own way, between “ and ”. Things one can see, taste and count. A page begins with how much later it is or with what goes on, never with the date, the weather, the light or the air. It ends on something seen or said, never on a feeling and never on what it means. Nobody's skill, trait or wish is named; it shows in what they do. People are called by their names as soon as you have heard them. Whoever has been on an earlier page is known and is not introduced again; what has been said there is not said again, but is picked up and held against somebody. One comparison on a page at most. What you feel is not told. No eyes that narrow or follow you, no sneers, no pangs, no silence that hangs, no candles that flicker.",
    `[The manner, from another life altogether: nothing and nobody of it belongs here]\n${EXAMPLE}`,
    worldLine({ country, date: from, facts, rules }), whoTold(person), castTold(person, others), openTold(loose), lastTold(before), sideways, inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: [
    // (Not the pages themselves: with seven of them in view, a bus driver's week was from its fifth page on the first four, sentence by
    // sentence. What happened in them is enough for things to come back, and how the last one ended, to go on from.)
    soFar.length ? `[What has been told of these days so far]\n${soFar.map((one, index) => `${index + 1}. ${one.title}. ${text(one.happens || one.told, 420)}`).join("\n")}\nThe last of these pages ended so: … ${soFar.at(-1).text.slice(-300)}` : "",
    `[Notes for what comes next]\n${events.map((one, index) => `${at + index + 1}. ${dayName(one.date)}, ${one.hour}.${one.of ? ` Certain, as it stands: ${one.told}` : ""}${one.happens ? ` ${one.of ? "And so: " : ""}${one.happens}` : one.goes ? ` ${one.goes}` : ""}`).join("\n\n")}`,
    `Write ${events.length > 1 ? `the pages ${at + 1} to ${at + events.length}` : `page ${at + 1}`} and nothing else, each following on the one before. None of them says again what has been told, and none has a sentence, a picture or a gesture of an earlier one. Each begins with a line "# number. Headline", the headline with some wit in it, and then its paragraph. The last sentence of a page is a deed or a line of speech, and is no comment on it.${holds ? ` The last page stops in this very moment, and nothing of what follows is told: ${text(holds, 320)}` : last ? ` Page ${at + events.length} ends in the middle of something: ${cliff === "asks" ? "somebody you know by now asks you to decide something, yes or no, or which of two, about a thing that is to happen, with its day and its place" : "something is coming, somebody has seen or heard you, or a thing is found that should not be there; one sees what one could do, and there is little time"}. You have not answered and not acted yet, and it breaks off there.` : ""}`,
  ].filter(Boolean).join("\n\n"),
});
// (And what stood there already is left out, whatever was asked.)
const sentencesOf = (told) => told.match(/[^.!?…]+(?:[.!?…]+[”"’')]*|$)\s*/g) ?? [];
const bare = (sentence) => sentence.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// (Now and then it leaves out the "#" before the number: a month was told twice for that, and then in the old way.)
export const readPages = (answer, events, { at = 0, soFar = [] } = {}) => {
  const said = new Set(soFar.flatMap((one) => sentencesOf(one.text).map(bare)));
  const items = itemsOf(answer, /^[ \t*]*(?:#+[ \t*]*(?:page[ \t]*)?(?=\d{1,2}[ \t.:)])|(?=\d{1,2}[.)][ \t]))(\d{1,2})[.:)]?[ \t]*/gim);
  return events.flatMap((event, index) => {
    const [title = "", ...rest] = String(items.get(at + index + 1) ?? "").split(/\n+/).map((line) => line.replace(/^[#*\s]+|[*\s]+$/g, "")).filter(Boolean);
    const told = whole(sentencesOf(rest.join(" ")).filter((sentence) => { const one = bare(sentence); if (one.length < 24) return true; if (said.has(one)) return false; said.add(one); return true; }).join(""), 1250, 1390);
    return told.length > 120 ? [{ ...event, title: text(title.replace(dayName(event.date), "").replace(event.hour ?? "", "").replace(/^[\s.,:;–—-]+/, "").replace(/^\d{1,2}[.):]\s*/, ""), 120).replace(/^["“]+|["”.\s]+$/g, ""), text: told }] : [];
  });
};

// What the last page leaves: who asks what, what one could do, and what is still open.
export const buildLeftRequest = (person, pages, { loose = [], language = "" } = {}) => ({
  tool: { name: "submit_left", description: "What the last page leaves.", schema: record({
    asks: words(0, 60, "Who asks you something at the end of the last page, by name. Empty if nobody does."),
    ask: words(0, 200, "What they ask, in the very words of the page. Else empty."),
    // (Given one as an example, it was one of the three: "I put my book away and offer her the seat", outside a shop.)
    could: { type: "array", minItems: 3, maxItems: 3, description: `Three things ${person.name} could do or say in the very last moment of the last page, with what and whom it has there: one plain, one bold, one that nobody expects.${inLanguage(language) ? ` ${inLanguage(language)}` : ""}`, items: record({ i: words(6, 130, "What they do or say then, in the first person and without the \"I\" before it.") }) },
    loose: { type: "array", minItems: 1, maxItems: LOOSE_MOST, description: "What is still open after these pages and could come back one day: a promise, something strange seen, a debt, somebody's plan, a quarrel; each in one line with a name and, where there is one, its day. What was open before and still is, is among them.", items: words(12, 150, "One of them.") },
  }) },
  systemPrompt: [`You read the last pages of a life game. The player is ${person.name}, "you" on the pages.`, loose.length ? `[Open before these pages]\n${loose.map((one) => `- ${text(one, 170)}`).join("\n")}` : "", inLanguage(language)].filter(Boolean).join("\n\n"),
  // (All of them in one row, what could be done was about a page in the middle.)
  userMessage: `[The pages before]\n${pages.slice(-9, -1).map((page) => `${dayName(page.date)}. ${page.title}\n${page.text}`).join("\n\n") || "None"}\n\n[The last page: here they are now]\n${pages.slice(-1).map((page) => `${dayName(page.date)}. ${page.title}\n${page.text}`).join("")}\n\nWhat does this last page leave, in its very last sentence?`,
});
export const readLeft = (answer) => ({ asks: text(answer?.asks, 60), ask: spoken(answer?.ask), could: list(answer?.could).length ? readCould(answer.could) : [], loose: [...new Set(list(answer?.loose).map((one) => text(one, 170)).filter((one) => one.length > 11))].slice(0, LOOSE_MOST) });

// The pages, back where they belong: { plans, acts, news, story: { index: page }, between: [page] }, each with `nth`, its place in the chain.
export const chainTold = (pages) => pages.reduce((all, page, nth) => {
  const [, kind, index, step] = /^([spnao])(\d+)(\+?)$/.exec(page.of) ?? [];
  const told = { title: page.title, text: page.text, date: page.date, nth, ...(page.at ? { at: page.at } : {}) };
  if (!kind || step) return { ...all, between: [...all.between, told] };
  return { ...all, [kind]: { ...all[kind], [index]: told } };
}, { s: {}, p: {}, a: {}, n: {}, o: {}, between: [] });

// Which one of a few things it comes to for somebody (a House, a master): asked by itself, before the pages that rest on it.
export const buildChosenRequest = (person, { key, of }, point, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_choice", description: `${key}: what it comes to.`, schema: record({ why: words(10, 200, "What in this very person speaks for which, in a few words."), which: pick(of, `${key} of ${person.name}.`) }) },
  systemPrompt: [`You decide one thing in the life of a person, by who they are: ${key}.`, worldLine({ country, date, facts, rules }), whoTold(person), inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `${text(point.title, 120)}. ${text(point.seen, 500)}\n\n${key}: which of ${of.join(", ")} is it for ${person.name}?`,
});
export const readChosen = (answer, { of }) => (of.includes(answer?.which) ? answer.which : "");

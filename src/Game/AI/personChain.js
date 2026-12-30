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
import { historyOn } from "../../runtime/sceneCalendar.js";
import { trimHeadline, unpairedQuotes } from "../../runtime/diaryTitles.js";
import { lastingConcern, newConcern } from "../../runtime/lifeConcerns.js";
import { exposedMotive, openOutline, rightMeetingTime, wroteDecision } from "./pageIntent.js";
import { sceneDays, sceneProblem, headlineProblem } from "./sceneChecks.js";
import { studentOn } from "./lessonScenes.js";
import { animalFocus, animalGuide, animalPassage } from "./animalIdentity.js";
import { conflictsWithRecord } from "./pageDetails.js";
import { OPENING_RULE, freshOptions, takesDecision } from "./firstChoice.js";
import { animalSpeech, sceneMutes } from "./personAnimals.js";
import { hourFor, meetingKey, meetingsIn } from "../../runtime/week.js";
import { addGameDays, compareGameDates } from "../../runtime/gameDates.js";
import { comingUp } from "../../runtime/comingUp.js";
import { asPublic, privateIdentity } from "../../runtime/lore.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { fitsCastQuotes } from "./castSpeech.js";
import { absentOnPage, reactionsTo } from "./personPresence.js";
import { reviewedContacts } from "./personIntroductions.js";
import { BOND_STEPS, feelingWord, heardJoke, moneyText, planMoney, publicProfile, splitWords, wasThere } from "../../runtime/person.js";
import { meetingNow } from "./scheduledAppointments.js";
import { describeSkills, SKILL_STEPS } from "../../runtime/skills.js";
import { styleDirection, styleOf } from "../../runtime/storyStyle.js";
import { planIntent, readCould } from "./personDeeds.js";
import { practiceLimits } from "./pageLimits.js";
import { downtime } from "./personDowntime.js";
import { goalDue, publicPages } from "./personVariety.js";
import { rightDays, thereWrongly } from "./personSlips.js";
import { concernField, dayName, inLanguage, pick, record, resolvedStory, spoken, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_PAGES_TASK = "personPages";
export const PERSON_LEFT_TASK = "personLeft";

const list = (value) => (Array.isArray(value) ? value : []);
const EVENTS_MOST = 12;
export const PERSON_IDEAS_TASK = "personIdeas";
// In one answer, where each is paid for. (With a local model three at once were no quicker, and of three one was the note over again: one at a time.)
export const PAGES_AT_ONCE = 3;

// So many are nobody's making and nobody's debt, whatever else comes: of eight pages seven were owed, asked or broken, and one was mate in a
// kitchen.
export const FREE_LEAST = 2;
// How many events a stretch of days has: a day is not one page, and a month not thirty.
export const eventsFor = (days, given = 0) => Math.min(EVENTS_MOST, Math.max(given + (days <= 1 ? 2 : days <= 7 ? 3 : 4), days < 1 ? 2 : days <= 1 ? 5 : days <= 3 ? 7 : days <= 10 ? 8 : days <= 45 ? 9 : 11));

// Who they are, for whoever writes to "you".
export const whoTold = (person) => asPublic(person, [
  `[The player: ${person.name}, always "you", also where a note has the name]`, privateIdentity(person),
  [person.age ? `${person.age} years old.` : "", person.work ? `${person.work}.` : "", person.term ? `Lives during term at ${person.term.lives || person.term.town}.` : person.lives ? `Home: ${person.lives}.` : "", list(person.sheet).map((line) => `${line.key}: ${line.value}.`).join(" "), person.trouble ? `On their mind: ${person.trouble}` : ""].filter(Boolean).join(" "),
  publicProfile(person),
  describeSkills(person.skills).length ? `What they can do, as others would see it (never told as a level or a number):\n${describeSkills(person.skills).join("\n")}` : "",
].filter(Boolean).join("\n"));
export const castTold = (person, others) => {
  const known = person.people.map((one) => `- ${one.name}, ${one.is}${one.belongs ? ` (${one.belongs})` : ""}: ${feelingWord(one.feels)}.${one.portrait ? ` ${text(one.portrait, 400)}` : one.manner ? ` ${text(one.manner, 130)}` : ""}${one.voice?.way ? ` Talks: ${text(one.voice.way, 170)}` : ""}${one.note ? ` ${text(one.note, 640)}` : ""}${one.why?.text ? ` Lately: ${one.why.text}` : ""}${one.hides ? ` (For you alone, and on no page unless a note is about it. Hides: ${one.hides})` : ""}${one.animal ? " An animal: it says no word, and wears and carries nothing as people do." : ""}${one.far ? " Somewhere else in these days: writes at most." : one.away ? " Lives in another town: is there by phone or message, and in person only on a visit." : ""}`);
  const rest = others.map((one) => `- ${one.name}, ${one.is}${one.belongs ? ` (${one.belongs})` : ""}.${one.manner ? ` ${text(one.manner, 130)}` : ""}${one.says ? ` Speaks ${text(one.says, 140)}.` : ""}${one.note || one.about ? ` ${text(one.note || one.about, 640)}` : ""}`);
  return asPublic(person, [known.length ? `[Whom you know. Include them only when they can be there]\n${known.join("\n")}` : "", rest.length ? `[Other people in this world. The event must explain who is present]\n${rest.join("\n")}` : ""].filter(Boolean).join("\n\n"));
};

// ---- What is certain ------------------------------------------------------------------------------------

const wordsOnly = (value) => splitWords(value).filter(({ kind }) => kind !== "note").map(({ kind, text: said }) => (kind === "does" ? `*${said}*` : said)).join(" ").trim();
const notesOf = (value) => splitWords(value).filter(({ kind }) => kind === "note").map(({ text: said }) => said).join("; ");
const ENDS = Object.freeze({ done: "It comes off.", "done in part": "It comes off in part: you have something of it, and it is seen what is still missing.", "under way": "It is begun, and is not finished in these days.", "turned down": "It does not come off this time; but it brings something else, a thing found, a word, a way that is open.", impossible: "It cannot be; but it brings something else, a thing found, a word, a way that is open." });
const UNDECIDED = "It goes up to the moment on which it hangs, and how it ends is not known.";
const setOutTo = (plan) => `${plan.appointment ? meetingNow(plan.appointment) + " The plan" : plan.pursuit ? "What you began earlier comes back" : "You have set out to do this, in your own words"}: “${wordsOnly(plan.pursuit ? plan.origin : plan.text)}” ${plan.tell ? `So you want it told: ${text(plan.tell, 300)} ` : ""}${notesOf(plan.text) ? `This has come true, wholly: ${plan.so || notesOf(plan.text)} ` : ""}${plan.hangs ? UNDECIDED : `What comes of it: ${plan.comes} ${ENDS[plan.went] ?? ""}`}`;
const awayFrom = (person, who) => list(person.people).some((one) => one.name === who && one.away);
const isOf = (person, who) => list(person.people).find((one) => one.name === who)?.is ?? "";
// "Eli waits" is "You wait". Only where the name was the one who does it, at the start of a sentence or a clause: "hands you plans" stays.
const VERB_OF = Object.freeze({ is: "are", was: "were", has: "have", does: "do", goes: "go", isn: "aren", wasn: "weren", hasn: "haven", doesn: "don" });
const NO_VERB = new Set(["as", "always", "perhaps", "sometimes", "towards", "across", "besides", "afterwards", "upstairs", "downstairs", "this", "his", "its", "us", "yes", "plus", "versus", "less", "thus"]);
const forYou = (verb) => VERB_OF[verb] ?? (verb.length < 4 || NO_VERB.has(verb) || /(?:ss|us|is)$/.test(verb) ? verb : /[^aeiou]ies$/.test(verb) && verb.length > 4 ? verb.replace(/ies$/, "y") : /(?:ss|sh|ch|x|zz|o)es$/.test(verb) ? verb.slice(0, -2) : verb.slice(0, -1));
const agreeing = (told) => told.replace(/(^\s*|[.!?…,;:“"(—] ?|\b(?:[Ww]hen|[Ww]hile|[Aa]s|[Ii]f|[Bb]efore|[Aa]fter|[Ss]o|[Tt]hen|[Bb]ut|[Aa]nd|because|until|where|that|what|how|why) )([Yy]ou) ((?:never|always|only|just|still|quickly|quietly|slowly|finally|then|also|now) )?([a-z]+s|(?:isn|wasn|hasn|doesn)(?=['’]t))(?![\p{L}])/gu, (_, gap, you, how = "", verb) => `${gap}${you} ${how}${forYou(verb)}`);
// The player's action is quoted as a whole, sometimes with another
// quotation inside it. Apostrophes in a word don't start or end speech.
const quotedParts = told => String(told ?? "").split(/(“(?:[^“”]|“[^”]*”)*”|"[^"]*"|«[^»]*»|「[^」]*」|『[^』]*』|(?<![\p{L}\p{M}\p{N}])['‘](?:[^'’]|['’](?=[\p{L}\p{M}\p{N}]))*['’](?![\p{L}\p{M}\p{N}]))/u);
const narrationOnly = (parts, change) => parts.map((part, i) => {
  if (i % 2) return part;
  const prose = change(part);
  if (!i) return prose;
  const after = prose.replace(/^(,?\s*)says you(?![\p{L}\p{N}])/u, "$1you say");
  return /[.!?…].$/u.test(parts[i - 1]) ? after.replace(/^(\s+)you(?! (?:say|ask|answer|reply|whisper|add|tell|shout|call|mutter|repeat|want to know)\b)/, "$1You") : after;
}).join("");
// Use "you" only for the narration. A letter keeps its signature.
export const toYou = (told, { name }) => {
  const plain = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const own = [name, name.split(" ")[0]].filter((one) => one.length > 1).map(plain).join("|");
  if (!own) return String(told ?? "");
  const player = new RegExp(`(?<![\\p{L}\\p{N}])(?:${own})(['’]s)?(?![\\p{L}\\p{N}])`, "gu");
  return narrationOnly(quotedParts(told), part => agreeing(part
    .replace(player, (_, of) => (of ? "your" : "you"))
    .replace(/(^|[.!?…] )you(?=r?\b)/g, "$1You")));
};
const pageToYou = (told, you) => you ? toYou(told, you) : told;
// Somebody has an idea, and comes with it (personInitiative.js). It is theirs: they begin it, and the player has not looked for it.
const VISIT = "has something in mind, and comes to you with it; you have not looked for it.";
const comesBy = (person, { who, idea, back }) => `${who}, ${idea.is || isOf(person, who) || "whom you hardly know"}, ${idea.along ? `with ${idea.along}, ` : ""}${VISIT} ${idea.does}${/[.!?…]$/.test(idea.does) ? "" : "."} ${idea.spirit === "spite" ? "It is meant to hurt, and it does a little. Nobody makes it good again on this page, and you may give it back." : !idea.is && person.people.some((one) => one.name === who && one.animal && !one.speaks) ? "It does not say a word: what it wants one sees by what it does, and it waits for you." : "They say it in their own words and mean you, and wait for what you say."}${back ? ` Something old between you is touched in it: ${back.text}` : ""}`;
// A new visitor has their own description and can share a name with an
// animal. Only use the established visitors to decide who can speak.
const visitBeat = (person, act, index) => {
  const { who, idea, date } = act;
  const beat = { id: `a${index}`, date, hour: HOUR_OF[idea.part], told: comesBy(person, act), ...(idea.why ? { motive: idea.why } : {}) };
  if (!idea.is) beat.visitors = [who, ...(idea.along ? idea.along.split(/[,、，&]|\band\b/iu) : [])];
  return beat;
};
// What these days have to tell, each as a note: [{ id, kind, date, told, hour?, index }]. (`id` finds the way back: chainTold.)
function withPayments(plans, balance) {
  let money = balance;
  return plans.map(plan => {
    const change = planMoney(money, plan);
    if (!change) return plan;
    money = { ...money, inHand: money.inHand + change };
    const amount = moneyText(Math.abs(change), money.unit);
    return { ...plan, payment: ` Show why you ${change < 0 ? "pay" : "receive"} ${amount} in this scene.` };
  });
}

// A dated event can be written before its own preparation when both
// lack a time. Only order an explicit "before" tied to a same-day event.
function beforeEvent(plan, points) {
  if (HOUR_OF[plan.appointment?.part] !== undefined) return { hour: HOUR_OF[plan.appointment.part] };
  const words = wordsOnly(plan.text || "");
  const clause = words.match(/^before (?:I |we )?([^,.!?]{2,90})[,.:!]/iu)?.[1];
  if (!clause) return {};
  const travel = /^(?:board(?:ing)?|embark(?:ing)?|depart(?:ing)?|set(?:ting)? (?:off|out))\b/i.test(clause);
  const anchors = (travel ? words : clause).toLowerCase().match(/\p{L}{4,}/gu) ?? [];
  const event = points.find(point => {
    if (point.date !== plan.date) return false;
    const terms = new Set([point.title, point.where, point.sight || point.seen].join(" ").toLowerCase().match(/\p{L}+/gu));
    return anchors.some(word => !/^(?:before|after|from|with|that|this|when|your|their|they|have|will|first|start|begin|starts|begins)$/.test(word) && terms.has(word));
  });
  return event ? { hour: HOUR_OF[event.part] ?? HOUR_OF.morning, preparation: true } : {};
}

export const beatsOf = (person, { plans = [], acts = [], news = [], points = [], letters = [], balance = person.money } = {}) => [
  ...letters.map((one, index) => ({ id: `o${index}`, date: one.date, told: `Word comes from ${one.who}${isOf(person, one.who) ? `, ${isOf(person, one.who)}` : ""}, by letter or as people there send word; you read it in the middle of something else, and some of it stands on the page: “${text(one.message, 300)}”` })),
  ...points.map((point, index) => ({ id: `s${index}`, date: point.date, ...(point.scene ? { scene: point.scene } : {}), ...(point.id ? { storyId: point.id, near: point.near, pause: point.holds ?? !!point.opens } : {}), ...(HOUR_OF[point.part] !== undefined ? { hour: HOUR_OF[point.part] } : {}), told: `${point.where ? `${text(point.where, 120)}. ` : ""}${point.fetched ? `This concerns ${list(point.who).filter((who) => who !== person.name).slice(0, 3).join(", ")}, and they do not want to go into it without you: whoever of them is free to comes for you, says in a few hurried words what is going on and who is missing, and asks you to come along. ` : ""}${point.joined ? `It happens to ${list(point.who).filter((who) => who !== person.name).slice(0, 4).join(", ")}, and you are beside them: what they have found, hold or are asked stays theirs. ` : point.near === "mine" ? "" : "You are there, or near: "}${text(point.sight || point.seen, 900)}${point.near === "mine" && point.opens && !point.holds ? ` ${text(point.opens, 400)}` : ""}${point.settled ? ` And so it is settled: ${point.settled}` : ""}${point.plan ? ` ${setOutTo(point.plan)}` : ""}` })),
  ...withPayments(plans, balance).map((plan, index) => ({ id: `p${index}`, date: plan.date, ...beforeEvent(plan, points), ...(plan.day ? { appointment: true } : {}), ...(plan.begins && plan.first ? { first: plan.first, begins: `You have set out to do this, in your own words: “${wordsOnly(plan.pursuit ? plan.origin : plan.text)}” This is the first try, and no more than that: ${plan.begins}` } : {}), told: `${setOutTo(plan)}${plan.payment || ""}${plan.who ? ` It is mostly with ${plan.who}.` : ""}` })),
  ...acts.map((act, index) => (act.idea ? visitBeat(person, act, index) : { id: `a${index}`, date: act.date, told: `${act.who}${isOf(person, act.who) ? `, ${isOf(person, act.who)},` : ""} ${act.because ? `is let down by you. ${act.because}` : awayFrom(person, act.who) && !act.letter ? "lives in another town, and calls or writes, in the middle of something else." : act.letter ? `is somewhere else, and a letter comes from there, ${text(act.letter, 60)}: some of it is read, in their own words.` : "comes to you of their own accord, in the middle of something else."} It is about ${act.own ? `this, which has happened to them: ${act.own}` : `${act.about || "what they want"}${act.open ? `: “${text(act.open, 200)}”` : /^what this person wants/.test(act.about ?? "") ? `: ${text(list(person.people).find((one) => one.name === act.who)?.wants, 140)}` : ""}`}.${act.times ? ` What goes on there shows in it: ${act.times}` : ""}${act.back ? ` Something old between you is touched: ${act.back.text}` : ""}` })),
  ...news.map((piece, index) => ({ id: `n${index}`, date: piece.date, told: piece.time ? `${piece.time.level < 2 ? `It is over, or nearly: ${piece.time.name}. What was missing or closed is there again, bit by bit.` : `It is seen everywhere by now: ${piece.time.name}. ${piece.time.seen}`} Seen of it: ${list(piece.time.signs).join(" ")}${piece.time.them ? ` For you: ${piece.time.them}` : ""}` : `Word of this reaches you, ${piece.way}, in two or three versions of which one is exaggerated: ${text(piece.event.title, 160)}. ${text(piece.event.description, 260)}` })),
].map((beat) => ({ ...beat, told: toYou(beat.told, person), ...(beat.begins ? { begins: toYou(beat.begins, person) } : {}) })).sort((a, b) => compareGameDates(a.date, b.date) || (a.hour ?? 9) - (b.hour ?? 9) || Number(Boolean(b.preparation)) - Number(Boolean(a.preparation)));

// ---- How the days are laid out --------------------------------------------------------------------------

const HOUR_OF = Object.freeze({ morning: 0, midday: 1, afternoon: 2, evening: 3, night: 4 });
const HOURS = Object.freeze(["in the morning", "around midday", "in the afternoon", "in the evening", "late, before sleep"]);
// What goes into an event of nobody's making, each once before any comes again. `by`: { person, others, talk, roll }, and "" where it has nothing to give.
// What they have set out to do and goes on for some days has two pages: how it begins, and how far it has come. (In the other game a carved
// knight did not move the first night, and took half a step the second.)
export const inSteps = (beats, days) => (days < 2 ? beats : beats.flatMap((beat) => (!beat.begins || beat.date === beat.first ? [beat] : [{ ...beat, id: `${beat.id}+`, date: beat.first, step: true, told: `${beat.begins}` }, { ...beat, told: `${beat.told}\nIt was begun on an earlier page; this is how it goes on from there, and how far it has come by now.` }]))).sort((a, b) => compareGameDates(a.date, b.date));
const nth = (all, roll) => all[Math.min(all.length - 1, Math.floor(roll * all.length))];
const near = (person, roll) => { const all = person.people.filter((one) => !one.animal && !one.away && !one.far); return all.length ? nth(all, roll) : null; };
const GOES_IN = Object.freeze({
  new: ({ others, roll }) => (others.length ? `${nth(others, roll).name} is in it, whom you have hardly met so far, and wants something of you or of somebody beside you.` : ""),
  weak: ({ person, roll }) => { const all = list(person.skills).filter((skill) => skill.value < 25); return all.length ? `You have to do something that asks for ${nth(all, roll).name}, and are bad at it. Somebody beside you is better, and it is not told kindly.` : ""; },
  // (From here on, people: an ordinary life was all lost keys and washers that rolled under doors.)
  favour: ({ person, roll }) => { const one = near(person, roll); return one ? `${one.name} needs a hand with something of their own, says so half in jest, and gives something for it.` : ""; },
  opens: ({ person, roll }) => { const one = near(person, roll); return one ? `You and ${one.name} have an hour nobody planned. You learn something about them that you did not know, and they ask you something back.` : ""; },
  between: ({ person }) => (person.people.filter((one) => !one.animal && !one.away && !one.far).length > 1 ? "Two of those you know want different things of each other, and each tells you their side." : ""),
  joy: () => "Something goes well, for once, for you or for somebody beside you: a small success, an invitation, a meal, a laugh that takes everybody. Nothing spoils it.",
  town: ({ others }) => (others.length ? "" : "Somebody you have not met yet, from the house, the street or your work, speaks to you, with a name and a wish of their own: you will see them again."),
  thing: () => "One of the things you have with you matters in it: it is used, lent, borrowed or broken.",
  heard: ({ talk, roll }) => (talk.length ? `You hear people speak of this, half of it wrong, and in the middle of something else: ${text(nth(talk, roll), 200)}` : "You overhear the end of something that is not meant for you, and do not understand it."),
  strong: ({ person, roll }) => { const all = list(person.skills).filter((skill) => skill.value >= 25).sort((a, b) => b.value - a.value).slice(0, 3); return all.length ? `Something turns out to be easy for you, because of ${nth(all, roll).name}, or of what you know from home. Somebody notices.` : ""; },
  wrong: () => "Something ordinary goes wrong in it: a meal, a door, a shoe, a timetable, a sum of money.",
  outing: ({ hour, late }) => hour || late ? "" : "A short outing somewhere within reach takes you off your usual path. Somebody there shows you something they know how to do.",
  celebrate: ({ hour }) => hour ? "" : "A small celebration for someone nearby. What was meant as a surprise does not quite come off, but the guest of honour enjoys it.",
  contest: ({ late }) => late ? "" : "Someone makes a friendly contest out of what you are doing. Give the rules and the small stakes. Either of you could lose.",
  quiet: ({ late, person, roll }) => { const one = late && near(person, roll); return one ? `A quiet talk late in the day with ${one.name}. They bring up something that felt too awkward to say earlier, when other people could hear.` : ""; },
  // (Told only that "somebody of your family is in it", a boy at a school far from home sat at his mother's kitchen table.)
  home: ({ person }) => { const family = list(person.people).filter((one) => /mother|father|brother|sister|wife|husband|son|daughter|aunt|uncle|grand/i.test(one.is)); return !family.length ? "" : family.every((one) => one.far || one.away) ? "A word of somebody of your family comes to your mind in it at the wrong moment, or lies in the post. They are far away, and so are you: nobody of them is there, and you are not at home." : "Somebody of your family is in it, or a word of theirs that you remember at the wrong moment."; },
  // (In a flat in Rosario it was a hum in the wall and the owner of a workshop in the corridor at night.)
  odd: ({ others }) => (!others.length ? "" : "Something very small happens in it that cannot be explained. Nobody explains it, and you are not sure you saw it."),
});
// An hour of their ordinary week (runtime/week.js), with something in the middle of it.
const ordinary = (hour) => `${hour.what} (${[hour.where, hour.with ? `with ${hour.with}` : "", hour.others].filter(Boolean).join("; ")})`;
const hourTold = (hour, goes) => `An hour as there is one in most weeks, and it is told as that hour, with what is really done there: ${ordinary(hour)}.${hour.note ? ` Told last under "${hour.note}": now it is about another thing, or has come further.` : ""}${goes ? ` In the middle of it: ${goes}` : ""}`;
// About a third of the pages are such hours, where there is room between what is certain. `had`: those that are there already.
const hoursIn = (person, laid, { had, roll, reserve = 0, availability, nearby, ordinaryOn }) => {
  const free = laid.map((one, index) => (one.of ? -1 : index)).filter((index) => index >= 0);
  const found = new Map();
  // These are routine activities. Agreed meetings have already been fixed
  // in the calendar and never compete with this optional incident.
  const limit = Math.min(free.length - reserve, Math.max(FREE_LEAST, Math.round(laid.length / 3)) - had);
  // (Every other one first, so that they do not stand in a row.)
  for (const index of [...free.filter((_, nr) => nr % 2 === 0), ...free.filter((_, nr) => nr % 2)]) {
    if (found.size >= limit) break;
    const date = laid[index].date;
    if (availability.affected(date) || (ordinaryOn && !ordinaryOn(date))) continue;
    const sameDay = (one) => one && one.date === date;
    const [before, after] = [laid[index - 1], laid[index + 1]];
    const hour = hourFor(person, { date, nearby, from: sameDay(before) ? HOURS.indexOf(before.hour) : 0, to: sameDay(after) ? HOURS.indexOf(after.hour) : HOURS.length - 1, used: [...found.values()].map((one) => one.id), roll: roll(`hour:${index}`) });
    if (hour) { found.set(index, hour); laid[index] = { ...laid[index], hour: HOURS[HOUR_OF[hour.part]] }; }
  }
  return found;
};
// One existing free page on an ordinary day, at most a quarter on a
// long skip. Count actual scenes, not declined drafts or a paused week.
export function routineCount(person, days, count) {
  if (!person.routine || person.routinePaused || count < 4) return 0;
  const history = publicPages(person).filter(page => !["next", "opening"].includes(page.kind));
  const last = history.findLast(page => page.dayKind === "routine");
  if (days < 4 && last && (last.round || last.date) === (history.at(-1).round || history.at(-1).date)) return 0;
  return Math.min(Math.floor(count / 4), 1 + Math.floor(days / 10));
}

function withRoutineSlots(pages, count, availability, roll) {
  if (!count) return pages;
  const eligible = pages.filter(one => !one.of && !one.week && !["goal", "prepare"].includes(one.dayKind)
    && availability.canFollowRoutine(one.date));
  const dates = [...new Set(eligible.map(one => one.date))];
  const n = Math.min(count, dates.length);
  const chosen = new Set();
  for (let i = 0; i < n; i++) {
    const date = dates[Math.floor((i + 0.5) * dates.length / n)];
    const slots = eligible.filter(one => one.date === date);
    chosen.add(slots[Math.min(slots.length - 1, Math.floor(roll("routine:" + date) * slots.length))]);
  }
  return pages.map(page => chosen.has(page) ? { ...page, dayKind: "routine",
    goes: "A small incident that fits the current circumstances." } : page);
}

// A contact can decide a plan by letter. The temporary distance flag from
// the referee may be gone by now, or belong to the other end of a holiday.
const planDistance = (person, event, nearby) => {
  if (!/^p\d/u.test(event.of) || !event.told || !nearby) return event;
  const words = ` ${bare(event.told)} `;
  const away = person.people.filter(one => words.includes(` ${bare(one.name)} `) && !nearby(one, event.date)).map(one => one.name);
  if (!away.length) return event;
  const contact = `${away.join(" and ")} ${away.length > 1 ? "are" : "is"} elsewhere. Use a letter or another message appropriate to the setting unless the plan establishes a visit. Show any reply from there. Do not invent a visit or an answer from the player.`;
  const correspondence = /\b(?:send|sent|mail|post|letter|write to|wrote to|phone|e-?mail|message)\b/iu.test(event.told)
    && !/\b(?:visit(?:s|ed|ing)?|in person|(?:go|head|travel|return|come) home)\b/iu.test(event.told);
  return { ...event, told: `${event.told} ${contact}`, ...(correspondence ? { correspondents: away } : {}) };
};

// `beats`: what is certain, the first first: [{ id, date, told, hour? }]. `roll`: (of) => 0..1. { of, date, hour, told, goes } each.
export const layDays = (person, beats, { count = 8, from = "", days = 1, others = [], talk = [], roll = () => 0.5, end = "", had = 0, partial = false, nearby, availability, ordinaryOn, changesPlace } = {}) => {
  const span = Math.max(1, Math.round(days));
  availability ??= downtime(person, { from, to: addGameDays(from, span), points: beats, plans: person.plans });
  // A weekly agreement has an actual day. Choosing an hour only after the
  // free dates have been drawn could miss that weekday for a whole month.
  const meetings = partial ? [] : meetingsIn(person, from, span, Math.max(1, Math.round(count / 3)), nearby)
    .filter(({ date }) => !availability.affected(date));
  if (meetings.length) beats = [...beats, ...meetings.map(({ date, hour }, index) => ({
    id: `w${index}`, date, hour: HOUR_OF[hour.part], week: hour.id,
    // (Told that the name "is never a place", a page began so: “The Broken Deck is never a place, it is the kitchen table.”)
    told: `Today it is time again for what you and ${hour.with} call “${hour.meeting}”${hour.others ? `, with ${hour.others}` : ""}: ${hour.what}${hour.where ? `, ${/^(?:at|in|on|by|under|behind|outside|near) /i.test(hour.where) ? "" : "at "}${hour.where}` : ""}. You are both there, and something happens this time.`,
  }))].sort((a, b) => compareGameDates(a.date, b.date) || (a.hour ?? 9) - (b.hour ?? 9));
  // In a crisis tell the actual events. When there is no fixed page, stay
  // with the ongoing situation instead of switching to unrelated filler.
  const extra = availability.throughout && availability.state === "urgent"
    ? Number(!beats.length) : Math.max(0, count - beats.length);
  // (On the days that have least in them.)
  const load = new Map();
  for (const beat of beats) load.set(beat.date, (load.get(beat.date) ?? 0) + 1);
  // First turns can include yesterday's opening so that fixed story points
  // and player orders on that date still count. Do not invent a new morning
  // before a scene already played. A journey from a morning story point to
  // an evening one also leaves no guaranteed free time at either location.
  const firstDay = addGameDays(from, 1);
  const occupied = new Set();
  if (!partial && span > 1 && publicPages(person).some(page => page.date === firstDay)) occupied.add(firstDay);
  const morning = new Set(beats.filter(beat => /^s\d+$/.test(beat.id) && beat.hour === HOUR_OF.morning).map(beat => beat.date));
  for (const beat of beats) {
    if (/^s\d+$/.test(beat.id) && changesPlace?.(beat.date)) occupied.add(beat.date);
    if (morning.has(beat.date) && /^s\d+$/.test(beat.id) && beat.hour >= HOUR_OF.evening) occupied.add(beat.date);
  }
  const short = span <= 7 ? Array.from({ length: span }, (_, day) => addGameDays(from, day + 1)).filter(date => !occupied.has(date)) : null;
  const free = [];
  for (let index = 0; index < extra; index += 1) {
    const date = short
      ? short.sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0) || compareGameDates(a, b))[0]
      : addGameDays(from, Math.max(1, Math.min(span, Math.round((index + 0.5) * span / extra))));
    if (!date || occupied.has(date)) continue;
    load.set(date, (load.get(date) ?? 0) + 1);
    free.push({ of: "", date });
  }
  if (beats.length || free.some(one => !availability.urgent(one.date))) {
    for (let i = free.length - 1; i >= 0; i--) if (availability.urgent(free[i].date)) free.splice(i, 1);
  }
  // What a day has, one after the other: what is certain keeps its order, and the others stand between.
  const laid = [...load.keys()].sort(compareGameDates).flatMap((date) => {
    const [sure, loose] = [beats.filter((beat) => beat.date === date).map((beat) => ({ of: beat.id, date, told: beat.told, ...(beat.scene ? { scene: beat.scene } : {}), ...(beat.storyId ? { storyId: beat.storyId, near: beat.near, pause: beat.pause } : {}), ...(beat.visitors ? { visitors: beat.visitors } : {}), ...(beat.motive ? { motive: beat.motive } : {}), ...(beat.appointment ? { appointment: true } : {}), ...(beat.week ? { week: beat.week } : {}), ...(beat.hour !== undefined ? { at: beat.hour } : {}) })), free.filter((one) => one.date === date)];
    const all = [];
    while (sure.length || loose.length) { if (sure.length) all.push(sure.shift()); if (loose.length) all.push(loose.shift()); }
    let least = 0;
    return all.map(({ at, ...one }, index) => {
      // A loose scene between two fixed morning appointments cannot
      // push the second one past midday.
      const latest = all[index + 1]?.at ?? HOURS.length - 1;
      const slot = Math.floor(((index + (all.length > 1 ? 0 : 0.4)) / Math.max(1, all.length - 0.5)) * HOURS.length);
      least = Math.max(least, at ?? Math.min(latest, slot));
      return { ...one, hour: HOURS[least] };
    });
  });
  // (Where the days stop in one of them, that one is the last.)
  const stop = end ? laid.findIndex((one) => one.of === end) : -1;
  if (stop >= 0) { const [holds] = laid.splice(stop, 1); laid.push({ ...holds, hour: laid.slice(stop).filter((one) => one.date === holds.date).at(-1)?.hour ?? holds.hour }); }
  const kinds = Object.keys(GOES_IN).map((kind) => [kind, roll(`goes:${kind}`)]).sort((a, b) => a[1] - b[1]).map(([kind]) => kind);
  // Carry the last few choices across round boundaries. A rare suitable
  // hour can still use an older idea if none of the fresh ones fit.
  const recent = publicPages(person).map(page => page.dayKind).filter(Boolean).slice(-4);
  const first = laid.findIndex((one) => !one.of);
  let offerGoal = !partial && goalDue(person);
  const routine = partial ? 0 : routineCount(person, span, laid.length);
  const hours = hoursIn(person, laid, { had: had + meetings.length + routine, roll, availability, nearby, ordinaryOn,
    reserve: (offerGoal ? 1 : 0) + routine });
  // Prefer a spare hour after a routine or meeting. Never book time or
  // move an appointment for a goal. Preparation still has first claim.
  const afterHours = offerGoal ? laid.findIndex((event, index) =>
    !event.of && !hours.has(index) && [HOURS[2], HOURS[3]].includes(event.hour)
    && laid.slice(0, index).some((prior, i) => prior.date === event.date && (prior.week || hours.has(i)))) : -1;
  const upcoming = comingUp(person, { date: from }).filter(one => one.kind === "agreed" && one.left > 1);
  let prepared = recent.includes("prepare");
  const pages = laid.map((one, index) => {
    if (one.of) return planDistance(person, one, nearby);
    if (availability.affected(one.date)) return { ...one, dayKind: "continuity", goes: availability.constraints };
    const hour = hours.get(index);
    // Only an appointment the player already knows. Leave its actual
    // date, any scene and its outcome to the ordinary plan machinery.
    if (!prepared && !hour) {
      const soon = upcoming.find(item => compareGameDates(one.date, item.day) < 0 && compareGameDates(item.day, addGameDays(one.date, 14)) <= 0);
      if (soon) {
        prepared = true;
        recent.push("prepare");
        return { ...one, dayKind: "prepare", goes: `A small preparation for ${dayName(soon.day)}${soon.who ? ` with ${soon.who}` : ""}: ${text(soon.what, 180)}. The appointment itself is still ahead. Leave the outcome open.` };
      }
    }
    // At most one unscheduled incident per skip. Keep the actual wording
    // off the event so a page writer or a retry cannot copy that note.
    if (offerGoal && !hour && index >= afterHours) {
      offerGoal = false;
      const earlier = laid.slice(0, index).findLastIndex((prior, i) => prior.date === one.date && (prior.week || hours.has(i)));
      const routine = hours.get(earlier) ?? (earlier < 0 ? null : person.week?.hours.find(item => item.id === laid[earlier].week));
      return { ...one, dayKind: "goal", ...(routine ? { afterRoutine: ordinary(routine) } : {}),
        goes: "A little spare time goes to a personal interest." };
    }
    const late = HOURS.indexOf(one.hour) >= 3;
    const order = [...kinds].sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b));
    let goes = "";
    const dayKind = order.find((kind, tries) => {
      goes = GOES_IN[kind]({ person, others, talk, hour, late, roll: roll(`what:${index}:${tries}`) });
      return goes;
    });
    recent.push(dayKind);
    if (hour) return { ...one, dayKind, week: hour.id, ordinary: ordinary(hour), goes: hourTold(hour, goes) };
    return { ...one, dayKind, goes: `${goes}${index > 1 && index !== first ? " Somebody of an earlier page is in it again. Something between you has moved on since." : ""}` };
  });
  return withRoutineSlots(pages, routine, availability, roll);
};

// ---- What happens in them ------------------------------------------------------------------------------

// What is so (runtime/facts.js), in front of whoever writes.
export const factsTold = (lines) => (list(lines).length ? `[So it is. Nothing you write goes against it, and it is not told for its own sake]\n${lines.map((line) => `- ${text(line, 230)}`).join("\n")}` : "");
const openTold = (loose) => (loose.length ? `[Still open from before: some of it moves on in these days, and what has a day comes on that day]\n${loose.map((one) => `- ${text(one, 340)}`).join("\n")}` : "");
// (Only how the last one ended: shown the whole of it, the first new page was that page once more, word for word.)
const lastTold = (before) => { const [last] = before.slice(-1); return last ? `[What has been, and does not happen again]\n${before.slice(-6, -1).map((page) => `- ${dayName(page.date)}. ${text(page.title, 120)}`).concat(`- ${dayName(last.date)}. ${text(last.title, 120)}. It ended so: ${last.ending || `… ${last.text.slice(-320)}`}`).join("\n")}` : ""; };
// The manner, shown and not described: two days of another life altogether, as they are thought up and as they are told, given as if they
// had been asked for and answered before. (Told in fifteen rules to be plain and to leave out the light, the air and the silence, the 35B
// wrote "the workshop smells of ozone and old dust" all the same.) Nothing and nobody of it belongs into a game: readPages.
const SHOWN = Object.freeze([
  { when: "Wednesday, in the afternoon.",
    happens: "Ilse, who cooks for the station, wants the big freezer on the other side of the hut before the plane lands at five, but it only moves with Bruno, who has a bad back, and so it ends up across the window, and you with a jar of plums and an invitation for Sunday.",
    title: "The Freezer Wins on Points",
    text: "Ilse, who cooks for the station, wants the big freezer on the other side of the hut, and she wants it there before the plane lands at five. “It's a light one,” she says, and it is not. You get it as far as the middle of the room, where one foot goes through a floorboard and stays. “The pilot will say he told me so,” says Ilse, “he has been saying it since 1987,” and she sits down on a crate and laughs until she has to take off her glasses. So you fetch Bruno from the generator, who says he has a bad back and then lifts one side by himself, and between the three of you the freezer ends up where nobody wanted it, across the window. When the plane is down, Ilse pushes a jar of plums into your hands. “You were never here,” she says. “But come on Sunday. I cook better when somebody complains.”" },
  { when: "Friday, in the evening.",
    happens: "Bruno wants his share of the plums, but you have eaten them, and so he gets you to promise him Saturday at the ice hole, which you have promised to Ilse and her door.",
    title: "Bruno Asks for Half",
    text: "By now the whole station knows about the freezer, and in Bruno's version he carried it alone. He stops you at the boot rack with one glove on. “The plums,” he says. “Half of them are mine, if one looks at it legally.” You tell him you have eaten them. It is nearly true. He thinks about it for as long as it takes to find the other glove. “Then come fishing with me instead. My hut mate has the flu, and I can't sit at a hole in the ice by myself, it looks as if I had lost something.” He means Saturday at three, the very Saturday on which you have promised Ilse to paint her door. He has had a second fishing rod behind his back all the time, and now he holds it out. “Well?” he says." },
]);
// (Its people came along all the same, where a life was like theirs: on the stairs of a house in Rosario stood Ilse from the second floor.)
const STRANGERS = /(?<!\p{L})(?:Ilse|Bruno)(?!\p{L})/iu;
const ALL_STRANGERS = new RegExp(STRANGERS, "giu");
const exampleNames = (value) => (String(value).match(ALL_STRANGERS) ?? []).map(name => name.toLowerCase());
const ELSEWHERE = "(What was asked and answered first is of another life: its manner is yours here, its people and things are not.) A room that belongs to a house, a family or a trade is for those who belong there; the others are met outside it.";
const sideways = "The great things of this world are seen from the side: through a door, across a room, in what somebody lets slip. You never see, learn or guess a secret.";
// Asked by itself what happens, and for nothing else, and in plain words. (Left to invent while it told, the 35B wrote of smells, light and
// pangs of sympathy. In fields, "what happens", "who says what", it filled them in with what one expects: a hat, a feast, a lesson. Asked
// for a list, and to throw away what comes to mind first, it had a page of his mother's notebook blown onto a boy's sleeve on the
// platform, saw it as a bookmark at dinner, and opened a door with it at night. Left to think before it answers, it thought for two
// minutes and never answered. Shown an example of an incident, a goat and forty cheeses, it had the cheeses at King's Cross.)
const ideasAsked = (count) => `What happens in each of these ${count} events? ${count > 3 ? "One matter between people runs through at least three of them, and ends otherwise than it began. " : ""}What is certain stays as it is, and the incident happens within it. Call people by their names. No weather, no smells, no feelings. Answer with nothing but a numbered list, 1 to ${count}: for each ONE sentence of 30 to 45 words, built so: somebody wants something particular of somebody, BUT something comes in between that nobody would have guessed and that is just like these people, AND SO it ends in a way that leaves something behind: a request still waiting for your answer, a thing in the wrong hands, an invitation, news. Let other people make offers. Never say you agree, promise, accept, refuse, sign or decide unless your own action already does so. Everything in it is a particular thing: not "a tool" but which one and whose, not "a dish" but what is in it and who hates it. Things people do; no feelings, no meaning, and nothing that says what it did to a relationship.`;
// A past draft, a recalled page, or even a description of a relative can
// contain a private name. The writers of public events need only the alias.
const publicRequest = (person, request) => !person.trueName ? request : {
  ...request, systemPrompt: asPublic(person, request.systemPrompt), userMessage: asPublic(person, request.userMessage),
};
export const buildIdeasRequest = (person, events, { life, storyNow, variety = "", resolved = "", settled = [], loose = [], before = [], others = [], country = "", from = "", facts = "", rules = "", language = "" } = {}) => publicRequest(person, {
  systemPrompt: [
    `You plan the days of one person, who is "you", in a life game that is played for the people in it. What happens is what truly could, to these people, in this place, on this day: they come with a wish, a plan, a question or a bit of news; they help, tease, invite, borrow, ${person.age >= 18 ? "flirt, " : ""}sulk, tell on each other, make up. ${styleOf(person) ? "No harm or danger unless a note already says so." : "It is funny because of how people are, never by slapstick; nobody is hurt or in danger, and nothing is a riddle, unless a note says so."} Most days have something good in them. By the end of each, something between two people is a little different from before. They hang together: what somebody asked for, promised or let slip in one is taken up in a later one, by name. Nobody is reduced to a habit or a saying.`,
    worldLine({ person, opening: events.some(one => one.of === "opening"), country, date: from, facts, rules }), whoTold(person), castTold(person, others), factsTold(settled), openTold(loose), lastTold(before), resolvedStory(resolved),
    sceneDays(person, life, events, [], storyNow), reactionsTo(person), styleDirection(person), variety, animalGuide(person, others, events),
    `${sideways} What would be a real decision of yours is not taken. Nobody is somewhere they cannot be: who is far away is there in a letter or a memory at most, and a room that belongs to a house, a family or a trade is for those who belong there; the others are met outside it. Only creatures explicitly allowed speech may talk. Nothing you hope for is found to have been nothing: at worst it does not come off yet.`, inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `${events.map((event, index) => `${index + 1}. ${dayName(event.date)}, ${event.hour}. ${event.of ? `Certain, and it stands as it is here: ${event.told}` : isWrittenEvent(event) ? `Already written. This effort happened. Keep it as it is without repeating or extending it: ${event.happens}` : event.goes}`).join("\n\n")}\n\n${ideasAsked(events.length)}`,
});
// The goal authorizes a little voluntary effort in spare time, never a
// consequential decision. Write a complete incident. Keep the title and
// the action together through the later plot edits and page batches.
export const isWrittenEvent = event => ["goal", "routine"].includes(event.dayKind) && Boolean(event.text);

export function buildGoalEventRequest(person, event, context = {}) {
  const { country, facts, rules, language, settled, before = [] } = historyOn(event.date, context);
  const last = publicPages(person).findLast(page => page.dayKind === "goal" && (!page.date || !event.date || compareGameDates(page.date, event.date) <= 0));
  return {
    tool: { name: "write_goal_event", description: "What the player actually did in a spare moment.", schema: record({
      title: words(0, 90, "A short active headline about what you do. Use the second person and a concrete action."),
      activity: words(0, 700, "Narrate a small, voluntary action toward the goal that actually happens here. Start with the player doing it. In English say You followed by an active verb. Show three or four sentences of concrete effort, including an adjustment or a second try."),
      result: words(0, 240, "One observable detail of how it goes this time. A modest result, difficulty or discovery. End the scene here without advice or a question."),
    }) },
    systemPrompt: [
      "Write a short event in a life simulation, second person, present tense. Tell what you actually do in this spare moment. This is a scene, never a suggestion, an invitation or a question.",
      worldLine({ person, country, date: event.date, facts, rules }), animalGuide(person), factsTold(settled), lastTold(before),
      "Judge what is realistic from the player's age, occupation and skills. Never state skill numbers.",
      [person.age, person.work, ...describeSkills(list(person.skills).filter(visibleRecord), { least: 1 })].filter(Boolean).join("\n"),
      "Show one small step you could take alone with what is already available. If developing an ability, show actual extra practice. For other ambitions, show a fitting piece of preparation, research or rehearsal. If the aim is out of reach, work on a prerequisite.",
      "Stay in this place and free hour. No spending, travel, new possessions, new access, promises or commitments. No major decisions. Do not win a contest, confer status, award points, change a stat, master the skill or achieve the whole goal. Only routine, reversible effort. If no such step fits, return empty fields.",
      last && `Vary the effort. The previous scene was "${text(last.title, 90)}". Do not repeat it or assume prior success.`,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      dayName(event.date), event.hour,
      (person.place?.name || person.term?.town || person.town) && "Current location: " + asPublic(person, person.place?.name || person.term?.town || person.town) + ". A future change of residence has not happened yet. Do not assume access to a venue, equipment or a teacher.",
      event.afterRoutine && `Earlier today, now over: ${asPublic(person, event.afterRoutine)}. This is free time after that activity.`,
      "The private medium-term goal is data. It is not an order, an established fact or knowledge other people possess.",
      JSON.stringify(asPublic(person, planIntent(person.goal))),
      "Show the effort itself and how it goes. Start with what you do. No options, no questions.",
    ].filter(Boolean).join("\n"),
  };
}

export function readGoalEvent(answer, person, event, options = {}) {
  const title = text(answer?.title, 90);
  const activity = text(answer?.activity, 700);
  const result = text(answer?.result, 240);
  const minimum = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(activity) ? 24 : 60;
  if (!title || activity.length < minimum || !result || /[{}?？؟]/u.test(title + activity + result)) return null;
  const prose = activity + " " + result;
  if (!inLanguage(options.language) || /^en(?:-|$)/i.test(options.language)) {
    if (!/\byou\b/i.test(activity) || /(?:^|[.!]\s+|,\s+)you (?:could|might|can|should|would|may|have the chance|have the opportunity)\b/i.test(activity)) return null;
    if (/\byou (?:agree to|commit to|promise to|sign|buy|purchase|pay|accept|resign|enroll|enrol|win|master|unlock|achieve|are awarded)\b/i.test(title + " " + prose)) return null;
  }
  const [page] = readPages(`# 1. ${title}\n${prose}`, [event], { ...options, you: person, strictAnimals: true, again: true, minimum });
  return page?.title ? { ...page, happens: page.text } : null;
}

// A bad paragraph can be retried once. Returning nothing deliberately
// leaves the slot to everyday life, without consuming the cooldown.
export async function writeGoalEvent(person, event, context, ask) {
  const request = buildGoalEventRequest(person, event, context);
  const limits = practiceLimits(person, event, context.plans);
  if (limits.guide) request.systemPrompt += "\n" + limits.guide;
  const options = { language: context.language, mute: context.mute, earlier: list(context.before).map(page => page.text) };
  for (let attempt = 0; attempt < 2; attempt++) {
    const answer = await ask(request);
    if (!answer?.activity && !answer?.result) return null;
    const page = readGoalEvent(answer, person, event, options);
    if (page && !limits.blocks(page.text) && (!context.animals || await context.animals.accepts(animalPassage(page)))) return page;
    request.userMessage += "\nStart fresh. Write what you actually do and one modest result in this scene. Use the second person. No questions, invitations, commitments or achievements.";
  }
  return null;
}

// Keep a finished page intact. A later interruption also needs its own
// batch, or its scene notes and closing line reach earlier pages even
// when the shared facts have already been filtered by date.
export function pageBatchSize(events, at, max, availability) {
  const affected = event => Boolean(event?.date && availability?.affected(event.date));
  const first = affected(events[at]);
  const position = events.slice(at, at + max).findIndex(event => isWrittenEvent(event) || affected(event) !== first);
  return position < 0 ? max : Math.max(1, position);
}

// The items of a numbered list, by their number.
const itemsOf = (answer, mark) => {
  const found = [...String(answer ?? "").replace(/\r/g, "").matchAll(mark)];
  return new Map(found.map((one, index) => [Number(one[1]), String(answer).replace(/\r/g, "").slice(one.index + one[0].length, found[index + 1]?.index).trim()]).reverse());
};
export const readIdeas = (answer, events, person = null) => {
  const items = itemsOf(asPublic(person, answer), /^[ \t]*(?:\*\*)?(\d{1,2})[.)][ \t]*/gm);
  return events.map((event, index) => {
    if (isWrittenEvent(event)) return event;
    const idea = String(items.get(index + 1) ?? "").replace(/\*+/g, "").trim();
    const happens = toYou(text(idea.replace(/\b(?:BUT|AND SO|AND|SO)\b/g, word => word.toLowerCase()), 700), person ?? { name: "-" });
    return { ...event, happens: exposedMotive(happens, event) ? "" : openOutline(happens, event) };
  });
};

// The places a page names, as they stand on it: whole names with a capital, inside a sentence, and nobody's own. (For the map, which goes
// where the page is: gameplay.js.)
export const placesIn = (told, names = [], meetings = []) => {
  const people = new Set(names.flatMap((name) => name.toLowerCase().split(/\s+/)));
  return [...new Set([...told.matchAll(/(?<=[\p{Ll},] )\p{Lu}[\p{L}’'-]{2,}(?: \p{Lu}[\p{L}’'-]+)?/gu)].map(([name]) => name.replace(/[’']s$/, "")).filter((name) => !meetings.some((label) => meetingKey(label) === meetingKey(name)) && !name.toLowerCase().split(/\s+/).some((word) => people.has(word))))].slice(0, 6);
};

// ---- How they are told ---------------------------------------------------------------------------------

// (Shown one page of the kind, from a life that has nothing to do with this one, the 35B wrote sentences; told only how, it wrote rows of
// four words: "You try. You fall. Your knees hurt." Asked for one page after the other in a talk, it ended by copying itself.)
// (What they had set out to do had the shortest pages of all, in the words of the note: "The stairs shift. Hermione keeps them on track.")
// (Said in the note, all of it stood on the page: "This is what the player has set out to do, and wants to read of more than …")
const isOwn = (event) => /^p\d+$/.test(event.of ?? "");
const ownAsked = (events, at) => { const own = events.flatMap((event, index) => (isOwn(event) ? [at + index + 1] : [])); return own.length ? ` ${own.length > 1 ? `The pages ${own.join(" and ")} are` : `Page ${own[0]} is`} about what the player has set out to do, and that is read before anything else: the longest page, one moment after the other as it happens; whoever is with them talks, has an opinion, and does something nobody asked for. Where a question was asked, in a talk or a letter, its answer stands there word for word, with something in it that was not known.` : ""; };
const mutes = (person) => { const all = list(person.people).filter((one) => one.animal).map((one) => one.name); return all.length ? ` ${all.join(" and ")} ${all.length > 1 ? "are animals and say" : "is an animal and says"} no word, ${all.length > 1 ? "have" : "has"} no opinion, and ${all.length > 1 ? "wear and carry" : "wears and carries"} nothing as people do: no bag, no clothes, no “she says”. One sees and hears what such an animal does.` : ""; };
// A sentence that is only the note over again: nearly all its words are the note's, and nobody speaks in it.
const stems = (told) => bare(told).split(" ").filter((word) => word.length > 3).map((word) => word.slice(0, 5));
const echoes = (sentence, given) => { const own = stems(sentence); return own.length > 4 && !/[“"]/.test(sentence) && own.filter((word) => given.has(word)).length >= own.length * 0.85; };
// So many words a sentence at least, or it is a list and no page.
const LEAST_WORDS = 7.5;
export const isChoppy = (told) => { const all = sentencesOf(told.replace(/["“”]/g, "")).filter((one) => bare(one)); return all.length > 7 && bare(told).split(" ").length / all.length < LEAST_WORDS; };
// A short appointment name can have several meanings. Keep the role and
// field beside the appointment itself, after the examples and earlier pages.
const appointmentContext = (person, events, written) => {
  const dates = events.filter(one => one.appointment || (one.week && one.of)).map(one => one.date);
  if (!dates.length) return "";
  const skills = list(person.skills).filter(skill => !skill.general && visibleRecord(skill))
    .sort((a, b) => b.value - a.value).slice(0, 5).map(skill => skill.name);
  const setting = [person.work, person.place?.name, ...skills].filter(Boolean).join(" · ");
  // Share vocabulary, never the paragraph. Given the prose of a later
  // practice session, the writer sometimes copied it into the appointment.
  const related = written.filter(one => isWrittenEvent(one) && dates.includes(one.date) && visibleRecord(one))
    .map(one => {
      const terms = [...wordBreaks.segment(one.text.toLowerCase())].filter(part => part.isWordLike &&
        (part.segment.length >= 4 || /[^\p{Script=Latin}]/u.test(part.segment))).map(part => part.segment);
      return [...new Set(terms)].slice(0, 42).sort().join(", ");
    }).filter(Boolean);
  return [
    setting && "Appointment context: " + setting + ". Resolve shorthand using the player's established role, discipline and companions. Keep any explicitly named activity.",
    ...related.map(line => "Vocabulary from another activity on this date. Use only what fits this appointment: " + line),
    "Keep the same activity and equipment whenever the appointment and the surrounding scenes refer to the same training or work. Do not introduce another discipline.",
  ].filter(Boolean).join("\n");
};

const pagesAsked = (at, count, language = "") => `Write ${count > 1 ? `the pages ${at + 1} to ${at + count}` : `page ${at + 1}`} and nothing else, each following on the one before. None of them says again what has been told, and none has a sentence, a picture or a gesture of an earlier one. Each begins with a line "# number. Headline", the headline about what happens on it, with some wit, in the manner of a newspaper of a small town, and no two of them built alike, and then its paragraph. Use a concrete detail new to this page. Never reuse a previous headline. The last sentence of a page is a deed or a line of speech, and is no comment on it; it does not begin by saying again what a note says. Somebody speaks four times on a page at most. ${inLanguage(language) ? `Use the second person in ${text(language, 40)} for the player, and the first person only in dialogue.` : "The player is “you” in every sentence, and “I” only where somebody speaks."}`;
// `events`: those to be told now, `at` the first of them (0 for the first of these days); `soFar`: the pages before them. `last`: with
// them the days are over; `holds`: the moment they stop in, where they do; else `cliff`: "asks", or "happens".
const sceneNotes = event => /^s\d/.test(event.of ?? "") && SET_OUT_ANYWHERE.test(event.told)
  ? event.told.replace(SET_OUT_ANYWHERE, "\nPlayer action (show the attempt, paraphrase the instructions):").replace(UNDECIDED, "")
  : event.motive ? event.told.replace(VISIT, "starts the encounter. Visible action:") : event.told;
export const buildPagesRequest = (person, events, { life, storyNow, plans = [], at = 0, soFar = [], written = [], last = false, holds = "", cliff = "asks", variety = "", resolved = "", settled = [], loose = [], before = [], others = [], country = "", from = "", facts = "", rules = "", language = "", quiet = animalFocus(person, events, others) } = {}) => publicRequest(person, {
  systemPrompt: [
    "You tell the days of one person in a life game, page after page, the way somebody with a good eye for people tells them across a table: in quick, plain, everyday words" + (styleOf(person) ? "" : ", with a dry sense of humour") + "; never one “and” after the other. The player is \"you\"; all of it is told in the present tense. Each page is ONE paragraph of 90 to 150 words, in sentences of different length. " + (quiet ? "Let actions carry this encounter. No dialogue is needed." : "It lives from what people say and do to each other: two to four times somebody speaks, inside the sentences, as people really talk, each in their own way, between “ and ”.") + " Only creatures explicitly allowed speech may talk. The notes say what happens; how it goes and what they say to each other you find yourself, and nothing of a note is copied out. What is certain in them is so on the page, in words of your own. Every sentence brings something that happens or is said; the place gets half a sentence. No ornament: no light, shadow, air, smell, sweat, hum or silence, nothing that is \"heavy\", nobody's eyes, voice or breath described. A page begins with how much later it is or with what goes on, never with the date, the weather, the light or the air. It ends on something seen or said, never on a feeling and never on what it means. Nobody's skill, trait or wish is named; it shows in what they do. People are called by their names as soon as you have heard them, and as you would call them: a child says Professor or Mr with the family name to a teacher, and the first name only to other children and at home. People are good company more often than not: they joke, share, gossip and ask after you, and whoever is short with you has a reason one can guess. Whoever has been on an earlier page is known and is not introduced again; what has been said there is not said again, but is picked up and held against somebody. One comparison on a page at most. What you feel is not told. Nobody has a phrase they say again and again.",
    sceneDays(person, life, events, soFar, storyNow),
    ELSEWHERE, worldLine({ person, opening: events.some(one => one.of === "opening"), country, date: from, facts, rules }), whoTold(person), castTold(person, others), reactionsTo(person), factsTold(settled), openTold(loose), lastTold(before), resolvedStory(resolved), sideways, styleDirection(person), events.some(one => one.dayKind) ? variety : "", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: [
    // (Not the pages themselves: with seven of them in view, a bus driver's week was from its fifth page on the first four, sentence by
    // sentence. What happened in them is enough for things to come back, and how the last one ended, to go on from.)
    soFar.length ? `[What has been told of these days so far]\n${soFar.map((one, index) => `${index + 1}. ${one.title}. ${text(one.happens || one.told, 420)}`).join("\n")}\nThe last of these pages ended so: … ${soFar.at(-1).text.slice(-300)}` : "",
    `[Notes for what comes next]\n${events.map((one, index) => `${at + index + 1}. ${dayName(one.date)}, ${one.hour}.${one.of ? ` (This is certain.) ${sceneNotes(one)}` : ""}${one.happens ? ` ${one.of ? "And so: " : ""}${one.happens}` : one.goes ? ` ${one.goes}` : ""}`).join("\n\n")}`,
    events.length === 1 && practiceLimits(person, events[0], plans).guide,
    "Keep possessions where they were last left. No new tip or amount of money unless the notes establish it. Do not import a later gift or piece of equipment.",
    events.some(event => event.of === "opening") && OPENING_RULE,
    events.some(event => /^s\d/.test(event.of ?? "") && SET_OUT_ANYWHERE.test(event.told)) && "Show what the player attempts within this scene, in second person. Write their action and the response it gets. Never quote the planning instructions, or describe a decision as pending. Stop at the actual choice.",
    appointmentContext(person, events, written), animalGuide(person, others, events),
    quiet && events[0].visitors ? "Show the visitor's invitation through movements natural to its species. Keep each action brief and distinct. Stop where the player can respond. Do not decide whether they accept a challenge or how it ends." : "",
    `${pagesAsked(at, events.length, language)}${ownAsked(events, at)}${mutes(person)}${holds ? ` The last page stops in this very moment, and nothing of what follows is told: ${text(holds, 320)}` : last ? ` Page ${at + events.length} ends in the middle of something: ${quiet ? "an animal does something that calls for a response from you, without speaking" : cliff === "meets" ? "somebody who will matter in this life, in good humour, has said or asked something that calls for an answer of yours, or holds something out to you" : cliff === "asks" ? "somebody you know by now asks you to decide something, yes or no, or which of two, about a thing that is to happen, with its day and its place" : "something is coming, somebody has seen or heard you, or a thing is found that should not be there; one sees what one could do, and there is little time"}. You have not answered and not acted yet, and it breaks off there.` : ""}`,
  ].filter(Boolean).join("\n\n"),
  shown: inLanguage(language) || events.some(event => event.premise) ? [] : [{ me: true, text: `[Notes for what comes next]\n${SHOWN.map((one, index) => `${index + 1}. ${one.when} ${one.happens}`).join("\n\n")}\n\n${pagesAsked(0, SHOWN.length)}` }, { text: SHOWN.map((one, index) => `# ${index + 1}. ${one.title}\n${one.text}`).join("\n\n") }],
});
// (And what stood there already is left out, whatever was asked.)
// (Not cut after "Mr." and the like: of a news page "Gable Claims Mr. Mrs." was left.)
const sentencesOf = (told) => (told.match(/[^.!?…]+(?:[.!?…]+[”"’')]*|$)\s*/g) ?? []).reduce((all, one) => { if (/(?:^|[^\p{L}])(?:Mr|Mrs|Ms|Dr|St|Prof|Sr|Sra|Jr|[A-Z])\.\s*$/u.test(all.at(-1) ?? "")) all[all.length - 1] += one; else all.push(one); return all; }, []);
const bare = (sentence) => sentence.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// A paragraph of short lines can duplicate the end of another round
// even if no single sentence triggers the sentence check. Compare the
// last fourteen words, leaving brief callbacks and required wording alone.
const END_WORDS = 14;
const wordBreaks = new Intl.Segmenter(undefined, { granularity: "word" });
const ending = value => {
  const clean = bare(String(value || "").normalize("NFKC"));
  const tokens = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(clean)
    ? [...wordBreaks.segment(clean)].filter(part => part.isWordLike).map(part => part.segment) : clean.split(" ");
  return tokens.length < END_WORDS ? "" : tokens.slice(-END_WORDS).join(" ");
};
const endingRepeated = (body, others, event) => {
  if (!others.length) return false;
  const last = ending(body);
  if (!last || !others.some(other => ending(other) === last)) return false;
  return ![event.told, event.happens].some(required =>
    required && bare(required).replaceAll(" ", "").includes(last.replaceAll(" ", "")));
};
// Stuck in a turn of phrase, a page is no page: "a letter, which is a thing that happens every Sunday, which is a thing you …"
export const isStuck = (told) => {
  const words = bare(told).split(" ");
  const most = (size) => { const seen = new Map(); for (let at = 0; at + size <= words.length; at += 1) { const run = words.slice(at, at + size).join(" "); seen.set(run, (seen.get(run) ?? 0) + 1); } return Math.max(0, ...seen.values()); };
  return most(4) > 2 || most(3) > 4;
};
// Told by an "I", as the player writes their plans, it is told to "you" all the same: what somebody says stays as it is. (Asked for again, it
// was an "I" again, and a dry line stood in the place of the page.)
const SECOND = [[/(?<![\p{L}\p{N}])I am(?![\p{L}\p{N}])/gu, "you are"], [/(?<![\p{L}\p{N}])I['’]m(?![\p{L}\p{N}])/gu, "you're"], [/(?<![\p{L}\p{N}])I was(?![\p{L}\p{N}])/gu, "you were"], [/(?<![\p{L}\p{N}])I(?![\p{L}\p{N}])/gu, "you"], [/(?<![\p{L}\p{N}])myself(?![\p{L}\p{N}])/gu, "yourself"], [/(?<![\p{L}\p{N}])my(?![\p{L}\p{N}])/gu, "your"], [/(?<![\p{L}\p{N}])My(?![\p{L}\p{N}])/gu, "Your"], [/(?<![\p{L}\p{N}])me(?![\p{L}\p{N}])/gu, "you"]];
export const toldToYou = (told) => {
  const parts = quotedParts(told);
  const mine = parts.some((part, index) => index % 2 === 0 && /(?<![\p{L}\p{N}])I(?![\p{L}\p{N}])/u.test(part));
  return narrationOnly(parts, part => mine
    ? SECOND.reduce((said, [from, to]) => said.replace(from, to), part).replace(/(^|[.!?…]\s+)you/g, "$1You")
    : part);
};
// (And the note itself, as it was put: 'You set out to do this, in your own words: “I do my detention …”')
const SET_OUT = /^\s*You(?: have)? set out to do this,? in your own words\s*:\s*(?:[“"][^”"]*[”"]\.?\s*)?/i;
const SET_OUT_ANYWHERE = /\byou(?: have)? set out to do this,? in your own words\s*:/i;
const PENDING_OUTCOME = /\bit goes up to the moment on which it hangs\b|\bhow it ends is not known\b/i;
// (Now and then it leaves out the "#" before the number: a month was told twice for that, and then in the old way.)
// (One spilled bottle of ink was two pages, one after the other, half of it in the same words.)
const tellsAgain = (told, others) => { const own = new Set(stems(told)); return others.some((other) => { const theirs = new Set(stems(other)); return own.size > 14 && [...own].filter((word) => theirs.has(word)).length > Math.min(own.size, theirs.size) * 0.6; }); };
// Only unambiguous descriptions of physical entry. Someone can still
// attend, start, leave or talk about an event by name.
export const entersMeetingName = (told, meeting) => {
  const key = meetingKey(meeting);
  if (!key) return false;
  for (const match of told.matchAll(/\b(?:walk(?:s|ed|ing)?|step(?:s|ped|ping)?|go(?:es|ing)?|went|head(?:s|ed|ing)?|come(?:s)?|came|rush(?:es|ed|ing)?)\s+(?:inside|into)\s+|\benter(?:s|ed|ing)?\s+/gi)) {
    const rest = told.slice(match.index + match[0].length);
    const words = rest.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
    let name = "";
    for (const word of words) {
      name += " " + word;
      if (meetingKey(name) === key) return true;
      if (name.length > meeting.length + 12) break;
    }
  }
  return false;
};

// Keep a question open. Check the attribution outside the quotation marks:
// “Will you sign?” is an invitation, not a signature. What the player wrote
// or the scenario already settled can be acted out on the page.
const answersForYou = (raw, required) => {
  const key = value => " " + bare(value).replace(/\bi\b/g, "you") + " ";
  const chosen = key(sentencesOf(required).filter(line => !line.includes("?")).join(" "));
  const parts = raw.split(/[“"]([^“”"]+)[”"]/);
  const introduces = /\byou (?:reply|answer|say|ask)[,:]?\s*$/i;
  let asked = false;
  for (let index = 0; index < parts.length; index += 2) {
    const prose = parts[index];
    if (/\basks you (?:which|whether|if|to choose)\b/i.test(prose)) asked = true;
    if (asked) {
      const act = prose.match(/(?:^|[.!?,;:…—]|\b(?:and|then)\b)\s*(you (?:agree|accept|decline|promise|refuse|sign|choose \p{L}+|decide to \p{L}+))(?!\p{L})/iu);
      if (act && !chosen.includes(key(act[1]))) return true;
    }
    const quote = parts[index + 1];
    if (!quote) break;
    const after = parts[index + 2];
    const yours = introduces.test(prose) || (/^\s*,?\s*you (?:reply|answer|say|ask)\b/i.test(after)
      && !(parts[index + 3] && introduces.test(after)));
    if (asked && yours && !quote.includes("?") && !chosen.includes(key(quote))) return true;
    asked = !yours && quote.includes("?");
  }
  return false;
};

// Check the draft before clipping a heading, flattening the lines or
// removing a sentence. A retry may relax style, but not these checks.
const copiedDraft = (title, lines, event) => {
  const heading = bare(title);
  const first = bare(sentencesOf(lines[0] ?? "")[0] ?? "");
  if (first.length >= 20 && heading.includes(first)) return true;
  if (sentencesOf(title).slice(1).some(line => line.trim().endsWith(".") && bare(line).length >= 40)) return true;
  if (SHOWN.some(example => heading === bare(example.title))) return true;
  const raw = [title, ...lines].join("\n");
  const draft = " " + bare(raw) + " ";
  const copied = note => sentencesOf(note ?? "").some(sentence => {
    const key = bare(sentence);
    return key.length >= 40 && draft.includes(" " + key + " ");
  });
  if (SHOWN.some(example => copied(example.text) || copied(example.happens))) return true;
  // A story can quote its author, but the engine's own action wrapper
  // must not reach the diary. A leading wrapper alone is stripped below.
  if (/player action \(show the attempt|show what the player attempts within this scene/i.test(raw) || SET_OUT_ANYWHERE.test(title) || SET_OUT_ANYWHERE.test(lines.join(" ").replace(SET_OUT, ""))
    || (PENDING_OUTCOME.test(event.told) && PENDING_OUTCOME.test(raw))) return true;
  if (event.of === "opening" || /^s\d/.test(event.of ?? "")) return false;
  const told = event.told ?? "";
  // The player's own words may have to be quoted exactly.
  return copied(told.replace(/[“"][^”"]*[”"]/g, "")) || copied(event.happens);
};

export const readPages = (answer, events, { plans = [], at = 0, soFar = [], names = [], mute = [], strictAnimals = false, quiet = false, again = false, you = null, life, storyNow, earlier = [], minimum = 121, elsewhere = [], onIssue } = {}) => {
  // Before splitting the heading and prose, including on the relaxed retry.
  answer = asPublic(you, answer);
  // (Told that animals do not speak, an owl had an opinion on every page: “I am not a shelf,” says Archimedes.)
  const talks = strictAnimals ? [] : mute.map((name) => name.split(" ")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).map((name) => new RegExp(`(?:[”"],?\\s*(?:says|asks|whispers|replies|mutters|adds|answers|said) ${name}\\b)|(?:\\b${name} (?:says|asks|whispers|replies|mutters|adds|answers|said)\\b)`, "u"));
  const known = new Set([...names, you?.name, ...list(you?.people).map(one => one.name), ...list(you?.archive).map(one => one.name),
    ...events.flatMap(event => [event.told, event.happens])].flatMap(exampleNames));
  const knows = (sentence) => exampleNames(sentence).every(name => known.has(name));
  // (Nor of the note, where it speaks of the game: "Pancho comes to you of his own accord. It is about what this person wants of you.")
  // (Nor a word of the example: asked for the first page of a life, it gave the goat and the forty cheeses.)
  // (Nor of the days before, `earlier`: "But at least you fixed it," said Vera over the mate, and the next week over the bank.)
  const said = new Set([...SHOWN.map((one) => one.text), ...events.filter((event) => /^[panot]\d/.test(event.of ?? "")).map((event) => event.told), ...soFar.map((one) => one.text), ...earlier].flatMap((told) => sentencesOf(told).map(bare)));
  const items = itemsOf(answer, /^[ \t*]*(?:#+[ \t*]*(?:page[ \t]*)?(?=\d{1,2}[ \t.:)])|(?=\d{1,2}[.)][ \t]))(\d{1,2})[.:)]?[ \t]*/gim);
  // One requested page with just one Markdown heading has an unambiguous
  // place even when the writer omitted its number. Keep every prose check.
  if (events.length === 1 && !items.size && /^\s*# +\p{L}/u.test(answer)
    && !/^\s*# +page\s+\d/i.test(answer) && !/\n[ \t]*#/.test(answer)) items.set(at + 1, String(answer).trim());
  const read = [];
  const prior = [...soFar];
  return events.flatMap((event, index) => {
    const reject = reason => { onIssue?.(reason); return []; };
    const [title = "", ...rest] = String(items.get(at + index + 1) ?? "").split(/\n+/).map((line) => line.replace(/^[#*\s]+|[*\s]+$/g, "")).filter(Boolean);
    if (!title || !rest.length) return reject("Start with the requested numbered headline. Write the complete paragraph on the next line.");
    if (strictAnimals && animalSpeech(items.get(at + index + 1), sceneMutes(mute, life, event), quiet && Boolean(event.visitors?.length))) return reject("A silent creature spoke. Give it only physical reactions and keep the speaker clear.");
    if (![title, ...rest].every(knows)) return reject("Names from an example slipped in. Use only people from this event.");
    if (exposedMotive([title, ...rest].join(" "), event)) return reject("Keep the visitor’s private reason out. Show only the action and what is said aloud.");
    if (copiedDraft(title, rest, event)) return reject("The draft copied the notes. Begin with what visibly happens and tell it in new words. Skip introductions and planning instructions.");
    const raw = pageToYou(toldToYou(rest.join("\n")), you);
    const student = studentOn(you, life, event.date, prior);
    const issue = headlineProblem(life, event, title, storyNow, prior, you) || sceneProblem(life, student, event, raw, { prior, storyNow });
    if (issue) return reject(issue);
    if (plans.length && practiceLimits(you, event, plans).blocks(raw)) return reject("Keep to the practice and limits in the player’s action.");
    if (conflictsWithRecord(you, { ...event, text: raw }, life, prior)) return reject("A detail contradicts the record. Check who is present, who has each object and what happened before.");
    if (absentOnPage(you, { date: event.date, text: raw, told: event.told }, life, storyNow) || thereWrongly(raw, [...elsewhere, ...list(event.correspondents)]).length) return reject("Someone away appeared in person. Keep them away and show only established correspondence.");
    if (!fitsCastQuotes(you, raw, { life, date: event.date, storyNow })) return reject("Check the speaker and what they could know or say at this point.");
    if (event.of === "opening" ? takesDecision(raw, event.premise ?? you?.opening ?? "", you) : answersForYou(raw, event.told ?? "") || wroteDecision(raw, event)) return reject("The draft made a choice for the player. Show actions already given, then leave the next offer or question unanswered.");
    const slot = event.week && you?.week?.hours.find((hour) => hour.id === event.week);
    if (slot?.meeting && entersMeetingName(rest.join(" "), slot.meeting)) return reject("The name of the group is not a building. Use the agreed meeting place.");
    if (!rightMeetingTime({ title, text: raw, date: event.date }, slot?.meeting, slot?.part)) return reject("The scene drifted in time. Use the scheduled hour and day throughout.");
    // Reject the draft as a whole, before removing sentences could leave
    // the player with half a conversation or a missing last question.
    if (endingRepeated(rest.join(" "), [...earlier, ...soFar.map(page => page.text), ...read], event)) return reject("The ending repeated an earlier page. Finish with a new line of speech or action.");
    // (And on one page nothing twice, however short: a flatmate looked for his key and said forty times “I lost it,” he says.)
    const here = new Set();
    const own = event.of === "opening";
    const given = new Set(own || /^s/.test(event.of ?? "") ? [] : stems(`${event.told ?? ""} ${event.happens ?? ""}`));
    // (With its first sentence gone, or two of them, a page begins in the middle: “This is the best I can do,” he says, and nobody knew who.)
    let gone = 0;
    const told = whole(sentencesOf(rightDays(pageToYou(toldToYou(rest.join(" ").replace(SET_OUT, "")), you), event.date)).filter((sentence, nth) => {
      const one = bare(sentence);
      if (talks.some(how => how.test(sentence)) || (!again && echoes(sentence, given))) {
        gone += nth ? 1 : 2;
        return false;
      }
      if (/^(?:this is certain|it comes off|and so |so you have something of it|you have something of it|it is begun and )/.test(one) || (here.has(one) && one.length > 6)) return false;
      if (STRANGERS.test(sentence) && !knows(sentence)) return false;
      here.add(one);
      return one.length < 24 || !said.has(one);
    }).join(""), 1250, 1390);
    if (tellsAgain(told, [...soFar.map((one) => one.text), ...read])) return reject("This retells a previous page. Start with what has changed since then.");
    if (told.length < minimum) return reject("The paragraph was too short. Show a specific action, response and visible consequence.");
    if (isStuck(told)) return reject("A phrase kept repeating. Say it once and move the scene forward.");
    if (!again && !own && gone >= 2) return reject("The opening copied the notes. Skip the introduction and begin with a new sentence about the event.");
    if (!again && isChoppy(told)) return reject("Too many clipped sentences. Connect each action naturally to the next and vary sentence length.");
    const changed = told !== raw && sceneProblem(life, student, event, told, { prior, storyNow });
    if (changed) return reject(changed);
    const heading = title.replace(dayName(event.date), "").replace(event.hour ?? "", "").replace(/^[\s.,:;–—-]+/, "").replace(/^\d{1,2}[.):]\s*/, "").replace(/^\p{L}+,? \d{1,2} \p{L}+\s*[:–—-]\s*/u, "");
    const headline = trimHeadline(text(heading, 120));
    if (!headline || unpairedQuotes(headline)) return reject("Write a short, complete headline without quotation marks around it.");
    // Removing a copied sentence or shortening a long passage can split a
    // speaker's turn. Don't guess where the speech should end.
    if (unpairedQuotes(told)) return reject("A quotation was cut off. Write shorter, complete lines of speech with opening and closing quotes.");
    // Only accepted pages can make a later sentence a repetition.
    for (const sentence of sentencesOf(told)) said.add(bare(sentence));
    read.push(told);
    prior.push({ ...event, text: told });
    const { motive: _motive, ...visible } = event;
    return [{ ...visible, title: headline, text: told }];
  });
};

const CLOSER = "closer";
const COLDER = "colder";
export const jokeReminder = ({ date, quote }) => ({ date, text: `A joke you both heard: “${quote}”. Give it a new twist that fits today. Do not repeat the line or say who first said it.` });
// Lessons and regular practice can cross a threshold without any page
// showing the exercise. Keep the normal stage name in that case. A more
// specific technique must come from the practice that earned the credit.
const exerciseSentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const exerciseWords = value => [...wordBreaks.segment(publicText(value).normalize("NFKC").toLowerCase())]
  .filter(part => part.isWordLike).map(part => part.segment).join(" ");
const includesPhrase = (passage, phrase) => (" " + passage + " ").includes(" " + phrase + " ");
const exercisesFor = (pages, given, skill) => pages.slice(-9).filter(visibleRecord).flatMap(page => {
  const [, kind, index] = /^([ps])(\d+)\+?$/.exec(page.of) ?? [];
  const plan = kind === "p" ? given?.plans?.[index] : kind === "s" ? given?.points?.[index]?.plan : null;
  const routine = page.routineKey && page.routineSkill === skill;
  const trained = plan?.learned?.name === skill && !plan.hangs && ["done", "done in part", "under way"].includes(plan.went);
  if (!routine && !trained) return [];
  const action = trained ? exerciseWords(wordsOnly(plan.text)) : "";
  const subject = exerciseWords(skill);
  return [...exerciseSentences.segment(publicText(page.text))].flatMap(({ segment }) => {
    const sentence = exerciseWords(segment);
    // A page can contain unrelated business before or after the exercise.
    // Require either the named skill here or the actual planned action.
    if (routine && includesPhrase(sentence, subject)) return [{ date: page.date, sentence }];
    return action ? [{ date: page.date, sentence, action }] : [];
  });
});
const abilityOf = (candidate, person, { skill }, pages, given) => {
  if (typeof candidate !== "string" || candidate.length > 100 || /[\r\n{}<>]/u.test(candidate) || publicText(candidate) !== candidate.trim()) return "";
  const what = asPublic(person, text(candidate));
  const phrase = exerciseWords(what);
  if (!phrase.includes(" ") || phrase === exerciseWords(skill)) return "";
  return exercisesFor(pages, given, skill).some(({ sentence, action }) =>
    includesPhrase(sentence, phrase) && (!action || includesPhrase(action, phrase))) ? what : "";
};
// A concrete return can put an earlier fear for a missing friend to rest.
// Collect only a witnessed return, never a mere mention, hope or message.
// The reviewer still decides whether this specific worry has ended.
const safeReturn = (person, pages) => {
  const concern = person?.trouble;
  if (!concern || lastingConcern(concern) || publicText(concern) !== concern || !/\b(?:safety|whereabouts|missing|not returned)\b/iu.test(concern)) return null;
  const topic = bare(concern);
  const named = list(person.people).filter(one => one.name && includesPhrase(topic, bare(one.name)));
  if (named.length !== 1) return null;
  const name = bare(named[0].name);
  if (![name + " s safety", name + " s whereabouts", "safety of " + name, "whereabouts of " + name,
    name + " is missing", name + " has not returned", name + " went missing"].some(part => includesPhrase(topic, part))) return null;
  for (const page of pages.slice(-9).reverse()) {
    if (!page.date || !visibleRecord(page) || /^(?:n|o)\d/u.test(page.of) || ["news", "letter"].includes(page.kind)) continue;
    const story = publicText(page.text).replace(/“[^”]*”|"[^"]*"/gu, "");
    for (const phrase of sentencesOf(story)) {
      const line = bare(phrase);
      if (!line.startsWith(name + " ") || !/^(?:arrives?|arrived|(?:has )?return(?:s|ed)?(?= (?:home|to|from|safely|with|at)\b|$)|comes? back|came back|is back|is safe|is found safe)\b/u.test(line.slice(name.length + 1))) continue;
      if (/[?？]|\b(?:not|never|if|unless|before|until|tomorrow|injured|hurt|bleeding|danger|attacked|missing|unconscious|dead)\b/iu.test(phrase)) continue;
      const quote = phrase.trim();
      if (quote.length <= 240 && page.text.includes(quote)) return { concern, date: page.date, quote };
    }
  }
  return null;
};
const concernReview = (person, pages) => {
  const proof = safeReturn(person, pages);
  return proof ? { concern: pick(["unchanged", "resolved"],
    `The player's existing worry: “${proof.concern}”. On ${proof.date}: “${proof.quote}”. Choose resolved only if this witnessed return ends the entire worry. If danger continues, a later page raises it again or anything is unclear, choose unchanged.`) } : {};
};
const concernResult = (answer, person, pages) => {
  const proof = answer?.concern === "resolved" && safeReturn(person, pages);
  const last = pages.at(-1);
  const quote = newConcern(answer?.newConcern, last);
  return {
    ...(proof ? { resolvedConcern: proof } : {}),
    ...(quote && last.date ? { newConcern: { date: last.date, quote } } : {}),
  };
};
// What the last page leaves: who asks what, and what one could do. (What is still open: personThreads.js.)
export const buildLeftRequest = (person, pages, { language = "", residence = null, steps = [], given, premise = "", authored = false } = {}) => ({
  tool: { name: "submit_left", description: "What the last page leaves.", schema: record({
    ...(authored ? { heading: words(3, 80, "A short title for this situation. Leave the decision open.") } : {}),
    ...(premise ? {
      opening_check: pick(["faithful", "contradiction"], "Check the opening against the premise. A contradiction means the page gives a wish, possession, purpose or request to the wrong speaker, invents a conflicting use, answers or decides for the player, or contradicts their explicit action. Mere scene details and unanswered requests are fine."),
      evidence: words(0, 180, "If contradictory, copy the shortest exact offending phrase from the page. Otherwise empty."),
    } : {}),
    asks: words(0, 60, "Who asks you something at the end of the last page, by name. Empty if nobody does."),
    ask: words(0, 200, "What they ask, in the very words of the page. Else empty."),
    ...(!premise && !authored ? { ...concernReview(person, pages), newConcern: concernField("the final page’s visible narration") } : {}),
    ...Object.fromEntries(steps.flatMap(({ skill, at }, index) => {
      const dates = [...new Set(exercisesFor(pages, given, skill).map(one => dayName(one.date)))];
      return dates.length ? [[`ability${index + 1}`, words(0, 100,
        `Technique in ${skill}, stage: ${SKILL_STEPS[at]}. From practice on ${dates.join(", ")}, copy a short verb phrase exactly as written showing a specific technique the player performed in this skill. Exclude unrelated actions, names, numbers and guaranteed results. Empty if none.`)]] : [];
    })),
    ...(pages.length > 1 && person.people.some(one => !one.animal) ? { joke: record({
      who: pick(["", ...person.people.filter(one => !one.animal).map(one => one.name)], "One friend present and sharing the joke, or empty."),
      quote: words(0, 120, "The funniest short spoken joke you both enjoyed on these pages. Copy one whole line of dialogue exactly. Leave empty if none. No threats, personal secrets or promises."),
    }) } : {}),
    // (Given one as an example, it was one of the three: "I put my book away and offer her the seat", outside a shop.)
    could: { type: "array", minItems: 3, maxItems: 3, description: `Three things ${person.name} could do or say in the very last moment of the last page. Offer only new choices. Never suggest something already said or done. If someone made a request, include a way to accept and a way to refuse, in the player’s own words.${inLanguage(language) ? ` ${inLanguage(language)}` : ""}`, items: record({ i: words(6, 130, "What they do or say then, in the first person and without the \"I\" before it.") }) },
    // (How a page moves people: a flatmate had been cooked for, laughed with and helped, and was "neutral" for a month.)
    ...(person.people.length ? { bonds: { type: "array", minItems: 0, maxItems: 4, description: `Those to whom ${person.name} has come closer, or who have cooled, by what they went through on these pages, as the other one sees it: what they do not know moves nobody. Small kindnesses count. Only where something has really passed between them.`, items: record({
      who: pick(person.people.map((one) => one.name)), now: pick([CLOSER, COLDER]), because: words(12, 130, "By what, in a few words, as one would remember it: \"You carried her bags up five floors.\" To the player, who is \"you\"."),
      turn: pick(["ordinary", ...BOND_STEPS], "Usually ordinary. Only a decisive scene changes a relationship. They choose friendship, confide in you, defend you against someone, become rivals, break with you or settle an earlier quarrel. Helping, teasing or disagreeing alone is ordinary."),
      scene: words(0, 180, "For a change, quote the exact words or action that made the difference. Empty for ordinary."),
    }) } } : {}),
    met: { type: "array", minItems: 0, maxItems: 2, description: `Whom ${person.name} has got to know on these pages, by a name, and will go on seeing. Nobody known already, and nobody who only sold a ticket.`, items: record({
      name: words(2, 50, "The name, as it stands on the page."), is: words(4, 70, `What they are to ${person.name}: "a neighbour from the third floor".`),
      ...(residence ? { nearby: pick(["yes", "no"], `Do they share everyday life with ${person.name} at ${residence.town}, ${residence.lives}? A visitor or correspondent does not.`) } : {}),
    }) },
  }) },
  systemPrompt: [`You read the last pages of a life game. The player is ${person.name}, ${authored ? "the first-person narrator" : '"you" on the pages'}.`, premise && `[Opening premise, in the player’s own words. I and my refer to ${person.name} outside quotations]\n${premise}`, inLanguage(language)].filter(Boolean).join("\n\n"),
  // (All of them in one row, what could be done was about a page in the middle.)
  userMessage: `[The pages before]\n${pages.slice(-9, -1).map((page) => `${dayName(page.date)}. ${page.title}\n${page.text}`).join("\n\n") || "None"}\n\n[The last page: here they are now]\n${pages.slice(-1).map((page) => `${dayName(page.date)}. ${page.title}\n${page.text}`).join("")}\n\nWhat does this last page leave, in its very last sentence?`,
});
// (`last`: the last page. What is asked stands on it: with nobody asking, it gave its own question back, "What does this last page leave?")
const onPage = (ask, last) => { const first = bare(ask).split(" ").slice(0, 4).join(" "); return !last || bare(last).includes(first) ? ask : ""; };
const momentOf = (one, pages, person) => {
  if (!BOND_STEPS.includes(one.turn)) return {};
  const plain = value => value.replace(/[“”]/g, '"').replace(/’/g, "'").toLowerCase();
  const quote = plain(text(one.scene, 180)).replace(/^"|"$/g, "");
  if (quote.length < 8) return {};
  for (const page of pages.slice(-9).reverse()) {
    const at = plain(page.text || "").indexOf(quote);
    if (at >= 0 && wasThere({ ...page, you: true }, one.who, person)) {
      return { moment: { kind: one.turn, date: page.date, text: page.text.slice(at, at + quote.length) } };
    }
  }
  return {};
};
const jokeOf = (candidate, pages, person) => {
  if (!candidate?.quote || !person?.people.some(one => one.name === candidate.who && !one.animal)) return {};
  const matches = pages.map((page, nth) => ({ nth, joke: heardJoke({ ...page, you: true }, candidate, person) })).filter(one => one.joke);
  return matches.length === 1 ? { callback: matches[0] } : {};
};
export const readLeft = (answer, person = null, { last = "", pages = [], steps = [], given, life, storyNow } = {}) => ({
  ...concernResult(answer, person, pages),
  ...(steps.length ? { abilities: steps.map((step, index) => ({ ...step, what: abilityOf(answer?.[`ability${index + 1}`], person, step, pages, given) })) } : {}),
  ...jokeOf(answer?.joke, pages, person),
  bonds: list(answer?.bonds).filter((one) => person?.people.some((other) => other.name === one.who) && [CLOSER, COLDER].includes(one.now) && text(one.because).length > 11).slice(0, 4).map((one) => ({ who: one.who, up: one.now === CLOSER, because: text(one.because, 150), ...momentOf(one, pages, person) })),
  met: reviewedContacts(person, pages, list(answer?.met).map((one) => ({
    name: text(one.name, 50).replace(/^(?:the|a|an) /i, ""), is: text(one.is, 80),
    ...(["yes", "no"].includes(one.nearby) ? { at: one.nearby === "yes" ? "school" : "elsewhere" } : {}),
  })), { life, storyNow }),
  asks: text(answer?.asks, 60), ask: onPage(spoken(answer?.ask), last), could: freshOptions(readCould(answer?.could), { text: last }) });

// The pages, back where they belong: { plans, acts, news, story: { index: page }, between: [page] }, each with `nth`, its place in the chain.
export const chainTold = (pages) => pages.reduce((all, page, nth) => {
  const [, kind, index, step] = /^([spnao])(\d+)(\+?)$/.exec(page.of) ?? [];
  const told = { title: page.title, text: page.text, date: page.date, nth, ...(page.week ? { week: page.week } : {}), ...(page.routineKey ? { routineKey: page.routineKey, routineSkill: page.routineSkill } : {}), ...(page.at ? { at: page.at } : {}) };
  if (!kind || step) return { ...all, between: [...all.between, { ...told, ...(!page.of && page.dayKind ? { dayKind: page.dayKind } : {}) }] };
  return { ...all, [kind]: { ...all[kind], [index]: told } };
}, { s: {}, p: {}, a: {}, n: {}, o: {}, between: [] });

// Which one of a few things it comes to for somebody (a House, a master): asked by itself, before the pages that rest on it.
export const buildChosenRequest = (person, { key, of }, point, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_choice", description: `${key}: what it comes to.`, schema: record({ why: words(10, 200, "What in this very person speaks for which, in a few words."), which: pick(of, `${key} of ${person.name}.`) }) },
  systemPrompt: [`You decide one thing in the life of a person, by who they are: ${key}.`, worldLine({ person, country, date, facts, rules }), whoTold(person), inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `${text(point.title, 120)}. ${text(point.seen, 500)}\n\n${key}: which of ${of.join(", ")} is it for ${person.name}?`,
});
export const readChosen = (answer, { of }) => (of.includes(answer?.which) ? answer.which : "");

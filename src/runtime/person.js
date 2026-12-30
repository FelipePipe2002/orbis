/*! Open Historia — somebody the player lives as © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/person.test.js
//
// "i wanted in the future be able to create a player experience, like be able to
// play a character" (a player, 2026-12-23). A game can be lived as one person:
// `game.country` is then the country they live in, not one they govern, and
// world.person is who they are, what they set out to do, the people they know
// and what has happened to them (docs/playing-a-person.md).
//
// A small model asked for a wage gave one that was years out of date, and
// miscopied a sum it was shown. So it only ever picks words ("about the average
// wage", "days of pay"), and everything about money is worked out here. The
// diary is kept here too, apart from the timeline: what somebody's employer
// said to them is no business of the newspaper's or of the history of the world.
//
// world.person: { name, about, town, ready, age, work, lives, trouble, health,
//   mood, money: { unit, inHand, pay, costs, log }, people, plans, asks, agreed,
//   diary, worldSince, newsSince } — plain data, no React and no AI. Each of the
//   people keeps what was said between them (`talk`) and what goes on in their own
//   life (`matter`, `own`: AI/personOthers.js, weekly since `othersSince`); what the two agreed on is
//   in `agreed`, and comes to pass on its day (AI/personTalk.js).

import { characterExtras, trackingChanges } from "./characterEditor.js";
import { hasProfile, profileRows, startStats, statsOf } from "./lifeProfile.js";
import { normalizeSetupFacts, setupContext } from "./lifeSetup.js";
import { recentChanges, withChanges } from "./lifeChanges.js";
import { currentConcern, lastingConcern, newConcern, reunited, sceneSettlesConcern } from "./lifeConcerns.js";
import { distinctDiaryTitles } from "./diaryTitles.js";
import { withRules } from "./kept.js";
import { privacyOf, publicText, visibleRecord } from "./recordVisibility.js";
import { styleOf } from "./storyStyle.js";
import { afterMatches, decidedMatch, keptMatch, matchOnPage, standingsOf } from "./standings.js";
import { isPart } from "./lifeClock.js";
import { meetingDetails, sceneAgreements, talkAgreement } from "./invitations.js";
import { courseChoices, lessonBySubject } from "./courseChoices.js";
import { learningRecord } from "./curriculum.js";
import { studiedThrough } from "./studies.js";
import { appointmentResults, planOnPage } from "./appointments.js";
import { normalizeOdd, oddTold } from "./lifeOdd.js";
import { LORE_MOST, SECRETS_KEPT, confidences, loreTold, nameTold, normalizeLore, normalizeTold, seemsOf, withNothingTold } from "./lore.js";
import { almanacFigure } from "./almanac.js";
import { isActiveFeatureEnabled } from "./activeFeatures.js";
import { FAME_SAID, OFFER_DAYS, TALKED, fameOf, gainedBy } from "./fame.js";
import { FAR_BELOW, describeSkills, gapOf, hasSkills, leanOfGap, levelOf, normalizeSkills, withPractice } from "./skills.js";
import { addGameDays, compareGameDates, diffGameDays, isGameDate, parseGameDate } from "./gameDates.js";
import { ageOn, companionIdentity, livesInWorld, personFromCast } from "./lifeWorld.js";
import { clearMeetingFacts, factLines, normalizeFacts } from "./facts.js";
import { normalizeApproached, normalizeIdeas, withApproached } from "./initiative.js";
import { normalizeThreads, threadLines } from "./threads.js";
import { meetingsWith, normalizeWeek, withHoursTold, withMeeting } from "./week.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 400).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const mark = (value, fallback) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Math.max(0, Math.min(100, Math.round(Number(value)))) : fallback);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
// The day they were born, where the player has written it: "born on 17 February 1980", "Born: February 17th, 1980", "born 1980-02-17".
export const bornIn = (about) => {
  const [, said = ""] = /\bborn\b(.{0,60})/is.exec(String(about ?? "")) ?? [];
  const day = (year, month, date) => (month >= 1 && month <= 12 && date >= 1 && date <= 31 ? `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}` : "");
  const numbers = /^\W{0,3}(?:on\W+)?(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(said);
  if (numbers) return day(numbers[1], Number(numbers[2]), Number(numbers[3]));
  const first = /^\W{0,3}(?:on\W+)?(?:the\W+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(\p{L}{3,9}),?\s+(\d{4})\b/iu.exec(said);
  const second = /^\W{0,3}(?:on\W+)?(\p{L}{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/iu.exec(said);
  const month = (name) => MONTHS.findIndex((one) => one.startsWith(name.toLowerCase().slice(0, 3)) && one.startsWith(name.toLowerCase().replace(/\.$/, ""))) + 1;
  return first ? day(first[3], month(first[2]), Number(first[1])) : second ? day(second[3], month(second[1]), Number(second[2])) : "";
};
// (Taken for a person, somebody's owl wrote them a letter: "Boss, Harry coughed blood.")
const isBeast = (is) => /(?:^|\s)(?:owl|dog|puppy|cat|kitten|horse|pony|mare|toad|rat|parrot|rabbit|hamster|goat|donkey|mule|mutt)$/i.test(is) && !/talking|speaking/i.test(is);
const sum = (value) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);

// So much is written of them in short; what lies behind it has a place of its own (lore.js).
export const ABOUT_MOST = 4000;
export const PEOPLE_MOST = 16;
export const PLANS_MOST = 4;
export const GOAL_MOST = 300;
export const ROUTINE_MOST = 1200;
// A player can put one habit on each line. Keep the boundaries when the
// save is opened again. A cleared routine has no lingering pause flag.
const routineFields = (text, paused) => {
  const routine = typeof text === "string" ? text.trim().replace(/[ \t]+/g, " ").replace(/ *[\r\n]+ */g, "\n")
    .slice(0, ROUTINE_MOST).replace(/[\uD800-\uDBFF]$/, "").trimEnd() : "";
  return routine ? { routine, ...(paused === true ? { routinePaused: true } : {}) } : {};
};
export const withRoutine = (person, text, paused = false) => {
  const { routine, routinePaused, ...rest } = person;
  return { ...rest, ...routineFields(text, paused) };
};
// Normal is the original roll, including in saves made before this choice.
export const canChooseApproach = text => !!text && !/[{}]/.test(text);
const planChoice = plan => canChooseApproach(plan?.text) && ["careful", "bold"].includes(plan.approach) ? { approach: plan.approach } : {};
// Every page is kept: twenty years of days, as players let them pass. What the AI reads of them: AI/personMemory.js.
const DIARY_MOST = 4000;
const CHAPTERS_MOST = 12;
const LOG_MOST = 40;
const MEMORY_MOST = 6;
// What has gone out of `memory` waits here to be sifted (siftDue), and the few things that stay for good.
const OLDER_MOST = 24;
const LASTING_MOST = 4;
const ASKS_MOST = 5;
const TALK_MOST = 24;
export const REPLY_LENGTH = 700;
// A talk lasts for one game day. Its first line still counts for undo
// and duplicate replies even after a dozen exchanges. Once another
// day starts, only the usual recent history needs to stay.
const keptTalk = (lines) => {
  const last = lines.at(-1)?.date;
  if (!last || lines.length <= TALK_MOST) return lines.slice(-TALK_MOST);
  let first = lines.length - 1;
  while (first && lines[first - 1].date === last) first -= 1;
  return lines.slice(Math.min(first, lines.length - TALK_MOST));
};
// (A great scene of nine turns has sixty: with room for twenty-four, its page forgot how it had begun.)
const LINES_MOST = 90;
const PURSUITS_MOST = 6;
const AGREED_MOST = 6;
const FAME_MOST = 40;
// A scene that changed a relationship outlasts the next small favour.
export const BOND_STEPS = ["Became friends", "Shared a secret", "Stood up for you", "Became rivals", "Fell out", "Made up"];
const keptMoment = moment => visibleRecord(moment) && BOND_STEPS.includes(moment.kind) && clean(moment.date, 20) && clean(moment.text, 200)
  ? { moment: { kind: moment.kind, date: clean(moment.date, 20), text: clean(moment.text, 200) } } : {};
const earnedMoment = (one, change) => {
  const kind = change.moment?.kind;
  const before = one.moment?.kind;
  if (one.animal || !kind || before === kind) return {};
  if (change.up === ["Became rivals", "Fell out"].includes(kind)) return {};
  // Being friendly after a quarrel does not settle it. Nor is a small
  // kindness enough to replace a confidence with a first friendship.
  const estranged = before === "Fell out" || before === "Became rivals";
  if (kind === "Made up" ? !estranged : change.up && estranged) return {};
  if (kind === "Became friends" && (before || one.feels < 55)) return {};
  if (kind === "Shared a secret" && one.feels < 65) return {};
  return keptMoment(change.moment);
};

// Retain up to three shared updates alongside the last five steps.
// A whole private matter should not erase what the player just learned.
const keepNews = all => {
  const shared = all.filter(entry => entry.known && visibleRecord(entry)).slice(-3);
  return all.filter((entry, index) => index >= all.length - 5 || shared.includes(entry));
};
const together = entry => visibleRecord(entry) && visibleRecord(entry.together) && clean(entry.together.with)
  && clean(entry.together.text) && entry.text?.includes(entry.together.text)
  ? { together: { with: clean(entry.together.with, 60), text: clean(entry.together.text, 500) } } : {};
const TIMES_MOST = 4;
const TALKED_MOST = 3;
// What is only spoken of is spoken of for so long.
const TALKED_DAYS = 30;
// An agreement without a day is spoken of no more after this many.
// And nobody waits for an answer to "tonight?" longer than this.
const ASK_DAYS = 12;

// How each plan went, as the diary keeps it.
export const WENT = Object.freeze({ done: "done", "done in part": "part", "under way": "going", "turned down": "refused", impossible: "impossible" });
// "skill": they have come a level further in something (`what`: which level).
// "heard": somebody they know tells them of their own life; "days": an ordinary stretch of it, when they set out to do nothing.
// "story": something of the scenario's own story, where they were (lifeWorld.js).
// "raise": their pay followed prices; "vote": an election, `what` being the party they voted for ("" where they did not).
export const DIARY_KINDS = Object.freeze(["plan", "people", "news", "money", "start", "raise", "vote", "skill", "heard", "days", "story", "opening", "next"]);
// Whether days have passed for them, or they have acted in the scene it begins with: until then who they are can still be written anew.
export const hasLived = (person) => list(person?.diary).some((entry) => entry.kind !== "start" && !(entry.kind === "opening" && !list(entry.lines).some((line) => line.me)));
// Next inherits the opening's round. Its scenes can be played before time first moves.
export const isFirstTurn = (person) => list(person?.diary).every((entry) => ["start", "opening"].includes(entry.kind) || (entry.kind === "next" && entry.round === 0));
// Where and how it begins, in the player's words (AI/personOpening.js).
export const OPENING_MOST = 2500;

// ---- The record ----------------------------------------------------------------------------

const asMemory = (raw) => list(raw).map((entry) => ({ ...privacyOf(entry), date: clean(entry?.date, 20), text: clean(entry?.text, 200), ...(entry?.life === true ? { life: true } : {}) })).filter((entry) => entry.text);
// (`life`: for good, and not only for some years.)
const remembered = (raw) => {
  const all = asMemory(raw.memory);
  const [older, lasting] = [[...asMemory(raw.older), ...all.slice(0, -MEMORY_MOST)].slice(-OLDER_MOST), asMemory(raw.lasting).slice(-LASTING_MOST)];
  return { memory: all.slice(-MEMORY_MOST), ...(older.length ? { older } : {}), ...(lasting.length ? { lasting } : {}) };
};
// (Asked to leave it empty, a small model writes "empty".)
const NO_WISH = /^(?:empty|none|nothing(?: in particular)?|n\/a|no change|unchanged)[.!]?$/i;
const normalizeKnown = (raw) => {
  const name = clean(raw?.name, 60);
  if (!name) return null;
  return {
    name, is: clean(raw.is, 80), wants: NO_WISH.test(clean(raw.wants)) ? "" : clean(raw.wants, 200), feels: mark(raw.feels, 50), base: mark(raw.base, Math.max(30, Math.min(80, mark(raw.feels, 50)))), since: clean(raw.since, 20), met: clean(raw.met, 20),
    ...remembered(raw),
    ...companionIdentity(raw),
    ...(raw.pinned === true ? { pinned: true } : {}),
    talk: keptTalk(list(raw.talk).map((line) => ({ ...privacyOf(line), ...(line?.declined === true ? { declined: true } : {}), me: line?.me === true, text: clean(line?.text, line?.me === true ? 600 : REPLY_LENGTH), date: clean(line?.date, 20) })).filter((line) => line.text)),
    // How they are, in a line, and whether they are an animal (AI/personSkills.js buildOthersRequest).
    ...(clean(raw.manner, 140) ? { manner: clean(raw.manner, 140) } : {}),
    ...(raw.animal == null && raw.speaks !== true && isBeast(clean(raw.is, 80)) ? { animal: true } : {}),
    // Who they are, as one would tell a friend, and what they keep to themselves (AI/personPortrait.js).
    ...(clean(raw.portrait, 520) ? { portrait: clean(raw.portrait, 520) } : {}), ...(clean(raw.hides, 230) ? { hides: clean(raw.hides, 230) } : {}),
    // What last brought them closer or further away: what a player reads beside how they feel.
    ...keptMoment(raw.moment),
    ...(clean(raw.why?.text, 160) ? { why: { ...privacyOf(raw.why), text: clean(raw.why.text, 160), date: clean(raw.why.date, 20), up: raw.why.up === true } } : {}),
    // How much closer they have come on the last day they did (grownBy).
    ...(clean(raw.risen?.date, 20) ? { risen: { date: clean(raw.risen.date, 20), by: Math.max(0, sum(raw.risen.by)) } } : {}),
    // How they write and talk, and what they call the player's person.
    ...(clean(raw.voice?.way) || clean(raw.voice?.calls) ? { voice: { way: clean(raw.voice.way, 230), calls: clean(raw.voice.calls, 40) } } : {}),
    // What they are good at, asked with it; none until then.
    ...(list(raw.skills).length ? { skills: normalizeSkills(raw.skills) } : {}),
    // What has happened in their own life. `known`: the player's person has heard of it.
    // `matter`: what it is about, in which part of their life, the steps still ahead and its two ends; the `area` alone once that is over.
    ...(clean(raw.matter?.area, 20) ? { matter: { area: clean(raw.matter.area, 20), ...(clean(raw.matter.text) ? { text: clean(raw.matter.text, 260), ahead: list(raw.matter.ahead).map((step) => clean(step, 260)).filter(Boolean).slice(0, 4), well: clean(raw.matter.well, 260), ill: clean(raw.matter.ill, 260), ...(clean(raw.matter.partner) && visibleRecord(raw.matter) ? { partner: clean(raw.matter.partner, 60) } : {}), steps: Math.max(0, sum(raw.matter.steps)), ...(!visibleRecord(raw.matter) ? { secret: true } : {}) } : {}) } } : {}),
    ...(list(raw.own).length ? { own: keepNews(raw.own.map((entry) => ({ date: clean(entry?.date, 20), text: clean(entry?.text, 500), ...together(entry), ...(!visibleRecord(entry) ? { secret: true } : entry.known === true ? { known: true } : {}) })).filter((entry) => entry.text)) } : {}),
    // Where they are to be found, in a scenario with a school of its own (lifeWorld.js): "school", or nothing.
    ...(["school", "elsewhere"].includes(raw.at) ? { at: raw.at } : {}),
    // Who lives somewhere else: they call or write (a mother in another town had handed over a plate of sweets).
    ...(raw.away === true ? { away: true } : {}),
    // What they came with last, so that it is something else the next time (AI/personRequest.js actAbout).
    ...(clean(raw.came, 120) ? { came: clean(raw.came, 120) } : {}),
    // What they felt and wanted before the last talk, to begin it anew.
    ...(clean(raw.before?.date, 20) ? { before: { date: clean(raw.before.date, 20), wants: clean(raw.before.wants, 200), feels: mark(raw.before.feels, 50),
      ...(Array.isArray(raw.before.meetings) ? { meetings: normalizeWeek({ hours: raw.before.meetings })?.hours.filter((hour) => hour.meeting && hour.with === name) ?? [] } : {}),
      ...(list(raw.before.meetingFacts).length ? { meetingFacts: normalizeFacts(raw.before.meetingFacts) } : {}),
    } } : {}),
    // How far today's words have moved them already: talk alone wins nobody over in an afternoon.
    ...(clean(raw.swayed?.date, 20) && sum(raw.swayed?.by) ? { swayed: { date: clean(raw.swayed.date, 20), by: sum(raw.swayed.by) } } : {}),
  };
};
// Months gone by, told once: `lines`, a sentence for each of the pages that mattered, in the order of their dates; `through`, the last page in it.
const normalizeChapter = (raw) => (clean(raw?.title) && list(raw?.lines).length && clean(raw?.through, 80) ? {
  from: clean(raw.from, 20), to: clean(raw.to, 20), title: clean(raw.title, 90), lines: list(raw.lines).map((line) => ({ date: clean(line?.date, 20), text: clean(line?.text, 250) })).filter((line) => line.text), pages: Math.max(1, sum(raw.pages)), through: clean(raw.through, 80),
} : null);
// What goes on in the country and the world as it is lived with there (AI/personTimes.js). `level`: 1, people speak of it; 2, it
// has changed ordinary days; 3, it has turned them upside down. `signs`: what one sees of it, as of `signed`; `them`: what it is to this person.
const normalizeTime = (raw) => (clean(raw?.id) && clean(raw?.name) ? {
  ...privacyOf(raw),
  id: clean(raw.id, 120), name: clean(raw.name, 60), title: clean(raw.title, 200), since: clean(raw.since, 20), level: Math.max(1, Math.min(3, sum(raw.level))), seen: clean(raw.seen, 200),
  signs: list(raw.signs).map((sign) => clean(sign, 200)).filter(Boolean).slice(0, 4), ...(clean(raw.signed, 20) ? { signed: clean(raw.signed, 20) } : {}), ...(clean(raw.them) ? { them: clean(raw.them, 260) } : {}),
} : null);
// A point on the map: where they are now.
const normalizePlace = (raw) => {
  const [lng, lat] = [Number(raw?.lng), Number(raw?.lat)];
  const country = clean(raw?.country, 80);
  return raw && Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? { name: clean(raw.name, 80), ...(country ? { country } : {}), lng, lat } : null;
};
// A scene as it is read: who says or does what. No `who` is what happens; `me`, the player's own words.
const normalizeLines = (raw) => list(raw).map((line) => ({ ...privacyOf(line), who: clean(line?.who, 60), says: clean(line?.says, line?.who ? 600 : 1400), ...(line?.me === true ? { me: true } : {}) })).filter((line) => line.says).slice(-LINES_MOST);
// A player can leave the scene before the result is known. The choice lasts until the result replaces it.
export const sceneClosed = (entry) => entry?.over === true || entry?.hangs?.closed === true;
// A joke stays on the page where it was heard. Keep a witness, never
// infer the speaker from a name in the narration.
export const heardJoke = (entry, joke, person) => {
  const who = clean(joke?.who, 60), quote = clean(joke?.quote, 120).replace(/^["“«「]|["”»」]$/gu, "");
  if (quote.length < 8 || !who || !visibleRecord(joke) || !wasThere(entry, who, person)) return null;
  const said = clean(entry.text, 1400).match(/“[^”]+”|"[^"]+"|«[^»]+»|「[^」]+」/gu) ?? [];
  return said.some(line => line.slice(1, -1).trim() === quote) ? { who, quote } : null;
};
const normalizeEntry = (raw, standings) => {
  const title = clean(raw?.title, 140);
  if (!title) return null;
  const hangs = raw.over !== true && Object.values(WENT).includes(raw.hangs?.went)
    ? { went: raw.hangs.went, comes: clean(raw.hangs.comes, 400), ...(["side", "other"].includes(raw.hangs.point) ? { point: raw.hangs.point } : {}), ...(raw.hangs.closed === true ? { closed: true } : {}) } : null;
  const closed = sceneClosed({ over: raw.over, hangs });
  const joke = raw.joke && heardJoke(raw, raw.joke);
  return {
    ...privacyOf(raw),
    id: clean(raw.id, 80), date: clean(raw.date, 20), round: Math.max(0, sum(raw.round)), kind: DIARY_KINDS.includes(raw.kind) ? raw.kind : "plan", title, text: clean(raw.text, raw.kind === "start" ? OPENING_MOST : 1400),
    ...(list(raw.unanswered).length ? { unanswered: list(raw.unanswered).map(name => clean(name, 60)).filter(Boolean).slice(0, 12) } : {}),
    ...(raw.kind === "days" && clean(raw.dayKind, 24) ? { dayKind: clean(raw.dayKind, 24) } : {}),
    ...(raw.kind === "days" && raw.dayKind === "goal" && clean(raw.goalQuestion, 240) ? { goalQuestion: clean(raw.goalQuestion, 240) } : {}),
    ...(raw.kind === "days" && raw.dayKind === "routine" && typeof raw.routineKey === "string" && /^[\w:.-]{1,64}$/.test(raw.routineKey) ? { routineKey: raw.routineKey } : {}),
    ...(joke ? { joke } : {}),
    ...keptMatch(raw.match, standings, hangs),
    ...(raw.tracking?.length ? { tracking: list(raw.tracking).map(trackingChanges).filter(changes => changes.length).slice(-80) } : {}),
    ...(clean(raw.plan, 300) ? { plan: clean(raw.plan, 300), ...(raw.again === true ? { again: true } : {}) } : {}), ...(Object.values(WENT).includes(raw.went) ? { went: raw.went } : {}),
    ...(raw.you === true ? { you: true } : {}), ...(normalizePlace(raw.at) ? { at: normalizePlace(raw.at) } : {}), ...(clean(raw.who, 60) ? { who: clean(raw.who, 60) } : {}), ...(sum(raw.feels) ? { feels: sum(raw.feels) } : {}), ...(sum(raw.money) ? { money: sum(raw.money) } : {}),
    ...(clean(raw.what, 80) ? { what: clean(raw.what, 80) } : {}), ...(sum(raw.followers) ? { followers: sum(raw.followers) } : {}),
    ...(clean(raw.skill, 40) && Number(raw.grew) > 0 ? { skill: clean(raw.skill, 40), grew: Math.round(Number(raw.grew) * 100) / 100 } : {}),
    ...(normalizeLines(raw.lines).length ? { lines: normalizeLines(raw.lines) } : {}),
    // What the player could do there (AI/personDeeds.js), for as long as they have not.
    ...(list(raw.could).length && !closed ? { could: list(raw.could).map((one) => clean(one, 220)).filter(Boolean).slice(0, 3) } : {}),
    // A match, an exam, a duel: the page stops where it can still go either way, and how it ends by itself is kept for when the player
    // leaves it alone (AI/personRequest.js `turns`).
    ...(hangs ? { hangs } : {}),
    // Whether the player stepped into it, and how that ended.
    ...(raw.over === true ? { over: true } : !closed && raw.alone === true ? { alone: true } : {}), ...(clean(raw.turned, 680) ? { turned: clean(raw.turned, 680) } : raw.over !== true && clean(raw.now, 300) ? { now: clean(raw.now, 300) } : {}),
  };
};
const normalizeMoney = (raw) => ({
  unit: clean(raw?.unit, 20) || "$", inHand: sum(raw?.inHand), pay: Math.max(0, sum(raw?.pay)), costs: Math.max(0, sum(raw?.costs)), usual: Math.max(1, sum(raw?.usual) || 800),
  log: list(raw?.log).map((entry) => ({ date: clean(entry?.date, 20), amount: sum(entry?.amount), about: clean(entry?.about, 140) })).filter((entry) => entry.amount && entry.about).slice(-LOG_MOST),
});

export const normalizePerson = (raw) => {
  const name = clean(raw?.name, 60);
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !name) return null;
  const names = new Set();
  const unique = (one) => one && !names.has(fold(one.name)) && names.add(fold(one.name));
  const contacts = list(raw.people).map(normalizeKnown).filter(unique);
  const archive = [...contacts.slice(PEOPLE_MOST), ...list(raw.archive).map(normalizeKnown).filter(unique)];
  const cups = standingsOf(raw.standings);
  const changes = recentChanges(raw.changes);
  const setupFacts = normalizeSetupFacts(raw.setupFacts);
  const learning = learningRecord(raw.learning);
  const choices = courseChoices(raw.courseChoices);
  const goal = typeof raw.goal === "string" ? clean(raw.goal, GOAL_MOST) : "";
  return {
    name, about: clean(raw.about, ABOUT_MOST), town: clean(raw.town, 80), ready: raw.ready === true,
    // Private direction for occasional free hours. Never an action, a
    // settled fact or part of the description other people receive.
    ...(goal ? { goal } : {}),
    ...routineFields(raw.routine, raw.routinePaused),
    ...(learning.length ? { learning } : {}),
    ...(choices.length ? { courseChoices: choices } : {}),
    ...(styleOf(raw) ? { storyStyle: styleOf(raw) } : {}),
    // How far north they live, for the season (null: not known).
    latitude: raw.latitude === null || raw.latitude === undefined || raw.latitude === "" || !Number.isFinite(Number(raw.latitude)) ? null : Math.max(-90, Math.min(90, Number(raw.latitude))),
    // The story behind them, in the player's words, and who may know it (runtime/lore.js). `loreText`: as it was typed, until it
    // has been gone through; `seems`: what people take them for; `trueName`: where they live under another.
    ...(String(raw.loreText ?? "").trim() ? { loreText: String(raw.loreText).slice(0, LORE_MOST) } : {}), ...(list(raw.lore).length ? { lore: normalizeLore(raw.lore) } : {}), ...(clean(raw.opening) ? { opening: String(raw.opening).trim().slice(0, OPENING_MOST) } : {}), ...(raw.back?.name ? { back: raw.back } : {}), ...(list(raw.nameTo).length ? { nameTo: normalizeTold(raw.nameTo) } : {}), ...(clean(raw.seems, 420) ? { seems: clean(raw.seems, 420) } : {}), ...(clean(raw.trueName, 60) && fold(raw.trueName) !== fold(name) ? { trueName: clean(raw.trueName, 60) } : {}),
    // What people there find unusual about them (runtime/lifeOdd.js).
    ...(normalizeOdd(raw.odd) ? { odd: normalizeOdd(raw.odd) } : {}),
    // The pay a player typed for themselves, in their own money: 0 where the game works it out.
    typedPay: Math.max(0, sum(raw.typedPay)),
    // `born`: they grow older. `tags`, `entered`, `sheet`, `gauges`, `castId`: what a scenario's own world sets down of them (lifeWorld.js).
    ...cups, ...(setupFacts ? { setupFacts } : {}), ...(changes.length ? { changes } : {}),
    // (By the player's own words first: "born on 17 February 1980" had his birthday in October, and was twelve in his first term.)
    ...(bornIn(raw.about) || clean(raw.born, 20) ? { born: bornIn(raw.about) || clean(raw.born, 20) } : {}), ...(list(raw.tags).length ? { tags: list(raw.tags).map((tag) => clean(tag, 40)).filter(Boolean).slice(0, 12) } : {}), ...(clean(raw.entered, 20) ? { entered: clean(raw.entered, 20) } : {}), ...(clean(raw.term?.town, 60) ? { term: { town: clean(raw.term.town, 60), lives: clean(raw.term.lives, 160) } } : {}), ...(list(raw.company?.with).length ? { company: { with: list(raw.company.with).map((name) => clean(name, 60)).filter(Boolean).slice(0, 8), home: clean(raw.company.home, 200) } } : {}), ...(raw.meant && typeof raw.meant === "object" && Object.keys(raw.meant).length ? { meant: Object.fromEntries(Object.entries(raw.meant).slice(0, 5).map(([key, value]) => [clean(key, 30), clean(value, 80)])) } : {}), ...(clean(raw.castId, 60) ? { castId: clean(raw.castId, 60) } : {}),
    ...characterExtras(raw),
    ...(list(raw.sheet).length ? { sheet: list(raw.sheet).map((line) => ({ ...privacyOf(line), key: clean(line?.key, 30), value: clean(line?.value, 160) })).filter((line) => line.key && line.value).slice(0, 14) } : {}),
    ...(raw.gauges && typeof raw.gauges === "object" && Object.keys(raw.gauges).length ? { gauges: Object.fromEntries(Object.entries(raw.gauges).slice(0, 5).map(([name, value]) => [clean(name, 30), mark(value, 80)])) } : {}),
    age: Math.max(0, Math.min(1000, sum(raw.age))), work: clean(raw.work, 160), lives: clean(raw.lives, 200), trouble: clean(raw.trouble, 340),
    ...(clean(raw.trouble) && isGameDate(raw.troubleSource?.date) ? { troubleSource: {
      date: raw.troubleSource.date, page: clean(raw.troubleSource.page, 80), line: Math.max(0, sum(raw.troubleSource.line)),
    } } : {}),
    health: mark(raw.health, 80), mood: mark(raw.mood, 60), money: normalizeMoney(raw.money),
    people: contacts.slice(0, PEOPLE_MOST),
    ...(archive.length ? { archive } : {}),
    plans: list(raw.plans).map((plan) => ({ id: clean(plan?.id, 60), text: clean(plan?.text, 300), ...planChoice(plan) })).filter((plan) => plan.id && plan.text).slice(0, PLANS_MOST),
    // (What somebody asks in the scene it begins with is answered there, and is no letter to be answered.)
    asks: list(raw.asks).map((ask) => ({ ...privacyOf(ask), who: clean(ask?.who, 60), text: clean(ask?.text, 240), date: clean(ask?.date, 20), ...(ask?.now === true ? { now: true } : {}) })).filter((ask) => ask.who && ask.text && !list(raw.diary).some((entry) => entry?.kind === "opening" && !entry.over && entry.date === ask.date && entry.who === ask.who)).slice(-ASKS_MOST),
    // The moment the player had time stop at, to act in it: the next days begin there.
    ...(isPart(raw.clock) ? { clock: raw.clock } : {}),
    ...(clean(raw.stopped?.until) ? { stopped: { date: clean(raw.stopped.date, 20), until: clean(raw.stopped.until, 240) } } : {}),
    agreed: list(raw.agreed).map((one) => ({ ...privacyOf(one), id: clean(one?.id, 60), who: clean(one?.who, 60), text: clean(one?.text, 240), date: clean(one?.date, 20), day: clean(one?.day, 20), ...meetingDetails(one), broken: one?.broken === true })).filter((one) => one.id && one.who && one.text).slice(-AGREED_MOST),
    // What they have begun and wait to hear of: it comes back by itself (pursuitsDue).
    pursuits: list(raw.pursuits).map((one) => ({ id: clean(one?.id, 60), text: clean(one?.text, 300), so: clean(one?.so, 400), who: clean(one?.who, 60), since: clean(one?.since, 20), next: clean(one?.next, 20) })).filter((one) => one.id && one.text).slice(-PURSUITS_MOST),
    place: normalizePlace(raw.place),
    // What they are good at (runtime/skills.js). `skillsOpen`: the player may still say otherwise, until days have passed with them.
    skills: normalizeSkills(raw.skills), skillsOpen: raw.skillsOpen === true,
    followers: Math.max(0, sum(raw.followers)),
    // What won or cost them followers, and how many they were after it.
    fame: list(raw.fame).map((entry) => ({ date: clean(entry?.date, 20), by: sum(entry?.by), to: Math.max(0, sum(entry?.to)), about: clean(entry?.about, 140), ...(clean(entry?.post, 12) ? { post: clean(entry.post, 12) } : {}) })).filter((entry) => entry.by).slice(-FAME_MOST),
    // A brand that would pay for a post, and until when; and when the last one wrote.
    offer: clean(raw.offer?.who, 60) && sum(raw.offer?.sum) > 0 ? { who: clean(raw.offer.who, 60), wants: clean(raw.offer.wants, 160), sum: sum(raw.offer.sum), until: clean(raw.offer.until, 20) } : null,
    offered: clean(raw.offered, 20),
    diary: list(raw.diary).map(entry => normalizeEntry(entry, cups.standings)).filter(Boolean).slice(-DIARY_MOST), chapters: list(raw.chapters).map(normalizeChapter).filter(Boolean).slice(-CHAPTERS_MOST),
    // Whom they mean to vote for in the election of that day.
    vote: clean(raw.vote?.date, 20) ? { date: clean(raw.vote.date, 20), party: clean(raw.vote.party, 80) } : null,
    worldSince: clean(raw.worldSince, 20), newsSince: clean(raw.newsSince, 20), othersSince: clean(raw.othersSince, 20), wantsSince: clean(raw.wantsSince, 20),
    // What is so: who has what, what somebody is going through (facts.js).
    ...(list(raw.facts).length ? { facts: normalizeFacts(raw.facts) } : {}),
    // What the others have in mind for them, and what they came with (initiative.js).
    ...(normalizeIdeas(raw.ideas) ? { ideas: normalizeIdeas(raw.ideas) } : {}), ...(list(raw.approached).length ? { approached: normalizeApproached(raw.approached) } : {}),
    // What an ordinary week of theirs is made of (week.js).
    ...(normalizeWeek(raw.week, raw.people) ? { week: normalizeWeek(raw.week, raw.people) } : {}),
    // What is still open and comes back one day (threads.js), and up to where they have been gone through. (`loose`: the lines of an older save.)
    threads: normalizeThreads(raw.threads, raw.loose),
    ...(raw.threadsRead && Number.isFinite(Number(raw.threadsRead.round)) ? { threadsRead: { round: Number(raw.threadsRead.round), date: clean(raw.threadsRead.date, 20), ...(raw.threadsRead.played === true ? { played: true } : {}) } } : {}),
    // Those they have lost.
    ...(list(raw.lost).length ? { lost: list(raw.lost).filter(Boolean).map((one) => ({ ...companionIdentity(one), name: clean(one.name, 60), is: clean(one.is, 80), date: clean(one.date, 20) })).filter((one) => one.name).slice(-20) } : {}),
    times: list(raw.times).map(normalizeTime).filter(Boolean), timesSince: clean(raw.timesSince, 20),
  };
};

// As the AI is told how somebody writes and talks.
export const addressFor = (one, name) => {
  const calls = one?.voice?.calls;
  if (/^(?:by (?:the |their )?)?(?:surname|last name|family name)$/i.test(calls)) return name.split(" ").at(-1);
  if (!calls || /^(?:by (?:the |their )?)?(?:first|given) name$/i.test(calls)) return name.split(" ")[0];
  return calls;
};
export const voiceTold = (one, name) => [
  one?.voice?.way ? ` You write and talk ${one.voice.way}.` : "",
  one?.voice?.calls ? ` You call ${name} "${addressFor(one, name)}", now and then.` : "",
].join("");

// What somebody is to the player, on a screen: "neighbour" (Lucia had read "his neighbour").
export const whatTheyAre = (one) => clean(one?.is, 80).replace(/^(?:his|her|their)\s+/i, "");

// A page of the diary in one piece, for whoever was there: since pages are scenes, their lines are
// what is known of them. (Read for its text alone, a landlord knew that he had offered something and
// no longer what: "the very delivery route you need to take to pay your rent", 2026-12-24.)
export const pageTold = (entry, most = 600) => {
  if (!entry?.lines?.length && !entry?.you) return clean(entry?.text, most);
  const scene = entry.lines?.length
    ? `${entry.title}. ${entry.lines.filter(visibleRecord).map(line => line.who ? `${line.who}: "${line.says}"` : line.says).join(" ")}`
    : `(“You” is the player.) ${entry.text}`;
  const full = clean(entry.turned ? `${scene} ${entry.turned}` : scene, Infinity);
  if (full.length <= most) return full;
  // Keep the most recent answer and resolution. The next round reads the
  // end of this excerpt to learn which questions are still open.
  if (most < 40) return clean(full, most);
  const lead = Math.floor(most / 4);
  const start = full.slice(0, lead).replace(/\s+\S*$/, "");
  const end = full.slice(-(most - lead - 3)).replace(/^\S*\s+/, "");
  return start + " … " + end;
};

// An explicit conversation belongs to its participants. Only prose without
// a speaker or addressee needs the older name-based evidence of presence.
const nameWords = value => " " + value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
export const wasThere = (entry, name, person) => {
  if (!name || !visibleRecord(entry)) return false;
  const lines = list(entry.lines);
  if (!lines.every(visibleRecord)) return false;
  // A letter someone could not receive remains in the sender's diary.
  // The recipient's name on the envelope is not evidence they witnessed it.
  if (list(entry.unanswered).some(who => fold(who) === fold(name))) return false;
  if (entry.who === name || lines.some(line => !line.me && line.who === name)) return true;
  if (entry.who || lines.length || entry.kind === "heard" || !entry.you) return false;
  const prose = nameWords(String(entry.text ?? "").replace(/“[^”]*”|«[^»]*»|"[^"]*"|「[^」]*」/gu, " "));
  const first = name.split(" ")[0];
  if (first !== name && prose.includes(nameWords(name))) return true;
  return first.length > 2 && prose.includes(nameWords(first))
    && ![...list(person?.people), ...list(person?.archive)].some(one => one.name !== name && fold(one.name.split(" ")[0]) === fold(first));
};

// The three most recent jokes are in play. Wait at least a week and
// leave them out of difficult visits or conversations with strangers.
export const sharedJoke = (person, who, date) => {
  const friend = list(person.people).find(one => one.name === who);
  if (!friend || friend.animal || friend.feels < 60) return null;
  const page = list(person.diary).filter(entry => entry.joke && visibleRecord(entry)).slice(-3).reverse()
    .find(entry => entry.joke.who === who && diffGameDays(entry.date, date) >= 7 && heardJoke(entry, entry.joke, person));
  return page ? { date: page.date, quote: page.joke.quote } : null;
};

// What things cost there, for whoever is asked for a price: about, by what people earn.
export const pricesTold = (money) => { const about = (share) => moneyText(round2(money.usual * share), money.unit); return `An ordinary month's pay is ${about(1)}; a small flat costs about ${about(0.33)} a month, a room ${about(0.16)}, a week's food ${about(0.09)}, an evening out ${about(0.03)}, a day's casual work brings ${about(0.045)}.`; };

// ---- What is not forgotten --------------------------------------------------------------------------
//
// The story so far, as the AI is told it: the first things of what lies far back, and all of the last two chapters.
export const storyTold = (person) => person.chapters.flatMap((chapter, index, all) => (index >= all.length - 2 ? chapter.lines : chapter.lines.slice(0, 2))).slice(-18).map((line) => `- ${line.date} ${line.text}`).join("\n");
// The pages no chapter holds yet.
export const openPages = (person) => {
  const last = list(person.chapters).at(-1);
  if (!last) return person.diary;
  const at = person.diary.findLastIndex((entry) => entry.id === last.through);
  return at >= 0 ? person.diary.slice(at + 1) : person.diary.filter((entry) => compareGameDates(entry.date, last.to) > 0);
};
// The pages of each chapter, as many lists as there are chapters.
export const chapterPages = (person) => {
  let from = 0;
  return list(person.chapters).map((chapter) => {
    const at = person.diary.findLastIndex((entry) => entry.id === chapter.through);
    const pages = at >= from ? person.diary.slice(from, at + 1) : [];
    from = Math.max(from, at + 1);
    return pages;
  });
};
// The pages the next chapter is made of, or null: once so many are open, all but the latest.
export const CHAPTER_AT = 34;
const LEFT_OPEN = 14;
const CHAPTER_PAGES = 30;
export const chapterDue = (person) => {
  const open = openPages(person);
  if (open.length < CHAPTER_AT) return null;
  const pages = open.slice(0, Math.min(CHAPTER_PAGES, open.length - LEFT_OPEN));
  return pages.some((entry) => entry.id) ? pages : null;
};
export const withChapter = (person, pages, chapter) => ({ ...person, chapters: [...list(person.chapters), { ...chapter, from: pages[0].date, to: pages.at(-1).date, pages: pages.length, through: pages.findLast((entry) => entry.id).id }] });
// And the first chapters as one, once there are many.
const CHAPTERS_TOLD = 8;
const ERA_OF = 4;
export const eraDue = (person) => (list(person.chapters).length > CHAPTERS_TOLD ? person.chapters.slice(0, ERA_OF) : null);
export const withEra = (person, chapters, era) => ({ ...person, chapters: [{ ...era, from: chapters[0].from, to: chapters.at(-1).to, pages: chapters.reduce((all, one) => all + one.pages, 0), through: chapters.at(-1).through }, ...person.chapters.slice(chapters.length)] });
// Those who have begun to forget, and what they never will (AI/personMemory.js readSift): it stays word for word, and may
// move for good what they come back to feeling (`base`).
const SIFT_AT = 5;
export const siftDue = (person) => person.people.filter((one) => list(one.older).length >= SIFT_AT);
export const withSifted = (person, found) => ({
  ...person, people: person.people.map((one) => { const said = list(found).find((entry) => fold(entry.who) === fold(one.name)); return said ? { ...one, older: [], lasting: said.lasting, base: mark(one.base + said.after * 5, one.base) } : one; }),
});
export const forLife = (one) => list(one?.lasting).filter((entry) => entry.life);
export const lastingTold = (one) => list(one.lasting).filter(visibleRecord).map((entry) => `${entry.date} ${entry.text}`).join(" / ");

// Whether the game is one person's life. (Read before a world is normalised, too.)
export const livesAsPerson = (world) => Boolean(clean(world?.person?.name));

// (What the scenario says of the time before, where a life begins on another of its days than its own first: lifeWorld.js starts.)
const behindDay = (life, date) => {
  const starts = list(life?.starts);
  const last = starts.filter((one) => date && compareGameDates(one.date, date) <= 0).sort((one, other) => compareGameDates(other.date, one.date))[0];
  return last?.behind && last !== starts[0] ? { startingTimelineText: last.behind } : {};
};
// The world of a game begun as somebody: what was typed about them, to be
// filled in when the game is opened. The scenario is not touched.
// `castId`: somebody of the scenario's own cast (lifeWorld.js), who is all written already.
export const worldWithPerson = (world, { castId = "", fields = {}, name, about = "", loreText = "", trueName = "", town = "", pay = 0, unit = "", skills = [], rules = "", opening = "" } = {}, { date = "" } = {}) => ({
  ...(world ?? {}), ...behindDay(livesInWorld(world), date), ...(clean(rules) ? { kept: withRules(world?.kept, rules) } : {}),
  person: normalizePerson({
    ...((castId && personFromCast(livesInWorld(world), castId)) || { name, about, loreText, trueName, opening, town, skills, ...(hasProfile(world?.life) ? { sheet: profileRows(world.life, fields), gauges: startStats(world.life) } : {}), typedPay: pay, money: { unit }, worldSince: date, newsSince: date }),
    ...standingsOf(livesInWorld(world)?.standings, { start: true, date }),
  }),
});

// ---- Money ---------------------------------------------------------------------------------

export const PAY = Object.freeze({
  "far below the average wage": 0.4, "below the average wage": 0.7, "about the average wage": 1, "above the average wage": 1.5, "far above the average wage": 3, "no pay of their own": 0,
});
export const HOME_COSTS = Object.freeze({ "nothing: it is theirs, or somebody else pays": 0, "a quarter of the pay": 0.25, "a third of the pay": 0.33, "half of the pay": 0.45 });
export const SAVINGS = Object.freeze({ "in debt": -2, "next to nothing": 0.2, "some weeks of pay": 0.8, "some months of pay": 4, "years of pay": 30 });
// What somebody spends or earns by a plan, in days of their pay.
export const SIZES = Object.freeze({ nothing: 0, "pocket money": 0.3, "a day of pay": 1, "some days of pay": 3, "some weeks of pay": 11, "some months of pay": 66 });
export const NEW_PAY = Object.freeze({ "the same": 1, "much less": 0.6, "a little less": 0.85, "a little more": 1.15, "much more": 1.6 });
// Food, clothes, the bus: what is left of a wage after it was never saved.
const LIVING = 0.45;
// Of a country's product a head, about what an average wage brings home.
const WAGE_SHARE = 0.7;
const HEAD = 12000;
const DAYS_PAID = 22;

const round2 = (value) => { const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1)) - 1); return Math.round(value / size) * size; };

// What an average wage brings home in a month, in dollars, by the country's figures.
export const usualPay = (world, country, date = "") => {
  const sheet = Number(world?.countryStats?.[country]?.economy?.gdpPerCapita);
  const gdp = Number(almanacFigure(world, country, "gdp", date));
  const people = Number(almanacFigure(world, country, "population", date));
  const head = sheet > 0 ? sheet : gdp > 0 && people > 0 ? gdp / people : HEAD;
  return Math.max(1, round2((head * WAGE_SHARE) / 12));
};

// The purse somebody begins with, by the words picked for them. A pay the
// player typed themselves stands, in their own currency.
export const purseOf = ({ pay = "", home = "", savings = "" } = {}, { typed = 0, unit = "", usual = 800 } = {}) => {
  const share = PAY[pay] ?? 1;
  const amount = typed > 0 ? Math.round(typed) : round2(usual * share);
  const average = typed > 0 ? round2(typed / (share || 1)) : usual;
  const base = amount || average * 0.15;
  return normalizeMoney({
    unit: unit || "$", usual: average, pay: amount, costs: amount ? round2(amount * (LIVING + (HOME_COSTS[home] ?? 0.33))) : 0, inHand: round2(base * (SAVINGS[savings] ?? 0.8)), log: [],
  });
};

const dayOf = (money) => (money.pay || money.usual * 0.15) / DAYS_PAID;
export const sizeOf = (money, size) => round2(dayOf(money) * (SIZES[size] ?? 0));
// The sizes somebody can pay for: what they cannot is not offered to the model at all.
export const canPay = (money) => Object.keys(SIZES).filter((size) => sizeOf(money, size) <= Math.max(0, money.inHand));

// A sum the player named in a plan, in the person's own money: "lend Lucho 300,000 pesos".
export const sumNamed = (text, unit) => {
  const mine = clean(unit, 20).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const figure = "(\\d{1,3}(?:[.,\\u00a0 ]\\d{3})+|\\d+)(?![\\d%])";
  const found = new RegExp(`(?:${mine}|[$€£¥])\\s?${figure}`, "iu").exec(text) ?? new RegExp(`${figure}\\s?(?:${mine}|dollars?|pesos?|euros?|pounds?)(?![\\p{L}])`, "iu").exec(text);
  return found ? Number(found[1].replace(/\D/g, "")) || 0 : 0;
};

export const moneyText = (amount, unit) => {
  const value = Math.abs(Math.round(amount)).toLocaleString("en-US");
  const sign = amount < 0 ? "-" : "";
  return /^[\p{L}]/u.test(unit) ? `${sign}${value} ${unit}` : `${sign}${unit}${value}`;
};

const moved = (money, amount, about, date) => (Math.round(amount)
  ? { ...money, inHand: money.inHand + Math.round(amount), log: [...money.log, { date, amount: Math.round(amount), about }].slice(-LOG_MOST) } : money);

// The writer and the ledger use the same running balance. An entry fee
// can be spent before the decision. A conditional price or prize waits.
export function planMoney(money, plan) {
  if (!money || plan.at) return 0;
  const named = plan.named ? sumNamed(plan.text, money.unit) : 0;
  if (plan.upfront && plan.named === "pays" && named > 0 && named <= money.inHand) return -named;
  if (plan.hangs || plan.went === "impossible" || plan.named === "neither"
      || (named > 0 && plan.went !== "done") || (plan.named === "pays" && named > money.inHand)) return 0;
  const spent = plan.named === "receives" ? 0 : Math.min(Math.max(0, money.inHand), named || sizeOf(money, plan.paid));
  const earned = plan.named === "pays" ? 0 : named || Math.min(sizeOf(money, plan.earned) * Math.max(1, plan.times || 1), money.usual * 8);
  return Math.round(earned - spent);
}

// Pay and what living costs, on the first of every month that begins in the days
// that pass. `inflation`, a year in per cent: living follows prices every month,
// pay only once a quarter, so that in between it buys less.
const round3 = (value) => { const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1)) - 2); return Math.round(value / size) * size; };
export const paidThrough = (money, from, to, { inflation = 0 } = {}) => {
  let next = money;
  const yearly = 1 + Math.max(-20, Math.min(2000, Number(inflation) || 0)) / 100;
  const days = Math.max(0, diffGameDays(from, to) ?? 0);
  for (let day = 1; day <= days; day += 1) {
    const date = addGameDays(from, day);
    const { day: first, month } = parseGameDate(date) ?? {};
    if (first !== 1) continue;
    if (yearly !== 1) next = { ...next, costs: next.costs && Math.round(next.costs * yearly ** (1 / 12)), ...(month % 3 === 1 && next.pay ? { pay: round3(next.pay * yearly ** 0.25), usual: round3(next.usual * yearly ** 0.25) } : {}) };
    next = moved(next, next.pay, "Pay", date);
    next = moved(next, -next.costs, "Home, food and bills", date);
  }
  return next;
};

// ---- What the AI is told of them -------------------------------------------------------------

const FEELINGS = [[15, "cannot stand them"], [35, "is cold to them"], [55, "is neutral to them"], [75, "likes them"], [101, "loves or trusts them"]];
export const feelingWord = (feels) => FEELINGS.find(([most]) => feels < most)[1];
const HEALTH = [[20, "gravely ill"], [45, "ill"], [70, "not quite well"], [101, "well"]];
export const healthWord = (value) => HEALTH.find(([most]) => value < most)[1];
const MOODS = [[20, "in despair"], [40, "low"], [60, "so-so"], [80, "in good spirits"], [101, "happy"]];
export const moodWord = (value) => MOODS.find(([most]) => value < most)[1];
export const moneyWord = (money) => {
  const months = money.inHand / Math.max(1, money.pay || money.usual * 0.15);
  return months < 0 ? "in debt" : months < 0.3 ? "next to nothing put by" : months < 1.5 ? "some weeks of pay put by" : months < 12 ? "some months of pay put by" : "years of pay put by";
};

// The one thing somebody they know is best at, in a word.
const bestOf = (one) => { const [best] = (one.skills ?? []).filter((skill) => !skill.general && skill.value >= 20).sort((a, b) => b.value - a.value); return best ? ` ${best.name}: ${levelOf(best.value).word}.` : ""; };

// No sums: a small model copies them wrong.
// `only`: those of their people to speak of (all of them where it is not given). `lore`: the passages of the story behind them
// that have to do with what is asked (runtime/lore.js).
// How it ended, in what others know of it.
const ENDED = Object.freeze({ done: "it went well", part: "it went half and half", refused: "it went badly", impossible: "nothing came of it" });
export const endedTold = (entry) => (entry.turned ? `: ${clean(entry.turned, 200)}` : entry.lines?.some((line) => line.me) && ENDED[entry.went] ? `: ${ENDED[entry.went]}` : "");
// Who they are, as the player wrote it when the life began. (Read as true of today, "I start my first year" had teachers call a girl in
// her second year a first-year.)
const LONG_AGO = 120;
export const inTheirWords = (person, most = ABOUT_MOST) => {
  if (!person.about) return "";
  const [began, now] = [list(person.diary).find((entry) => entry.kind === "start")?.date, list(person.diary).at(-1)?.date];
  return `In the player's words${began && now && (diffGameDays(began, now) ?? 0) > LONG_AGO ? `, written on ${began}: what it says of that time is over by now` : ""}: ${clean(person.about, most)}`;
};
// A public page sees only the assumed identity and unmarked biography.
export const publicProfile = person => publicText(person.trueName || person.setupFacts?.isolated ? seemsOf(person) : inTheirWords(person));
const recognition = (person) => {
  if (!isActiveFeatureEnabled("followers")) return "";
  const rank = fameOf(person.followers);
  if (!isActiveFeatureEnabled("socialMedia")) {
    if (rank === "local") return `${person.name} has a name in their town and trade.`;
    if (rank === "known") return `${person.name} is known throughout the country.`;
  }
  return FAME_SAID[rank] ? `${person.name} ${FAME_SAID[rank]}.` : "";
};

export const describePerson = (person, { diary = 5, asks = true, only = null, lore = [] } = {}) => [
  setupContext(person),
  `[${person.name}]`, nameTold(person),
  [person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.term ? `Term address: ${person.term.lives || person.term.town}.` : "", person.lives && !person.term ? `Home: ${person.lives}` : "", person.town && !person.term ? `Home town: ${person.town}.` : ""].filter(Boolean).join(" "),
  person.gauges ? Object.entries(person.gauges).map(([name, value]) => name + " " + value + "/100").join(", ") : "",
  person.sheet?.length ? person.sheet.map((line) => `${line.key}: ${line.value}`).join(". ").replace(/\.\.+/g, ".") : "",
  inTheirWords(person),
  lore.length ? `\n[Of the story behind ${person.name}, in the player's words: it is true]\n${loreTold(lore).join("\n")}\n${lore.some((one) => one.known !== "all") ? `${SECRETS_KEPT}\n` : ""}` : "",
  oddTold(person, person.diary.at(-1)?.date) ? `\n${oddTold(person, person.diary.at(-1)?.date)}\n` : "",
  person.chapters.length ? `\n[The story of ${person.name} so far]\n${storyTold(person)}\n` : "",
  `Now ${healthWord(person.health)} and ${moodWord(person.mood)}; ${moneyWord(person.money)}.${person.trouble ? ` What weighs on them: ${person.trouble}` : ""}`,
  hasSkills(person.skills) ? `\n[What ${person.name} is good at, and bad at]\n${describeSkills(person.skills).join("\n") || "- Nothing out of the ordinary."}\n` : "",
  recognition(person),
  person.people.some((one) => !only || only.includes(one.name)) ? `\n[The people ${person.name} knows]\n${person.people.filter((one) => !only || only.includes(one.name)).map((one) => `- ${one.name}, ${one.is}${one.animal ? ", an animal" : ""}: ${feelingWord(one.feels)}.${one.far ? " Not there now: only letters go between them." : ""}${one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""}${one.note ? ` ${one.note}` : ""}${bestOf(one)} Wants: ${one.wants || "nothing in particular"}${one.memory.length ? ` Remembers: ${one.memory.slice(-2).map((entry) => entry.text).join(" / ")}` : ""}${one.lasting?.length ? ` Never forgets: ${lastingTold(one)}` : ""}${one.own?.length && !one.own.at(-1).secret ? ` In their own life, lately: ${one.own.at(-1).text}` : ""}`).join("\n")}` : "",
  person.lost?.length ? `\n[Dead]\n${person.lost.map((one) => `- ${one.name}, ${one.is}, since ${one.date}`).join("\n")}` : "",
  asks && person.asks.length ? `\n[Waiting for an answer]\n${person.asks.map((ask) => `- ${ask.who}: ${ask.text}`).join("\n")}` : "",
  person.pursuits.length ? `\n[Begun, and not there yet]\n${person.pursuits.map((one) => `- ${one.text}${one.so ? ` (so far: ${clean(one.so, 220)})` : ""}`).join("\n")}` : "",
  person.agreed.length ? `\n[Agreed between them]\n${person.agreed.map((one) => `- With ${one.who}${one.day ? `, for ${one.day}` : ""}: ${one.text}`).join("\n")}` : "",
  list(person.facts).length ? `\n[So it is]\n${factLines(person, { to: person.plans.map((plan) => plan.text).join(" ") }).map((one) => `- ${one}`).join("\n")}` : "",
  list(person.threads).length ? `\n[Still open]\n${threadLines(person).map((one) => `- ${one}`).join("\n")}` : "",
  person.clock ? `\nIt is ${person.clock} now.` : "",
  person.stopped ? `\n[Where time stands still, on ${person.stopped.date}] ${person.stopped.until} From there it goes on.` : "",
  diary && person.diary.at(-1)?.kind === "opening" ? `\n[Where it has begun, on ${person.diary.at(-1).date}: there ${person.name} is. This has been, and none of it happens again]\n${pageTold(person.diary.at(-1), 1600)}` : "",
  diary && person.diary.length ? `\n[Lately]\n${person.diary.filter((entry) => entry.kind !== "money").slice(-diary).map((entry, index, all) => `- ${entry.date} ${entry.title}${index >= all.length - 5 ? endedTold(entry) : ""}`).join("\n")}` : "",
].filter(Boolean).join("\n");

// ---- What the player writes ---------------------------------------------------------------------
//
// *He shows her the links* is done, not said: a recruiter who had just been shown
// them asked for them again, twice ("the character can't prove anything", a
// player, 2026-12-23). {He finds one} is a word to whoever tells the story, and
// is so: "Still look for jobs in Europe {to the AI: he finds one}" found none.
export const splitWords = (value, { most = 600 } = {}) => {
  const parts = [];
  const whole = String(value ?? "");
  const mark = /\*([^*]+)\*|\{([^{}]+)\}/g;
  let from = 0;
  const push = (kind, text) => { const said = clean(text, most); if (said) parts.push({ kind, text: said }); };
  for (const found of whole.matchAll(mark)) {
    push("says", whole.slice(from, found.index));
    push(found[1] !== undefined ? "does" : "note", (found[1] ?? found[2]).replace(/^\s*(?:to the ai|ai|narrator|gm)\s*[:,]?\s*/i, ""));
    from = found.index + found[0].length;
  }
  push("says", whole.slice(from));
  return parts;
};
// "{He wins it}", after "Fight Bruno Diaz", was read as Bruno Diaz winning (2026-12-23): said beside every such word.
export const meansThem = (name) => `(written in favour of ${name})`;
export const wordsAsRead = (value, name) => splitWords(value).map(({ kind, text }) => (kind === "says" ? `${name}: ${text}` : kind === "does" ? `[${name} does this, and it has really happened before their eyes: ${text}]` : `[It is so, whatever was written before: ${text} ${meansThem(name)}]`)).join("\n");

// ---- Luck ----------------------------------------------------------------------------------------
//
// Left to itself the 9B says no: in the first ten days of a player's life not one
// of five plans came off (2026-12-23). So the dice are the game's, and the
// referee is told how they fell.
export const HARDNESS = Object.freeze({ easy: [0.7, 0.92], standard: [0.52, 0.88], hard: [0.35, 0.7] });
const hardnessOf = (difficulty) => (/easy|sandbox|peace|gentle/i.test(difficulty) ? HARDNESS.easy : /hard|brutal|impossible|extreme|realis/i.test(difficulty) ? HARDNESS.hard : HARDNESS.standard);
// `lean` (-0.2 to 0.3): who is well disposed to them is easier won.
export const luckOf = (seed, difficulty = "", lean = 0) => { const [well, open] = hardnessOf(difficulty).map((edge) => Math.min(0.97, edge + lean)); const roll = hash(`${seed}:luck`); return roll < well ? "with" : roll < open ? "even" : "against"; };
// To have spoken with somebody before asking them for something pays: a player had
// shown a recruiter all she wanted to see, and she sent him away (2026-12-23).
export const personNamed = (person, said) => {
  const heardOf = ` ${fold(said)} `;
  return person.people.find(({ name }) => heardOf.includes(fold(name))) ?? person.people.find(({ name }) => { const first = fold(name).split(" ")[0]; return first.length > 2 && heardOf.split(/[^\p{L}\p{N}]+/u).includes(first); }) ?? person.people.find(({ is }) => { const kin = /^(?:his|her|their)\s+([\p{L}-]+)$/iu.exec(clean(is))?.[1]; return kin && heardOf.includes(` my ${fold(kin)} `); }) ?? null;
};
export const leanFor = (person, said) => {
  const one = personNamed(person, said);
  return one ? Math.max(-0.2, Math.min(0.2, (one.feels - 50) / 200)) + (one.memory.length ? 0.1 : 0) : 0;
};
const LUCK_TOLD = Object.freeze({ with: "luck is with them: if it can come off at all, it does, or a real door opens", even: "luck stays out of it: they get a part of it, or get it on a condition they can really meet", against: "luck is against them: something goes wrong that nobody could foresee", beyond: "it is far beyond them: they fail at it before everybody's eyes, or nobody lets them try" });
// How good they are at what a plan comes down to, beside what it asks for (AI/personSkills.js readNeeds).
const skillTold = ({ skill, needs, rival }) => (skill && rival ? `(It comes down to ${skill.name}, against ${rival.name}, who is ${levelOf(rival.value, skill.general).word} at it; they are ${levelOf(skill.value, skill.general).word}${levelOf(rival.value, skill.general).word === levelOf(skill.value, skill.general).word ? `, a little ${skill.value >= rival.value ? "better" : "worse"}` : ""}. It goes by that.)` : skill && needs ? `(It comes down to ${skill.name}. It asks for ${needs}; they are ${levelOf(skill.value, skill.general).word} at it, and it goes by that.)` : "");

// ---- What is under way ----------------------------------------------------------------------------

const COMES_BACK = Object.freeze({ "done these days": 4, "some weeks": 6, "some months": 18, years: 60 });
export const pursuitsDue = (person, to, most = 2) => person.pursuits.filter((one) => !one.next || compareGameDates(one.next, to) <= 0).slice(0, most);
export const pursuitPlan = (one) => ({ id: one.id, pursuit: true, text: `What becomes of this, begun on ${one.since}: ${one.text}${one.so ? ` (So far: ${one.so})` : ""} Now an answer comes.` });

// Only the referee's test of skill or a contest has stakes. A preview,
// practice or a failed reading of the plan cannot make a walk dangerous.
export const atStake = plan => plan.tried && !plan.simple && !plan.trains && !plan.day && !plan.pursuit && canChooseApproach(plan.text);
export function planLuck(person, plan, round, difficulty) {
  if (plan.trains) return "with";
  const gap = plan.rival ? plan.skill.value - plan.rival.value : gapOf(plan.skill, plan.needs);
  if (gap !== null && gap <= FAR_BELOW) return "beyond";
  const lean = !atStake(plan) ? 0 : plan.approach === "careful" ? 0.12 : plan.approach === "bold" ? -0.12 : 0;
  const advantage = plan.technique && atStake(plan) ? 0.1 : 0;
  return luckOf(`${round}:${plan.id}`, difficulty, leanFor(person, plan.text) + leanOfGap(gap) + lean + advantage);
}

// A plan as the referee reads it: where it names a sum, whether they have it; what
// the player has told whoever tells the story; and how the dice fell for it.
export const planFor = (plan, money, name = "") => { const named = sumNamed(plan.text, money.unit); const parts = splitWords(plan.text);
  const notes = parts.filter(({ kind }) => kind === "note").map(({ text }) => text);
  return [
    notes.length || parts.some(({ kind }) => kind === "does") ? parts.filter(({ kind }) => kind !== "note").map(({ text }) => text).join(" ") : plan.text,
    notes.length ? "" : skillTold(plan),
    !notes.length && plan.technique ? `(Already knows how to do this: ${plan.technique}. That part is within reach. External obstacles and stronger opponents still count.)` : "",
    atStake(plan) && plan.approach === "careful" ? "(A careful attempt. A modest gain if it works, a small price if it goes wrong.)" : "",
    atStake(plan) && plan.approach === "bold" ? "(A bold attempt. A larger gain if it works, a bigger setback if it goes wrong. Respect the stated sums and limits.)" : "",
    named ? `(${named <= money.inHand ? "they have the money for it" : "they do not have that much"})` : "",
    notes.length ? `(It is settled, by the player: ${notes.join("; ")}${name ? ` ${meansThem(name)}` : ""}. It comes true, and nothing takes it back or stands in its way.)` : plan.luck ? `(${LUCK_TOLD[plan.luck]})` : "",
  ].filter(Boolean).join(" ");
};

// ---- Who acts of their own accord ---------------------------------------------------------------

export const hash = (value) => { let state = 2166136261; for (const letter of String(value)) state = Math.imul(state ^ letter.charCodeAt(0), 16777619); state = Math.imul(state ^ (state >>> 15), 2246822507); return ((state ^ (state >>> 13)) >>> 0) / 4294967296; };

// Who of their people does something in the period, and on which of its days:
// the longer they were silent and the stronger they feel, the likelier.
export const whoActs = (person, { days = 1, round = 0, date = "", busy = [], far = [] } = {}) => {
  // `far`: those who can only write, which nobody does who does not care for them.
  const wanted = days < 1 ? 0 : days < 3 ? (hash(`${round}:any`) < 0.4 * days ? 1 : 0) : days < 14 ? 1 : days < 25 ? 2 : days < 70 ? 3 : 4;
  const taken = new Set(busy.map(fold));
  return person.people.filter((one) => !taken.has(fold(one.name)) && !(far.includes(one.name) && one.feels < 45))
    .map((one) => {
      const silent = one.since && date ? Math.max(0, Math.min(60, diffGameDays(one.since, date) ?? 30)) : 30;
      return { one, weight: hash(`${round}:${one.name}`) - (far.includes(one.name) ? 0.7 : 0) + silent / 60 + Math.abs(one.feels - 50) / 100 };
    })
    .sort((a, b) => b.weight - a.weight).slice(0, wanted)
    .map(({ one }, index) => ({ who: one.name, day: 1 + Math.floor(((index + hash(`${round}:${one.name}:day`)) / Math.max(1, wanted)) * Math.max(1, Math.floor(days))) }));
};

// ---- Their own lives ------------------------------------------------------------------------------
//
// Asked what happens to them, a small model gave everybody a loaf of bread and a wet fuse box, and the
// same again a week later (2026-12-24). So each has one matter at a time, in a part of life the dice pick,
// which moves on by itself, takes weeks and comes to an end; then it is something else.
// (Of a boy of eleven at a school it was a fence his neighbour would not move: at that age it is another kind of trouble.)
export const YOUNG_AREAS = Object.freeze({
  work: "a subject or a teacher they cannot get on with, an exam, a prize", love: "somebody they like and would never say so, or a friend who has other friends now", family: "news from home: a brother or a sister, a grandparent, parents who quarrel",
  home: "the room they share with others: a room-mate, a thing that has gone, a noise at night", means: "pocket money, a debt to another pupil, something swapped or bought second-hand", health: "their health, or that of a friend or an animal of theirs", craft: "something they practise in secret or train for: a game, an instrument, a trick, a team",
  quarrel: "a quarrel with another pupil, or a rule they have broken", past: "something from their childhood that comes back: a person, a letter, an old promise", circle: "a club, a team or a circle of friends who have a plan",
});
export const AREAS = Object.freeze({
  work: "their work: a rival, a new master, something that must be finished, a place that may close", love: "love: somebody new, somebody who is leaving, a wedding, a secret", family: "their wider family: an aunt, a cousin, a nephew, somebody by marriage",
  home: "their home: a roof, a neighbour, a piece of land, a move", means: "a debt, an inheritance, a purchase or a gamble", health: "health: their own, or that of a neighbour or a friend they look after", craft: "something they make, learn or train for by themselves",
  quarrel: "a quarrel, or a matter before a judge, an office or the neighbours", past: "something from their past that comes back: a person, a letter, an old promise", circle: "a team, a church, a cause or a circle of friends they give their evenings to",
});
// Whose life goes on, once a week, whatever the player does: [{ who, date, area, count, well, hides, touched, tells, posts }].
// `area`, where something begins with them; `count`, how many steps it takes; `well`, how it ends if it does; `touched`, by the news;
// `hides`, what begins is kept from the player.
export const OTHERS_EVERY = 7;
const MOVES_MOST = 5;
const BEGIN_MOST = 3;
export const whoMoves = (person, { from = "", to = "", round = 0, busy = [] } = {}) => {
  // (Nor in the first week: whoever has just left home gets no letter of a new roof on the same evening.)
  const known = person.othersSince || list(person.diary)[0]?.date;
  const since = known ? diffGameDays(known, to) ?? OTHERS_EVERY : OTHERS_EVERY;
  if (since < OTHERS_EVERY) return [];
  const days = Math.max(0, diffGameDays(from, to) ?? 0);
  const taken = new Set(busy.map(fold));
  // (In a week something moves with every other of them; in a month, with nearly all.)
  const likely = 1 - Math.exp(-since / 11);
  const roll = (one, of) => hash(`${round}:${one.name}:${of}`);
  const open = Object.keys(AREAS).filter((area) => !person.people.some((one) => one.matter?.area === area));
  const first = Math.floor(hash(`${round}:areas`) * open.length);
  let begun = 0;
  // (Of a few days one of them writes, and nobody of hours: two letters stood between the boat and the castle.)
  let letters = days < 3 ? 0 : days <= 10 ? 1 : 2;
  const hard = Math.max(0, ...hardTimes(person).map((time) => time.level));
  // Rotate the first few places among the closest five. The last date of
  // actual progress doubles as the queue, including after a failed request.
  const people = person.people.filter(one => !one.animal);
  const recent = one => one.own?.at(-1)?.date || "";
  const close = people.slice().sort((a, b) => b.feels - a.feels).slice(0, 5);
  const firstUp = close.slice().sort((a, b) => recent(a).localeCompare(recent(b)) || roll(a, "moves") - roll(b, "moves"))
    .slice(0, Math.min(BEGIN_MOST, Math.ceil(people.length / 2)));
  const priority = one => firstUp.includes(one) ? firstUp.indexOf(one) - firstUp.length : roll(one, "moves") * (one.matter ? 1 : 0.6);
  return people.map(one => ({ one, at: priority(one) })).sort((a, b) => a.at - b.at)
    .filter(({ at }) => at < likely).filter(({ one }) => one.matter?.text || (begun += 1) <= BEGIN_MOST).slice(0, MOVES_MOST)
    .map(({ one }, index, all) => ({
      who: one.name, date: days < 1 ? to : addGameDays(from, 1 + Math.floor(((index + roll(one, "day")) / all.length) * days)) || to,
      ...(one.matter?.text ? {} : { area: open[(first + index) % open.length] ?? Object.keys(AREAS)[index] }), count: since > 20 ? 2 : 1,
      // (Whom the player talks with has somebody beside them.)
      well: roll(one, "well") < (one.memory.some((entry) => entry.text.startsWith(SPOKE) && (diffGameDays(entry.date, to) ?? 99) <= 30) ? 0.75 : 0.5),
      // (Who likes them writes at once, or has it for when they next talk; who does not, hardly ever.)
      hides: roll(one, "hides") < 0.18, touched: roll(one, "news") < (hard >= 3 ? 0.6 : hard ? 0.35 : index === 0 ? 0.25 : 0), tells: !taken.has(fold(one.name)) && roll(one, "tells") < (one.feels < 35 ? 0.05 : one.feels < 60 ? 0.3 : 0.6), posts: roll(one, "posts") < 0.3,
    })).sort((a, b) => compareGameDates(a.date, b.date)).map(move => {
      if (!move.tells) return move;
      const one = people.find(entry => entry.name === move.who);
      const hidden = move.area ? move.hides : one.matter.secret;
      return hidden || letters-- <= 0 ? { ...move, tells: false } : move;
    });
};
// `lives`: what happened to them (AI/personOthers.js readLife).
export const newsCanTravel = life => visibleRecord(life) && (!life.matter || visibleRecord(life.matter));
export const withOwnLives = (person, lives, { to = "" } = {}) => (!list(lives).length ? person : {
  ...person, othersSince: to || person.othersSince,
  people: person.people.map((one) => list(lives).filter((life) => fold(life.who) === fold(one.name)).reduce((now, life) => ({
    ...now, ...(life.matter ? { matter: life.matter } : {}),
    own: keepNews([...list(now.own), { date: life.date, text: life.text, ...(newsCanTravel(life) ? { ...together(life), ...(clean(life.message) ? { known: true } : {}) } : { secret: true }) }]),
    ...(newsCanTravel(life) && clean(life.message) ? { since: life.date, talk: keptTalk([...now.talk, { me: false, text: clean(life.message, 600), date: life.date }]) } : {}),
  }), one)),
});
// What they have not told yet and would, and that they have told it now.
export const sharedNews = one => list(one?.own).filter(entry => visibleRecord(entry) && entry.known).slice(-3).reverse();
export const toTell = (one) => list(one?.own).filter((entry) => visibleRecord(entry) && !entry.known);
export const withTold = (one, said) => (one.own ? { ...one, own: one.own.map((entry) => (visibleRecord(entry) && clean(said) && entry.text === said ? { date: entry.date, text: entry.text, known: true } : entry)) } : one);

// ---- The times they live in -------------------------------------------------------------------------
//
// Due once the world has moved since it was last asked.
export const timesDue = (person) => !person.timesSince || compareGameDates(person.worldSince, person.timesSince) > 0;
// `times`: AI/personTimes.js readTimes, the heaviest kept; what is only talked of goes with the weeks.
export const withTimes = (person, times, { date = "" } = {}) => {
  const heavier = (one, other) => other.level - one.level || compareGameDates(other.since || date, one.since || date);
  const lived = list(times).filter((time) => time.level >= 2).sort(heavier).slice(0, TIMES_MOST);
  const talked = list(times).filter((time) => time.level === 1 && !(time.since && (diffGameDays(time.since, date) ?? 0) > TALKED_DAYS)).sort(heavier).slice(0, TALKED_MOST);
  return { ...person, timesSince: date || person.timesSince, times: [...lived, ...talked].map(normalizeTime).filter(Boolean) };
};
export const hardTimes = (person) => list(person.times).filter((time) => time.level >= 2);
const LEVEL_TOLD = Object.freeze({ 2: "it has changed ordinary days there", 3: "it has turned life there upside down" });
// As the AI is told of them.
export const timesTold = (person, { signs = 2 } = {}) => hardTimes(person).map((time) => `- ${time.name}: ${time.title}${time.since ? `, since ${time.since}` : ""}; ${LEVEL_TOLD[time.level]}. ${time.signs.slice(0, signs).join(" ")}${time.them ? ` For ${person.name}: ${time.them}` : ""}`).join("\n");
// One thing to be seen of them, where the dice say that it shows here (`often`, by how heavy it is); "" where it does not.
export const timesSign = (person, seed, often = { 2: 0.35, 3: 0.7 }) => {
  const hard = hardTimes(person);
  const time = hard[Math.floor(hash(`${seed}:time`) * hard.length)];
  if (!time || hash(`${seed}:shows`) >= often[time.level]) return "";
  return `${time.name}. ${time.signs[Math.floor(hash(`${seed}:sign`) * time.signs.length)] ?? time.seen}`.trim();
};

// ---- Whom they meet, and lose ----------------------------------------------------------------------------
//
// Somebody they have met and will meet again. Where there is no room, whoever means least to them, and has not been
// seen for the longest, makes it.
export const withMet = (person, known, { date = "", keep = [] } = {}) => {
  if (!known?.name || fold(known.name) === fold(person.name) || person.people.some((one) => fold(one.name) === fold(known.name))) return person;
  const old = list(person.archive).find((one) => fold(one.name) === fold(known.name));
  const met = old ?? normalizeKnown({ ...known, since: known.since || date, met: known.met || date });
  if (!met) return person;
  const weight = (one) => Math.abs(one.feels - 50) + one.memory.length * 4 + list(one.lasting).length * 10 + (one.since && date ? Math.max(0, 40 - (diffGameDays(one.since, date) ?? 0)) : 0);
  // A standing appointment is part of a person's daily life. Give its partner
  // priority over people with no such commitment when making room.
  const partners = new Set(list(person.week?.hours).filter((hour) => hour.meeting).map((hour) => hour.with));
  const out = person.people.length < PEOPLE_MOST ? null : person.people.filter((one) => !keep.includes(one.name))
    .sort((a, b) => Number(partners.has(a.name)) - Number(partners.has(b.name)) || weight(a) - weight(b))[0];
  if (!out && person.people.length >= PEOPLE_MOST) return person;
  const archive = list(person.archive).filter((one) => one !== old);
  if (out) archive.push(out);
  return { ...person, archive, people: [...person.people.filter((one) => one !== out), met] };
};

// Search only the archive as it stood before this line. Otherwise a name in
// the same sentence can evict the very person just called back. An ambiguous
// first name never chooses between two friends.
export const withNamedAgain = (person, words, { date = "", keep = [] } = {}) => {
  if (!person?.archive?.length || !words) return person;
  const key = (value) => String(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const told = ` ${key(words)} `;
  const names = [person.name, ...person.people.map((one) => one.name), ...person.archive.map((one) => one.name)].map(key);
  const held = [...keep];
  let next = person;
  for (const one of person.archive) {
    const name = key(one.name);
    const first = name.split(" ")[0];
    const full = name.includes(" ") && told.includes(` ${name} `);
    if (!full && !(first.length > 2 && told.includes(` ${first} `) && names.filter((other) => other.split(" ")[0] === first).length === 1)) continue;
    next = withMet(next, one, { date, keep: held });
    held.push(one.name);
  }
  return next;
};
export const withLost = (person, names, { date = "" } = {}) => {
  const gone = [...person.people, ...list(person.archive)].filter((one) => list(names).some((name) => fold(name) === fold(one.name)));
  return gone.length ? { ...person,
    ...(person.week ? { week: normalizeWeek({ ...person.week, hours: person.week.hours.filter((hour) => !hour.meeting || !gone.some((one) => one.name === hour.with)) }) } : {}),
    ...(person.archive ? { archive: person.archive.filter((one) => !gone.includes(one)) } : {}), people: person.people.filter((one) => !gone.includes(one)), asks: person.asks.filter((ask) => !gone.some((one) => one.name === ask.who)), agreed: person.agreed.filter((entry) => !gone.some((one) => one.name === entry.who)), lost: [...list(person.lost), ...gone.map((one) => ({ ...companionIdentity(one), name: one.name, is: one.is, date }))], mood: Math.max(0, person.mood - 12 * gone.filter((one) => one.feels >= 60).length) } : person;
};

// ---- What they want ------------------------------------------------------------------------------------
//
// Whether something was done or said since everybody's wish was last held against it (AI/personWants.js).
export const wantsDue = (person) => {
  const fresh = (date) => !person.wantsSince || compareGameDates(date, person.wantsSince) >= 0;
  return person.people.some((one) => one.wants && !one.animal)
    && (person.diary.some((entry) => fresh(entry.date) && (entry.you || ["done", "part"].includes(entry.went) || entry.lines?.some((line) => line.me))) || person.people.some((one) => one.talk.some((line) => line.me && fresh(line.date))));
};
// `found`: [{ who, met, so, wants }]. Who has had what they wanted is glad of it, remembers it, and wants something else.
export const withWants = (person, found, { date = "", since = date } = {}) => ({
  ...person, wantsSince: since,
  people: person.people.map((one) => {
    const now = list(found).find((entry) => fold(entry.who) === fold(one.name));
    return now ? { ...one, wants: clean(now.wants, 200), ...(now.met ? { feels: mark(one.feels + 5, one.feels), memory: clean(now.so) ? [...one.memory, { date, text: clean(now.so, 200) }] : one.memory } : {}) } : one;
  }),
});

// ---- Time that stops ------------------------------------------------------------------------------
//
// "I cant react to those or interrupt" (a player, 2026-12-23): where somebody
// stands before them and waits, the days stop there. What was still to come is
// left for later, plans with it. { lived, to }: `to` is the day it stopped on, or
// "" where nothing did.
//
// Not where more than a week was to pass: whoever lets a month go by has said so, and a neighbour's invitation
// ended it on the sixth day (2026-12-24). What was asked then waits for an answer.
export const STOPS_WITHIN = 7;
// (`asked`: how many days were to pass, before anything else cut them short.)
export const stoppedAt = (lived, { from = "", to = "", asked = 0 } = {}) => {
  // (But for what they have set out to do themselves and what is decided by what they do in it, a match, a trial, a matter of life and
  // death: a match she had asked to play in was lost in seven weeks without a word of hers.)
  if (Math.max(asked, diffGameDays(from, to) ?? 0) > STOPS_WITHIN && !list(lived?.plans).some((plan) => plan.hangs)) return { lived, to: "" };
  // (No question holds them up while something they set out to do is still ahead: a race on the fifth day was not run, because a friend
  // had asked on the first whether they would sit together at dinner. Each page can be stepped into, and gone back to: lifeBack.js.)
  const ahead = (one) => list(lived?.plans).some((plan) => compareGameDates(plan.date, one.date) > 0);
  const waiting = [...list(lived?.plans).filter((plan) => !plan.at), ...list(lived?.acts), ...list(lived?.story).filter((one) => one.hangs).map((one) => ({ hangs: true, date: one.point.date }))].filter((one) => (one.hangs || (!ahead(one) && one.waits && one.who && clean(one.ask))) && compareGameDates(one.date, from) > 0 && compareGameDates(one.date, to) < 0).sort((a, b) => compareGameDates(a.date, b.date))[0];
  if (!waiting) return { lived, to: "" };
  const until = (one) => compareGameDates(one.date, waiting.date) <= 0;
  const plans = list(lived.plans).filter(until);
  const cut = plans.length < list(lived.plans).length;
  return { to: waiting.date, lived: { ...lived, plans, acts: list(lived.acts).filter(until), news: list(lived.news).filter(until), others: list(lived.others).filter(until), ...(lived.between ? { between: list(lived.between).filter(until) } : {}), ...(lived.story ? { story: lived.story.filter((one) => until(one.point)) } : {}), days: null, after: cut ? { health: lived.after?.health, mood: lived.after?.mood } : lived.after } };
};

// The pages of a chain (AI/personChain.js) are told to "you", keep the order they were written in, and the last of them may leave something
// to be done.
const NTH_LAST = 99;
const chained = (one) => ({
  ...(list(one.unanswered).length ? { unanswered: one.unanswered } : list(one.plan?.unanswered).length ? { unanswered: one.plan.unanswered } : {}),
  ...(one.nth === undefined ? {} : { nth: one.nth, you: true, ...(one.joke ? { joke: one.joke } : {}), ...(one.spot ? { at: one.spot } : {}), ...(list(one.could).length ? { could: one.could } : {}) }),
});

// ---- What a period leaves behind -----------------------------------------------------------------

const MOVES = Object.freeze({ "the same": 0, "much better": 14, better: 6, worse: -6, "much worse": -15 });
export const MOVE_WORDS = Object.freeze(Object.keys(MOVES));
// What a scene can do to them, and what of it they feel for some time.
export const HURTS = Object.freeze({ "nothing": 0, "a scratch or a bruise": 6, "hurt: it needs somebody to look after it": 28, "badly hurt": 50 });
export const FEELS = Object.freeze({ "the same": 0, closer: 7, colder: -8 });

// (Nor does one day make a friend for life: a meal, a talk and a borrowed tool, and a flatmate of two days "loved" them.)
const DAYS_MOST = 8;
const grownBy = (one, feels, date) => {
  if (!(feels > 0)) return { feels: mark(one.feels + feels, one.feels) };
  const today = date && one.risen?.date === date ? one.risen.by : 0;
  const by = Math.max(0, Math.min(DAYS_MOST - today, Math.max(1, Math.round(feels * Math.min(1, (100 - one.feels) / 50)))));
  return { feels: mark(one.feels + by, one.feels), ...(date ? { risen: { date, by: today + by } } : {}) };
};
const heard = (people, name, { date = "", feels = 0, text = "", wants = "", says = "" }) => people.map((one) => (fold(one.name) !== fold(name) ? one : {
  // (The more they like them, the less one more hour adds: a boy she had met that morning was as close to her as her father.)
  ...one, ...grownBy(one, feels, date), since: date || one.since, ...(clean(wants) ? { wants: clean(wants, 200) } : {}),
  memory: text ? [...one.memory, { date, text: clean(text, 200) }] : one.memory,
  talk: clean(says) ? keptTalk([...one.talk, { me: false, text: clean(says, 600), date }]) : one.talk,
}));

// What a piece of news does to a life it reaches: once, in days of pay; or from
// then on, to what living costs or to what they earn.
export const TOUCHES = Object.freeze({
  "nothing but talk": {}, "it costs them something once": { once: -3 }, "somebody pays them something for it, once": { once: 3 }, "work stops for some days, unpaid": { once: -5 },
  "living gets dearer for them": { costs: 1.04 }, "living gets cheaper for them": { costs: 0.96 }, "their pay is cut": { pay: 0.92 }, "their pay goes up": { pay: 1.06 },
});
export const CALLED_UP = "the army calls them up";

// A saved preference alone earns nothing. A long skip can contain more
// than one session, but replaying an incident or writing an extra page on
// the same date never earns more practice. Only existing public skills fit.
const routineSessions = (person, lived) => {
  if (!person.routine || person.routinePaused) return [];
  const sessions = new Map();
  for (const page of [...list(lived?.between), lived?.days]) {
    if (page?.dayKind !== "routine" || !visibleRecord(page) || !clean(page.title) || !clean(page.story)) continue;
    const since = diffGameDays(lived.interruptedFrom, page.date);
    if (since !== null && since >= 0 && since < lived.interruptedDays) continue;
    if (!sessions.has(page.date) && list(person.skills).some(skill => visibleRecord(skill) && skill.name === page.routineSkill)) {
      sessions.set(page.date, page.routineSkill);
    }
  }
  return [...sessions.values()];
};

// The person after the days that passed. `lived`: { plans: [{ id, text, date,
// went, who, feels, wants, paid, earned, named, title, story, comes, ask }], acts: [{
// who, date, title, story, ask, wants, feels }], news: [{ date, title, story, does, mood }],
// after: { work, workNow, pay, home, homeNow, costs, health, mood, met } }
// (AI/personRequest.js). Money first: what falls due, then what each plan took.
// `inflation` of the country, for pay and costs in its own money.
export const practiceFor = (person, lived, days, lessonDays, bySubject) => withPractice(person.skills, {
  days, lessonDays, lessonBySubject: bySubject, abilities: lived?.abilities, sessions: routineSessions(person, lived),
  interruptedDays: lived?.interruptedDays, interruptedLessons: lived?.interruptedLessons,
  learned: list(lived?.plans).filter(plan => plan.learned && !["impossible", "turned down"].includes(plan.went)).map(plan => ({ ...plan.learned, id: plan.id })),
  taught: name => Boolean(teacherOf(person, name)),
});
export const withDaysLived = (person, lived, { from = "", to = "", round = 0, inflation = 0, country = "", lessonDays, profile, hours = "", kept } = {}) => {
  const customStats = new Set(statsOf(profile).map(stat => stat.name));
  let money = paidThrough(person.money, from, to, { inflation });
  let { people, archive } = withOwnLives(person, lived?.others);
  const after = lived?.after ?? {};
  const entries = money.pay !== person.money.pay ? [{ id: `life-${round}-raise`, date: money.log.at(-1)?.date || to, round, kind: "raise", title: "Pay", money: money.pay - person.money.pay }] : [];
  for (const one of list(lived?.endings)) entries.push({ id: `after-${round}-${one.id}`, date: from, round, kind: "story", title: one.title, text: one.text, ...(one.plan ? { plan: one.plan.text, went: one.plan.went } : {}) });
  let work = after.work && after.work !== "same" && clean(after.workNow) ? after.workNow : person.work;
  let moodBy = MOVES[after.mood] ?? 0;
  const asks = person.asks.filter((ask) => !ask.now);
  let pursuits = [...person.pursuits];
  // (Who has asked the same twice does not ask a third time: "Will you help me with the essay next week?" was the page of every week.)
  // (`now`: asked face to face, and gone with that moment: "Did you understand that?" was still waiting for an answer a week later.)
  const asked = (who, text, date, now = false) => { if (!clean(text) || !who) return; const at = asks.findIndex((ask) => fold(ask.who) === fold(who)); const before = at >= 0 ? asks.splice(at, 1)[0] : null; if (before && sameWork(before.text, text)) return; asks.push({ who, text, date, ...(now ? { now: true } : {}) }); };
  if (after.met?.name) ({ people, archive } = withMet({ ...person, people, archive }, { ...after.met, feels: 50 }, { date: to }));
  for (const [index, plan] of list(lived?.plans).entries()) {
    // (A sum the plan names is asked about by itself: it is paid, received, or neither.)
    // (Its page is the one the scenario's story has of it.)
    if (plan.at) {
      pursuits = pursuits.filter((one) => one.id !== plan.id);
      if (!plan.hangs && plan.who) people = heard(people, plan.who, { date: plan.date, feels: FEELS[plan.feels] ?? 0, text: plan.comes });
      continue;
    }
    const change = planMoney(money, plan);
    money = moved(money, change, plan.title || plan.text, plan.date);
    if (plan.hangs) {
      pursuits = pursuits.filter((one) => one.id !== plan.id);
      entries.push({ id: `life-${round}-p${index + 1}`, date: plan.date, round, kind: "plan", plan: planOnPage(plan), title: plan.title || plan.text, text: plan.story, lines: plan.lines, ...chained(plan), who: plan.who, ...(change ? { money: change } : {}), ...matchOnPage(person, plan), hangs: { ...(plan.match?.point ? { point: plan.match.point } : {}), went: WENT[plan.went] ?? "part", comes: plan.comes }, ...(plan.could ? { could: plan.could } : {}) });
      continue;
    }
    const feels = FEELS[plan.feels] ?? 0;
    // (What has only begun is waited for, and comes back; what ended is over.)
    pursuits = pursuits.filter((one) => one.id !== plan.id);
    // (What takes a day and was done in part is over, too: whoever had been to see somebody went there again the next morning.)
    if ((plan.went === "under way" || (plan.went === "done in part" && plan.takes !== "done these days")) && !plan.day && !keptUp(plan)) pursuits.push({ id: plan.pursuit ? plan.id : `pursuit-${round}-${index + 1}`, text: plan.pursuit ? plan.origin : splitWords(plan.text).filter(({ kind }) => kind !== "note").map(({ text }) => text).join(" "), so: plan.comes, who: plan.who, since: plan.since || plan.date, next: addGameDays(plan.date || to, COMES_BACK[plan.takes] ?? 6) });
    // (Whoever was waiting for an answer has had one, once something was done with them.)
    if (plan.who) {
      const at = asks.findIndex((ask) => fold(ask.who) === fold(plan.who));
      if (at >= 0) asks.splice(at, 1);
      people = heard(people, plan.who, { date: plan.date, feels, text: plan.comes, wants: plan.wants, says: plan.ask });
      asked(plan.who, plan.ask, plan.date, plan.waits === true);
    }
    entries.push({ id: `life-${round}-p${index + 1}`, date: plan.date, round, kind: "plan", ...matchOnPage(person, plan), plan: planOnPage(plan), ...(plan.pursuit ? { again: true } : {}), went: WENT[plan.went] ?? "going", title: plan.title || plan.text, text: plan.story || plan.comes, lines: plan.lines, ...chained(plan), who: plan.who, feels, money: change, ...(plan.could ? { could: plan.could } : {}) });
  }
  for (const [index, act] of list(lived?.acts).entries()) {
    // (Half as much as by what the player did: who only comes with a complaint has not fallen out with them.)
    const feels = Math.round((FEELS[act.feels] ?? 0) / 2);
    people = heard(people, act.who, { date: act.date, feels, text: act.title, wants: act.wants, says: act.ask });
    if (act.about) people = people.map((one) => (fold(one.name) === fold(act.who) ? { ...withTold(one, act.own), came: act.about } : one));
    asked(act.who, act.ask, act.date, act.waits === true);
    entries.push({ id: `life-${round}-a${index + 1}`, date: act.date, round, kind: "people", title: act.title, text: act.story, lines: act.lines, ...chained(act), who: act.who, feels });
  }
  for (const [index, piece] of list(lived?.news).entries()) {
    const does = TOUCHES[piece.does] ?? {};
    const once = does.once ? round2(dayOf(money) * does.once) : 0;
    if (once) money = moved(money, once < 0 ? -Math.min(Math.max(0, money.inHand), -once) : once, piece.title, piece.date);
    const before = money;
    if (does.costs) money = { ...money, costs: Math.round(money.costs * does.costs) };
    if (does.pay && money.pay) money = { ...money, pay: round3(money.pay * does.pay) };
    if (piece.does === CALLED_UP) { work = `Soldier in the army of ${clean(country, 60) || "their country"}`; money = { ...money, pay: round3((money.pay || money.usual) * 0.8) }; }
    moodBy += (MOVES[piece.mood] ?? 0) / 2;
    entries.push({ id: `life-${round}-n${index + 1}`, date: piece.date, round, kind: "news", title: piece.title, text: piece.story, ...chained(piece), ...(once ? { money: once } : {}), ...(before !== money || once ? { what: piece.does } : {}) });
  }
  for (const [index, one] of list(lived?.others).entries()) {
    if (!newsCanTravel(one) || !clean(one.message)) continue;
    // The diary writer retells the letter. If it adds a confidence,
    // keep the actual letter instead of its embellished page.
    const { reveals } = confidences(person, one.who);
    const usePage = one.story && !reveals(one.title, one.story);
    entries.push({ id: `life-${round}-o${index + 1}`, date: one.date, round, kind: "heard", who: one.who,
      title: one.title && !reveals(one.title) ? one.title : clean(one.text, 80),
      ...(usePage ? { text: one.story, ...chained(one) } : { lines: [{ who: one.who, says: one.message }] }) });
  }
  // (What the days have done between them and the others, with the reason: AI/personChain.js.)
  for (const one of list(lived?.bonds)) {
    const { reveals } = confidences({ ...person, people }, one.who);
    const hidden = !visibleRecord(one) || reveals(one.because, one.moment?.text);
    people = people.map(other => fold(other.name) !== fold(one.who) ? other : {
      ...heard([other], other.name, { date: to, feels: one.up ? FEELS.closer : FEELS.colder })[0],
      ...(hidden ? {} : earnedMoment(other, one)),
      why: { text: one.because, date: to, up: one.up === true, ...(hidden ? { private: true } : {}) },
    });
  }
  for (const one of list(lived?.met)) ({ people, archive } = withMet({ ...person, people, archive }, { ...one, feels: one.feels ?? 54 }, { date: to }));
  if (lived?.ask) asked(lived.ask.who, lived.ask.text, lived.ask.date);
  for (const one of list(lived?.story)) entries.push({ id: `story-${one.point.id}`, date: one.point.date, round, kind: "story", ...chained(one), ...(one.plan ? { plan: one.plan.pursuit ? one.plan.origin : one.plan.text, ...(one.plan.pursuit ? { again: true } : {}), ...matchOnPage(person, one.plan, one.point.date), ...(one.hangs ? { hangs: { ...(one.plan.match?.point ? { point: one.plan.match.point } : {}), went: WENT[one.plan.went] ?? "part", comes: one.plan.comes } } : one.point.near === "mine" && one.point.opens ? {} : { went: WENT[one.plan.went] ?? "going" }) } : {}), title: one.title, text: one.story, lines: one.lines, ...(one.could ? { could: one.could } : {}) });
  // (What stands between: AI/personChain.js.)
  for (const [index, one] of list(lived?.between).entries()) entries.push({ id: `life-${round}-b${index + 1}`, date: one.date, round, kind: "days", title: one.title, text: one.story, week: one.week, ...chained(one), dayKind: one.dayKind, routineKey: one.routineKey });
  if (lived?.days?.title && lived.days.story) entries.push({ id: `life-${round}-d`, date: lived.days.date || to, round, kind: "days", title: lived.days.title, text: lived.days.story, dayKind: lived.days.dayKind, routineKey: lived.days.routineKey });
  if (after.work === "lost") money = { ...money, pay: 0 };
  else if (after.pay && money.pay) money = { ...money, pay: round2(money.pay * (NEW_PAY[after.pay] ?? 1)) };
  else if (after.work === "new" && !money.pay) money = { ...money, pay: round2(money.usual * (NEW_PAY[after.pay] ?? 1)) };
  if (after.home === "moved" && after.costs) money = { ...money, costs: round2(money.costs * (NEW_PAY[after.costs] ?? 1)) };
  // What was talked of beyond those who saw it: the page it is about says so.
  const deed = deedOf(lived);
  const won = deed ? gainedBy(person.followers, deed.talked, hash(`${round}:${to}:fame`)) : 0;
  const page = won ? entries.find((entry) => entry.kind === "plan" && entry.date === deed.date && entry.title === clean(deed.title || deed.text, 140)) ?? entries.find((entry) => entry.kind === "plan") : null;
  if (page) page.followers = won;
  const known = withFame(person, won, { date: deed?.date || to, about: deed?.title || deed?.text });
  // What they practised: by themselves, day by day, and by what they set out to do and were let do.
  const passed = Math.max(0, diffGameDays(from, to) ?? 0);
  person = studiedThrough(person, profile, entries, to);
  const { skills, grew, practiceDays } = practiceFor(person, lived, passed, lessonDays, lessonBySubject(profile, person, from, to, lived));
  for (const one of grew) {
    const at = list(lived?.plans).findIndex((plan) => plan.id === one.id);
    if (at >= 0 && one.extra > 0) Object.assign(entries.find((entry) => entry.id === `life-${round}-p${at + 1}`) ?? {}, { skill: one.name, grew: one.extra });
    if (one.rose) entries.push({ id: `life-${round}-s${entries.length}`, date: to, round, kind: "skill", title: one.name, what: one.word });
  }
  // (Who does nothing else day and night pays for it.)
  const driven = person.skills.some((skill) => skill.practice === "all") ? Math.min(4, practiceDays / 7) : 0;
  // (Hard times weigh on everybody: spirits come back to less.)
  const heavy = Math.min(26, hardTimes(person).reduce((all, time) => all + (time.level === 3 ? 14 : 6), 0));
  const calm = Math.min(1, Math.max(0, diffGameDays(from, to) ?? 0) / 30);
  const drift = (value, usual) => value + (usual - value) * calm * 0.4;
  // The diary, the weekly reminder and the change summary should all
  // remember the heading the player actually saw.
  const appointments = appointmentResults({ ...person, people, archive }, entries, lived, { from, to, round, hours, hash, kept });
  entries.push(...appointments.entries);
  const written = distinctDiaryTitles(person.diary, entries.sort((a, b) => compareGameDates(a.date, b.date) || (a.nth ?? NTH_LAST) - (b.nth ?? NTH_LAST) || Number(Boolean(a.hangs)) - Number(Boolean(b.hangs))), profile);
  // A stop, take-back or replay can omit the page that settled a worry.
  const proof = lived?.resolvedConcern;
  const reassured = proof?.concern === person.trouble && proof?.quote && written.some(entry =>
    entry.date === proof.date && visibleRecord(entry) && entry.text?.includes(proof.quote))
    && reunited({ ...person, people, archive, diary: [...person.diary, ...written] }, to, proof);
  const employed = after.work === "new" && !lastingConcern(person.trouble)
    && /\b(?:unemployed|jobless|out of work|(?:find|finding|looking for|need|needs) (?:a job|work|employment))\b/iu.test(person.trouble)
    && !/\b(?:and|or|safety|missing|whereabouts)\b/iu.test(person.trouble);
  const next = normalizePerson({
    ...withApproached(withHoursTold(person, written), lived?.acts), money, people, followers: known.followers, fame: known.fame, offer: person.offer && compareGameDates(person.offer.until, to) >= 0 ? person.offer : null,
    archive, work, pursuits, place: after.place ?? person.place,
    ...(after.home === "moved" && clean(after.homeNow) ? { lives: after.homeNow } : {}),
    ...(clean(after.town) ? { town: after.town } : {}), trouble: clean(after.trouble) || (employed || reassured ? "" : person.trouble),
    asks: asks.filter((ask) => (diffGameDays(ask.date, to) ?? 0) <= ASK_DAYS && !people.some((one) => one.animal && fold(one.name) === fold(ask.who))),
    // (They go on with what is theirs, too; and what they feel goes back, with time, to what it is between them:
    // a father who had been asked for some free mornings could not stand his son a month later.)
    ...(passed ? { people: people.map((other) => settled(other, passed)).map((one) => (one.skills ? { ...one, skills: withPractice(one.skills.map((skill) => ({ ...skill, practice: skill.general ? "" : "some" })), { days: passed, earn: false }).skills.map((skill) => ({ ...skill, practice: "" })) } : one)) } : {}),
    skills, skillsOpen: hasSkills(person.skills) ? false : person.skillsOpen, ...(person.born ? { age: ageOn(person.born, to) ?? person.age } : {}),
    ...(person.gauges ? { gauges: Object.fromEntries(Object.entries(person.gauges).map(([name, value]) => [name, mark((customStats.has(name) ? value : drift(value, 80)) + (MOVES[after.gauges?.[name]] ?? 0), value)])) } : {}),
    health: mark(drift(person.health, 80) - driven * 3 + (MOVES[after.health] ?? 0), person.health), mood: mark(drift(person.mood, 60 - heavy) - driven * 4 + moodBy, person.mood),
    plans: person.plans.filter((plan) => !list(lived?.plans).some((done) => done.id === plan.id)),
    agreed: appointments.agreed,
    // (What hangs is the last of its day: the days stand still in it.)
    ...afterMatches(person, entries, to),
    diary: [...person.diary, ...written],
    ...(lived?.newsRead ? { newsSince: to } : {}), ...(list(lived?.others).length ? { othersSince: to } : {}),
  });
  const final = next.archive?.length ? withNamedAgain(next, written.map((entry) => pageTold(entry, 2400)).join("\n"), { date: to }) : next;
  // A period may include several unrelated events. Do not attribute every
  // gain to the last event or expose a private briefing in the summary.
  const landed = withChanges(person, final, to, written.length === 1 && visibleRecord(written[0]) ? written[0].title : "",
    { profile, from, verdict: after.gauges });
  // Only the surviving, dated page can raise a new concern on a replay.
  // An unresolved problem takes priority over a proposed replacement.
  if (landed.trouble || !lived?.newConcern?.quote) return landed;
  const source = landed.diary.findLast(page => page.date === lived.newConcern.date && compareGameDates(page.date, to) <= 0
    && written.some(one => one.id === page.id) && newConcern(lived.newConcern.quote, page));
  return source ? currentConcern(landed, { ...landed, trouble: lived.newConcern.quote }, to, [source]) : landed;
};

// What they feel goes back, with time, to what it is between them; and that itself moves to where they have been: after a troll, a dragon
// and half a year of evenings, two boys were as neutral to her as on the first of September.
const settled = (one, days) => {
  const base = one.base + (one.feels - one.base) * Math.min(0.2, days / 150);
  return { ...one, base: mark(base, one.base), feels: Math.round(one.feels + (base - one.feels) * Math.min(0.5, days / 60)) };
};
// Training they keep up is their practice from then on (runtime/skills.js), and nothing they wait to hear of.
const keptUp = (plan) => plan.learned?.keeps && !["once", "not at all"].includes(plan.learned.hours);
// Of what they did in these days, what others talk of most: something that was settled, for good or ill.
const FARTHEST = Object.keys(TALKED).reverse();
export const deedOf = (lived) => list(isActiveFeatureEnabled("followers") ? lived?.plans : null).filter((plan) => TALKED[plan.talked] && !["under way", "impossible"].includes(plan.went)).sort((one, other) => FARTHEST.indexOf(one.talked) - FARTHEST.indexOf(other.talked))[0] ?? null;

// What a paper would print of them: what they did that won them many followers, as events are written.
const PRINTED = 4000;
export const inThePapers = (person) => list(isActiveFeatureEnabled("followers") ? person?.diary : null).filter((entry) => entry.kind === "plan" && Math.abs(entry.followers ?? 0) >= PRINTED && clean(entry.title)).map((entry) => ({
  id: entry.id, date: entry.date, title: entry.title, notable: true, playerRelated: true,
  description: `${person.name}, ${person.work}. ${[entry.text, ...list(entry.lines).filter((line) => !line.who).map((line) => line.says)].filter(Boolean).join(" ")}`.slice(0, 900),
}));

// ---- Known by others ---------------------------------------------------------------------------------

export const withFame = (person, by, { date = "", about = "", post = "" } = {}) => {
  if (!isActiveFeatureEnabled("followers") || !by) return person;
  const followers = Math.max(5, person.followers + Math.round(by || 0));
  const change = followers - person.followers;
  return change ? { ...person, followers, fame: [...person.fame, { date, by: change, to: followers, about: clean(about, 140), ...(post ? { post } : {}) }].slice(-FAME_MOST) } : person;
};

// The person once a post of theirs has been read (AI/personPost.js). `gain`, in followers; `saw`: [{ who, feels }],
// those of their people who answered it; `offer`, a brand that writes to them; `paid`, that the post was the one a brand paid for.
export const withPosted = (person, { id = "", words = "", gain = 0, saw = [], offer = null, paid = false } = {}, { date = "" } = {}) => {
  // A pending paid post can finish after the switch changes. Keep the saved
  // offer intact and still let friends react to the post.
  if (!isActiveFeatureEnabled("followers")) {
    paid = false;
    offer = null;
  }
  const known = withFame(person, gain, { date, about: splitWords(words).filter(({ kind }) => kind !== "note").map((part) => part.text).join(" "), post: id });
  let { people, money } = person;
  for (const one of saw) people = heard(people, one.who, { date, feels: Math.round((FEELS[one.feels] ?? 0) / 2), // i18n-ignore: as the AI reads it.
    text: `Saw a post by ${person.name}: ${clean(words, 120)}` });
  if (paid && person.offer) money = moved(money, person.offer.sum, person.offer.who, date);
  const now = paid ? null : person.offer;
  return normalizePerson({ ...known, people, money, offer: offer ? { ...offer, until: addGameDays(date, OFFER_DAYS) || date } : now, offered: offer ? date : person.offered });
};

// Who among those they know can show them how: somebody who likes them and is clearly better at it.
export const TEACHES_FROM = 55;
export const teacherOf = (person, name) => person.people.map((one) => ({ one, skill: one.skills?.find((skill) => !skill.general && fold(skill.name) === fold(name)) }))
  .filter(({ one, skill }) => skill && !one.animal && one.feels >= TEACHES_FROM && skill.value >= (person.skills.find((own) => fold(own.name) === fold(name))?.value ?? 0) + 12)
  .sort((a, b) => b.skill.value - a.skill.value)[0]?.one ?? null;

// Whether the rest of the world is due a turn of its own: a week after its last.
export const WORLD_EVERY = 7;
export const worldDue = (person, to) => { const days = diffGameDays(person?.worldSince, to); return days === null || days === undefined || days >= WORLD_EVERY; };

// What the scenario planned for the days since the world's last turn, while only
// this life went on: it happens the day after `from`, when the world moves again.
export const overlooked = (events, person, from) => (!person?.worldSince || !(diffGameDays(person.worldSince, from) > 0) ? events : list(events).map((event) => (
  compareGameDates(event?.date, person.worldSince) > 0 && compareGameDates(event.date, from) <= 0 ? { ...event, date: addGameDays(from, 1) } : event)));

// ---- An election -----------------------------------------------------------------------------------

export const BALLOT_DAYS = 60;
// The election they can vote in: the country's next, once it is near.
export const ballotOf = (world, country, date) => {
  const home = world?.home;
  const day = fold(home?.country) === fold(country) ? clean(home?.election?.date, 20) : "";
  const ahead = day ? diffGameDays(date, day) : null;
  return ahead !== null && ahead !== undefined && ahead > 0 && ahead <= BALLOT_DAYS ? day : "";
};
// Their one vote, once the country has voted (`vote`: homePolitics.js countElection's). It is counted
// among millions, so it is remembered and does not decide.
export const withBallot = (person, vote, { from = "", to = "", round = 0 } = {}) => {
  if (!person || !vote?.winner || !(compareGameDates(vote.date, from) >= 0 && compareGameDates(vote.date, to) <= 0) || person.diary.some((entry) => entry.kind === "vote" && entry.date === vote.date)) return person;
  return normalizePerson({ ...person, vote: null, diary: [...person.diary, { id: `life-${round}-vote`, date: vote.date, round, kind: "vote", title: vote.winner, what: person.vote?.party ?? "", ...(vote.kept ? { went: "done" } : {}) }] });
};

// ---- Talking ---------------------------------------------------------------------------------------
//
// A talk takes no time. What was said is kept with whoever it was said to, how
// they took it counts a little, and what the two agreed on is kept: on its day
// it is one of the plans, or, where the player let it drop, somebody waited in
// vain, and how they take that is told by the AI (livePersonDays).

const SPOKE = "They talked: ";
export const hasTalkNote = (one, date) => list(one.memory).some((entry) => entry.date === date && entry.text.startsWith(SPOKE));
const SWAY = Object.freeze({ "the same": 0, closer: 3, colder: -5 });
const SWAY_MOST = [-12, 6];

export const agreedDue = (person, to) => person.agreed.filter((one) => one.day && compareGameDates(one.day, to) <= 0);
// (`day`: it is that day's and no other's. Left open, the 9B told of a call the day
// before to say the dance was on, and the dance was never danced, 2026-12-23.)
// Whether they have written down themselves what they agreed on: it is one thing to do, and not two. (Foam promised in a talk and planned as
// well was bought on Friday and again on Sunday.)
const matterOf = (value, but) => new Set(fold(value).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3 && !but.has(word)).map((word) => word.slice(0, 5)));
export const alsoPlanned = (person, one) => {
  const but = new Set([person.name, ...list(person.people).map((other) => other.name)].flatMap((name) => fold(name).split(" ")).concat("with", "that", "will", "have", "agreed", "today", "tomorrow", "from", "them", "this"));
  const agreed = matterOf(one.text, but);
  return person.plans.some((plan) => [...matterOf(plan.text, but)].filter((word) => agreed.has(word)).length >= 2);
};
export const agreedPlan = (one, day = one.day) => ({ id: one.id, day: one.day, text: `Be there on ${day}, as agreed with ${one.who}: ${one.text}` });

// Work somebody has given them for certain, and what it pays.
// `beside`: beside what they do already, for some hours of the week.
const BESIDE = 0.35;
// ("Keep cooking here as my line cook" is the work they have, and no new one.)
const sameWork = (one, other) => { const words = (value) => new Set(fold(value).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3)); const [mine, theirs] = [words(one), words(other)]; const shared = [...theirs].filter((word) => mine.has(word)).length; return theirs.size > 0 && shared / theirs.size >= 0.5; };
const hiredAs = (person, money, { work, pay, beside }) => (sameWork(person.work, work) ? {} : beside && money.pay
  ? { work: clean(`${person.work.replace(/[.\s]+$/, "")}; and ${work}`, 160), money: { ...money, pay: money.pay + round2(money.usual * BESIDE * (NEW_PAY[pay] ?? 1)) } }
  : { work, money: { ...money, pay: round2((money.pay || money.usual) * (NEW_PAY[pay] ?? 1)) } });

// The page of the diary they stepped into, after one more turn of it (AI/personScene.js readScene): the
// lines go on the page, and once it has ended, so does how it went.
export const withSceneBeat = (person, { entryId, said, beat }, { date = "", profile } = {}) => {
  const entry = person.diary.find((one) => one.id === entryId);
  if (!isOpenPage(person, entry) || !beat?.lines?.length) return person;
  let { money } = person;
  const paid = beat.money === "gives" && beat.sum <= money.inHand ? -beat.sum : beat.money === "gets" ? beat.sum : 0;
  if (paid) money = moved(money, paid, entry.title, date);
  const feels = FEELS[beat.feels] ?? 0;
  const over = Boolean(beat.ends);
  const went = { well: "done", part: "part", ill: "refused" }[beat.ends];
  // (Whom they have come to know by name there is called by it from then on, and one of the people they know.)
  const met = beat.introduced;
  person = withNamedAgain(person, [said, ...beat.lines.map((line) => line.who)].join("\n"), { date, keep: [beat.who] });
  if (met) person = withMet(person, { feels: 55, wants: "", ...met }, { date: date || entry.date });
  const named = (who) => (met?.was && fold(who) === fold(met.was) ? met.name : who);
  // (A page before there were scenes had only its text: that opens it.)
  const lines = [...(entry.lines ?? (entry.text ? [{ who: "", says: entry.text }] : [])), { who: person.name, says: said, me: true }, ...beat.lines.map((line) => ({ ...line, who: named(line.who) }))];
  const { hangs, now: _now, ...stood } = entry;
  const next = {
    ...stood, ...(over ? decidedMatch(person, entry, beat.winner, went) : {}), ...(hangs && !over ? { hangs } : {}), lines, could: over ? [] : list(beat.could), alone: beat.alone === true, ...(entry.kind === "plan" && over ? { went } : {}), ...(over ? { over: true, turned: beat.changed } : { now: beat.changed }), ...(paid ? { money: (entry.money ?? 0) + paid } : {}),
    ...(beat.who && (!entry.who || (met?.was && fold(met.was) === fold(entry.who))) ? { who: beat.who } : {}), feels: Math.max(-20, Math.min(20, (entry.feels ?? 0) + (beat.who && (!entry.who || entry.who === beat.who) ? feels : 0))),
  };
  // A reviewer cannot dismiss grief, or declare a missing person safe
  // without a return in the visible part of this very exchange.
  const updatedConcern = beat.concern && beat.concern !== "unchanged"
    && sceneSettlesConcern(person, next, lines.length - beat.lines.length);
  const changed = normalizePerson({
    ...person, money, ...(hangs && over && entry.match ? afterMatches(person, [next], date || entry.date) : {}), ...(clean(beat.work) ? hiredAs(person, money, beat) : {}),
    diary: person.diary.map((one) => (one === entry ? next : one)),
    agreed: sceneAgreements(person, next, date || entry.date),
    people: heard(person.people, beat.who, { date, feels, text: over ? beat.changed || entry.title : "", wants: beat.wants }),
    asks: [...person.asks.filter((ask) => !(fold(ask.who) === fold(beat.who || entry.who) && ask.date === entry.date)), ...(beat.ask && (beat.who || entry.who) && over ? [{ who: beat.who || entry.who, text: beat.ask, date }] : [])],
    // (What ended well or badly is no longer waited for.)
    pursuits: over && entry.kind === "plan" && beat.ends !== "part" ? person.pursuits.filter((one) => fold(one.text) !== fold(splitWords(entry.plan).filter(({ kind }) => kind !== "note").map(({ text }) => text).join(" "))) : person.pursuits,
    ...(updatedConcern ? { trouble: beat.concern === "resolved" ? "" : clean(beat.concern, 340) } : {}),
    // (Whoever is hurt lies in bed, limps or is bandaged, and those who write the next days know it: healthWord.)
    ...(HURTS[beat.hurt] ? { health: mark(Math.max(8, person.health - HURTS[beat.hurt]), person.health), ...(HURTS[beat.hurt] > 20 ? { trouble: clean(`Hurt on ${date || entry.date}: ${beat.injury || beat.changed || entry.title} It has to heal.`, 340) } : {}) } : {}),
    // A partial resolution can just mean that the other person left.
    // Closing the page alone says nothing about the player's mood.
    mood: person.mood + (beat.ends === "well" ? 8 : beat.ends === "ill" ? -6 : 0),
  });
  return withChanges(person, changed, date || entry.date, entry.title, { profile });
};
// What still hung in the balance has ended: { went, told } (AI/personScene.js readEnd), or, where they left it alone, as it would have.
// A plan attached to an open story is decided there. Otherwise the same
// incident would get two incompatible outcomes and two ending pages.
export const hangingPages = (person, open = "") => list(person?.diary).filter(entry => entry.hangs && (!open || entry.id !== `story-${open}`));
export const withHangSettled = (person, entryId, { went = "", told = "", winner = "" } = {}) => {
  const entry = person.diary.find((one) => one.id === entryId && one.hangs);
  if (!entry) return person;
  const { hangs, could, alone, ...rest } = entry;
  const ended = { ...rest, ...decidedMatch(person, entry, went ? winner : hangs.point, went || hangs.went), over: true, went: went || hangs.went, turned: clean(told || hangs.comes, 300) };
  return withChanges(person, normalizePerson({ ...person, ...afterMatches(person, [ended], entry.date), diary: person.diary.map((one) => (one === entry ? ended : one)), people: heard(person.people, entry.who, { date: entry.date, text: ended.turned }), mood: person.mood + (ended.went === "done" ? 6 : ended.went === "part" ? 0 : -5) }), entry.date, entry.title);
};
export const withStoryEnding = (person, id, { went, told, turned }) => {
  const page = person.diary.find(entry => entry.id === id);
  if (!page) return person;
  const played = page.lines?.some(line => line.me);
  const next = page.hangs ? withHangSettled(person, id, { went: played ? went : "", told }) : person;
  return { ...next, diary: next.diary.map(entry => entry.id === id ? { ...entry, over: true, turned: turned || told } : entry) };
};

// The player has had enough of it: it stands as it is, and nobody waits for a word of theirs there any more.
export const withSceneClosed = (person, entryId) => {
  const entry = person.diary.find((one) => one.id === entryId);
  if (!entry || sceneClosed(entry)) return person;
  // (How it ends, where that is open, is told when time goes on, and with it the page is over.)
  const closed = entry.hangs ? { ...entry, hangs: { ...entry.hangs, closed: true } } : { ...entry, over: true };
  return normalizePerson({ ...person, diary: person.diary.map((one) => (one === entry ? closed : one)), asks: person.asks.filter((ask) => !(ask.date === entry.date && fold(ask.who) === fold(entry.who))) });
};
// The pages that can still be stepped into: those of the last days that nobody has settled.
export const STEP_DAYS = 3;
export const canContinuePage = (person, entry) => Boolean(entry) && !sceneClosed(entry) && entry.round === Math.max(0, ...person.diary.map((one) => one.round));
const isOpenPage = (person, entry) => (["plan", "people", "news", "story", "opening", "next"].includes(entry?.kind) || entry?.you === true) && canContinuePage(person, entry);
export const canStepIn = (person, entry, date) => isOpenPage(person, entry) && (diffGameDays(entry.date, date) ?? 99) <= STEP_DAYS + 7;
// And one that others follow, whatever its day, where the days can end with it: what is done there changes what comes after ("you see
// that we are losing, step in, and that changes the events after it too", a player, 2026-12-24), so those pages are not kept.
export const stepsBack = (person, entry, canGoBack) => canGoBack && isOpenPage(person, entry) && person.diary.slice(person.diary.indexOf(entry) + 1).some((one) => !["skill", "raise"].includes(one.kind));

// `reply`: { says, feels, remembers, agreed: { text, day }, money: "gives" | "gets" } — whether
// the player's person hands over the sum named in the talk, or is given it.
export const withTalk = (person, { who, said, reply, sum: named = 0, id = "" }, { date = "" } = {}) => {
  person = withNamedAgain(person, said, { date, keep: [who] });
  const returning = list(person.archive).find((one) => fold(one.name) === fold(who));
  if (returning) person = withMet(person, returning, { date });
  let { money } = person;
  const other = person.people.find((one) => fold(one.name) === fold(who));
  if (!other || !clean(reply?.says)) return person;
  // A gesture cannot settle a contract, an invitation or a payment.
  if (other.animal) reply = { says: reply.says, remembers: reply.remembers, feels: reply.feels };
  const swayed = other.swayed?.date === date ? other.swayed.by : 0;
  const by = Math.max(SWAY_MOST[0], Math.min(SWAY_MOST[1], swayed + (SWAY[reply.feels] ?? 0)));
  const paid = reply.money === "gives" && named > 0 && named <= money.inHand ? -named : reply.money === "gets" ? named : 0;
  if (paid) money = moved(money, paid, other.name, date);
  // (One memory of a day's talk, however long it went on.)
  const memory = clean(reply.remembers) ? [...other.memory.filter((entry) => !(entry.date === date && entry.text.startsWith(SPOKE))), { date, text: `${SPOKE}${clean(reply.remembers, 180)}` }] : other.memory;
  const hired = clean(reply.work) ? hiredAs(person, money, reply) : {};
  const agreement = other.animal ? null : talkAgreement(person, other, said, reply, date);
  const agreed = clean(agreement?.text) ? [...person.agreed.filter(one => !(fold(one.who) === fold(who)
    && one.day === (agreement.day || "") && !one.scene)), {
    id: id || `agreed-${date}-${person.agreed.length}`, who: other.name, text: agreement.text,
    date, day: agreement.day || "", ...meetingDetails(agreement),
  }] : person.agreed;
  const arranged = withMeeting(person, other.name, reply.meeting);
  const oldHours = meetingsWith(person, other.name);
  const changes = oldHours.filter((hour) => !meetingsWith(arranged, other.name).some((now) => now.id === hour.id && JSON.stringify(now) === JSON.stringify(hour)));
  const current = changes.reduce(clearMeetingFacts, arranged);
  const removed = current.facts === person.facts ? [] : list(person.facts).filter((fact) => !current.facts.includes(fact));
  const before = other.before?.date === date ? other.before : other.swayed?.date === date ? undefined : { date, wants: other.wants, feels: other.feels, meetings: oldHours };
  const refused = reply.declined ? { declined: true } : {};
  return normalizePerson({
    ...current, money, agreed, ...hired, asks: person.asks.filter((ask) => fold(ask.who) !== fold(who)),
    people: person.people.map((one) => (one !== other ? one : {
      ...withTold(one, reply.told), ...(clean(reply.wants) ? { wants: clean(reply.wants, 200) } : {}), since: date || one.since,
      before: before && removed.length ? { ...before, meetingFacts: [...list(before.meetingFacts), ...removed] } : before,
      feels: one.feels + by - swayed, swayed: { date, by }, memory, talk: [...one.talk, { ...refused, me: true, text: said, date }, { ...refused, me: false, text: reply.says, date }],
    })),
  });
};

// A talk that went astray is begun anew: what was said since the day's first word of the player's, what they
// felt and wanted by it and what was agreed in it are as if they had not been. (Money that changed hands stays there.)
export const withTalkBegunAnew = (person, who) => {
  const returning = list(person.archive).find((one) => fold(one.name) === fold(who));
  if (returning) person = withMet(person, returning);
  const one = person.people.find((other) => fold(other.name) === fold(who));
  const last = one?.talk.findLast((line) => line.me)?.date;
  if (!last) return person;
  const { before, swayed, ...rest } = one;
  const known = before?.date === last ? before : null;
  const first = one.talk.findIndex((line) => line.me && line.date === last);
  return normalizePerson({
    ...withNothingTold(person, one.name, last), agreed: person.agreed.filter((entry) => entry.scene || !(fold(entry.who) === fold(who) && entry.date === last)),
    ...(known?.meetings ? { week: { ...person.week, hours: [...list(person.week?.hours).filter((hour) => !hour.meeting || hour.with !== one.name), ...known.meetings] } } : {}),
    ...(known?.meetingFacts?.length ? { facts: [...list(person.facts), ...known.meetingFacts] } : {}),
    people: person.people.map((other) => (other !== one ? other : {
      // (Of a talk begun before that was kept, what they wanted then is not known: nothing in particular.)
      ...rest, wants: known ? known.wants : "", feels: known ? known.feels : one.feels - (swayed?.date === last ? swayed.by : 0),
      memory: one.memory.filter((entry) => !(entry.date === last && entry.text.startsWith(SPOKE))), talk: one.talk.slice(0, first),
    })),
  });
};

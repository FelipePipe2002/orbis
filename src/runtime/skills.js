/*! Open Historia — what somebody is good at © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/skills.test.js
//
// "Some general ones that every human has, and custom skills, from 0 to 100 …
// the ai instead of seeing a number will get a category, but when the skill
// changes is a number … so it does not increase a lot, but also talent, if
// prodigy or obsessive" (a player, 2026-12-23). Two scales: in what every human
// has, 50 is an ordinary person; in what is learned, 0 is never done and 100 the
// best there has ever been. The AI reads and answers in the words below; what a
// week of practice is worth is worked out here, by talent, effort and how far
// they have come: the first steps are quick, the last ones take years.
//
// Shared by runtime/person.js, AI/personSkills.js and the screen.
import { privacyOf, visibleRecord } from "./recordVisibility.js";

const clean = (value, max = 60) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const within = (value, low, high) => Math.max(low, Math.min(high, value));
const round2 = (value) => Math.round(value * 100) / 100;

export const CUSTOM_MOST = 18;
// ("Defence Against the Dark Arts" has 29 letters: cut at 28 it was no subject of the school, and nobody practised it.)
export const SKILL_NAME_MOST = 40;

// What every human has, and what it is for, as the AI is told.
export const GENERAL = Object.freeze({
  Strength: "lifting, hitting, hard work", Agility: "speed, balance, clever hands", Intelligence: "learning, reasoning, seeing through things", Charisma: "being liked, persuading, leading", Willpower: "keeping at it, resisting, bearing pain", Creativity: "ideas, art, finding another way",
});
export const isGeneral = (name) => Object.hasOwn(GENERAL, name);

const LEVELS = [
  [5, "none", "has never done it"], [20, "beginner", "knows the first steps and no more"], [40, "trained", "does it decently, as one who practises for pleasure"], [60, "skilled", "is good at it, better than nearly all who do it for pleasure"],
  [75, "professional", "is good enough to live from it"], [90, "expert", "is among the best of the country"], [98, "world class", "is among the best alive"], [Infinity, "legend", "is the best there has ever been"],
];
const GENERAL_LEVELS = [
  [15, "very low", "strikes everybody as lacking it"], [38, "low", "has less of it than most"], [63, "average", "has as much as anybody"], [78, "high", "has more of it than most"], [92, "exceptional", "is known for it wherever they go"], [Infinity, "extraordinary", "has what one in millions has"],
];
export const levelOf = (value, general = false) => { const [, word, means] = (general ? GENERAL_LEVELS : LEVELS).find(([most]) => value < most); return { word, means }; };
export const LEVEL_WORDS = Object.freeze(LEVELS.map(([, word]) => word));
export const GENERAL_WORDS = Object.freeze(GENERAL_LEVELS.map(([, word]) => word));
// A level the AI has picked, as a number: `roll`, 0 to 1, says where in it.
export const valueOf = (word, general = false, roll = 0.5) => {
  const levels = general ? GENERAL_LEVELS : LEVELS;
  const at = levels.findIndex(([, one]) => one === word);
  if (at < 0) return general ? 50 : 10;
  const [low, high] = [at ? levels[at - 1][0] : 0, Math.min(100, levels[at][0])];
  return Math.round(low + (high - low) * (0.15 + 0.7 * within(roll, 0, 1)));
};

// How fast somebody learns a thing, and how far they can come in it at all.
export const TALENTS = Object.freeze({ "no gift for it": { pace: 0.12, most: 48 }, ordinary: { pace: 0.22, most: 72 }, gifted: { pace: 0.32, most: 90 }, "a prodigy": { pace: 0.5, most: 102 } });
const TALENT_WORDS = Object.keys(TALENTS);
// (Whoever is an expert already has what it takes.)
const talentFor = (value, talent) => { const least = value >= 88 ? 3 : value >= 70 ? 2 : value >= 47 ? 1 : 0; return TALENT_WORDS[Math.max(least, TALENTS[talent] ? TALENT_WORDS.indexOf(talent) : 1)]; };
// A score supplied by the player (set) and an explicit aptitude (talentSet)
// are separate. A beginner's lack of experience says nothing about their ceiling.
export const startingTalent = (skill, proposed = skill.talent, untrained = false) => {
  if (skill.talentSet || (skill.set && ["gifted", "a prodigy"].includes(skill.talent))) return skill.talent;
  if (proposed === "no gift for it" && (untrained || (!skill.general && skill.value < 5))) return "ordinary";
  return talentFor(skill.value, proposed);
};

// What a player has them do day by day, and what a plan of theirs came to, in days of real practice for each day that passes.
export const PRACTICE = Object.freeze({ "": 0, some: 0.35, daily: 0.9, all: 1.3 });
export const PRACTICE_SAID = Object.freeze({ some: "now and then", daily: "every day", all: "day and night, as if nothing else existed" });
export const HOURS = Object.freeze({ "not at all": 0, once: null, "now and then": 0.35, "every day": 0.9, "day and night, as if nothing else existed": 1.3 });
export const daysOfPractice = (hours, days) => (hours === "once" ? Math.min(1, days || 1) * 0.8 : (HOURS[hours] ?? 0) * days);

// The skill after so many days of real practice. It runs along one curve, so that seven days are
// worth what a week is: an ordinary person is trained in some months, and skilled in years.
export const practised = (skill, effort) => {
  const { pace, most } = TALENTS[skill.talent] ?? TALENTS.ordinary;
  if (!(effort > 0) || skill.value >= Math.min(100, most)) return skill.value;
  const gone = (skill.value * most) / (most - skill.value) + pace * (skill.general ? 0.5 : 1) * effort;
  return round2(Math.min(100, (most * gone) / (most + gone)));
};

// ---- The record --------------------------------------------------------------------------------

// A step is earned by crossing it, never by a writer choosing a number.
// The writer can suggest a particular technique for the person's craft.
export const SKILL_STEPS = Object.freeze({
  20: "Work without a guide",
  35: "Correct a common mistake",
  50: "Adapt a familiar technique",
  65: "Teach a difficult technique",
  80: "Develop an original technique",
});
const thresholds = Object.keys(SKILL_STEPS).map(Number);
const abilityName = value => typeof value === "string" && value.length <= 100 && !/[\r\n{}<>]/u.test(value) && value.trim().length >= 4 ? clean(value, 100) : "";
const learnedAbilities = (raw, value) => {
  if (isGeneral(raw.name) || !visibleRecord(raw)) return {};
  const abilities = thresholds.filter(at => at <= value).flatMap(at => {
    const step = list(raw.abilities).find(one => visibleRecord(one) && one.at === at);
    return step ? [{ at, what: abilityName(step.what) }] : [];
  });
  return abilities.length ? { abilities } : {};
};
export const abilityList = (skills, translate = title => title) => list(skills).filter(visibleRecord).flatMap(skill =>
  list(learnedAbilities(skill, skill.value).abilities).map(one => ({ skill: skill.name, at: one.at, title: one.what || translate(SKILL_STEPS[one.at]) })));

// `set`: the player's own figure, which the AI leaves alone. `was`: what it was before the last days.
const normalizeSkill = (raw) => {
  const said = clean(raw?.name, SKILL_NAME_MOST);
  const name = Object.keys(GENERAL).find((one) => fold(one) === fold(said)) ?? said;
  const value = Number(raw?.value);
  if (!name || !Number.isFinite(value)) return null;
  const kept = round2(within(value, 0, 100));
  return { ...privacyOf(raw), name, value: kept, ...learnedAbilities(raw, kept), ...(raw.lesson === true && !isGeneral(name) ? { lesson: true } : {}), talent: talentFor(kept, raw.talent), ...(raw.talentSet === true && Object.hasOwn(TALENTS, raw.talent) ? { talentSet: true } : {}), ...(isGeneral(name) ? { general: true } : {}), ...(raw.set === true ? { set: true } : {}), practice: Object.hasOwn(PRACTICE, raw.practice ?? "") ? raw.practice ?? "" : "", ...(Number.isFinite(Number(raw.was)) && raw.was !== null && raw.was !== undefined ? { was: round2(within(Number(raw.was), 0, 100)) } : {}) };
};
export const normalizeSkills = (raw) => {
  const seen = new Set();
  const all = list(raw).map(normalizeSkill).filter((one) => one && !seen.has(fold(one.name)) && seen.add(fold(one.name)));
  const general = Object.keys(GENERAL).map((name) => all.find((one) => one.name === name)).filter(Boolean);
  return [...general, ...all.filter((one) => !one.general).slice(0, CUSTOM_MOST)];
};
export const hasSkills = (skills) => Object.keys(GENERAL).every((name) => list(skills).some((one) => one.name === name));

// As the AI reads them, worst and best: an ordinary share of what everybody has is not worth a word.
export const describeSkills = (skills, { least = 0 } = {}) => list(skills).flatMap((skill) => {
  const { word, means } = levelOf(skill.value, skill.general);
  if (skill.general ? word === "average" : skill.value < least) return [];
  return [`- ${skill.name}: ${word} (${means}${skill.general ? "" : skill.talent === "a prodigy" ? ", and a prodigy" : skill.talent === "gifted" ? ", and gifted" : ""}).${skill.practice ? ` Practises it ${PRACTICE_SAID[skill.practice]}.` : ""}`];
});

// ---- What a thing asks for -----------------------------------------------------------------------

export const NEEDS = Object.freeze({
  "nothing special: anybody can do it": null, "somebody who has done it a few times": [14, 36], "somebody who is good at it": [42, 58], "a professional": [64, 72], "one of the best of the country": [80, 84], "one of the best alive": [93, 95],
});
// How far somebody is above what it asks for (below: less than 0); null where it asks for nothing.
export const gapOf = (skill, needs) => { const asked = NEEDS[needs]; return asked && skill ? round2(skill.value - asked[skill.general ? 1 : 0]) : null; };
// What that does to their luck. Too far below, there is none to be had.
export const FAR_BELOW = -28;
export const leanOfGap = (gap) => (gap === null ? 0 : within(gap / 55, -0.42, 0.3));

// The skills after the days that passed: by is the entire gain, extra is
// the part due to a plan beyond lessons and the player's normal routine.
// [{ name, hours, talent, id }], what their plans had them practise. The most of a thing counts, not the
// sum: who trains every day anyway has not trained twice by planning to. `keeps`: training they mean to go
// on with, which is their practice from then on, until the player says otherwise.
// `taught(name)`: whether somebody shows them how.
const TAUGHT = 1.4;
// The ordinary timetable divides the day among several subjects.
const LESSON = 0.12;
export const withPractice = (skills, { days = 0, lessonDays = days, lessonBySubject, interruptedDays = 0, interruptedLessons, sessions = [], learned = [], taught = () => false, abilities = [], earn = true } = {}) => {
  // A crisis suspends the ordinary timetable, including the strain of
  // training day and night. Plans that actually took place keep their time.
  const blocked = Number.isFinite(interruptedDays) ? within(Math.floor(interruptedDays), 0, days) : 0;
  const missed = Number.isFinite(interruptedLessons) ? within(Math.floor(interruptedLessons), 0, blocked) : blocked;
  const practiceDays = days - blocked;
  const rehearsed = sessions.slice(0, practiceDays);
  const all = [...list(skills)];
  for (const one of learned) {
    const name = clean(one.name, SKILL_NAME_MOST);
    if (name && !all.some((skill) => fold(skill.name) === fold(name)) && all.filter((skill) => !skill.general).length < CUSTOM_MOST) all.push({ name, value: 0, talent: startingTalent({ value: 0 }, one.talent), practice: "" });
  }
  const grew = [];
  const crossed = [];
  const next = all.map((skill) => {
    const plans = learned.filter((one) => fold(one.name) === fold(skill.name));
    const found = plans.find((one) => one.shown && TALENTS[one.talent]);
    const now = found ? { ...skill, talent: startingTalent(skill, found.talent) } : skill;
    // An elective might only have been taught in a part of this round.
    // The dated count already excludes interruptions on those days.
    const attended = lessonBySubject?.get(fold(skill.name)) ?? (skill.lesson ? lessonDays - missed : 0);
    const lessons = LESSON * within(attended, 0, practiceDays);
    const [plan] = plans.sort((a, b) => daysOfPractice(b.hours, days) - daysOfPractice(a.hours, days));
    const planned = daysOfPractice(plan?.hours, days);
    // One narrated session counts once however long the skip was. A class
    // that was already credited cannot also earn a second dose of practice,
    // and the diary still attributes a planned session's gain to the plan.
    const scene = !lessons && !planned ? PRACTICE.some * rehearsed.filter(name => name === skill.name).length : 0;
    const routine = Math.max(scene, (PRACTICE[skill.practice] ?? 0) * practiceDays);
    const guidance = taught(skill.name) ? TAUGHT : 1;
    const gain = effort => practised(now, (lessons + effort) * guidance);
    const value = gain(Math.max(routine, planned));
    if (value > skill.value) {
      const [before, after] = [levelOf(skill.value, skill.general).word, levelOf(value, skill.general).word];
      grew.push({ name: skill.name, by: round2(value - skill.value), value, word: after, rose: before !== after, ...(plan?.id ? { id: plan.id, extra: round2(value - gain(routine)) } : {}) });
    }
    const kept = plans.find((one) => one.keeps && HOURS[one.hours]);
    const steps = earn && !skill.general && visibleRecord(skill) ? thresholds.filter(at => skill.value < at && at <= value) : [];
    const earned = steps.map(at => {
      crossed.push({ skill: skill.name, at });
      const title = list(abilities).find(one => visibleRecord(one) && one.skill === skill.name && one.at === at)?.what;
      return { at, what: abilityName(title) };
    });
    return { ...now, value, was: skill.value, ...(earned.length ? { abilities: [...list(now.abilities), ...earned] } : {}), ...(kept && !skill.practice ? { practice: kept.hours === "now and then" ? "some" : "daily" } : {}) };
  });
  return { skills: normalizeSkills(next), grew, crossed, practiceDays };
};

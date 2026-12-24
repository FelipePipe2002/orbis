/*! Open Historia — what somebody is good at, as a small model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personSkills.test.js
//
// Two small questions. Once: what this person is good at, by what the player
// wrote. And before each judging of plans: what each asks for and what it
// teaches, so that a beginner who challenges a champion meets one. The AI picks
// words; runtime/skills.js knows what they are worth.

import { GENERAL, GENERAL_WORDS, HOURS, LEVEL_WORDS, NEEDS, SKILL_NAME_MOST, TALENTS, describeSkills, valueOf } from "../../runtime/skills.js";
import { hash, splitWords } from "../../runtime/person.js";
import { inLanguage, pick, record, text, words, worldLine } from "./personRequest.js";

export const PERSON_GIFTS_TASK = "personGifts";
export const PERSON_NEEDS_TASK = "personNeeds";

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 80).toLowerCase();
const SCALE = "none: has never done it; beginner: knows the first steps; trained: decent, for pleasure; skilled: better than nearly all amateurs; professional: could live from it; expert: among the best of the country; world class: among the best alive; legend: the best there has ever been.";

// ---- What they are good at ------------------------------------------------------------------------

const SKILLS_ASKED = 3;
export const buildGiftsRequest = (person, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const set = new Set(person.skills.map((skill) => fold(skill.name)));
  const own = person.skills.filter((skill) => !skill.general);
  // (Skills the player has named are the player's; only where there is none are some made up.)
  return {
    tool: { name: "submit_gifts", description: "What this person is good at.", schema: record({
      ...Object.fromEntries(Object.entries(GENERAL).filter(([name]) => !set.has(fold(name))).map(([name, what]) => [name.toLowerCase(), pick(GENERAL_WORDS, `${name}: ${what}. Two or three of all these stand out, for better or worse; the others are average.`)])),
      ...(own.length ? {} : { skills: { type: "array", minItems: 1, maxItems: SKILLS_ASKED, description: "What they have learned: their trade first, then a sport, an art, a craft, a science or a language they are said to know. No habits, and nothing made up to fill the list.", items: record({
        name: words(3, SKILL_NAME_MOST, "In one or two words: \"Welding\"."), level: pick(LEVEL_WORDS.slice(1), SCALE), talent: pick(Object.keys(TALENTS), "Ordinary, unless what is written shows otherwise."),
      }) } }),
      ...Object.fromEntries(own.map((skill, index) => [`talent${index + 1}`, pick(Object.keys(TALENTS), `How gifted they are at ${text(skill.name, 40)}. Ordinary, unless what is written shows otherwise.`)])),
    }) },
    systemPrompt: ["You set up one person of a life-simulation game: what they are good at.", worldLine({ country, date, facts, rules }), "What the player wrote is true. Somebody who has worked in a trade for years is a professional at it; whoever has just begun is a beginner; a hobby of some years is trained. Only the famous are world class.", inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: [
      `${person.name}${person.age ? `, ${person.age}` : ""}. ${person.work}`, person.about ? `In the player's words: ${text(person.about, 900)}` : "", person.lives ? `Home: ${person.lives}` : "",
      person.diary.length > 1 ? `[Lately]\n${person.diary.filter((entry) => entry.kind === "plan").slice(-8).map((entry) => `- ${text(entry.plan || entry.title, 140)}: ${text(entry.title, 90)}`).join("\n")}` : "",
      person.skills.length ? `[Known already]\n${describeSkills(person.skills).join("\n")}` : "",
    ].filter(Boolean).join("\n"),
  };
};

export const readGifts = (answer, person) => {
  const roll = (name) => hash(`${person.name}:${name}`);
  const known = new Map(person.skills.map((skill) => [fold(skill.name), skill]));
  const own = person.skills.filter((skill) => !skill.general);
  const general = Object.keys(GENERAL).map((name) => known.get(fold(name)) ?? { name, value: valueOf(answer?.[name.toLowerCase()], true, roll(name)), talent: "ordinary" });
  if (own.length) return [...general, ...own.map((skill, index) => ({ ...skill, talent: answer?.[`talent${index + 1}`] ?? skill.talent }))];
  return [...general, ...list(answer?.skills).filter((one) => text(one?.name) && !known.has(fold(one.name)) && !Object.hasOwn(GENERAL, text(one.name))).map((one) => ({ name: text(one.name, SKILL_NAME_MOST).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()), value: valueOf(one.level, false, roll(one.name)), talent: one.talent }))];
};

// ---- What a plan asks for, and what it teaches ----------------------------------------------------------

const NOTHING = "nothing";
const HEAD = ["Intelligence", "Charisma", "Willpower", "Creativity"];
const NEW = "something new, which is not named here";
// (Told apart first: to train all day long was a trial of a professional's strength, and was refused.)
const KINDS = ["it is learning, training or practice", "it tries out what they can do: a contest, a performance, a job, winning somebody over", "neither: anybody can simply do it"];
export const buildNeedsRequest = (person, plans, { days = 1 } = {}) => {
  const names = person.skills.map((skill) => skill.name);
  return {
    tool: { name: "submit_needs", description: "What each plan asks for, and what it teaches.", schema: record(Object.fromEntries(plans.map((plan, index) => [`plan${index + 1}`, record({
      kind: pick(KINDS),
      uses: pick([NOTHING, ...names, NEW], "What it comes off or fails by. Nothing, for what anybody can simply do: a visit, a purchase, a journey."),
      // (Named before it is looked for in the list; and of what everybody has, only what the body can be trained
      // in is offered below: a night school in German was "Intelligence".)
      subject: words(0, SKILL_NAME_MOST, "What is practised or tried out, as a school would name the subject, in one or two words. Empty where it is neither."),
      needs: pick(Object.keys(NEEDS), "How good one has to be for it to come off, against those one meets there."),
      practises: pick([NOTHING, ...names.filter((name) => !HEAD.includes(name)), NEW], "What they practise by doing it. A language, an instrument, a sport or a craft that is not named here is something new. Nothing, for a visit, a purchase, an application or a talk."),
      hours: pick(Object.keys(HOURS), `How much of these ${Math.max(1, Math.round(days))} days they really practise it.`),
      talent: pick(Object.keys(TALENTS), "How gifted they are at that. Ordinary, unless it is written that they are not."),
    }, text(splitWords(plan.text).map((part) => part.text).join(" "), 200))]))) },
    systemPrompt: `You are the referee of a life-simulation game. ${person.name} sets out to do something; you say which ability each thing comes down to, and which it trains. You do not say how it ends.\n\n[What ${person.name} is good at]\n${describeSkills(person.skills).join("\n") || "- Nothing out of the ordinary."}`,
    userMessage: plans.map((plan, index) => `${index + 1}. ${text(splitWords(plan.text).map((part) => part.text).join(" "), 400)}`).join("\n"),
  };
};

// For each plan { skill, needs, learned }: the skill it comes down to (one never learned is at 0), what it
// asks for, and what it teaches.
export const readNeeds = (answer, person, plans) => plans.map((plan, index) => {
  const one = answer?.[`plan${index + 1}`];
  const fresh = text(one?.subject, SKILL_NAME_MOST).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
  const named = (value) => person.skills.find((skill) => skill.name === value) ?? (value === NEW && fresh ? person.skills.find((skill) => fold(skill.name) === fold(fresh)) ?? { name: fresh, value: 0, talent: "ordinary" } : null);
  const [trains, tried] = [one?.kind === KINDS[0], one?.kind === KINDS[1]];
  const skill = named(one?.uses);
  const learns = named(one?.practises) ?? (trains ? named(NEW) : tried ? skill : null);
  // (The subject is named rightly where the list is misread: "German", and that nothing is practised.)
  return {
    ...(trains ? { trains } : {}),
    ...(skill && tried && NEEDS[one.needs] ? { skill, needs: one.needs } : {}),
    // (How gifted they are at what they know is known; only the player's word shows more.)
    ...(learns && (trains || tried) && HOURS[one.hours] !== 0 && one.hours in HOURS ? { learned: { name: learns.name, hours: trains ? one.hours : "once", talent: one.talent, ...(trains ? { keeps: true } : {}), shown: splitWords(plan.text).some(({ kind }) => kind === "note") } } : {}),
  };
});

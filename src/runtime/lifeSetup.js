/*! Orbis — what a player established before the first day, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeSetup.test.js
import { compareGameDates, isGameDate, normalizeGameDate } from "./gameDates.js";
import { ageOn, asTaught, nextEnrollmentDate, schoolWork, withEnrollmentFields } from "./lifeWorld.js";
import { startingTalent } from "./skills.js";

const list = value => Array.isArray(value) ? value : [];
const tidy = value => typeof value === "string" ? value.trim().replace(/\s+/gu, " ") : "";
const fold = value => tidy(value).normalize("NFC").toLowerCase();
const strings = ["birthplace", "nationality", "language", "ancestry", "occupation", "appearance", "trouble"];
const collections = ["inventory", "knowledge", "untrained", "unknownFields"];
const statuses = ["eligible", "scheduled", "attending", "none"];

// These are starting facts, not substitutes for changes recorded in play.
// No generated dates or numerical estimates belong in the player's history.
export const normalizeSetupFacts = value => {
  if (!value || typeof value !== "object") return null;
  const facts = {};
  for (const field of strings) {
    const text = tidy(value[field]);
    if (text) facts[field] = text.slice(0, field === "occupation" ? 160 : 340);
  }
  for (const field of collections) {
    const items = [...new Set(list(value[field]).map(item => tidy(item).slice(0, 200)).filter(Boolean))].slice(0, 32);
    if (items.length) facts[field] = items;
  }
  if (statuses.includes(value.enrollment)) facts.enrollment = value.enrollment;
  if (typeof value.startsOn === "string" && isGameDate(value.startsOn)) facts.startsOn = normalizeGameDate(value.startsOn);
  if (typeof value.isolated === "boolean") facts.isolated = value.isolated;
  const history = list(value.history).flatMap(entry => {
    const date = typeof entry?.date === "string" ? normalizeGameDate(entry.date) : "";
    const text = tidy(entry?.text).slice(0, 340);
    return date && text ? [{ date, text }] : [];
  }).slice(0, 32);
  if (history.length) facts.history = history;
  return Object.keys(facts).length ? facts : null;
};

const stageRoles = life => list(life?.roles).filter(role => role.stage);
const stageRole = (life, person) => {
  const roles = stageRoles(life);
  return roles.find(role => list(role.tags).every(tag => list(person.tags).includes(tag))) ?? roles[0];
};
const removeSchool = (person, life) => {
  const { entered, term, ...rest } = person;
  const subjects = new Set(list(life?.subjects).map(subject => fold(subject.name)));
  const removed = new Set(stageRoles(life).flatMap(role => list(role.tags)));
  // Staff and pupils can share a place. Keep tags conferred by a separate role.
  for (const role of list(life?.roles)) {
    if (!role.stage && list(role.tags).every(tag => list(person.tags).includes(tag))) {
      for (const tag of list(role.tags)) removed.delete(tag);
    }
  }
  return {
    ...rest, tags: list(person.tags).filter(tag => !removed.has(tag)),
    skills: list(person.skills).map(skill => {
      if (!skill.lesson || !subjects.has(fold(skill.name))) return skill;
      const { lesson, ...own } = skill;
      return own;
    }),
  };
};

// The scheduled date is also the first possible day of classes. A long
// advance can cross it, so lessonDays and termAt must see it in advance.
const placeStudent = (person, life, date, start) => {
  if (!isGameDate(start)) return person;
  const attending = compareGameDates(date, start) >= 0;
  const role = stageRole(life, person);
  const tags = [...new Set([...list(person.tags), ...list(role?.tags)])];
  const next = {
    ...person, entered: start, tags, skills: asTaught(life, list(person.skills), tags),
    setupFacts: { ...person.setupFacts, enrollment: attending ? "attending" : "scheduled", startsOn: start },
  };
  if (attending) next.work = schoolWork(life, next, date) || next.work;
  else delete next.term;
  return next;
};

// Apply only at creation or an explicit correction. Do not reset a purse,
// someone they met, a talent learned later or a new job on every load.
export const applyLifeSetup = (person, life, { date, facts = person.setupFacts } = {}) => {
  const setupFacts = normalizeSetupFacts(facts);
  if (!setupFacts) return withEnrollmentFields(person, life, date);
  let next = { ...person, setupFacts, age: ageOn(person.born, date) ?? person.age };
  if (setupFacts.occupation) next.work = setupFacts.occupation;
  if (setupFacts.trouble) next.trouble = setupFacts.trouble;
  if (setupFacts.isolated) {
    if (!person.typedPay && person.money && !list(person.money.log).length) next.money = { ...person.money, pay: 0, costs: 0, inHand: 0 };
    if (!list(person.fame).length) next.followers = 0;
  }
  if (setupFacts.unknownFields) {
    const unknown = new Set(setupFacts.unknownFields);
    const tags = new Set(list(life?.sheet).filter(line => line.tag && unknown.has(line.key)).flatMap(line => list(line.of).map(fold)));
    next.sheet = list(person.sheet).filter(line => !unknown.has(line.key));
    next.tags = list(person.tags).filter(tag => !tags.has(fold(tag)));
    if (person.meant) next.meant = Object.fromEntries(Object.entries(person.meant).filter(([key]) => !unknown.has(key)));
  }
  const untrained = new Set(list(setupFacts.untrained).map(fold));
  next.skills = list(person.skills).map(skill => {
    if (skill.general || skill.talent !== "no gift for it") return skill;
    const talent = startingTalent(skill, skill.talent, untrained.has(fold(skill.name)));
    return talent === skill.talent ? skill : { ...skill, talent };
  });
  if (life?.stages?.day && setupFacts.enrollment) {
    if (["eligible", "none"].includes(setupFacts.enrollment)) next = removeSchool(next, life);
    else {
      const start = setupFacts.startsOn || (setupFacts.enrollment === "scheduled" ? nextEnrollmentDate(life, date) : person.entered);
      next = placeStudent(next, life, date, start);
    }
  }
  return withEnrollmentFields(next, life, date);
};

// A model can classify a decision in any language. Require the player's
// complete words so it cannot quote only the affirmative part of a refusal.
export const enrollmentDecision = plan => {
  const { choice, evidence } = plan?.enrollment ?? {};
  if (!["accept", "decline"].includes(choice) || plan.went !== "done" || plan.hangs || plan.pursuit || plan.later) return null;
  if (!tidy(evidence) || tidy(evidence) !== tidy(plan.text)) return null;
  return { choice, evidence: plan.text };
};
export const updateEnrollment = (person, life, date, plans = []) => {
  const status = person.setupFacts?.enrollment;
  if (!life?.stages?.day || !isGameDate(date)) return person;
  if (!["eligible", "scheduled"].includes(status)) return withEnrollmentFields(person, life, date);
  let start = status === "scheduled" ? person.setupFacts.startsOn || person.entered : "";
  let declined = false;
  const choices = list(plans).filter(plan => enrollmentDecision(plan) && (!plan.date || (isGameDate(plan.date) && compareGameDates(plan.date, date) <= 0)))
    .sort((a, b) => compareGameDates(a.date || date, b.date || date));
  for (const plan of choices) {
    const when = plan.date || date;
    if (start && compareGameDates(when, start) > 0) break;
    declined = plan.enrollment.choice === "decline";
    start = declined ? "" : start || nextEnrollmentDate(life, when);
  }
  if (declined) {
    const { startsOn, ...facts } = person.setupFacts;
    return withEnrollmentFields(removeSchool({ ...person, setupFacts: { ...facts, enrollment: "none" } }, life), life, date);
  }
  if (!start || (status === "scheduled" && start === person.entered && compareGameDates(date, start) < 0)) return withEnrollmentFields(person, life, date);
  return withEnrollmentFields(placeStudent(person, life, date, start), life, date);
};

// Only for private referee / player context. Other people must discover
// what is private through play, even when it shapes the opening.
export const setupContext = person => {
  const facts = normalizeSetupFacts(person?.setupFacts);
  if (!facts) return "";
  return [
    "[Private starting facts. Later events can change these. Nobody else knows them by default.]",
    ...strings.filter(key => facts[key]).map(key => key + ": " + facts[key]),
    ...collections.filter(key => facts[key]).map(key => key + ": " + facts[key].join(", ")),
    facts.isolated ? "Started in isolation, with no public audience." : "",
    facts.language ? "Speech and literacy are separate from intelligence, charisma and practical ability." : "",
    facts.enrollment ? "Enrollment: " + facts.enrollment + (facts.startsOn ? " from " + facts.startsOn : "") + ". Eligibility alone grants no attendance, lessons or school knowledge." : "",
    ...list(facts.history).map(entry => entry.date + " " + entry.text),
  ].filter(Boolean).join("\n");
};

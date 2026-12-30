/*! Orbis — dated subject registration and access to lessons, AGPL-3.0-or-later (see LICENSE). */
import { stageAt, within } from "./castProfile.js";
import { addGameDays, compareGameDates, diffGameDays, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { CUSTOM_MOST, SKILL_NAME_MOST } from "./skills.js";

const list = value => Array.isArray(value) ? value : [];
const clean = value => publicText(value).normalize("NFKC").replace(/\s+/gu, " ").trim();
const fold = value => clean(value).toLowerCase();
const words = value => " " + fold(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
const mentions = (text, name) => Boolean(name) && words(text).includes(words(name));
const subjects = life => list(life?.subjects).filter(one => publicRecord(one) && clean(one.name));
const limited = one => one.elective || one.fromStage > 1 || one.throughStage > 0;
const hasStages = life => Boolean(life?.stages?.day && list(life.stages.names).length);
const stageOf = (life, person, date) => {
  if (!isGameDate(date) || ["eligible", "none"].includes(person?.setupFacts?.enrollment)) return 0;
  if (!hasStages(life)) return 1;
  const stage = stageAt(life, person?.entered, date);
  return stage <= life.stages.names.length ? stage : 0;
};
const offered = (one, stage) => stage >= (one.fromStage || 1) && (!one.throughStage || stage <= one.throughStage);
const inTerm = (life, date) => !life?.stages?.place || within(life.stages.place, date);

// A selection is a dated list of the subjects on the signed form. No
// inferred choice from marks, recommendations, supplies or another pupil.
export const courseChoices = raw => list(raw).filter(one => publicRecord(one) && isGameDate(one.date) && Array.isArray(one.subjects))
  .map(one => ({
    date: one.date,
    ...(one.source ? { source: clean(one.source).slice(0, 180) } : {}),
    subjects: [...new Set(one.subjects.filter(name => typeof name === "string").map(name => clean(name).slice(0, SKILL_NAME_MOST)).filter(Boolean))].slice(0, CUSTOM_MOST),
  })).sort((a, b) => compareGameDates(a.date, b.date));

const decisionAt = (person, date) => list(person?.courseChoices).findLast(one => publicRecord(one) && compareGameDates(one.date, date) <= 0);
const selected = (one, decision) => list(decision?.subjects).some(name => fold(name) === fold(one.name));

export function enrolledAt(life, person, subjectName, date) {
  const one = subjects(life).find(subject => fold(subject.name) === fold(subjectName));
  if (!one) return true;
  return offered(one, stageOf(life, person, date)) && (!one.elective || selected(one, decisionAt(person, date)));
}

const school = /\b(?:instructor|trainer|tutor|teacher|professor|supervisor|principal|dean|registrar|head of (?:school|department|training|house)|headmaster|headmistress|director|coach|mentor|coordinator)\b/iu;
const allows = /\b(?:approv(?:e|es|ed)|authori[sz](?:e|es|ed)|permit(?:s|ted)? (?:you|the change|the switch)|grants? (?:you )?permission|signs? off|countersigns?|you (?:may|can) (?:switch|change|drop|take|add|enrol))\b/iu;
const denied = /\b(?:no|won't|cannot|can't|doesn't|didn't|refused?|den(?:y|ied|ies)|not|never|pending|if|would|might|could|before|will|tomorrow|later|once|unless|only when)\b|\?/iu;

// The player's request cannot provide its own authorisation. Look for
// the relevant person actually granting it on the public page.
function approved(life, person, permission, lines) {
  const authority = permission ? text => mentions(text, permission) : text => school.test(text);
  const contact = name => [...list(person.people), ...Object.values(life.cast || {})]
    .find(one => publicRecord(one) && name && fold(one.name) === fold(name));
  for (const line of [...lines].reverse()) {
    const contactRole = contact(line.who)?.is;
    const says = clean(line.says).replace(/[’]/gu, "'");
    if (line.who && !authority([line.who, contactRole].join(" "))) continue;
    for (const sentence of says.split(/(?<=[.!?])\s+/u).reverse()) {
      if (!line.who && !authority(sentence)) continue;
      if (denied.test(sentence) && /\b(?:approv\w*|the change|the form|permission|your request|the transfer|the switch)\b/iu.test(sentence)) return false;
      if (!allows.test(sentence) || denied.test(sentence)) continue;
      if (/\b(?:her|his|their|them) (?:new )?(?:form|choice|change|transfer|request|switch|course|registration)\b|\p{L}'s\b/iu.test(sentence)) continue;
      if (/\b(?:you|your|the change|the transfer|the switch|the form|the request|the swap|it)\b|^(?:approved|authorised|authorized)[.!]?$/iu.test(sentence)) return true;
    }
  }
  return false;
}

// Parse only an action by the player. Ignore the list printed on a form,
// somebody else's answer and names in a later question about alternatives.
const signed = /\b(?:sign(?:ed|ing)?|enrol(?:l|led)? (?:in|for)|register(?:ed)? for|submit(?:ted)?|hand(?:ed)? in)\b/iu;
const choice = /\b(?:tick|mark|check|choose|select|pick|take|write down|add|drop|replace|switch|change|sign(?: up)? for|enroll? (?:in|for)|register for|submit|sign(?:ed)? (?:my |the )?(?:form|choices?|selections?) (?:of|for))\b/iu;
const hypothetical = /\b(?:no|not|never|don't|won't|didn't|can't|cannot|might|if|could|would|consider|plan to|intend to|think about|want to|hope to|pretend|forge|maybe|instead of)\b/iu;
function choiceOn(words, electives, previous) {
  const action = clean(words).replace(/[’]/gu, "'").replace(/\{[^}]*\}/gu, "");
  const move = action.split(/[.!?;\n*]+/u).find(sentence => choice.test(sentence) && !hypothetical.test(sentence)
    && /^\s*(?:I |we )?(?:tick|mark|check|choose|select|pick|take|write|add|drop|replace|switch|change|sign|enroll?|register|submit|hand|give|pass|send|turn)\b/iu.test(sentence)
    && electives.some(one => mentions(sentence, one.name)));
  if (!move || action.includes(move + "?")) return null;
  const actual = move.split(/(?:,\s*then | (?:and )?ask | (?:rather than|because|while) )/iu)[0];
  const prior = list(previous?.subjects);
  const changing = /\b(?:drop|replace|switch|change|add)\b/iu.test(actual);
  const submitted = signed.test(move) || /\b(?:sign|submit) (?:my |the )?(?:name|form|application|selections?|choices?)\b/iu.test(action);
  if (!changing && (!submitted || /\b(?:do not|don't|will|cannot|can't|might|may|without|refuse to|if I|want to|should I) sign\b/iu.test(action))) return null;
  const named = part => electives.filter(one => mentions(part, one.name)).map(one => one.name);
  const names = named(actual);
  if (!names.length) return null;
  if (!changing) return names;
  if (!previous) return null;
  if (/^(?:i |we )?add\b/iu.test(actual.trim())) return [...new Set([...prior, ...names])];
  const [outgoing, incoming] = actual.split(/\s+(?:for|to|with|and (?:add|take|choose|pick|switch to|enrol in))\s+/iu);
  const removed = named(outgoing);
  if (!removed.some(name => prior.includes(name))) return null;
  const incomingNames = named(incoming);
  if (!incomingNames.length && !/\bdrop\b/iu.test(actual)) return null;
  return [...new Set([...prior.filter(name => !removed.includes(name)), ...incomingNames])];
}

function registrations(person, life, entries, electives) {
  const pages = list(entries).filter(entry => publicRecord(entry) && entry.id && isGameDate(entry.date)
    && (list(entry.lines).some(line => line?.me) || entry.kind === "plan" && entry.plan));
  const sources = new Set(pages.map(entry => entry.id));
  const records = courseChoices(person.courseChoices).filter(one => !sources.has(one.source));
  for (const entry of pages.sort((a, b) => compareGameDates(a.date, b.date))) {
    const stage = stageOf(life, person, entry.date);
    if (!stage) continue;
    const available = electives.filter(one => !one.throughStage || stage <= one.throughStage);
    const lines = list(entry.lines).filter(publicRecord);
    if (entry.kind === "plan" && entry.plan && entry.went === "done") {
      lines.unshift({ me: true, says: entry.plan }, { says: entry.text });
    }
    for (const [index, line] of lines.entries()) {
      if (!line.me) continue;
      const previous = decisionAt({ courseChoices: records }, entry.date);
      const names = choiceOn(line.says, available, previous);
      if (!names) continue;
      if (previous) {
        const changed = electives.filter(one => selected(one, previous) !== names.includes(one.name));
        if (!changed.length || !inTerm(life, entry.date)) continue;
        const town = life.stages?.place?.town;
        if (town && entry.at?.name && !mentions(entry.at.name, town)) continue;
        const before = lines.slice(0, index);
        const reply = lines.slice(index + 1);
        const next = reply.findIndex(one => one.me);
        const exchange = [...before.slice(before.findLastIndex(one => one.me) + 1), ...(next < 0 ? reply : reply.slice(0, next))];
        const authorities = [...new Set(changed.map(one => one.permission).filter(Boolean))];
        if (!authorities.length) authorities.push("");
        if (!authorities.every(role => approved(life, person, role, exchange))) continue;
      }
      records.push({ source: entry.id, date: entry.date, subjects: names });
    }
  }
  return courseChoices(records);
}

// Replay the player's surviving decisions when an older save has no
// register. A new course can start at zero without erasing prior learning.
export function withCourseChoices(person, life, entries = person.diary, date = entries?.at(-1)?.date) {
  const courses = subjects(life).filter(limited);
  if (!courses.length) return person;
  const choices = registrations(person, life, entries, courses.filter(one => one.elective));
  const { courseChoices: prior, ...rest } = person;
  const next = choices.length ? { ...rest, courseChoices: choices } : rest;
  if (!isGameDate(date)) return next;
  const skills = [...list(next.skills)];
  for (const one of courses) {
    const index = skills.findIndex(skill => fold(skill.name) === fold(one.name));
    if (enrolledAt(life, next, one.name, date)) {
      if (index >= 0) skills[index] = { ...skills[index], lesson: true };
      else if (skills.filter(skill => !skill.general).length < CUSTOM_MOST) {
        skills.push({ name: one.name, lesson: true, value: 0, talent: "ordinary", practice: "" });
      }
    } else if (skills[index]?.lesson) {
      const { lesson, ...own } = skills[index];
      skills[index] = own;
    }
  }
  if (next.week?.hours) {
    const hours = courseHours(life, next, date, next.week.hours);
    if (hours.length !== next.week.hours.length || JSON.stringify(choices) !== JSON.stringify(list(prior))) {
      next.week = { ...next.week, hours, key: "" };
    }
  }
  return { ...next, skills };
}

export function courseGuide(life, person, date) {
  const courses = subjects(life);
  if (!courses.some(one => limited(one) || one.supplies)) return "";
  const stage = stageOf(life, person, date);
  if (!stage) return "";
  const decision = decisionAt(person, date);
  const active = courses.filter(one => offered(one, stage) && (!one.elective || selected(one, decision)));
  const chosen = courses.filter(one => one.elective && selected(one, decision) && (!one.throughStage || stage <= one.throughStage));
  const supplies = courses.filter(one => one.supplies && (active.includes(one) || chosen.includes(one)));
  return [
    inTerm(life, date) ? "Current courses for lessons, timetable and exams: " + (active.map(one => one.name).join(", ") || "none") + "."
      : "Outside term. No scheduled classes or course exams.",
    chosen.length && "Signed electives (" + decision.date + "): " + chosen.map(one => one.name + (one.fromStage > stage ? " (starts at stage " + one.fromStage + ")" : "")).join(", ") + ".",
    supplies.length && "Required supplies: " + supplies.map(one => one.name + " — " + clean(one.supplies)).join(". ") + ".",
    courses.some(one => one.elective) && "Only the player's signed choice can register an elective, regardless of skill. Changes require approval on site.",
    ...chosen.filter(one => one.permission).map(one => "Changes to " + one.name + " need approval from " + clean(one.permission) + "."),
  ].filter(Boolean).join(" ");
}

// A pupil may still practise independently, talk about a prospectus,
// or ask about somebody else's subject. Only their own attendance is gated.
export function courseConflict(life, person, date, text, { advice = false } = {}) {
  const courses = subjects(life);
  if (!courses.some(limited) || !isGameDate(date)) return "";
  const decision = decisionAt(person, date);
  for (const part of clean(text).split(/[.!?;\n]+/u)) {
    const aboutPlayer = /\b(?:you|your)\b/iu.test(part) || (!advice && !/[“"«]/u.test(part) && /\b(?:i|my|we|our)\b/iu.test(part)) || mentions(part, person?.name)
      || mentions(part, person?.name?.split(" ")[0]);
    if (!aboutPlayer || /\b(?:could|might|perhaps|choose|select|sign|consider|thinking|unless|if|missed|skip|no|not|never|cannot|can't|drop|change|switch|instead)\b/iu.test(part)) continue;
    if (/\b(?:you|i|we) (?:notice|see|watch|ask|tell|hear about)\b/iu.test(part)) continue;
    const supplies = /\b(?:supplies|supply list|kit|textbooks?|book list|equipment list|schoolbooks?|books? for)\b/iu.test(part);
    if (!supplies && !/\b(?:timetable|schedule|class(?:es)?|lessons?|exams?|examination|assessments?|practicals?|lecture|seminar|coursework|attend(?:ing)?)\b/iu.test(part)) continue;
    for (const one of courses) {
      if (!limited(one) || !mentions(part, one.name)) continue;
      if (supplies && selected(one, decision) && (!one.throughStage || stageOf(life, person, date) <= one.throughStage)) continue;
      if (!enrolledAt(life, person, one.name, date)) return "No enrollment in " + one.name + " on " + date + ".";
      if (!supplies && !inTerm(life, date)) return "No scheduled lessons or exams outside term.";
    }
  }
  return "";
}

export function courseHours(life, person, date, hours) {
  const courses = subjects(life);
  if (!isGameDate(date) || !courses.some(limited)) return hours;
  const closed = courses.filter(one => !inTerm(life, date) || !enrolledAt(life, person, one.name, date));
  return hours.filter(hour => hour.meeting || /\b(?:on (?:my|your) own|independent|self study)\b/iu.test(hour.what)
    || !closed.some(one => mentions([hour.what, hour.where].join(" "), one.name)));
}

export function electivesDue(life, person, date) {
  if (!isGameDate(date) || !inTerm(life, date)) return [];
  const stage = stageOf(life, person, date);
  const decision = decisionAt(person, date);
  return subjects(life).filter(one => one.elective && offered(one, stage) && selected(one, decision)).map(one => one.name);
}

// A jump can straddle the first lesson, a transfer and a holiday. Count
// only the days taught for each subject, independently of solo practice.
export function lessonBySubject(life, person, from, to, lived = {}) {
  const courses = subjects(life).filter(limited);
  const days = diffGameDays(from, to);
  if (!courses.length || days === null) return;
  const byName = new Map(courses.map(one => [fold(one.name), 0]));
  const interruption = diffGameDays(from, lived?.interruptedFrom);
  for (let offset = 1; offset <= days; offset++) {
    if (interruption !== null && offset >= interruption && offset < interruption + lived?.interruptedDays) continue;
    const date = addGameDays(from, offset);
    const stage = stageOf(life, person, date);
    if (!stage || !inTerm(life, date)) continue;
    const decision = decisionAt(person, date);
    for (const one of courses) if (offered(one, stage) && (!one.elective || selected(one, decision))) {
      const key = fold(one.name);
      byName.set(key, byName.get(key) + 1);
    }
  }
  return byName;
}

/*! Orbis — public teaching material for the current day, AGPL-3.0-or-later (see LICENSE). */
import { courseConflict, courseGuide } from "../../runtime/courseChoices.js";
import { underAssessment, assessmentAction, assessmentGuide, curriculumGuide, lessonEvidence, lessonProblem } from "../../runtime/curriculum.js";
import { isGameDate } from "../../runtime/gameDates.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";
import { WEEKDAYS, weekdayAt } from "../../runtime/week.js";
import { studiedThrough } from "../../runtime/studies.js";

const focusOf = event => [event?.told, event?.goes, event?.happens, event?.plan?.text, event?.point?.seen].filter(Boolean).join(" ");
const active = life => Array.isArray(life?.subjects) && life.subjects.some(one => one?.lessons?.length
  || one?.elective || one?.fromStage > 1 || one?.throughStage || one?.supplies);

// A previous final page in the same advance can establish a lesson. A
// future outline, the proposed title and a discarded draft never can.
export function studentOn(person, life, date, prior) {
  if (!active(life) || !prior?.length) return person;
  return studiedThrough(person, life, prior.filter(publicRecord).map((page, index) => ({
    ...page, id: page.id || "preview-" + index, kind: page.kind || "days",
  })), date);
}

export function studyAdvice(life, person, date, focus = "") {
  if (!person || !isGameDate(date) || !active(life)) return "";
  return [courseGuide(life, person, date), curriculumGuide(life, person, date, publicText(focus))].filter(Boolean).join("\n");
}

// A teacher can discuss their own course, and the person who approves
// electives can see the registration. Do not give every contact a copy
// of the student's private experience or somebody else's class notes.
export function teacherAdvice(life, person, date, focus, who) {
  if (!active(life) || !person || !who || !isGameDate(date)) return "";
  const subjects = life.subjects.filter(publicRecord);
  const registrar = subjects.some(one => one.elective && one.permission === who);
  const classes = subjects.map(subject => ({
    ...subject, lessons: (subject.lessons || []).filter(row => publicRecord(row) && row.teacher === who),
  })).filter(subject => subject.lessons.length);
  if (!classes.length && !registrar) return "";
  const pupil = {
    ...person, setupFacts: { ...person.setupFacts, knowledge: [] },
    learning: (person.learning || []).filter(row => row.source && classes.some(subject => subject.name === row.subject)),
  };
  return [
    registrar && courseGuide(life, pupil, date),
    curriculumGuide({ ...life, subjects: classes }, pupil, date, publicText(focus)),
  ].filter(Boolean).join("\n");
}

export function wrongLessonDate(life, person, date, focus, who, answer) {
  if (!active(life) || !/\b(?:last|on|was|were|had)\b/iu.test(answer)
    || !/\b(?:happened|remember|last|first|earliest|previous|original|when|did|was)\b/iu.test(focus)) return false;
  const records = lessonEvidence(life, person, date, focus, who);
  if (records.length !== 1) return false;
  const day = WEEKDAYS[weekdayAt(records[0].date)];
  return answer.split(/[.!?]+/u).some(line => {
    if (/\b(?:next|will|shall|can|let's|tomorrow|could|plan|instead|meet|schedule)\b/iu.test(line)) return false;
    const words = line.toLowerCase().split(/[^\p{L}]+/u);
    return /\b(?:last|was|were|had|happened|tried|did|saw)\b/iu.test(line)
      && WEEKDAYS.some(name => name !== day && words.includes(name.toLowerCase()));
  });
}

// Outlines span several dates. Keep each real change of syllabus attached
// to its first date, without repeating the same record for every lesson.
export function studyDays(person, life, events, prior = []) {
  const instruction = assessmentGuide(events.map(focusOf).join(" "));
  if (!active(life)) return instruction;
  const notes = [], seen = new Set();
  const focus = events.map(focusOf).join(" ");
  for (const event of events) {
    const date = event.date || event.point?.date;
    if (!isGameDate(date) || seen.has(date)) continue;
    seen.add(date);
    const guide = studyAdvice(life, studentOn(person, life, date, prior), date, focus);
    if (!guide || notes.at(-1)?.guide === guide) continue;
    notes.push({ date, guide });
  }
  return [instruction, ...notes.map(one => "[Courses on " + one.date + "]\n" + one.guide)].filter(Boolean).join("\n");
}

export function studyConflict(life, person, event, words = event?.text, options = {}) {
  if (!person || !event) return "";
  const date = event.date || event.point?.date;
  if (!isGameDate(date) || !words) return "";
  const focus = options.focus || focusOf(event);
  if (/^s\d+$/u.test(event.of || "") && underAssessment(event.told) && !assessmentAction(words))
    return "Show the individual assessment scheduled here and the candidate's own attempt. Leave the outcome open if the work is incomplete.";
  return courseConflict(life, person, date, words, options) || lessonProblem(life, person, date, words, { ...options, focus });
}

export function lessonOutline(person, life, event, events = []) {
  if (!event?.happens || event.text) return event;
  const displaced = event.of && !assessmentAction(event.told) && underAssessment(event.happens)
    && events.some(other => other !== event && underAssessment(other.told));
  if (displaced) return { ...event, happens: "" };
  const problem = studyConflict(life, person, event, event.happens, { focus: event.told || event.goes });
  return problem ? { ...event, happens: [!event.of && (event.told || event.goes), problem].filter(Boolean).join(" ") } : event;
}

// The referee's impossible success must not survive as a fact, a mark,
// money, or a completed skill practice if the story writer corrects it.
export function checkStudyPlan(life, person, plan) {
  if (!plan || plan.later) return plan;
  const problem = studyConflict(life, person, plan, [plan.begins, plan.comes, plan.learnt].filter(Boolean).join(" "), { focus: plan.text });
  if (!problem) return plan;
  return {
    id: plan.id, text: plan.text, date: plan.date, ...(plan.day ? { day: plan.day } : {}),
    ...(plan.at ? { at: plan.at } : {}), ...(plan.appointment ? { appointment: plan.appointment } : {}),
    who: plan.who, feels: "the same", wants: "", paid: 0, earned: 0, times: 1,
    went: "impossible", comes: "The exercise stops short of a result. There is no credit for this attempt.",
  };
}

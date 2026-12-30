/*! Orbis — check dated scene rules before a draft becomes history, AGPL-3.0-or-later (see LICENSE). */
import { sceneGuide, sceneConflict } from "../../runtime/sceneCalendar.js";
import { recoveryGuide, recoveryProblem } from "../../runtime/recovery.js";
import { holidayAt, breakAt } from "../../runtime/holidayCalendar.js";
import { isGameDate } from "../../runtime/gameDates.js";
import { accessGuide, accessConflict } from "../../runtime/storyAccess.js";
import { studyAdvice, studyConflict, studyDays, lessonOutline, checkStudyPlan } from "./lessonScenes.js";

const combine = lines => [...new Set(lines.filter(Boolean))].join("\n");
const when = event => event?.date || event?.point?.date;
const focus = event => [event.told, event.goes, event.happens, event.text, event.plan?.text, event.point?.seen].filter(Boolean).join(" ");

function daily(life, person, date, prior, storyNow) {
  if (!person || !isGameDate(date)) return "";
  const holiday = holidayAt(life, date), pause = breakAt(life, date);
  return combine([sceneGuide(life, person, date, storyNow), recoveryGuide(life, person, date, prior),
    holiday && "Today is " + holiday.name + ".",
    pause && "The break is " + pause.name + " (" + pause.from + " to " + pause.to + "). The start of a break need not be the holiday itself."]);
}

export function sceneAdvice(life, person, date, words, prior = [], storyNow) {
  return combine([daily(life, person, date, prior, storyNow), studyAdvice(life, person, date, words), accessGuide(life, person, date, words, prior)]);
}

export function sceneDays(person, life, events, prior = [], storyNow) {
  const changes = [];
  let previous = "";
  for (const date of new Set(events.map(when))) {
    const guide = daily(life, person, date, prior, storyNow);
    if (guide && guide !== previous) changes.push("[Situation on " + date + "]\n" + guide);
    previous = guide;
  }
  return combine([...changes, studyDays(person, life, events, prior), ...events.map(event => accessGuide(life, person, when(event), focus(event), prior))]);
}

export function sceneProblem(life, person, event, words = event?.text, options = {}) {
  if (!person || !event || !isGameDate(when(event))) return "";
  const prior = options.prior || [];
  const lines = options.lines;
  return studyConflict(life, person, event, words, options)
    || accessConflict(life, person, event, lines?.length ? lines : words, prior)
    || sceneConflict(life, person, event, lines?.length ? lines : words, options.storyNow)
    || recoveryProblem(life, person, when(event), { ...event, text: words, lines }, prior);
}

export function checkedOutline(person, life, event, events, storyNow) {
  if (!event?.happens || event.text) return event;
  const issue = accessConflict(life, person, event, event.happens)
    || sceneConflict(life, person, event, event.happens, storyNow)
    || recoveryProblem(life, person, when(event), event.happens);
  if (!issue) return lessonOutline(person, life, event, events);
  return { ...event, happens: issue };
}

export function checkedPlan(life, person, plan) {
  if (!plan || plan.later) return plan;
  const claim = [plan.begins, plan.comes, plan.learnt].filter(Boolean).join(" ");
  const problem = accessConflict(life, person, { ...plan, plan: plan.text }, claim);
  if (!problem) return checkStudyPlan(life, person, plan);
  return { id: plan.id, text: plan.text, date: plan.date, ...(plan.day ? { day: plan.day } : {}),
    ...(plan.at ? { at: plan.at } : {}), ...(plan.appointment ? { appointment: plan.appointment } : {}),
    who: plan.who, feels: "the same", wants: "", paid: 0, earned: 0, times: 1,
    went: "impossible", comes: "The way stays closed. You are still outside and have gained no new access." };
}

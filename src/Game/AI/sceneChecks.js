/*! Orbis — check dated scene rules before a draft becomes history, AGPL-3.0-or-later (see LICENSE). */
import { accessGuide, accessConflict } from "../../runtime/storyAccess.js";
import { studyAdvice, studyConflict, studyDays, lessonOutline, checkStudyPlan } from "./lessonScenes.js";

const combine = lines => [...new Set(lines.filter(Boolean))].join("\n");
const when = event => event?.date || event?.point?.date;
const focus = event => [event.told, event.goes, event.happens, event.text, event.plan?.text, event.point?.seen].filter(Boolean).join(" ");

export function sceneAdvice(life, person, date, words, prior = []) {
  return combine([studyAdvice(life, person, date, words), accessGuide(life, person, date, words, prior)]);
}

export function sceneDays(person, life, events, prior = []) {
  return combine([studyDays(person, life, events, prior), ...events.map(event => accessGuide(life, person, when(event), focus(event), prior))]);
}

export function sceneProblem(life, person, event, words = event?.text, options = {}) {
  const prior = options.prior || [];
  const lines = options.lines;
  return studyConflict(life, person, event, words, options)
    || accessConflict(life, person, event, lines?.length ? lines : words, prior);
}

export function checkedOutline(person, life, event, events) {
  if (!event?.happens || event.text) return event;
  const issue = accessConflict(life, person, event, event.happens);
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

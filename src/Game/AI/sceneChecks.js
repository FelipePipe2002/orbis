/*! Orbis — check dated scene rules before a draft becomes history, AGPL-3.0-or-later (see LICENSE). */
import { pointOf } from "../../runtime/lifeWorld.js";
import { challengeGuide, challengeProblem } from "../../runtime/storyChallenge.js";
import { afterOutcome, outcomeGuide, outcomeProblem, outcomeRecord, revisitGuide, revisitProblem } from "../../runtime/storyOutcomes.js";
import { publicRecord } from "../../runtime/recordVisibility.js";
import { conditionGuide, conditionProblem } from "../../runtime/storyConditions.js";
import { propGuide } from "./sceneProps.js";
import { sceneGuide, sceneConflict } from "../../runtime/sceneCalendar.js";
import { recoveryGuide, recoveryProblem } from "../../runtime/recovery.js";
import { holidayAt, breakAt } from "../../runtime/holidayCalendar.js";
import { isGameDate } from "../../runtime/gameDates.js";
import { accessGuide, accessConflict } from "../../runtime/storyAccess.js";
import { studyAdvice, studyConflict, studyDays, lessonOutline, checkStudyPlan } from "./lessonScenes.js";

const combine = lines => [...new Set(lines.filter(Boolean))].join("\n");
const when = event => event?.date || event?.point?.date;
const focus = event => [event.told, event.goes, event.happens, event.text, event.plan?.text, event.point?.seen].filter(Boolean).join(" ");
const endingOf = event => Boolean(event.storyId || event.point) && !(event.pause ?? event.point?.holds ?? (event.point?.opens && event.point.near === "mine"));

export function eventPoint(life, event) {
  const id = event?.storyId || (event?.id?.startsWith?.("story-") && event.id.slice(6));
  return event?.point || (id ? pointOf(life, id) : null);
}

// The calendar lands once per advance. In the meantime use only accepted
// earlier pages (or an explicitly missed event), never the proposed plot.
export function storyThroughPages(life, storyNow, person, pages = []) {
  if (!life?.story?.length) return storyNow;
  for (const page of pages) {
    if (!publicRecord(page) || page.pause || (page.point && !endingOf(page))) continue;
    const point = eventPoint(life, page);
    if (!point || point.date !== when(page) || point.id === storyNow?.open || storyNow?.points?.[point.id]?.standing === "done") continue;
    const text = page.text || page.story;
    if (!text && !page.lines?.length && (page.near || point.near) !== "far") continue;
    const record = outcomeRecord(point, text, { person, page, storyNow, near: page.near });
    storyNow = afterOutcome(storyNow, point, record);
  }
  return storyNow;
}

function situation(life, person, event, storyNow) {
  const point = eventPoint(life, event);
  return combine([challengeGuide(point),
    outcomeGuide(point, { person, storyNow, page: event, near: event.near, ending: endingOf(event) }),
    revisitGuide(life, storyNow, focus(event), when(event))]);
}

function daily(life, person, date, prior, storyNow) {
  if (!person || !isGameDate(date)) return "";
  const holiday = holidayAt(life, date), pause = breakAt(life, date);
  return combine([sceneGuide(life, person, date, storyNow), recoveryGuide(life, person, date, prior, storyNow), conditionGuide(life, storyNow, date),
    holiday && "Today is " + holiday.name + ".",
    pause && "The break is " + pause.name + " (" + pause.from + " to " + pause.to + "). The start of a break need not be the holiday itself."]);
}

export function sceneAdvice(life, person, date, words, prior = [], storyNow, entry = {}) {
  storyNow = storyThroughPages(life, storyNow, person, prior);
  return combine([daily(life, person, date, prior, storyNow), situation(life, person, { ...entry, date, told: words }, storyNow), propGuide(person, date, prior), studyAdvice(life, person, date, words), accessGuide(life, person, date, words, prior)]);
}

export function sceneDays(person, life, events, prior = [], storyNow) {
  storyNow = storyThroughPages(life, storyNow, person, prior);
  const changes = [];
  let previous = "";
  for (const date of new Set(events.map(when))) {
    const guide = daily(life, person, date, prior, storyNow);
    if (guide && guide !== previous) changes.push("[Situation on " + date + "]\n" + guide);
    previous = guide;
  }
  return combine([...changes, ...events.map(event => situation(life, person, event, storyNow)), propGuide(person, when(events[0]), prior), studyDays(person, life, events, prior), ...events.map(event => accessGuide(life, person, when(event), focus(event), prior))]);
}

export function headlineProblem(life, event, title, storyNow, prior = [], person) {
  storyNow = storyThroughPages(life, storyNow, person, prior);
  const point = eventPoint(life, event);
  return challengeProblem(point, event, title)
    || outcomeProblem(point, title, { storyNow, page: event })
    || revisitProblem(life, storyNow, title, focus(event), when(event))
    || conditionProblem(life, storyNow, when(event), title, "", { releasing: endingOf(event) && point?.id });
}

export function sceneProblem(life, person, event, words = event?.text, options = {}) {
  if (!person || !event || !isGameDate(when(event))) return "";
  const prior = options.prior || [];
  const lines = options.lines;
  const point = eventPoint(life, event);
  const storyNow = storyThroughPages(life, options.storyNow, person, prior);
  const evidence = { person, storyNow, near: event.near, page: event, ending: endingOf(event) };
  const after = point && evidence.ending ? afterOutcome(storyNow, point, outcomeRecord(point, words, evidence)) : storyNow;
  return challengeProblem(point, event, lines?.length ? lines : words)
    || outcomeProblem(point, words, evidence)
    || revisitProblem(life, storyNow, words, options.focus || focus(event), when(event))
    || studyConflict(life, person, event, words, options)
    || accessConflict(life, person, event, lines?.length ? lines : words, prior)
    || sceneConflict(life, person, event, lines?.length ? lines : words, storyNow)
    || conditionProblem(life, after, when(event), { text: words, lines }, "", { happening: after !== storyNow && point.id })
    || recoveryProblem(life, person, when(event), { ...event, text: words, lines }, prior, after);
}

export function checkedOutline(person, life, event, events, storyNow) {
  if (!event?.happens || event.text) return event;
  const issue = revisitProblem(life, storyNow, event.happens, focus(event), when(event))
    || accessConflict(life, person, event, event.happens)
    || sceneConflict(life, person, event, event.happens, storyNow)
    || conditionProblem(life, storyNow, when(event), event.happens, "", { releasing: endingOf(event) && eventPoint(life, event)?.id })
    || recoveryProblem(life, person, when(event), event.happens, [], storyNow);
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

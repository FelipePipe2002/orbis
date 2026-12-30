/*! Orbis — keep a one-off agreement on its day alongside the player's orders, AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, compareGameDates, diffGameDays } from "../../runtime/gameDates.js";
import { isPart, PARTS } from "../../runtime/lifeClock.js";
import { appointmentDetails, appointmentDue, appointmentNames, mentionsParticipant, namesPlace } from "../../runtime/appointments.js";
import { agreedPlan, alsoPlanned } from "../../runtime/person.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { fitsPlan, planDates } from "./personDates.js";

const remote = /\b(?:(?:video|phone|voice) call|video chat|online|(?:by|over|on) (?:the )?(?:video|telephone|letter|radio|phone))\b/iu;
const travel = /\b(?:travel(?:s|ling|ing)? to|take the (?:train|bus|ferry)|drive to|fly to|come over|go over to|visit (?:you|me|us|them|him|her))\b/iu;
const canReach = (person, purpose, who) => remote.test(purpose) || travel.test(purpose)
  || [...purpose.matchAll(/\bvisit(?:s|ing)? (\p{L}+(?: \p{L}+)?)/giu)].some(match => mentionsParticipant(person, match[1], who));

export const meetingNow = one => [
  `The agreed appointment is now (${appointmentDetails(one)}).`,
  one.where && `Name the agreed place in the scene (${one.where}).`,
  one.time && `Keep the agreed ${/hours?|minutes?/iu.test(one.time) ? "duration" : "time"} (${one.time}).`,
  "Show the meeting with the agreed participants or why it falls through, never just another invitation or a reminder.",
].filter(Boolean).join(" ");

const samePlan = (person, plan, one, from, to, life, since) => {
  if (plan.pursuit || plan.appointment || /[{}]/u.test(plan.text)) return false;
  // A first turn can include today. Judge a named date from the same
  // boundary as the planner, but keep “tomorrow” relative to today.
  const dates = planDates(plan, person, life, since, diffGameDays(since, to));
  const day = !dates && (/\btomorrow\b/iu.test(plan.text) ? addGameDays(from, 1) : /\b(?:today|tonight)\b/iu.test(plan.text) ? from : "");
  if (!fitsPlan(dates, one.day) || day && day !== one.day) return false;
  const participants = appointmentNames(one);
  if (person.people.some(other => !participants.includes(other.name) && mentionsParticipant(person, plan.text, other.name))) return false;
  const joined = mentionsParticipant(person, plan.text, one.who);
  if (one.part && PARTS.some(part => part !== one.part && new RegExp("\\b" + part + "\\b", "i").test(plan.text))) return false;
  if (one.where && !namesPlace(plan.text, one.where) && /\b(?:at|in|near|outside|by) (?:the |our )?\p{L}/iu.test(plan.text)) return false;
  if (joined && namesPlace(plan.text, one.where) && /\b(?:meet|join|see|visit|wait for)\b/iu.test(plan.text)) return true;
  return (joined || !one.where) && alsoPlanned({ ...person, plans: [plan] }, one);
};

// Keep the player's own wording and effects when the appointment already
// has an order. A separate errand on another date is not that appointment.
export function scheduledAppointments(person, due, own, { life, from, since = from, to, hours, availability, dayName, nearby, available } = {}) {
  const plans = [...own];
  for (const one of due) {
    if (!visibleRecord(one) || one.broken || !appointmentDue(one, to, hours) || compareGameDates(one.day, from) < 0
      || one.day === from && isPart(one.part) && PARTS.indexOf(one.part) < PARTS.indexOf(person.clock)
      || availability?.urgent(one.day)) continue;
    const at = plans.findIndex(plan => samePlan(person, plan, one, from, to, life, since));
    const purpose = [one.text, one.where, plans[at]?.text].join(" ");
    if (appointmentNames(one).some(who => available && !available(who, one.day)
      || nearby && !nearby(who, one.day) && !canReach(person, purpose, who))) continue;
    const plan = at < 0 ? agreedPlan(one, dayName?.(one.day)) : plans[at];
    plans[at < 0 ? plans.length : at] = { ...plan, day: one.day, appointment: one };
  }
  return plans;
}

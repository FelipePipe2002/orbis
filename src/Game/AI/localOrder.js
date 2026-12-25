/*! Open Historia — what has to have happened before what © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localOrder.test.js
//
// The events of a turn are written in several requests, each with days of its own: a power line two presidents agreed on was delayed
// four days before they met. Which of the player's events rests on which other is asked; the days are put right here.
import { addGameDays, compareGameDates } from "../../runtime/gameDates.js";

export const LOCAL_ORDER_TASK = "localOrder";
const FEWEST = 3;
const MOST = 9;
const NOTHING = "none";
const text = (value, most) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, most);

export const orderWanted = (events) => events.length >= FEWEST && events.length <= MOST;
export const buildLocalOrderRequest = (events) => ({
  tool: { name: "submit_order", description: "What each rests on.", schema: {
    type: "object", additionalProperties: false, required: events.map((_, index) => `event${index + 1}`),
    properties: Object.fromEntries(events.map((_, index) => [`event${index + 1}`, { type: "string", enum: [NOTHING, ...events.map((__, other) => String(other + 1)).filter((other) => other !== String(index + 1))], description: `The one event of this list without which event ${index + 1} could not have happened: it speaks of what that one brought about, decided or began. "${NOTHING}" if it could have happened without all of them, as most can.` }])),
  } },
  systemPrompt: "You check a chronicle for things that happen before their cause.",
  userMessage: `${events.map((event, index) => `${index + 1}. ${text(event.title, 120)}: ${text(event.description, 260)}`).join("\n")}\n\nWhich of them rests on which?`,
});

// The events with days on which each comes after what it rests on, no later than `to`.
export const readLocalOrder = (answer, events, { to = "" } = {}) => {
  const needs = events.map((_, index) => { const value = Number(answer?.[`event${index + 1}`]); return Number.isInteger(value) && value >= 1 && value <= events.length && value !== index + 1 ? value - 1 : -1; });
  const dates = events.map((event) => event.date);
  // (Two that are said to rest on each other rest on nothing.)
  const rests = (index) => { const seen = new Set([index]); let at = needs[index]; while (at >= 0) { if (seen.has(at)) return -1; seen.add(at); at = needs[at]; } return needs[index]; };
  const moved = [];
  for (let pass = 0; pass < events.length; pass += 1) {
    let changed = false;
    for (let index = 0; index < events.length; index += 1) {
      const cause = rests(index);
      if (cause < 0 || !(compareGameDates(dates[index], dates[cause]) < 0)) continue;
      const later = addGameDays(dates[cause], 3) || dates[cause];
      // (With no days left after it, the two change places.)
      if (!to || compareGameDates(later, to) <= 0) dates[index] = later;
      else [dates[index], dates[cause]] = [dates[cause], dates[index]];
      moved.push(events[index].title);
      changed = true;
    }
    if (!changed) break;
  }
  return { events: events.map((event, index) => (event.date === dates[index] ? event : { ...event, date: dates[index] })), moved: [...new Set(moved)] };
};

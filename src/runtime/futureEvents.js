/*! Open Historia — planned events that the world can move © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/futureEvents.test.js
//
// A scenario's scripted events happened on their day or, by a hard rule, not at
// all. "We could have things predefined to happen, and the AI from time to time
// checks on them: if we are at the date it happens, but depending on what we do it
// could happen sooner or later or not happen at all" (a player, 2026-12-23).
//
// So an event may say in plain words what it NEEDS ("Quirrell teaches, and the
// Stone is in the school"). After a turn the AI is asked which of those to come the
// news touched, and of each how it stands now (AI/futureEventsRequest.js). What it
// says is kept here, over the author's own: another day, another telling, called
// off, or done already. Before a time skip the scenario's events are read as they
// stand (`asTheyStand`), and everything that fires them works as it did
// (AI/scriptedEventResolution.js). An event with no needs is never asked about.
//
// The player is not shown any of this: they see what happens.
//
// world.futureEvents: { [event id]: { standing, date, title, text, why, on } }

import { addGameDays, diffGameDays, isGameDate } from "./gameDates.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);

export const STANDINGS = Object.freeze(["planned", "sooner", "later", "changed", "off", "done"]);
const GONE = new Set(["off", "done"]);
const KEPT_MOST = 400;
// How far ahead the AI is asked, and of how many at a time.
export const AHEAD_DAYS = 760;
export const ASKED_MOST = 16;

export const normalizeFutureEvents = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}).flatMap(([id, entry]) => {
  if (!clean(id, 160) || !STANDINGS.includes(entry?.standing)) return [];
  return [[clean(id, 160), {
    standing: entry.standing, date: isGameDate(clean(entry.date, 20)) ? clean(entry.date, 20) : "", title: clean(entry.title, 140), text: String(entry.text ?? "").trim().slice(0, 2000), why: clean(entry.why, 300), on: clean(entry.on, 20),
  }]];
}).slice(-KEPT_MOST));

// One planned event as it stands now: the author's, with what has become of it since.
const stands = (event, world) => {
  const now = world?.futureEvents?.[event?.id];
  if (!now || !clean(event?.needs)) return event;
  // Called off, it is passed over on its own day, as one whose conditions were not met.
  if (GONE.has(now.standing)) return { ...event, trigger: { mode: "rules", operator: "all", conditions: [], percent: 0 } };
  const told = now.standing === "changed" && now.text;
  // (What the author attached to the event as it was planned is not what another telling brings about.)
  const { outcomes, impactRows, impacts, ...rest } = event;
  const attached = { ...(impactRows ? { impactRows } : {}), ...(impacts ? { impacts } : {}) };
  return { ...rest, date: now.date || event.date, ...(told ? { title: now.title || event.title, text: now.text, textMode: "generated" } : { ...attached, ...(outcomes ? { outcomes } : {}) }) };
};
export const asTheyStand = (events, world) => list(events).map((event) => stands(event, world));

// Those to come that the AI may move: [{ event, standing, date, text }], the nearest first. One called off is among
// them while its day is ahead: what it needs may come back.
//   resolved   the ids that have fired or been passed over (game.scriptedEventState)
export const upcomingEvents = (events, world, { date = "", resolved = {}, most = ASKED_MOST } = {}) => list(events)
  .filter((event) => event?.id && clean(event.needs) && !resolved?.[event.id] && world?.futureEvents?.[event.id]?.standing !== "done")
  .map((event) => { const now = stands(event, world); return { event, standing: world?.futureEvents?.[event.id]?.standing ?? "planned", date: now.date, title: now.title, text: now.text }; })
  .filter((entry) => { const days = diffGameDays(date, entry.date); return days !== null && days > 0 && days <= AHEAD_DAYS; })
  .sort((a, b) => diffGameDays(b.date, a.date)).slice(0, most);

// The world with what was judged.
//   judged   [{ id, standing, date?, title?, text?, why }]; events, the scenario's own; date, today
export const withJudgedEvents = (world, judged, events, { date = "" } = {}) => {
  const next = { ...normalizeFutureEvents(world?.futureEvents) };
  for (const one of list(judged)) {
    const event = list(events).find((entry) => entry.id === one.id);
    if (!event || !STANDINGS.includes(one.standing)) continue;
    const now = stands(event, world).date;
    let when = isGameDate(clean(one.date, 20)) ? clean(one.date, 20) : now;
    const ahead = (other) => diffGameDays(other, when);
    // A day that does not agree with what was said is put right: sooner is before the day it had and never
    // before tomorrow, and later is after it.
    if (one.standing === "sooner" && !(ahead(now) < 0)) when = addGameDays(date, Math.max(1, Math.round((diffGameDays(date, now) ?? 2) / 2)));
    if (one.standing === "later" && !(ahead(now) > 0)) when = addGameDays(now, 30);
    if (!(ahead(date) > 0)) when = addGameDays(date, 1);
    const kept = next[one.id];
    next[one.id] = {
      standing: one.standing, date: GONE.has(one.standing) ? now : when,
      // A telling once changed stays, whatever day it comes on.
      ...(clean(one.text) ? { title: clean(one.title, 140), text: String(one.text).trim() } : kept?.text ? { title: kept.title, text: kept.text } : {}),
      why: clean(one.why), on: date,
    };
    // Moved, with a telling of its own: both hold.
    if (["sooner", "later"].includes(one.standing) && next[one.id].text) next[one.id].standing = "changed";
  }
  return { ...world, futureEvents: normalizeFutureEvents(next) };
};

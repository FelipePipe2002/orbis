/*! Orbis — what the next turn will take with it, AGPL-3.0-or-later (see LICENSE). */
import { comingUp } from "../../runtime/comingUp.js";
import { addGameDays, compareGameDates, diffGameDays } from "../../runtime/gameDates.js";
import { jumpDayStep } from "../../runtime/jumpDates.js";
import { partAfter } from "../../runtime/lifeClock.js";
import { isFar, isLost, livesInWorld, normalizeStoryNow } from "../../runtime/lifeWorld.js";
import { agreedDue, isFirstTurn, PLANS_MOST, pursuitsDue } from "../../runtime/person.js";
import { meetingsIn } from "../../runtime/week.js";

// The plan box and the chooser share this rule. A full queue leaves the
// draft in the box. Only a plan that will go can cover a deadline.
export function planForTurn(person, written) {
    const text = String(written ?? "").trim();
    return text && (person?.plans?.length ?? 0) < PLANS_MOST ? text : "";
}

export const lifeStep = (person, days) => jumpDayStep(days) || (partAfter(person).nextDay ? 1 : 0);

// This is the timetable, not a prediction of the pages the narrator will
// choose. Limit the recurring calendar for arbitrarily large custom jumps.
const CALENDAR_DAYS = 365;
export function lifeSchedule(world, date, days, draft) {
    const person = { plans: [], people: [], agreed: [], pursuits: [], ...world.person };
    if (!Number.isFinite(days) || days <= 0) return null;
    const step = lifeStep(person, days);
    const end = addGameDays(date, step);
    if (!end) return null;
    const calendarEnd = step > CALENDAR_DAYS ? addGameDays(date, CALENDAR_DAYS) : end;
    const meetings = agreedDue(person, end).filter(one => !one.broken).map(one => ({
        ...one, what: one.text, kind: "agreed", planned: true, left: diffGameDays(date, one.day),
    }));
    // As in livePersonDays, a first or unfinished day can still contain a
    // meeting today. A few hours never fills a page from the weekly routine.
    if (jumpDayStep(days) && person.week?.hours?.some(hour => hour.meeting)) {
        const from = isFirstTurn(person) || person.stopped?.date === date || person.clock ? addGameDays(date, -1) || date : date;
        const life = livesInWorld(world);
        const story = life && normalizeStoryNow(world.storyNow);
        const nearby = life ? (one, on) => !isFar(life, person, one, on, story) && !isLost(life, person, one, on, story) : undefined;
        for (const { date: day, hour } of meetingsIn(person, from, diffGameDays(from, calendarEnd), Infinity, nearby)) {
            meetings.push({
                id: hour.id + "/" + day, kind: "weekly", day, left: diffGameDays(date, day),
                what: hour.meeting, who: [hour.with, hour.others, hour.where].filter(Boolean).join(" · "), part: hour.part,
            });
        }
    }
    meetings.sort((a, b) => compareGameDates(a.day, b.day));
    const text = planForTurn(person, draft);
    const planned = text ? { ...person, plans: [...person.plans, { text }] } : person;
    const due = comingUp(planned, { date }).filter(one => one.kind === "open" && !one.planned && one.left != null && one.left <= step);
    return {
        meetings, limited: calendarEnd !== end && meetings.some(one => one.kind === "weekly"),
        late: due.filter(one => one.left < 0), due: due.filter(one => one.left >= 0),
        pursuits: pursuitsDue(person, end),
    };
}

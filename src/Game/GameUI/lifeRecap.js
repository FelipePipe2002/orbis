/*! Orbis — the last days in one look, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates } from "../../runtime/gameDates.js";
import { PLANS_MOST } from "../../runtime/person.js";
import { roundStatChanges } from "./roundStats.js";
import { visibleRecord } from "./roundRows.js";

const shown = list => Array.isArray(list) ? list.filter(visibleRecord) : [];

// Keep private background, failure consequences and other people's aims
// out of the optional request even before it reaches the prompt builder.
export const nextPlanContext = person => ({
    name: person.name, town: person.town, work: person.work,
    people: shown(person.people).map(({ name }) => ({ name })),
    threads: shown(person.threads).map(({ id, who, what, due, pastDue }) => ({ id, who, what, due, pastDue })),
    asks: shown(person.asks).map(({ who, text, date }) => ({ who, text, date })),
    agreed: shown(person.agreed).map(({ id, who, text, day, broken }) => ({ id, who, text, day, broken })),
    plans: shown(person.plans).map(({ text }) => ({ text })),
});

// The timeline and recap use the same displayed units and rounding.
export function recapOf(last, saved, round, date) {
    const before = last?.before;
    if (!before?.name || !saved?.name || last.round !== round || !round) return [];
    const state = (person, gameDate) => ({ game: { gameDate }, world: { person } });
    const changes = roundStatChanges(state(before, last.from), state(saved, date));
    const earlier = new Map(shown(before.people).map(one => [one.name, one.why]));
    const reasons = new Map();
    for (const one of shown(saved.people)) {
        const why = one.why;
        if (!visibleRecord(why) || !why.text || !why.date || !date
            || compareGameDates(why.date, date) > 0 || (last.from && compareGameDates(why.date, last.from) < 0)) continue;
        const previous = earlier.get(one.name);
        if (previous?.text === why.text && previous.date === why.date && previous.up === why.up) continue;
        reasons.set("People you know · " + one.name, { text: why.text, up: why.up === true });
    }
    return changes.map(row => {
        const reason = reasons.get(row.label);
        return reason ? { ...row, reason } : row;
    });
}

export const queuedAlready = (person, text) => (person.plans ?? []).some(plan => plan.text === text);

// Run against the current queue inside the write. This never substitutes
// for the draft the player was editing or evicts a full queue.
export function queueNext(person, plan) {
    const plans = person?.plans ?? [];
    if (!person?.ready || !plan?.id || !plan.text || plan.text.length > 300 || /[{}]/.test(plan.text)
        || plans.length >= PLANS_MOST || queuedAlready(person, plan.text)
        || plans.some(one => one.id === plan.id)) return person;
    return { ...person, plans: [...plans, { id: plan.id, text: plan.text }] };
}

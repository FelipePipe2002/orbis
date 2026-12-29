/*! Orbis — the last days in one look, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates } from "../../runtime/gameDates.js";
import { asPublic } from "../../runtime/lore.js";
import { isFirstTurn, PLANS_MOST, splitWords } from "../../runtime/person.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { sceneLocation } from "../AI/personSetting.js";
import { goalInRecap } from "../AI/personVariety.js";
import { roundStatChanges } from "./roundStats.js";

const shown = list => Array.isArray(list) ? list.filter(visibleRecord) : [];

// Keep private background, failure consequences and other people's aims
// out of the optional request even before it reaches the prompt builder.
export function nextPlanContext(person, date) {
    const visible = (value, limit = 300) => asPublic(person, splitWords(publicText(value))
        .filter(part => part.kind !== "note").map(part => part.text).join(" ")).slice(0, limit);
    const known = day => !day || !date || compareGameDates(day, date) <= 0;
    const history = shown(person.diary).filter(page => known(page.date));
    const recent = history.slice(-3).map(page => ({
        date: page.date, title: visible(page.title, 90), text: visible(page.text, 200),
        lastWords: shown(page.lines).slice(-2).map(line => [line.me ? person.name : visible(line.who, 60), visible(line.says, 120)]),
    }));
    return {
        name: person.name, age: person.age, currentPlace: sceneLocation(person), work: visible(person.work, 130),
        goal: goalInRecap({ ...person, diary: history }) ? visible(person.goal) : "", recent,
        people: shown(person.people).map(({ name, away, far }) => ({ name, away, far })),
        includeToday: Boolean(isFirstTurn(person) || person.clock || (date && person.stopped?.date === date)),
        clock: person.clock,
        week: { hours: shown(person.week?.hours).filter(hour => hour.meeting).map(hour => ({
            meeting: visible(hour.meeting, 80), what: visible(hour.what, 180), with: visible(hour.with, 60),
            where: visible(hour.where, 90), days: hour.days, part: hour.part, last: hour.last,
        })) },
        threads: shown(person.threads).map(({ id, who, what, due, pastDue }) => ({ id, who: visible(who), what: visible(what), due, pastDue })),
        asks: shown(person.asks).filter(one => known(one.date)).map(({ who, text, date }) => ({ who: visible(who), text: visible(text), date })),
        agreed: shown(person.agreed).map(({ id, who, text, day, broken }) => ({ id, who: visible(who), text: visible(text), day, broken })),
        plans: shown(person.plans).map(({ text }) => ({ text: visible(text) })).filter(plan => plan.text),
    };
}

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

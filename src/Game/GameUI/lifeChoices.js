/*! Orbis — the player's plans and contacts, AGPL-3.0-or-later (see LICENSE). */
import { comingUp } from "../../runtime/comingUp.js";
import { PARTS } from "../../runtime/lifeClock.js";
import { whatTheyAre } from "../../runtime/person.js";
import { weekdayAt } from "../../runtime/week.js";
import { assertNoTurnRunning } from "../AI/simulationStatus.js";

// The timetable contains the rest of an ordinary week too. Only the
// arrangements the player made in conversations belong in Under way.
export function underWay(person, date) {
    const open = comingUp(person, { date }).filter(one => one.kind !== "agreed");
    const today = weekdayAt(date);
    const distance = hour => (hour.days[0] - Math.max(0, today) + 7) % 7;
    const weekly = (person.week?.hours ?? []).filter(hour => hour.meeting && hour.with && hour.days?.length)
        .sort((a, b) => distance(a) - distance(b) || PARTS.indexOf(a.part) - PARTS.indexOf(b.part));
    // Agreed includes arrangements marked for cancellation. Their row
    // still appears, so the player can change their mind before the skip.
    const count = weekly.length + open.length + person.agreed.length + person.pursuits.length;
    return { open, weekly, count };
}

const fold = value => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

// Pin the record wherever it lives when the queued save runs. Calling
// withMet here would evict someone from the active cast just to sort a list.
export function withContactPin(person, name, pinned) {
    assertNoTurnRunning();
    for (const key of ["people", "archive"]) {
        const contacts = person[key] ?? [];
        const one = contacts.find(entry => entry?.name === name);
        if (!one) continue;
        if (Boolean(one.pinned) === pinned) return person;
        const updated = { ...one };
        if (pinned) updated.pinned = true;
        else delete updated.pinned;
        return { ...person, [key]: contacts.map(entry => entry === one ? updated : entry) };
    }
    throw new Error("That could not be saved. Try again.");
}

// Search the same two fields the list shows. Never let a hidden motive,
// a private memory or a secret be the reason someone matches a search.
export function contactList(person, query, waitingOnly) {
    const people = [...(person?.people ?? []), ...(person?.archive ?? [])];
    const waiting = new Set((person?.asks ?? []).map(ask => ask.who));
    const terms = fold(query.trim()).split(/\s+/).filter(Boolean);
    const shown = people.filter(one => {
        if (waitingOnly && waiting.size && !waiting.has(one.name)) return false;
        if (!terms.length) return true;
        const text = fold([one.name, whatTheyAre(one)].join(" "));
        return terms.every(term => text.includes(term));
    });
    const last = one => one.talk.at(-1)?.date ?? "";
    shown.sort((a, b) => last(b).localeCompare(last(a)));
    const pinned = shown.filter(one => one.pinned);
    const groups = pinned.length ? [{ pinned: true, people: pinned }] : [];
    for (const entry of shown) {
        if (entry.pinned) continue;
        const day = last(entry);
        if (groups.at(-1)?.day !== day) groups.push({ day, people: [] });
        groups.at(-1).people.push(entry);
    }
    return { people, waiting, groups };
}

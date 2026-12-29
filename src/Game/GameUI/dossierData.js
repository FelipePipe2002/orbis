/*! Orbis — player-facing details of a life, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { stageAt, stageTold } from "../../runtime/lifeWorld.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";

// The country a player started from need not be where their person lives.
export const locationOf = person => person.place?.name || person.town || "";

export const schooling = (person, life, date) => {
    const { enrollment, startsOn } = person.setupFacts ?? {};
    if (enrollment === "eligible") return { eligible: true };
    if (enrollment === "none") return {};
    const entered = person.entered || (enrollment === "scheduled" && startsOn);
    if (stageAt(life, entered, date)) return { stage: stageTold(life, entered, date) };
    if (isGameDate(entered) && compareGameDates(date, entered) < 0) return { starts: entered };
    if (enrollment === "attending") return { attending: true };
    return {};
};

const fold = name => name.trim().normalize("NFC").toLowerCase();

// A subject stays a subject even before lessons start. Sorting the other
// skills must never change the order in the save or the starting editor.
export const skillGroups = (skills, subjects = []) => {
    const syllabus = new Set(subjects.map(subject => fold(subject.name)));
    const groups = { attributes: [], academic: [], custom: [] };
    for (const skill of skills.filter(visibleRecord)) {
        if (skill.general) groups.attributes.push(skill);
        else if (skill.lesson || syllabus.has(fold(skill.name))) groups.academic.push(skill);
        else groups.custom.push(skill);
    }
    groups.custom.sort((a, b) => b.value - a.value);
    return groups;
};

// Keep the original list separate from the later, confirmed ownership
// ledger. A starting possession could since have changed hands.
export const startingItems = person => {
    const recorded = new Set((person.facts ?? []).filter(fact => visibleRecord(fact) && fact.kind === "owner").map(fact => fold(fact.of)));
    return (person.setupFacts?.inventory ?? []).filter(item => !recorded.has(fold(item)));
};

export const stillUnknown = person => {
    const known = new Set(person.sheet.filter(visibleRecord).map(entry => fold(entry.key)));
    return person.setupFacts?.unknownFields?.filter(field => !known.has(fold(field)));
};

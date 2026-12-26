/*! Orbis — missed personal milestones in an existing diary, AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, compareGameDates, isGameDate } from "./gameDates.js";
import { isUnsettled, nearness, pointsBetween, settles, withSheet } from "./lifeWorld.js";

const words = (text) => String(text ?? "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";
const mentions = (lines, options) => options.filter((option) => {
    const value = words(option);
    return value && lines.some((line) => (" " + words(line.says) + " ").includes(" " + value + " "));
});

// A player can have played out a missed milestone on an ordinary page.
// Offer a correction only when another speaker and the narration agree on
// a single allowed answer. The player confirms it, never the model alone.
export const sheetResults = (life, person, story, date) => {
    const start = person?.diary?.[0]?.date;
    if (!life || !isGameDate(start) || !isGameDate(date) || !person.sheet?.some(({ key }) => isUnsettled(life, person, key))) return [];
    const found = new Map();
    const until = addGameDays(date, -1);
    for (const point of pointsBetween(life, addGameDays(start, -1), until)) {
        const key = point.sets?.key;
        if (!key || !isUnsettled(life, person, key) || nearness(point, person, life) !== "mine") continue;
        if (story?.open === point.id || story?.points?.[point.id]?.standing === "off") continue;
        const { of } = settles(life, point, person);
        for (const page of person.diary) {
            if (!page.lines?.length || !isGameDate(page.date) || compareGameDates(page.date, point.date) < 0 || compareGameDates(page.date, date) > 0) continue;
            const spoken = mentions(page.lines.filter((line) => line.who && !line.me), of);
            if (spoken.length !== 1) continue;
            const narrated = mentions(page.lines.filter((line) => !line.who && !line.me), of);
            if (narrated.length !== 1 || narrated[0] !== spoken[0]) continue;
            const value = spoken[0];
            const previous = found.get(key);
            found.set(key, previous !== undefined && previous?.value !== value ? null : { key, value, id: page.id, title: page.title });
        }
    }
    return [...found.values()].filter(Boolean);
};

export const confirmSheetResult = (world, result, date) => {
    const { life, person, storyNow } = world;
    const stillThere = sheetResults(life, person, storyNow, date).some(({ key, value, id }) =>
        key === result.key && value === result.value && id === result.id);
    return stillThere ? { ...world, person: withSheet(life, person, result.key, result.value) } : null;
};

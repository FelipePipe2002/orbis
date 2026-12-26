/*! Orbis — time spans in the Events panel, AGPL-3.0-or-later (see LICENSE). */
// The diary records the round at departure. The world records the round
// on arrival. Dates alone cannot separate two short skips on the same day.
export const eventRounds = (history = [], diary = [], pending = null) => {
    const pages = new Map();
    for (const entry of diary ?? []) {
        const key = Number(entry.round) || 0;
        if (!pages.has(key)) pages.set(key, { fromDate: entry.date, toDate: entry.date });
        pages.get(key).toDate = entry.date;
    }
    const rounds = (history ?? []).map((entry, index) => {
        const round = Number(entry.round) || 0;
        const skip = entry.mode !== "game-master" && entry.mode !== "pregame";
        const diaryRound = skip && round > 1 && pages.delete(round - 1) ? round - 1 : null;
        const toDate = entry.toDate || entry.date;
        return { index, round, diaryRound, fromDate: entry.fromDate || history[index + 1]?.toDate || history[index + 1]?.date, toDate };
    });
    // The diary can outlast the twelve saved world records. Keep the
    // opening and chaptered pages reachable, without borrowing any news.
    for (const [diaryRound, dates] of [...pages].sort(([a], [b]) => b - a)) {
        const round = diaryRound ? diaryRound + 1 : 0;
        const slot = { ...dates, round, diaryRound, index: null };
        const before = rounds.findIndex((item) => item.round < round || (item.index !== null && history[item.index].mode === "pregame"));
        if (before < 0) rounds.push(slot);
        else rounds.splice(before, 0, slot);
    }
    // The pending period has its own position. Going back once while it
    // is being written opens the latest saved round. Landing removes it.
    if (pending) rounds.unshift({ ...pending, pending: true });
    return rounds;
};

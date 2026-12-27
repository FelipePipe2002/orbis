/*! Orbis — selecting a saved round, AGPL-3.0-or-later (see LICENSE). */
import { restorePointsFor } from "./turnCommit.js";
import { completeRoundState } from "../../server/restorePoints.js";

// This is the start of the skip (the numbered stop), not the round where
// its events landed. Do not guess from a date or fall back to a nearby save.
export const roundPoint = (index, round, currentRound, campaignId = "") => {
    if (!Number.isSafeInteger(round) || round < 1 || round >= currentRound) return null;
    const matches = restorePointsFor(index, { round: currentRound }).filter(entry =>
        Number(entry?.round) === round && entry.id && entry.timeline && (!campaignId || entry.campaignId === campaignId));
    return matches.length === 1 ? matches[0] : null;
};

export const checkedRound = (snapshot, target, game, campaignId) => {
    const state = snapshot?.state;
    if (!target?.expectedSnapshotId || !Number.isSafeInteger(target.expectedRound)
        || target.expectedRound < 1 || target.expectedRound >= target.currentRound
        || Number(game?.round) !== target.currentRound
        || snapshot?.id !== target.expectedSnapshotId || Number(snapshot.round) !== target.expectedRound
        || (snapshot.campaignId && snapshot.campaignId !== campaignId)
        || Number(state?.game?.round) !== target.expectedRound
        || (snapshot.fromDate && snapshot.fromDate !== (state.game.gameDate || state.game.startDate))) {
        throw new Error("The saved round changed. Reopen the timeline and try again.");
    }
    if (!snapshot.timeline || !completeRoundState(state)) {
        throw new Error("This restore point is incomplete. The game has not been changed.");
    }
    const restore = { id: snapshot.id, currentRound: target.currentRound, round: target.expectedRound };
    if (Object.hasOwn(target, "revision")) {
        if (!target.revision || typeof target.revision !== "string") throw new Error("The game changed. Check the new comparison before returning.");
        restore.revision = target.revision;
    }
    return restore;
};

// Capture the persisted documents before publication. The simulator's
// working bundle can already contain generated orders and edited events.
export async function readRoundState(read) {
    const optional = { flags: {}, colors: {}, intercepts: {}, chat: [], actions: [], advisor: [], events: [] };
    const entries = await Promise.all(["game", "world", ...Object.keys(optional)].map(async key => {
        try { return [key, await read(key)]; }
        catch (error) {
            if (error?.status === 404 && Object.hasOwn(optional, key)) return [key, optional[key]];
            throw error;
        }
    }));
    const state = Object.fromEntries(entries);
    // The shipped Modern Day seed and games made from it can start with
    // {} for an empty event list. Only that empty form is lossless to read
    // as []. Never discard an object containing unrecognized event data.
    const events = state.events;
    if (events && typeof events === "object" && !Array.isArray(events) && !Object.keys(events).length) state.events = [];
    if (!completeRoundState(state)) throw new Error("The game could not be saved in full.");
    // An initial game may still rely on the runtime's round-one default.
    if (state.game.round == null) state.game = { ...state.game, round: 1 };
    return state;
}

// The index carries only links and the words needed for the viewer. Never
// copy the raw model response, the turn journal or any hidden state into it.
export const timelineOfTurn = (turn) => ({
    eventIds: turn?.eventIds ?? [],
    mode: turn?.mode || "jump",
    ...(Array.isArray(turn?.submittedPlans) ? { submittedPlans: turn.submittedPlans } : {}),
    plannedActions: (turn?.plannedActions ?? []).filter(action => action.source !== "cabinet" && !action.overdue)
        .map(({ id, text, ownerCode, kind, title, chatStarter }) => ({ id, text, ownerCode, kind, title, chatStarter })),
});

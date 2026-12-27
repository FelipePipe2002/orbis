/*! Orbis — the two ends of a timeline comparison, AGPL-3.0-or-later (see LICENSE). */
import { checkedRound, readRoundState } from "../../runtime/roundRestore.js";
import { livesAsPerson } from "../../runtime/person.js";
import { roundActionChanges } from "./roundActions.js";
import { roundChatChanges } from "./roundChats.js";
import { roundStatChanges } from "./roundStats.js";
import { roundWorldChanges } from "./roundWorld.js";

// On a small circle compare adjacent stops. A return compares the present
// with the chosen stop, even if many rounds would be undone. A gap in an
// older game's history is never an excuse to compare the wrong two dates.
export function comparisonFor(nodes, node, current) {
    const returning = node.kind === "round";
    const start = returning ? node : nodes.find(item => item.id === "round-" + (node.round - 1));
    const end = returning ? current : node.round;
    const later = end === current ? null : nodes.find(item => item.id === "round-" + end)?.restore;
    if (!start?.restore || end > current || (end !== current && !later)) return null;
    return { earlier: start.restore, later, returning, end };
}

export async function compareRounds(pair, { game, campaignId, unseen, loadPoint, loadCurrent, loadSheet }) {
    const saved = async point => {
        const snapshot = await loadPoint(point.id);
        checkedRound(snapshot, {
            currentRound: game.round, expectedRound: point.round, expectedSnapshotId: point.id,
        }, game, campaignId);
        return snapshot.state;
    };
    const [earlier, later] = await Promise.all([saved(pair.earlier), pair.later ? saved(pair.later) : loadCurrent()]);
    if (Number(later.game.round) !== pair.end) {
        throw new Error("The saved round changed. Reopen the timeline and try again.");
    }
    if (earlier.game.country !== later.game.country || earlier.game.country !== game.country
        || livesAsPerson(earlier.world) !== livesAsPerson(later.world)) {
        return { switched: true, stats: [], chats: [] };
    }
    const [from, to] = pair.returning ? [later, earlier] : [earlier, later];
    // Diplomacy has per-message reveal links. The final Stats sheet has
    // no such links, so keep it closed while the player is mid-reveal.
    const pending = !pair.later && !!unseen?.size;
    const sheet = pending || livesAsPerson(from.world) ? undefined : await loadSheet();
    const hidden = pending ? unseen : undefined;
    return {
        pending,
        stats: pending ? [] : roundStatChanges(from, to, sheet),
        chats: roundChatChanges(from, to, hidden, pair.returning ? "return" : "forward"),
        ...roundActionChanges(from, to, hidden),
        ...roundWorldChanges(from, to, { unseen: hidden }),
    };
}

// A return gets both ends from one read of the active game. Only retain
// visible rows and an opaque revision in the UI, never the full documents.
export async function reviewRounds(pair, options) {
    if (!pair.returning) return { data: await compareRounds(pair, options) };
    const { campaignId, current, snapshot, revision } = await options.loadReview(pair.earlier.id);
    if (!revision || typeof revision !== "string" || campaignId !== options.campaignId) {
        throw new Error("The saved round changed. Reopen the timeline and try again.");
    }
    const data = await compareRounds(pair, {
        ...options,
        loadPoint: () => snapshot,
        loadCurrent: () => readRoundState(key => current[key]),
    });
    return { data, revision };
}

// The sheet or the player's reveal position can also change independently
// of a save. Require a second look if either the save or the display moved.
export const reviewChanged = (previous, next) =>
    !previous?.revision || previous.revision !== next.revision || JSON.stringify(previous.data) !== JSON.stringify(next.data);

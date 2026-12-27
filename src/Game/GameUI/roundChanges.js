/*! Orbis — the two ends of a timeline comparison, AGPL-3.0-or-later (see LICENSE). */
import { checkedRound } from "../../runtime/roundRestore.js";
import { livesAsPerson } from "../../runtime/person.js";
import { roundChatChanges } from "./roundChats.js";
import { roundStatChanges } from "./roundStats.js";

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
    return {
        pending,
        stats: pending ? [] : roundStatChanges(from, to, sheet),
        chats: roundChatChanges(from, to, unseen, pair.returning ? "return" : "forward"),
    };
}

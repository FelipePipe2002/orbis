/*! Orbis — decisions attached to a player's order, AGPL-3.0-or-later (see LICENSE). */
import { normalizeAuthorization, planningOrders } from "../../runtime/mandates.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";

export const decisionPlans = (actions, country, unseen) => planningOrders(actions.filter(order =>
    visibleRecord(order) && order.status === "resolved" && (!order.ownerCode || order.ownerCode === country)
    && !unseen?.has(order.result?.eventId)));

// Bind the selection to the words and the turn the player saw. Check again
// when queuing, including for Enter and while another panel updates the list.
export function authorityForOrder(choice, text, game, plans) {
    if (!choice?.kind || !text || choice.text !== text || choice.country !== game.country
        || choice.gameDate !== game.gameDate || choice.round !== game.round) return null;
    const { kind, orderId, actor } = choice;
    if (kind !== "plan" && !plans.some(order => order.id === orderId)) return null;
    let evidence = choice.evidence;
    if (kind === "paid" || kind === "diversion") {
        const amount = choice.amount?.trim();
        const reference = choice.reference?.trim();
        if (!amount || !/\p{N}/u.test(amount) || !reference || !/\p{L}/u.test(reference)) return null;
        evidence = amount + " · " + reference;
    }
    return normalizeAuthorization({ kind, date: game.gameDate, orderId, actor, evidence });
}

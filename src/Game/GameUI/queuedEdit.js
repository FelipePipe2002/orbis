/*! Orbis — edit the same pending instruction in its original place, AGPL-3.0-or-later (see LICENSE). */
import { assertNoTurnRunning } from "../AI/simulationStatus.js";
import { visibleRecord } from "./roundRows.js";
import { canChooseApproach } from "../../runtime/person.js";

// Movement orders also change the map. A chat, a decision and an unanswered
// order from a previous turn each have their own history to preserve.
export const editableOrder = (order, country) => Boolean(country && visibleRecord(order)
    && order.id && order.text && (order.status ?? "planned") === "planned"
    && (order.kind ?? "action") === "action" && !order.chatStarter
    && !order.unitRevert && !order.overdue && !order.result
    && ["manual", "suggested", "advisor"].includes(order.source || "manual")
    && (!order.ownerCode || order.ownerCode === country));

// The player may have left the editor open while another panel added a
// row. Work from the fresh queue, and reject a changed or ambiguous target.
export function editQueued(list, original, text, { person = false, country } = {}) {
    assertNoTurnRunning();
    const next = String(text ?? "").trim();
    const matches = (list ?? []).filter(one => one.id === original?.id);
    const [live] = matches;
    if (!next || (person && next.length > 300) || !original?.id || matches.length !== 1
        || live.text !== original.text || (person && live.approach !== original.approach) || (!person && (
            !editableOrder(live, country) || !editableOrder(original, country)
            || ["title", "rawInput", "source", "ownerCode"].some(key => live[key] !== original[key])
        ))) throw new Error("The queued item changed. Cancel and check it again.");
    const changed = person ? { ...live, text: next } : { ...live, text: next, title: next, rawInput: next };
    if (person && !canChooseApproach(next)) delete changed.approach;
    return list.map(one => one === live ? changed : one);
}

export function chooseApproach(list, plan, choice) {
    const plans = editQueued(list, plan, plan.text, { person: true });
    const changed = plans.find(one => one.id === plan.id);
    if (canChooseApproach(plan.text) && ["bold", "careful"].includes(choice)) changed.approach = choice;
    else delete changed.approach;
    return plans;
}

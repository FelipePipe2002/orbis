/*! Orbis — comparisons of the player's visible records, AGPL-3.0-or-later (see LICENSE). */
import { translateNow } from "../../runtime/translator.js";

const join = (...parts) => parts.filter(Boolean).join(" · ");

// Player text is deliberately outside the automatic translator.
export const withApproach = (plan, text) => {
    const choice = plan.approach === "bold" ? "Bold" : plan.approach === "careful" ? "Careful" : "";
    return text && choice ? join(text, translateNow(choice)) : text;
};

export const visibleRecord = item => item && !item.hidden && !item.secret && !item.private
    && item.visible !== false && item.revealed !== false && !item.unrevealed;

// Internal IDs match records across rounds. A signature can tell us a
// redacted value changed without including it in the displayed comparison.
export function changedRows(from, to) {
    const rows = [];
    for (const id of new Set([...from.keys(), ...to.keys()])) {
        const before = from.get(id);
        const after = to.get(id);
        const renamed = before && after && before.label !== after.label;
        const left = before ? join(renamed && before.label, before.value) : "—";
        let right = after ? join(renamed && after.label, after.value) : "—";
        if (left === right) {
            if (before?.signature === after?.signature) continue;
            right = join(right, "Changed");
        }
        rows.push({ label: (before ?? after).label, before: left, after: right });
    }
    return rows;
}

/*! Orbis — the next step after writing an order, AGPL-3.0-or-later (see LICENSE). */

// Only a saved queue is ready for the clock. A government draft is not
// included when the player advances time, unlike the plans of a person.
export const orderStep = ({ draft, queued, busy, improving, turnRunning, saveError }) => {
    if (busy || improving) return null;
    if (draft.trim()) return "improve";
    if (!queued) return "example";
    if (turnRunning || saveError) return null;
    return "time";
};

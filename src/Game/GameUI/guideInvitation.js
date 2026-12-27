/*! Orbis — the tutorial invitation belongs to this device, AGPL-3.0-or-later (see LICENSE). */
import { createActivationHandOff } from "../../runtime/afterActivation.js";

// Only a successful new-game handoff carries a mode. A resumed game, a copy
// and a trip back to round one all leave it unset.
export function guideReady(mode, person, born) {
    return person ? mode === "person" && born : mode === "government";
}

// Read at game creation, never on each render. Some browser settings block
// even access to localStorage. Keep the choice for this session in that case.
export function createGuidePreferences(storage = () => window.localStorage) {
    const skipped = new Set();
    const key = mode => `orbis:tutorial:skip:${mode}`;
    return {
        shouldAsk(mode) {
            if (skipped.has(mode)) return false;
            try { return storage().getItem(key(mode)) !== "1"; }
            catch { return true; }
        },
        stopAsking(mode) {
            skipped.add(mode);
            try { storage().setItem(key(mode), "1"); }
            catch { /* The in-memory choice lasts until this page closes. */ }
        },
    };
}

export const guidePreferences = createGuidePreferences();

// Creating a game remounts the UI before its creator can finish. Leave the
// invitation for that game alone, separate from the editor's own handoff.
export const invitations = createActivationHandOff();
export function offerTutorial(gameId, mode) {
    invitations.put(gameId && guidePreferences.shouldAsk(mode) ? { gameId, mode } : null);
}

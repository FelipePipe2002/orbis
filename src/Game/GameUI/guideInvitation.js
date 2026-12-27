/*! Orbis — the tutorial invitation belongs to this device, AGPL-3.0-or-later (see LICENSE). */
import { createActivationHandOff } from "../../runtime/afterActivation.js";

// Only a successful new-game handoff carries a mode. A resumed game, a copy
// and a trip back to round one all leave it unset.
export function guideReady(mode, person, born) {
    return person ? mode === "person" && born : mode === "government";
}

// Only creating a game or opening Help reads these preferences. If storage
// refuses a change, keep the choice for the session in either direction.
export function createGuidePreferences(storage = () => window.localStorage) {
    const session = new Map();
    const key = mode => `orbis:tutorial:skip:${mode}`;
    const setAsking = (mode, ask) => {
        try {
            if (ask) storage().removeItem(key(mode));
            else storage().setItem(key(mode), "1");
            session.delete(mode);
        } catch {
            session.set(mode, ask);
        }
    };
    return {
        shouldAsk(mode) {
            if (session.has(mode)) return session.get(mode);
            try { return storage().getItem(key(mode)) !== "1"; }
            catch { return true; }
        },
        setAsking,
        stopAsking: mode => setAsking(mode, false),
        sessionOnly: mode => session.has(mode),
    };
}

export const guidePreferences = createGuidePreferences();

// Creating a game remounts the UI before its creator can finish. Leave the
// invitation for that game alone, separate from the editor's own handoff.
export const invitations = createActivationHandOff();
export function offerTutorial(gameId, mode) {
    invitations.put(gameId && guidePreferences.shouldAsk(mode) ? { gameId, mode } : null);
}

/*! Orbis — public and private records of a life, AGPL-3.0-or-later (see LICENSE). */
// Retain a single flag through the runtime's save and load normalization.
// Private entries still exist for the simulation, outside any player's view.
export const visibleRecord = item => item && !item.hidden && !item.secret && !item.private
    && item.visible !== false && item.revealed !== false && !item.unrevealed;
export const privacyOf = item => item && !visibleRecord(item) ? { private: true } : {};

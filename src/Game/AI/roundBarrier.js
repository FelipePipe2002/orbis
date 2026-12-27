/*! Orbis — keeping unfinished conversations out of restored rounds, AGPL-3.0-or-later (see LICENSE). */

// A return keeps the same campaign id, so checking which campaign a reply
// belongs to cannot tell it that its question is now in a discarded future.
// Check the live refs synchronously in both directions, before the first await.
const pending = new Set();
let returning = false;

export const watchRoundWrites = (isPending) => {
  pending.add(isPending);
  return () => pending.delete(isPending);
};

export const isReturningToRound = () => returning;

export const beginRoundReturn = () => {
  if (returning) return false;
  for (const isPending of pending) if (isPending()) return false;
  returning = true;
  return true;
};

export const endRoundReturn = () => { returning = false; };

// Diplomacy can finish after the player has closed the thread, including
// delayed group replies and decisions made in the background.
export const holdRoundReturn = () => watchRoundWrites(() => true);
export const guardConversation = (work) => async (...args) => {
  if (returning) return;
  const release = holdRoundReturn();
  try {
    return await work(...args);
  } finally {
    release();
  }
};

/*! Orbis — a return must match the game the player reviewed, AGPL-3.0-or-later (see LICENSE). */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { completeRoundState, publicRestorePointIndex } from "./restorePoints.js";

export const ROUND_DOCUMENTS = ["game", "world", "colors", "flags", "events", "actions", "chat", "advisor", "intercepts"];
const changed = () => Object.assign(new Error("The game changed. Check the new comparison before returning."), { status: 409 });

// Hash each document separately, in a fixed order. Comparing just the public
// rows misses edits which leave a count unchanged, and deliberately hidden
// changes. A synchronous digest keeps the IndexedDB transaction alive.
function revisionOf(campaignId, current, snapshot, entries) {
  const hash = sha256.create();
  const add = value => hash.update(utf8ToBytes(JSON.stringify(value ?? null) + "\n"));
  add(campaignId);
  add(publicRestorePointIndex(entries));
  add(snapshot);
  for (const key of ROUND_DOCUMENTS) add(current[key]);
  return bytesToHex(hash.digest());
}

export function roundReview(campaignId, current, snapshot, entries) {
  if (!campaignId || !snapshot?.timeline || snapshot.campaignId !== campaignId || !completeRoundState(snapshot.state)
      || !current.game || !current.world) throw changed();
  return { campaignId, current, snapshot, revision: revisionOf(campaignId, current, snapshot, entries) };
}

// Call under the same write lock as publication, before shortening history.
// Also reject a cached point from a different branch with a reused slot ID.
export function checkRoundReview(payload, campaignId, current, snapshot, entries) {
  if (payload.restoreRound.revision !== revisionOf(campaignId, current, snapshot, entries)
      || ROUND_DOCUMENTS.some(key => JSON.stringify(payload[key]) !== JSON.stringify(snapshot?.state?.[key]))) {
    throw changed();
  }
}

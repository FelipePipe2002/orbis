/*! Orbis — a return must match the game the player reviewed, AGPL-3.0-or-later (see LICENSE). */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { checkedExportHistory, completeRoundState, publicRestorePointIndex } from "./restorePoints.js";

export const ROUND_DOCUMENTS = ["game", "world", "colors", "flags", "events", "actions", "chat", "advisor", "intercepts"];
const changed = (message = "The game changed. Check the new comparison before returning.") => Object.assign(new Error(message), { status: 409 });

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

// A branch receives the selected state as its present. Only points strictly
// before it belong in its undo history. Resolve everything at the store,
// including the actual snapshot: the client sends no replacement state.
export function earlierPointsForCopy(request, campaignId, current, snapshot, entries) {
  const { currentRound, round, snapshotId, revision } = request ?? {};
  const target = entries.find(entry => entry.id === snapshotId);
  if (!snapshotId || !Number.isSafeInteger(currentRound) || Number(current.game?.round) !== currentRound
      || !Number.isSafeInteger(round) || round < 1 || round >= currentRound
      || !target?.timeline || target.campaignId !== campaignId || target.round !== round
      || entries.filter(entry => entry.round === round || entry.id === snapshotId).length !== 1
      || !snapshot?.timeline || snapshot.campaignId !== campaignId
      || !current.world || !completeRoundState(snapshot.state) || revisionOf(campaignId, current, snapshot, entries) !== revision) {
    throw changed("The game changed. Review the copy again.");
  }
  checkedExportHistory(campaignId, [snapshot], [target]);
  return entries.filter(entry => entry.round < round);
}

export function copyName(source, { name, round }, games) {
  const base = String(name ?? "").trim() || `${source.name} — Round ${round}`;
  const taken = new Set(games.map(game => game.name));
  let candidate = base;
  for (let i = 2; taken.has(candidate); i++) candidate = `${base} (${i})`;
  return candidate;
}

export function copyMeta(source, id, name) {
  const now = new Date().toISOString();
  return {
    ...source, id, name, heroTitle: name, archived: false, createdAt: now, updatedAt: now,
    lastPlayedAt: null, playCount: 0, importedAt: null,
  };
}

/*! Open Historia — restore points kept one per slot © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A game's restore points (the rollback archive, gameplay.js
// captureRollbackSnapshot) are kept one per slot: a file each on the desktop
// (server/libraryStore.js), an IndexedDB row each on the web
// (src/runtime/web/libraryStore.js), with an index that keeps their order,
// newest first. A turn writes one slot. A return drops the point it
// restores and the ones after it. A reader that wants one point reads one.
//
// Pure, with no node imports: the web build bundles it too.

const record = (value) => value && typeof value === "object" && !Array.isArray(value);

export const completeRoundState = state => record(state?.game) && record(state.world) && record(state.colors)
  && Array.isArray(state.events) && Array.isArray(state.actions) && Array.isArray(state.chat)
  && Array.isArray(state.advisor) && record(state.flags) && record(state.intercepts);

// The viewer reads the index when it opens. Never copy the turn journal or
// the state into it: they include private chats, intercepts and whole worlds.
const timelineOf = (timeline) => {
  const fields = (items, keys) => items.filter(record).map((item) => Object.fromEntries(
    keys.filter((key) => typeof item[key] === "string").map((key) => [key, item[key]]),
  ));
  return {
    ...(typeof timeline.mode === "string" ? { mode: timeline.mode } : {}),
    ...(Array.isArray(timeline.eventIds) ? { eventIds: timeline.eventIds.filter((id) => typeof id === "string") } : {}),
    ...(Array.isArray(timeline.submittedPlans) ? { submittedPlans: fields(timeline.submittedPlans, ["id", "text"]) } : {}),
    ...(Array.isArray(timeline.plannedActions) ? { plannedActions: fields(timeline.plannedActions, ["id", "text", "title", "kind", "source", "ownerCode", "chatStarter"]) } : {}),
  };
};

export const restorePointIndexEntry = (snap) => ({
  id: snap?.id ?? "",
  round: snap?.round ?? null,
  fromDate: snap?.fromDate ?? "",
  toDate: snap?.toDate ?? "",
  capturedAt: snap?.capturedAt ?? "",
  ...(typeof snap?.campaignId === "string" && snap.campaignId ? { campaignId: snap.campaignId } : {}),
  ...(record(snap?.timeline) && (!Object.hasOwn(snap, "state") || completeRoundState(snap.state))
    ? { timeline: timelineOf(snap.timeline) } : {}),
  ...(snap?.hasFlags === true || record(snap?.state?.flags) ? { hasFlags: true } : {}),
});

// A turn saves its starting position before it advances the clock. A rollback
// commits the restored position before discarding the future. In both cases a
// request from a different game or a clock that has moved on is stale.
export const checkRestorePointChange = (change, gameId, game) => {
  if (!gameId || change?.campaignId !== gameId) throw new Error("This restore point belongs to another game.");
  const { beforeRound, snapshot } = change;
  if (!record(game) || !Number.isSafeInteger(beforeRound) || beforeRound < 1 || beforeRound !== Number(game.round ?? 1)) {
    throw new Error("The game's round changed before the restore point could be saved.");
  }
  if (!Object.hasOwn(change, "snapshot")) return;
  const state = snapshot?.state;
  if (!record(snapshot) || typeof snapshot.id !== "string" || !snapshot.id.trim() || snapshot.round !== beforeRound
      || (snapshot.campaignId !== undefined && snapshot.campaignId !== gameId)
      || (snapshot.timeline && !completeRoundState(state))
      || !record(state?.game) || Number(state.game.round ?? 1) !== beforeRound || !record(state.world) || !record(state.colors)
      || !Array.isArray(state.actions) || !Array.isArray(state.events) || !Array.isArray(state.chat)) {
    throw new Error("The restore point is incomplete or belongs to a different round.");
  }
};

// Check the whole archive before publishing a copy. Older game.json files
// did not name the source, so their full points must agree on a single ID.
// Never upgrade pre-timeline saves or give an index entry a missing state.
const checkArchive = (points, source, currentRound) => {
  if (!Array.isArray(points)) throw new Error("The round history could not be read.");
  const ids = new Set();
  let previous = Infinity;
  for (const point of points) {
    if (!record(point) || (point.id && ids.has(point.id))) throw new Error("The round history is damaged.");
    ids.add(point.id);
    if (point.timeline == null) continue;
    source ??= point.campaignId;
    if (typeof source !== "string" || !source.trim() || point.campaignId !== source) {
      throw new Error("The round history belongs to another game.");
    }
    const { round, state, fromDate } = point;
    if (!record(point.timeline) || !completeRoundState(state) || typeof point.id !== "string" || !point.id.trim()
        || !Number.isSafeInteger(round) || round < 1 || round >= previous || round > currentRound
        || Number(state.game.round) !== round || (fromDate && fromDate !== (state.game.gameDate || state.game.startDate))) {
      throw new Error("The round history contains an incomplete or mismatched restore point.");
    }
    previous = round;
  }
};

// A regular runtime read can skip a missing slot. A backup must account for
// every indexed point or give the player a chance to retry.
export const checkedExportHistory = (gameId, points, entries) => {
  if (entries && (entries.length !== points.length || entries.some((entry, i) =>
    !points[i] || entry.id !== (points[i].id ?? "") || entry.round !== (points[i].round ?? null)
      || (entry.timeline && !points[i].timeline)
      || (entry.timeline && entry.campaignId && entry.campaignId !== gameId)))) {
    throw new Error("A saved restore point could not be read.");
  }
  checkArchive(points, gameId, Infinity);
  return points;
};

// A ZIP import or a copy from the timeline owns a fresh set of slots. Live
// writes and restore guards never translate a foreign campaign ID.
export const copyRestorePoints = (points, source, destination, currentRound) => {
  checkArchive(points, source, currentRound);
  return points.map(point => point.timeline ? { ...point, campaignId: destination } : point);
};

export const importRestorePoints = ({ sourceCampaignId, snapshotsText, data }, gameId) => {
  if (snapshotsText == null && sourceCampaignId === undefined) return [];
  let points;
  try {
    points = JSON.parse(snapshotsText);
  } catch {
    throw new Error("The round history could not be read.");
  }
  if (sourceCampaignId !== undefined && (typeof sourceCampaignId !== "string" || !sourceCampaignId.trim() || !points?.length)) {
    throw new Error("The game export is missing its round history or source.");
  }
  return copyRestorePoints(points, sourceCampaignId, gameId, Number(data?.game?.round ?? 1));
};

// Only a restore can replace these files along with the regular turn. A
// desktop journal replays this same whitelist if it was interrupted.
export const restoreRoundExtras = (payload) => {
  const extra = {};
  for (const key of ["advisor", "flags", "intercepts"]) {
    if (!Object.hasOwn(payload, key)) continue;
    if (key === "advisor" ? !Array.isArray(payload[key]) : !record(payload[key])) throw new Error(`Invalid restore data for ${key}.`);
    extra[key] = payload[key];
  }
  return extra;
};

// Recheck the saved point at publication, after the player chose it. A
// different branch can have a turn with the same date and round number.
export const checkRoundRestore = (payload, gameId, game, snapshot) => {
  const { id, currentRound, round } = payload.restoreRound ?? {};
  if (!gameId || payload.expectedGameId !== gameId || !Number.isSafeInteger(currentRound) || !Number.isSafeInteger(round)
      || currentRound <= round || round < 1 || Number(game?.round) !== currentRound || payload.game.round !== round
      || !id || snapshot?.id !== id || snapshot.round !== round || (snapshot.campaignId && snapshot.campaignId !== gameId)
      || !record(snapshot.state?.world) || !record(snapshot.state?.game) || Number(snapshot.state.game.round ?? 1) !== round) {
    throw new Error("This round can no longer be restored in the active game.");
  }
};

// Never reconstruct a list of full snapshots to change a single slot. Reserve
// even the slots being removed until the new index is safely in place.
export const changeRestorePointSlots = (prior, { beforeRound, snapshot }, slotFor) => {
  const entries = [], drops = [], writes = [];
  const occupied = new Set();
  for (const entry of prior) {
    if (!entry?.slot || occupied.has(entry.slot) || !Number.isSafeInteger(Number(entry.round)) || Number(entry.round) < 1) {
      throw new Error("The restore point index is damaged.");
    }
    occupied.add(entry.slot);
    if (entry.round < beforeRound) entries.push(entry);
    else drops.push(entry.slot);
  }
  if (snapshot) {
    if (entries.some((entry) => entry.id === snapshot.id)) throw new Error("This restore point id is already in use.");
    let slot = slotFor(snapshot.id, 0);
    for (let attempt = 1; occupied.has(slot); attempt += 1) slot = slotFor(snapshot.id, attempt);
    entries.unshift({ ...restorePointIndexEntry(snapshot), slot });
    writes.push({ slot, snapshot });
  }
  return { entries, writes, drops };
};

// A restore point never changes once captured: every writer passes the older
// ones along as they are (a turn puts a new one in front, an undo drops the
// newest). One stored under the same id, captured at the same moment for the
// same span, is therefore the same restore point, and is not written again.
const sameRestorePoint = (stored, entry) =>
  stored.id === entry.id
  && stored.round === entry.round
  && stored.fromDate === entry.fromDate
  && stored.toDate === entry.toDate
  && stored.capturedAt === entry.capturedAt;

// How to store `list` (newest first) over what the index holds now (`prior`:
// index entries, each with its `slot`). `slotFor(id, attempt)` names a slot for a
// restore point, trying the next attempt while the name is taken. Returns the
// new index entries (each with its slot), the restore points to write, and the
// slots nothing uses any more. `reuse: false` writes every one again, for a
// list that comes from outside, such as an imported game's.
export const planRestorePointSlots = (prior, list, { slotFor, reuse = true } = {}) => {
  const snapshots = Array.isArray(list) ? list : [];
  const stored = (Array.isArray(prior) ? prior : [])
    .filter((entry) => entry && typeof entry.slot === "string" && entry.slot);
  const byId = new Map();
  if (reuse) {
    for (const entry of stored) if (entry.id && !byId.has(entry.id)) byId.set(entry.id, entry);
  }
  const taken = new Set();
  const entries = snapshots.map((snap) => {
    const entry = restorePointIndexEntry(snap);
    const kept = entry.id ? byId.get(entry.id) : null;
    if (kept && !taken.has(kept.slot) && sameRestorePoint(kept, entry)) {
      taken.add(kept.slot);
      return { ...entry, slot: kept.slot };
    }
    return entry;
  });
  const writes = [];
  entries.forEach((entry, index) => {
    if (entry.slot) return;
    let slot = "";
    for (let attempt = 0; !slot || taken.has(slot); attempt += 1) slot = slotFor(String(entry.id ?? ""), attempt);
    taken.add(slot);
    entry.slot = slot;
    writes.push({ slot, snapshot: snapshots[index] });
  });
  const drops = [...new Set(stored.map((entry) => entry.slot))].filter((slot) => !taken.has(slot));
  return { entries, writes, drops };
};

// The index entries a reader sees: the slots are the store's business.
export const publicRestorePointIndex = (entries) =>
  ({ entries: (Array.isArray(entries) ? entries : []).map(restorePointIndexEntry) });

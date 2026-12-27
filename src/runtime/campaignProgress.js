/*! Orbis — reading progress belongs to one game, AGPL-3.0-or-later (see LICENSE). */
// Copies share event and conversation IDs with their source. A different
// game's reveal or unread counters must never follow those IDs into a copy.
export const UNSEEN_EVENTS_KEY = "oh_unseen_turn_events";
const CHAT_SEEN_KEY = "oh:chat-seen";
const NOTIFICATION_CURSOR_KEY = "oh:chat-notification-cursors-v2";

export const createMemoryStorage = (initial = {}) => {
  const values = new Map(Object.entries(initial).map(([key, value]) => [key, String(value)]));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
};

let campaign = "";
export const setRevealCampaign = gameId => { campaign = String(gameId ?? "").trim(); };
const scoped = (key, id = campaign) => id ? `${key}:${id}` : key;
export const notificationCursorStorageKey = () => scoped(NOTIFICATION_CURSOR_KEY);

// Old saves can still read their pre-branching bookmarks. The first change
// belongs to this campaign only. On quota failure retain it for the session.
const memory = createMemoryStorage();
const read = key => {
  const held = memory.getItem(key);
  if (held !== null) return held;
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
    memory.removeItem(key);
  } catch { memory.setItem(key, value); }
};
export const campaignStorage = {
  getItem: key => read(scoped(key)) ?? (campaign ? read(key) : null),
  setItem: (key, value) => write(scoped(key), value),
};

// Only for a newly created game. Explicit empty baselines also prevent a
// deleted game's progress or an old shared bookmark from being inherited.
export function resetCopyProgress(gameId) {
  const id = String(gameId ?? "").trim();
  if (!id || id === campaign) return;
  write(scoped(UNSEEN_EVENTS_KEY, id), '{"turns":[]}');
  write(scoped(CHAT_SEEN_KEY, id), "null");
  write(scoped(NOTIFICATION_CURSOR_KEY, id), "null");
}

// No baseline (null) lets the first visit silently seed existing threads.
// An empty baseline ({}) means each new conversation should be marked unread.
export function readChatSeen() {
  try {
    const totals = JSON.parse(campaignStorage.getItem(CHAT_SEEN_KEY));
    return totals && typeof totals === "object" && !Array.isArray(totals) ? totals : null;
  } catch { return null; }
}
export const writeChatSeen = totals => campaignStorage.setItem(CHAT_SEEN_KEY, JSON.stringify(totals || {}));

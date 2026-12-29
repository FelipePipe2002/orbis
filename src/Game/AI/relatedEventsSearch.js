/*! Open Historia — related past events: the index and the search © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The runtime side of related past events (relatedEvents.js says what it is
// for). The bundled model remains available for every role. An explicit
// selection can use a local server instead, with a separate index.
// Three jobs:
//
// - INDEX. Every event of the open game gets a vector, kept on this device
//   (runtime/eventVectorStore.js). Filled while the game is idle: when a game
//   is opened (so a game played before this gets all of its events once) and
//   after each turn. Like every piece of work outside a turn it waits for the
//   simulation to be idle (simulationStatus.js) before each batch, and stops
//   when the player switches games. Other roles fill their own index on
//   demand from just the events or conversations they are allowed to see.
// - SEARCH for a skip (findRelatedForSkip): the turn's queries embedded and
//   ranked against the vectors. Given a short time and no more: a model that
//   is not loaded yet, or a device that is slow, leaves the skip as it was.
// - LOOKUP (similarEventsSearch): the similar_events function
//   (lookupTools.js), offered after a model has loaded this session or
//   immediately for a role with an explicit embedding server.
//
// The same three for the older conversations kept on file (chatArchive.js):
// the archived chats' chunks indexed after the events (indexArchivedChats),
// found for a skip, a leader's reply or the advisor (findPastTalks), and the
// past_talks lookup (pastTalksSearch).

import { logDebugEvent } from "../../runtime/debugLog.js";
import { CHAT_CHUNK_MAX_TOKENS, OLD_EMBEDDING_MODEL_CACHE, contentHash } from "../../runtime/embeddingModels.js";
import { chatVectorStore, eventVectorStore } from "../../runtime/eventVectorStore.js";
import { clearOpenConversation, openConversationId } from "../../runtime/openConversation.js";
import { loadRegionCatalog } from "../../runtime/assets.js";
import { getLibraryState } from "../../runtime/library.js";
import { hasEnteredGame, subscribeGameEntry } from "../../runtime/gameEntry.js";
import { normalizeChats, normalizeWorldState, readChatsState, readEventsState, readGameData, readWorldState } from "../../runtime/gameState.js";
import { toCountryName } from "../../runtime/ownerNames.js";
import { rankFocusPowers, sortDiplomaticChatsByRecentActivity } from "./promptContext.js";
import {
  PAST_TALKS_CANDIDATES,
  PAST_TALKS_DEFAULT,
  PAST_TALKS_MAX,
  archivedChunkRows,
  buildPastTalksQueries,
  chatArchiveContext,
  partitionChats,
  pastTalksAnswer,
  unfoldedChats,
} from "./chatArchive.js";
import { isGenerating, isSimulationBusy } from "./simulationStatus.js";
import {
  SIMILAR_EVENTS_DEFAULT,
  SIMILAR_EVENTS_MAX,
  buildRelatedQueries,
  embeddableEvents,
  relatedScores,
  similarEventsAnswer,
} from "./relatedEvents.js";

// How long a skip gives the search, the model's load from the device included.
export const SKIP_SEARCH_TIMEOUT_MS = 1500;
// A lookup is a model round anyway: it may wait for a load.
export const LOOKUP_SEARCH_TIMEOUT_MS = 8000;
// A named server may need to load its model, index new events and then
// embed the question. Give it the same time as a lookup. Keep idle or
// built-in readers on the short path, and respect caller deadlines.
const searchTimeoutFor = role => deps.embeddings?.indexFor(role) ? LOOKUP_SEARCH_TIMEOUT_MS : SKIP_SEARCH_TIMEOUT_MS;
// Events a message to the worker: a fraction of a second of its time, so a skip
// that starts meanwhile waits behind at most that for its own search.
const INDEX_BATCH = 4;
// A chunk of an older conversation is about three events' reading.
const CHAT_INDEX_BATCH = 2;
const IDLE_POLL_MS = 3000;
const INDEX_DELAY_MS = 2500;

const defaultDeps = () => ({
  model: () => import("../../runtime/embeddingModel.js"),
  store: () => eventVectorStore(),
  busy: () => isSimulationBusy() || isGenerating(),
  // The open game's id and its events, from the library and the runtime
  // endpoints that follow it.
  campaign: () => String(getLibraryState()?.activeGameId ?? "").trim(),
  readEvents: () => readEventsState({ force: true }),
  // The archived chats' store, and what eligibility reads: the chats, the
  // game's date and round, the world's skips, wars and peace offers.
  chatStore: () => chatVectorStore(),
  readChatBundle: async () => {
    const [chats, game, world] = await Promise.all([
      readChatsState({ force: true }),
      readGameData({ force: true }),
      readWorldState({ force: true }),
    ]);
    return { chats, game, world };
  },
  openChat: () => openConversationId(),
  // The powers the prompt lists in full (promptContext.js rankFocusPowers),
  // from the region catalog the skip loads anyway.
  focusPowers: async (bundle) => {
    const regions = await loadRegionCatalog().catch(() => []);
    const playerName = toCountryName(String(bundle?.game?.country ?? "").trim());
    return rankFocusPowers(regions, normalizeWorldState(bundle?.world), bundle, { playerName }).slice(0, 6);
  },
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});
let deps = defaultDeps();
// Tests only.
export const setRelatedEventsDepsForTests = (overrides) => {
  deps = overrides ? { ...defaultDeps(), ...overrides } : defaultDeps();
  modelLoaded = false;
  indexing = null;
};

// The model answered once this session. The lookup is offered from then on
// (not only while the worker happens to be warm), so the skip's list of
// functions stays the same from one skip to the next.
let modelLoaded = false;
export const relatedEventsReady = () => modelLoaded;

const roleOf = bundle => String(bundle?.world?.person?.name ?? "").trim() ? "character" : "government";

const embed = async (model, texts, options) => {
  const vectors = await (model ?? await deps.model()).embedTexts(texts, options);
  modelLoaded = true;
  return vectors;
};

const TIMED_OUT = Symbol("timed out");
const within = async (work, ms) => {
  const controller = new AbortController();
  let timer = null;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(TIMED_OUT), ms); });
  try {
    return await Promise.race([work(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
    // A cold role may be building an index. Stop asking for more batches
    // once the turn has moved on. Completed batches stay for the next call.
    controller.abort();
  }
};

// ---------------------------------------------------------------------------
// Search.

const searchIndex = async ({ bundle, campaignId, role, queries, archived, limit, signal }) => {
  const selected = deps.embeddings?.indexFor(role);
  const store = archived ? deps.chatStore() : deps.store();
  if (!store) return null;
  const search = async (model) => {
    // A change of role can also change the embedding model. On a cold index
    // fill it from this caller's bundle only. A leader's bundle in particular
    // can be a small subset of the chats, so never prune the index here.
    const stored = await store.readGame(campaignId, model?.id);
    let vectors = stored;
    if (selected || (deps.embeddings && (!stored.size || role !== roleOf(bundle)))) {
      vectors = await updateIndex({ bundle, campaignId, store, role, selected, model, archived, stored, signal });
    } else if (archived) {
      const ids = new Set(archived.map(chat => String(chat.id)));
      vectors = new Map([...stored].filter(([, row]) => ids.has(String(row.chatId))));
    }
    if (!vectors?.size || signal.aborted) return null;
    return relatedScores(await embed(model, queries, { signal }), vectors, { limit });
  };
  try {
    return await search(selected);
  } catch (error) {
    if (!selected || signal.aborted) throw error;
    // Query and documents have to fall back together, even if the server
    // failed only after every document was indexed.
    return search(null);
  }
};

// The ranked candidates for a skip ([{ id, score }], best first), or null:
// nothing indexed yet, the model not ready within the time.
// Never throws.
export const findRelatedForSkip = async (bundle, { campaignId, role = roleOf(bundle), timeoutMs = searchTimeoutFor(role) } = {}) => {
  if (!campaignId) return null;
  const started = Date.now();
  const search = async (signal) => {
    const focusPowers = await Promise.resolve().then(() => deps.focusPowers(bundle)).catch(() => []);
    const queries = buildRelatedQueries(bundle, { focusPowers });
    if (!queries.length) return null;
    return searchIndex({ bundle, campaignId, role, queries, signal });
  };
  const result = await within(search, timeoutMs).catch((error) => {
    logDebugEvent("ai-call", `Related past events: the search failed (${error?.message || "unknown"}); the skip goes without them.`);
    return null;
  });
  if (result === TIMED_OUT) {
    logDebugEvent("ai-call", `Related past events: not ready within ${timeoutMs} ms; the skip goes without them.`);
    return null;
  }
  if (result?.length) logDebugEvent("ai-call", `Related past events: ${result.length} candidate(s) in ${Date.now() - started} ms.`, null, { verbose: true });
  return result;
};

// The similar_events lookup for the open game: a function of the model's
// arguments, or null when it is not offered.
export const similarEventsSearch = (bundle, { campaignId, role = roleOf(bundle) } = {}) => {
  if (!campaignId || (!relatedEventsReady() && !deps.embeddings?.indexFor(role))) return null;
  return async (args = {}) => {
    const query = String(args?.query ?? "").trim();
    if (!query) return { error: "Say what to look for: query is required." };
    const limit = Math.min(SIMILAR_EVENTS_MAX, Math.max(1, Math.floor(Number(args?.limit) || SIMILAR_EVENTS_DEFAULT)));
    const result = await within(signal => searchIndex({
      bundle, campaignId, role, queries: [query.slice(0, 1000)], limit, signal,
    }), LOOKUP_SEARCH_TIMEOUT_MS).catch(() => null);
    if (result === TIMED_OUT || result === null) return { events: [], note: "The search on this device is not available right now; use recent_events." };
    return similarEventsAnswer(result, bundle?.events, { limit });
  };
};

// ---------------------------------------------------------------------------
// Older conversations kept on file (chatArchive.js).

// The chats as a prompt splits them: { active, archived }, the active newest first.
const splitChats = (bundle, openChatId) => partitionChats(
  sortDiplomaticChatsByRecentActivity(unfoldedChats(normalizeChats(bundle?.chats), bundle?.world)),
  chatArchiveContext(bundle, { openChatId }),
);

// The archived chunks nearest to what a skip, a reply or an answer is about
// ([{ id: "chatId:chunk", score }], best first), or null: no chat archived,
// nothing indexed, the model not ready within the time. Never throws.
//   bundle      { game, world, chats, actions }: for a leader, the chats it was in
//   openChatId  the conversation on screen (never archived)
//   addressed   the leaders being addressed
//   about       the request's own words (the thread's last lines, a question)
//   focus       rank the powers in view into the query (a skip)
export const findPastTalks = async (bundle, {
  role = roleOf(bundle),
  openChatId = deps.openChat(),
  addressed = [],
  about = [],
  focus = true,
  timeoutMs = searchTimeoutFor(role),
} = {}) => {
  const started = Date.now();
  const search = async (signal) => {
    const campaignId = await deps.campaign();
    if (!campaignId) return null;
    const { active, archived } = splitChats(bundle, openChatId);
    if (!archived.length) return null;
    const focusPowers = focus ? await Promise.resolve().then(() => deps.focusPowers(bundle)).catch(() => []) : [];
    const queries = buildPastTalksQueries(bundle, { focusPowers, activeChats: active, addressed, about });
    if (!queries.length) return null;
    return searchIndex({ bundle, campaignId, role, queries, archived, limit: PAST_TALKS_CANDIDATES, signal });
  };
  const result = await within(search, timeoutMs).catch((error) => {
    logDebugEvent("ai-call", `Older conversations: the search failed (${error?.message || "unknown"}); the prompt goes without excerpts.`);
    return null;
  });
  if (result === TIMED_OUT) {
    logDebugEvent("ai-call", `Older conversations: not ready within ${timeoutMs} ms; the prompt goes without excerpts.`);
    return null;
  }
  if (result?.length) logDebugEvent("ai-call", `Older conversations: ${result.length} candidate chunk(s) in ${Date.now() - started} ms.`, null, { verbose: true });
  return result;
};

// The past_talks lookup for the open game: a function of the model's
// arguments, or null when it is not offered (the model not loaded this
// session, or no chat kept on file).
export const pastTalksSearch = (bundle, { campaignId, role = roleOf(bundle), openChatId = deps.openChat() } = {}) => {
  if (!campaignId || (!relatedEventsReady() && !deps.embeddings?.indexFor(role))) return null;
  const { archived } = splitChats(bundle, openChatId);
  if (!archived.length) return null;
  const player = String(bundle?.game?.country ?? "");
  return async (args = {}) => {
    const query = String(args?.query ?? "").trim();
    if (!query) return { error: "Say what to look for: query is required." };
    const limit = Math.min(PAST_TALKS_MAX, Math.max(1, Math.floor(Number(args?.limit) || PAST_TALKS_DEFAULT)));
    const result = await within(signal => searchIndex({
      bundle, campaignId, role, queries: [query.slice(0, 1000)], archived, limit: PAST_TALKS_CANDIDATES, signal,
    }), LOOKUP_SEARCH_TIMEOUT_MS).catch(() => null);
    if (result === TIMED_OUT || result === null) return { talks: [], note: "The search on this device is not available right now; use chat_history." };
    return pastTalksAnswer(result, archived, { player, limit, withPower: String(args?.with ?? "") });
  };
};

// ---------------------------------------------------------------------------
// Index.

let indexing = null;
let again = false;

const waitForIdle = async () => {
  while (deps.busy()) await deps.sleep(IDLE_POLL_MS);
};

const SWITCHED = Symbol("switched games");

// The same rows and hashes serve idle indexing and a role's first search.
// A search has a deadline (signal) and can see a limited subset of the game.
// Only a full, idle pass may remove rows that are no longer part of the game.
const updateIndex = async ({ bundle, campaignId, store, model, archived, stored, signal, role, selected }) => {
  const modelId = model?.id;
  const wanted = archived
    ? archivedChunkRows(archived, { player: bundle?.game?.country, modelId })
    : embeddableEvents(bundle?.events).map(({ id, text }) => ({ key: id, eventId: id, text, hash: contentHash(text, modelId) }));
  const have = stored ?? await store.readGame(campaignId, modelId);
  if (!signal) {
    const keys = new Set(wanted.map(row => row.key));
    const gone = [...have.keys()].filter(key => !keys.has(key));
    if (gone.length) await store.remove(campaignId, gone, modelId);
  }
  const todo = wanted.filter(row => have.get(row.key)?.hash !== row.hash);
  const batchSize = archived ? CHAT_INDEX_BATCH : INDEX_BATCH;
  const started = Date.now();
  for (let at = 0; at < todo.length; at += batchSize) {
    if (signal?.aborted) return null;
    if (!signal) await waitForIdle();
    if (!signal && (await deps.campaign()) !== campaignId) return SWITCHED;
    if (deps.embeddings?.indexFor(role)?.id !== selected?.id) return signal ? null : SWITCHED;
    const batch = todo.slice(at, at + batchSize);
    const texts = batch.map(row => row.text);
    const vectors = await embed(model, texts, { signal, ...(archived ? { maxTokens: CHAT_CHUNK_MAX_TOKENS } : {}) });
    const rows = batch.map(({ key, text, ...fields }, index) => {
      const row = { ...fields, vector: vectors[index] };
      have.set(key, row);
      return row;
    });
    await store.write(campaignId, rows, modelId);
  }
  if (todo.length) {
    const kind = archived ? "Older conversations" : "Related past events";
    logDebugEvent("ai-call", `${kind}: ${todo.length} indexed in ${Date.now() - started} ms.`, { indexed: todo.length });
  }
  if (signal) return new Map(wanted.map(({ key }) => [key, have.get(key)]));
  return null;
};

const indexCampaign = async (campaignId) => {
  const store = deps.store();
  const chatStore = deps.chatStore();
  if (!store && !chatStore) return null;
  const bundle = chatStore ? await deps.readChatBundle() : {};
  const events = store ? await deps.readEvents() : [];
  if ((await deps.campaign()) !== campaignId) return SWITCHED;
  const role = roleOf(bundle);
  const selected = deps.embeddings?.indexFor(role);
  const index = async (model) => {
    const options = { campaignId, role, model, selected };
    if (store && await updateIndex({ ...options, store, bundle: { events } }) === SWITCHED) return SWITCHED;
    if (!chatStore) return null;
    const { archived } = partitionChats(
      unfoldedChats(normalizeChats(bundle?.chats), bundle?.world),
      chatArchiveContext(bundle, { openChatId: deps.openChat() }),
    );
    return updateIndex({ ...options, store: chatStore, bundle, archived });
  };
  try {
    return await index(selected);
  } catch (error) {
    if (!selected) throw error;
    return index(null);
  }
};

// Brings the open game's vectors up to date: its events', then its archived
// chats'. Resolves when done, stopped or failed.
export const indexOpenGame = () => {
  if (indexing) {
    again = true;
    return indexing;
  }
  indexing = (async () => {
    do {
      again = false;
      await waitForIdle();
      const campaignId = await deps.campaign();
      if (!campaignId) return;
      if (await indexCampaign(campaignId) === SWITCHED) again = true;
    } while (again);
  })()
    .catch((error) => {
      logDebugEvent("ai-call", `Related past events: indexing stopped (${error?.message || "unknown"}); the next turn tries again.`);
    })
    .finally(() => {
      indexing = null;
    });
  return indexing;
};

let scheduled = null;
// After a moment, so a turn's own follow-up writes land first.
export const scheduleRelatedIndexing = ({ delayMs = INDEX_DELAY_MS } = {}) => {
  if (scheduled) return;
  scheduled = setTimeout(() => {
    scheduled = null;
    void indexOpenGame();
  }, delayMs);
};

// Before 2026-11-07 the feature was a setting, off by default, and turning it
// on downloaded the model from Hugging Face into a store of its own. The model
// ships with the game now: the old setting's key goes, and with it the copy
// downloaded then (Cache Storage, or IndexedDB in the Android app; assets.js
// sweeps the former anyway). Only where the key is found, so once.
export const OLD_SETTING_KEY = "ai_related_events";
export const forgetOldDownload = async ({
  storage = globalThis.localStorage,
  deleteCache = async (name) => (await import("../../runtime/modelStore.js")).deleteModelCache(name),
} = {}) => {
  try {
    const stored = storage?.getItem?.(OLD_SETTING_KEY);
    if (stored === null || stored === undefined) return false;
    storage.removeItem(OLD_SETTING_KEY);
    await deleteCache(OLD_EMBEDDING_MODEL_CACHE);
    return true;
  } catch {
    return false;
  }
};

// Wired once, by gameplay.js: the turns, and the game being opened or switched.
let installed = false;
export const installRelatedEventsIndexer = ({ embeddings } = {}) => {
  if (embeddings) deps.embeddings = embeddings;
  if (installed || typeof window === "undefined") return;
  installed = true;
  void forgetOldDownload();
  const kick = () => {
    if (hasEnteredGame()) scheduleRelatedIndexing();
  };
  window.addEventListener("oh:turn-complete", kick);
  window.addEventListener("oh:active-game-changed", kick);
  // A different model may have no rows yet. Fill them while the player is
  // still in Settings. This event also fires for ordinary updates to a key's
  // usage allowance, which don't warrant scanning the archive again.
  let lastRoutes;
  window.addEventListener("ai:fallback-changed", () => {
    if (!hasEnteredGame()) return;
    const routes = JSON.stringify(["character", "government"].map(role => deps.embeddings?.indexFor(role)?.id));
    if (routes === lastRoutes) return;
    lastRoutes = routes;
    kick();
  });
  // Another game's open thread means nothing in this one.
  window.addEventListener("oh:active-game-changed", clearOpenConversation);
  subscribeGameEntry(kick);
  kick();
};

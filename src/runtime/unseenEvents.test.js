/*! Open Historia — unseen events tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/unseenEvents.test.js
//
// Runs without node_modules.
//
// The invariant: until the reveal reaches an event, nothing the player is shown
// — and nothing the AI speaking to them is shown — contains it or anything it
// brought; and only the newest skip is ever unseen.

import test from "node:test";
import assert from "node:assert/strict";

import {
  readableSocialFeed,
  UNSEEN_EVENTS_KEY,
  createMemoryStorage,
  createUnseenEvents,
  resetCopyProgress,
  setRevealCampaign,
  unseenEvents,
  latestTurnEventIds,
  unseenIn,
  withSeenThrough,
  withTurnUnseen,
  withoutUnseenChats,
  withoutUnseenEvents,
  withoutUnseenIntercepts,
  withoutUnseenMessages,
  withoutUnseenProjects,
  withoutUnseenReports,
} from "./unseenEvents.js";
import { notificationCursorStorageKey, readChatSeen, writeChatSeen } from "./campaignProgress.js";

const turn = ["e1", "e2", "e3", "e4"];
const worldWith = (eventIds) => ({ simulationHistory: [{ eventIds }, { eventIds: ["old-1"] }] });

function installStorage(t, storage) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  t.after(() => {
    setRevealCampaign("");
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
}

test("a new branch with the same event and chat IDs has independent bookmarks, even on undo", t => {
  const storage = createMemoryStorage();
  installStorage(t, storage);
  setRevealCampaign("source");
  unseenEvents.markTurnUnseen(turn);
  unseenEvents.markSeenThrough(turn, 2);
  writeChatSeen({ dock: 5 });
  const cursors = notificationCursorStorageKey();
  storage.setItem(cursors, '{"dock":{"count":5}}');
  resetCopyProgress("source"); // never clear the game being played
  resetCopyProgress("branch");
  setRevealCampaign("branch");
  assert.equal(unseenEvents.unseenInTurn(turn).size, 0);
  assert.equal(readChatSeen(), null);
  assert.notEqual(notificationCursorStorageKey(), cursors);
  unseenEvents.markTurnUnseen(turn);
  unseenEvents.markSeenThrough(turn, 3);
  writeChatSeen({ dock: 1 });
  setRevealCampaign("source");
  assert.deepEqual([...unseenEvents.unseenFor(worldWith(turn))], ["e3", "e4"]);
  assert.deepEqual(readChatSeen(), { dock: 5 });
  assert.equal(storage.getItem(notificationCursorStorageKey()), '{"dock":{"count":5}}');
  setRevealCampaign("branch");
  assert.deepEqual([...createUnseenEvents().unseenInTurn(turn)], ["e4"]);
  assert.deepEqual(readChatSeen(), { dock: 1 });
  unseenEvents.clear();
  setRevealCampaign("source");
  assert.deepEqual([...unseenEvents.unseenInTurn(turn)], ["e3", "e4"]);
});

test("old saves retain the old shared progress, but copies do not inherit it or a reused ID's progress", t => {
  const shared = JSON.stringify(withTurnUnseen({ turns: [] }, turn));
  const storage = createMemoryStorage({
    [UNSEEN_EVENTS_KEY]: shared, "oh:chat-seen": '{"dock":7}',
    [UNSEEN_EVENTS_KEY + ":copy"]: shared, "oh:chat-seen:copy": '{"dock":5}',
  });
  installStorage(t, storage);
  setRevealCampaign("original");
  assert.equal(unseenEvents.unseenInTurn(turn).size, 3);
  assert.deepEqual(readChatSeen(), { dock: 7 });
  resetCopyProgress("copy");
  setRevealCampaign("copy");
  assert.equal(unseenEvents.unseenInTurn(turn).size, 0);
  assert.equal(readChatSeen(), null);
  writeChatSeen({});
  assert.deepEqual(readChatSeen(), {});
  setRevealCampaign("original");
  unseenEvents.markSeenThrough(turn, 3);
  writeChatSeen({ dock: 8 });
  assert.equal(storage.getItem(UNSEEN_EVENTS_KEY), shared);
  assert.equal(storage.getItem("oh:chat-seen"), '{"dock":7}');
  setRevealCampaign("older");
  assert.equal(unseenEvents.unseenInTurn(turn).size, 3);
  assert.deepEqual(readChatSeen(), { dock: 7 });
});

test("a denied write keeps reveal and chat progress separate for this session", t => {
  installStorage(t, {
    getItem: () => null,
    setItem: () => { throw new Error("no space"); },
  });
  setRevealCampaign("private-window");
  unseenEvents.markTurnUnseen(turn);
  writeChatSeen({ dock: 1 });
  resetCopyProgress("private-copy");
  setRevealCampaign("private-copy");
  assert.equal(unseenEvents.unseenInTurn(turn).size, 0);
  assert.equal(readChatSeen(), null);
  setRevealCampaign("private-window");
  assert.equal(unseenEvents.unseenInTurn(turn).size, 3);
  assert.deepEqual(readChatSeen(), { dock: 1 });
});

test("a skip shows its first event; the reveal uncovers the rest in order", () => {
  let state = withTurnUnseen({ turns: [] }, turn);
  assert.deepEqual([...unseenIn(state, turn)], ["e2", "e3", "e4"]);
  state = withSeenThrough(state, turn, 2);
  assert.deepEqual([...unseenIn(state, turn)], ["e3", "e4"]);
  const same = withSeenThrough(state, turn, 2);
  assert.equal(same, state, "revealing what was already shown changes nothing");
  state = withSeenThrough(state, turn, 4);
  assert.equal(unseenIn(state, turn).size, 0);
});

test("only the turn a reveal belongs to is ever unseen", () => {
  const state = withTurnUnseen({ turns: [] }, turn);
  assert.equal(unseenIn(state, ["other-1", "other-2"]).size, 0, "a different turn has nothing unseen");
  assert.equal(unseenIn(state, []).size, 0);
  assert.deepEqual(latestTurnEventIds(worldWith(turn)), turn);
  assert.deepEqual(latestTurnEventIds({}), []);
  // A later skip starts its own reveal; the earlier one is kept for its save.
  const later = withTurnUnseen(state, ["n1", "n2"]);
  assert.deepEqual([...unseenIn(later, ["n1", "n2"])], ["n2"]);
  assert.deepEqual([...unseenIn(later, turn)], ["e2", "e3", "e4"]);
});

test("the store remembers the reveal across reads, and an undo ends it", () => {
  const storage = createMemoryStorage();
  let heard = 0;
  const store = createUnseenEvents({ storage, onChange: () => { heard += 1; } });
  store.markTurnUnseen(turn);
  assert.deepEqual([...store.unseenFor(worldWith(turn))], ["e2", "e3", "e4"]);
  store.markSeenThrough(turn, 3);
  assert.deepEqual([...createUnseenEvents({ storage }).unseenFor(worldWith(turn))], ["e4"], "a reload reads the same reveal");
  store.markSeenThrough(turn, 3);
  assert.equal(heard, 2, "a click that uncovers nothing new announces nothing");
  store.clear();
  assert.equal(store.unseenFor(worldWith(turn)).size, 0);
  assert.equal(heard, 3);
});

test("a damaged or refused store reads as nothing unseen, never a stuck reveal", () => {
  for (const stored of ["not json", "[]", "null", JSON.stringify({ turns: [{ unseen: ["e2"] }] })]) {
    const store = createUnseenEvents({ storage: createMemoryStorage({ [UNSEEN_EVENTS_KEY]: stored }), onChange: () => {} });
    assert.equal(store.unseenFor(worldWith(turn)).size, 0, stored);
  }
  const refusing = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  const store = createUnseenEvents({ storage: refusing, onChange: () => {} });
  store.markTurnUnseen(turn);
  assert.equal(store.unseenFor(worldWith(turn)).size, 0);
});

test("what an unseen event brought is not shown: its thread, its message, its stolen copy, its paper", () => {
  const unseen = new Set(["e3"]);
  const events = [{ id: "e1" }, { id: "e2" }, { id: "e3" }];
  assert.deepEqual(withoutUnseenEvents(events, unseen).map((event) => event.id), ["e1", "e2"]);
  assert.equal(withoutUnseenEvents(events, new Set()), events, "nothing unseen: the same list back");

  const opened = { id: "c-new", linkedEventId: "e3", countries: [{ name: "Russian Federation" }], messages: [{ text: "We propose talks.", eventId: "e3" }] };
  const outreach = { id: "c-outreach", linkedEventId: "", countries: [{ name: "France" }], messages: [{ text: "A feeler.", eventId: "e3" }] };
  const written = {
    id: "c-old", countries: [{ name: "Poland" }],
    messages: [{ text: "Earlier." }, { text: "📄 A letter.", eventId: "e3" }],
    events: [{ id: "m1", kind: "message", text: "Earlier." }, { id: "m2", kind: "message", text: "📄 A letter.", eventId: "e3" }, { id: "r1", kind: "reaction", target: "m2", emoji: "👍" }],
  };
  const untouched = { id: "c-quiet", countries: [{ name: "Spain" }], messages: [{ text: "Hello." }] };
  const shown = withoutUnseenChats([opened, outreach, written, untouched], unseen);
  assert.deepEqual(shown.map((chat) => chat.id), ["c-old", "c-quiet"], "the threads the unseen event opened are not there yet");
  assert.deepEqual(shown[0].messages.map((message) => message.text), ["Earlier."]);
  assert.deepEqual(shown[0].events.map((entry) => entry.id), ["m1", "r1"]);
  assert.equal(shown[1], untouched, "a thread the unseen event did not touch is the same object");
  assert.deepEqual(withoutUnseenMessages(written.messages, unseen).map((message) => message.text), ["Earlier."]);

  const intercepts = {
    "Russian Federation": { exchanges: [{ id: "doc-protocol", eventId: "e3" }, { id: "traffic-1" }] },
    Hungary: { exchanges: [{ id: "doc-lone", eventId: "e3" }] },
    Serbia: { exchanges: [{ id: "traffic-2" }] },
  };
  const file = withoutUnseenIntercepts(intercepts, unseen);
  assert.deepEqual(file["Russian Federation"].exchanges.map((exchange) => exchange.id), ["traffic-1"]);
  assert.equal(file.Hungary, undefined);
  assert.equal(file.Serbia, intercepts.Serbia);
  assert.equal(withoutUnseenIntercepts(intercepts, new Set(["e9"])), intercepts, "nothing to hide: the same object back");

  const reports = [{ id: "a", sourceEventId: "e1" }, { id: "b", sourceEventId: "e3" }];
  assert.deepEqual(withoutUnseenReports(reports, unseen).map((report) => report.id), ["a"]);
});

test("a board entry waits for its latest linked event, including after reloading a partial reveal", () => {
  const projects = [{ id: "standing" }, { id: "road", eventIds: ["e3", "e1"] }, { id: "clinic", eventIds: ["e1"] }];
  const latest = withTurnUnseen(null, turn);
  assert.deepEqual(withoutUnseenProjects(projects, unseenIn(latest, turn)).map(row => row.id), ["standing", "clinic"]);
  assert.deepEqual(withoutUnseenProjects(projects, new Set(["e4"])), projects);
  assert.equal(withoutUnseenProjects(projects, new Set()), projects);
});

test("Rostra withholds new voices and results while leaving the player's post in place", () => {
  const result = { round: 4, votes: 3, shares: [1, 2] };
  const feed = [
    { kind: "player", round: 3, poll: { choices: ["Yes", "No"], results: result }, landed: -2 },
    { kind: "voice", round: 3 },
    { kind: "voice", round: 4, text: "Future news" },
    { kind: "player", round: 4, text: "My own post" },
  ];
  assert.deepEqual(readableSocialFeed(feed, 4, true), [
    { kind: "player", round: 3, poll: { choices: ["Yes", "No"] } }, feed[1], feed[3],
  ]);
  assert.equal(readableSocialFeed(feed, 4, false), feed);
  assert.equal(feed[0].poll.results, result);
  assert.equal(feed[0].landed, -2);
});

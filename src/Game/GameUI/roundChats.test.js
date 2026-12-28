/*! Orbis — return preview for conversations, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { roundChatChanges } from "./roundChats.js";

const game = { country: "West" };
const contacts = [{ name: "West" }, { name: "East" }];
const thread = { id: "port", countries: contacts, messages: [{ id: "1", text: "Hello" }] };
const family = (people, archive = []) => ({
    game, world: { person: { name: "Lee", people, archive } },
    chat: [thread], advisor: [{ role: "advisor", text: "Private" }],
});

test("talks moving into the archive stay intact, even when repeated messages fall off the end", () => {
    const line = { date: "2001-05-02", me: true, text: "Yes." };
    const ada = { name: "Ada", talk: Array(24).fill(line) };
    assert.deepEqual(roundChatChanges(family([], [ada]), family([ada])), []);
    const now = family([], [{ ...ada, talk: [...ada.talk, { ...line, date: "2001-05-03" }] }]);
    assert.deepEqual(roundChatChanges(now, family([ada])), [
        { label: "Ada", before: "24 messages", after: "24 messages · 1 removed · 1 restored" },
    ]);
});

test("a return shows pin changes for visible contacts, including a silent or archived friend", () => {
    const ada = { name: "Ada", talk: [] };
    const pinned = { ...ada, pinned: true };
    const older = family([], [pinned]);
    assert.deepEqual(roundChatChanges(older, family([pinned])), []);
    assert.deepEqual(roundChatChanges(older, family([ada])), [
        { label: "Ada", before: "0 messages · Pinned", after: "0 messages · Not pinned" },
    ]);
    const today = family([{ ...ada, talk: [{ text: "Private conversation" }] }]);
    assert.deepEqual(roundChatChanges(today, older), [
        { label: "Ada", before: "1 message · Not pinned", after: "0 messages · Pinned · 1 removed" },
    ]);
    assert.deepEqual(roundChatChanges(older, family([])), [
        { label: "Ada", before: "0 messages · Pinned", after: "No chat" },
    ]);
    assert.deepEqual(roundChatChanges(family([{ ...pinned, hidden: true }]), family([])), []);
});

test("returning can remove a whole conversation, restore another and never show government mail to a person", () => {
    const now = family([{ name: "One", talk: [{ text: "Hello" }] }, { name: "Two", talk: [] }]);
    const then = family([], [{ name: "Three", talk: [{ text: "Private" }, { text: "Private" }] }]);
    assert.deepEqual(roundChatChanges({ ...now, chat: [], advisor: [] }, then), [
        { label: "One", before: "1 message", after: "No chat · 1 removed" },
        { label: "Three", before: "No chat", after: "2 messages · 2 restored" },
    ]);
});

test("only the player's open, revealed diplomacy counts, including a new empty channel", () => {
    const unseen = new Set(["new"]);
    const now = { game, chat: [
        { ...thread, messages: [...thread.messages, { id: "2", text: "Lost" }, { eventId: "new", text: "Later" }] },
        { ...thread, id: "2", player: "East", title: "Other player's channel" },
        { ...thread, id: "3", status: "closed" },
        { ...thread, id: "4", linkedEventId: "new" },
        { ...thread, id: "5", messages: [{ text: "Not yet", eventId: "new" }] },
        { ...thread, id: "6", messages: [], title: "Transit" },
    ] };
    assert.deepEqual(roundChatChanges(now, { game, chat: [thread] }, unseen), [
        { label: "East", before: "2 messages", after: "1 message · 1 removed" },
        { label: "Transit", before: "0 messages", after: "No chat" },
    ]);
});

test("advisor threads ignore private notes, profiles, missing reports and notices not yet revealed", () => {
    const chief = { role: "advisor-chief-profile", title: "Head", name: "Jo" };
    const deputy = { role: "advisor-contact", id: "advisor-second", name: "Sun" };
    const reply = { role: "advisor", id: "a", text: "Welcome." };
    const now = { game, world: { reports: [{ id: "report" }] }, advisor: [
        chief, deputy, { ...reply, memory: "Private" },
        { role: "notice", reportId: "report" },
        { role: "notice", reportId: "missing" },
        { role: "notice", reportId: "report", eventId: "new" },
        { role: "advisor", threadId: deputy.id, text: "Yes." },
        { role: "advisor", threadId: "missing", text: "No." },
    ] };
    assert.deepEqual(roundChatChanges(now, { game, advisor: [chief, reply] }, new Set(["new"])), [
        { label: "Jo", before: "2 messages", after: "1 message · 1 removed" },
        { label: "Sun", before: "1 message", after: "No chat · 1 removed" },
    ]);
});

test("only a member's council and an open hearing are visible", () => {
    const world = { institutions: { byId: {
        union: { id: "union", name: "Union", members: [{ polity: "West" }] },
        league: { id: "league", name: "League", members: [{ polity: "East" }] },
    } } };
    const now = { game, world, chat: [
        { ...thread, id: "union", institutionId: "union", title: "Union" },
        { ...thread, id: "league", institutionId: "league", title: "League" },
        { ...thread, id: "entry", institutionId: "league", title: "Entry", lifecycleInstitutionId: "league", lifecycleCaseIds: ["case"] },
    ] };
    assert.deepEqual(roundChatChanges(now, { game, world }).map(row => row.label), ["Union", "Entry"]);
});

test("viewing a round forward marks new messages as added", () => {
    assert.deepEqual(roundChatChanges({ game }, { game, chat: [thread] }, new Set(), "forward"), [
        { label: "East", before: "No chat", after: "1 message · 1 added" },
    ]);
});

test("a renamed conversation is visible but private and unrevealed conversations stay out", () => {
    const before = { game, chat: [
        { ...thread, title: "Dock" },
        { ...thread, id: "x", title: "Private", private: true },
        { ...thread, id: "y", title: "Secret", messages: [{ hidden: true, text: "Never shown" }] },
    ] };
    const after = { game, chat: [{ ...thread, title: "Port" }] };
    assert.deepEqual(roundChatChanges(before, after), [{ label: "Dock", before: "1 message", after: "Port · 1 message" }]);
    const people = family([{ name: "Pia", talk: [{ text: "Secret", eventId: "new" }] }]);
    assert.deepEqual(roundChatChanges(people, family([]), new Set(["new"])), []);
});

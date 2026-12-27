/*! Orbis — the turn a player is about to start, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { PLANS_MOST } from "../../runtime/person.js";
import { withMeeting } from "../../runtime/week.js";
import { createOrderDraft } from "./orderDraft.js";
import { lifeSchedule, planForTurn } from "./turnPreview.js";
import { playerOrders } from "./roundActions.js";

const date = "2027-01-03";
const ordinary = {
    name: "Sol", people: [{ name: "Mira" }], plans: [], diary: [{ kind: "days" }],
    threads: [
        { id: "a", what: "Post the invoice", due: "2027-01-02", else: "Private outcome" },
        { id: "b", what: "Deliver the wool", due: "2027-01-04" },
        { id: "c", what: "Repair the sail", due: "2027-01-05" },
        { id: "d", what: "Old business", pastDue: "2026-01-01" },
    ],
};
const club = withMeeting(ordinary, "Mira", { meeting: "Map Club", where: "the port", weekday: "Monday" });
const dates = (person, days, start = date) => lifeSchedule({ person }, start, days).meetings.map(item => item.day);

test("the length, moved weekday and cancellation all change the scheduled dates", () => {
    assert.deepEqual(dates(club, 7), ["2027-01-04"]);
    assert.deepEqual(dates(club, 14), ["2027-01-04", "2027-01-11"]);
    const moved = withMeeting(club, "Mira", { which: "The Map Club", weekday: "Thursday" });
    assert.deepEqual(dates(moved, 14), ["2027-01-07", "2027-01-14"]);
    assert.deepEqual(dates(withMeeting(moved, "Mira", { which: "Map Club", end: true }), 14), []);
    assert.deepEqual(dates({ ...club, people: [{ name: "Mira", away: true }] }, 14), []);
    assert.equal(lifeSchedule({ person: club }, date, 36500).meetings.length, 53);
    assert.equal(lifeSchedule({ person: club }, date, 36500).limited, true);
    assert.equal(lifeSchedule({ person: club }, date, NaN), null);
});

test("only a whole day resumes weekly meetings, including today's unfinished one", () => {
    const monday = "2027-01-04";
    assert.deepEqual(dates(club, 1, monday), []);
    assert.deepEqual(dates({ ...club, diary: [] }, 1, monday), [monday]);
    assert.deepEqual(dates({ ...club, stopped: { date: monday } }, 1, monday), [monday]);
    assert.deepEqual(dates({ ...club, clock: "midday" }, 1, monday), [monday]);
    assert.deepEqual(dates({ ...club, clock: "night" }, 0.25), []);
});

test("a short jump uses the clock and separates late, upcoming and already handled matters", () => {
    const person = { ...ordinary, agreed: [
        { id: "one", text: "Have tea", day: "2027-01-04", who: "Mira" },
        { id: "two", text: "Take the ferry", day: "2027-01-04", broken: true },
    ] };
    const preview = (days, clock) => lifeSchedule({ person: { ...person, clock } }, date, days);
    assert.deepEqual(preview(0.25).due, []);
    assert.deepEqual(preview(0.25).late.map(t => t.id), ["a"]);
    assert.deepEqual(preview(0.25, "night").meetings.map(t => t.id), ["one"]);
    assert.deepEqual(preview(1.2).due.map(t => t.id), ["b"]);
    assert.deepEqual(preview(1.5).due.map(t => t.id), ["b", "c"]);
    assert.doesNotMatch(JSON.stringify(preview(14)), /Private outcome|Old business|Take the ferry/);
});

test("only a draft with room in the queue covers its deadline and preview never saves", () => {
    const draft = "  Deliver the wool  ";
    const full = { ...ordinary, plans: Array.from({ length: PLANS_MOST }, (_, id) => ({ id, text: "Go home" })) };
    const before = structuredClone(ordinary);
    assert.equal(planForTurn(ordinary, draft), "Deliver the wool");
    assert.equal(planForTurn(full, draft), "");
    assert.equal(planForTurn(ordinary, " "), "");
    assert.deepEqual(lifeSchedule({ person: ordinary }, date, 1, draft).due, []);
    assert.deepEqual(lifeSchedule({ person: full }, date, 1, draft).due.map(t => t.id), ["b"]);
    assert.deepEqual(ordinary, before);
});

test("the order draft stays in its game and separate from the player's saved queue", () => {
    const draft = createOrderDraft(), another = createOrderDraft();
    const seen = [];
    const stop = draft.subscribe(() => seen.push(draft.read()));
    draft.write("Build boats");
    const actions = ["Repair nets", { text: "Old", status: "resolved" }, { text: "Cabinet", source: "cabinet" },
        { text: "Foreign", ownerCode: "BB" }, { text: "Hidden", hidden: true }, { text: "Dock", ownerCode: "AA" }];
    assert.deepEqual([...playerOrders(actions, "AA")].map(({ order }) => order.text), ["Repair nets", "Dock"]);
    assert.equal(another.read(), "");
    assert.equal(draft.read(), "Build boats");
    stop();
    draft.write("");
    assert.deepEqual(seen, ["Build boats"]);
});

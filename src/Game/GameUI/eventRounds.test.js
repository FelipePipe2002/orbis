/*! Orbis — the period displayed in Events, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { eventRounds } from "./eventRounds.js";
import { pagesForRound } from "../../runtime/lifeReading.js";
import { shownTurnIndex } from "./turnReveal.js";

const date = "2010-10-10";
const page = (round, title) => ({ round, date, title, kind: "days" });
const diary = [page(0, "A beginning"), page(1, "Market"), page(2, "A visit"), page(2, "The walk home")];
const history = [3, 2].map((round) => ({ round, fromDate: date, toDate: date, eventIds: [] }));

test("a skip starts with a clear period even on the same day as both previous rounds", () => {
    const pending = { round: 4, fromDate: date, toDate: "2010-10-20" };
    const choices = eventRounds(history, diary, pending);
    assert.deepEqual(choices[0], { ...pending, pending: true });
    assert.deepEqual(pagesForRound(diary, choices[0].diaryRound), []);
    assert.deepEqual(choices.slice(1).map((choice) => choice.index), [0, 1, null]);
    assert.deepEqual(choices.slice(1).map((choice) => pagesForRound(diary, choice.diaryRound).map((p) => p.title)),
        [["A visit", "The walk home"], ["Market"], ["A beginning"]]);
    assert.equal(shownTurnIndex({ latestId: "writing-123", index: 2 }, "landed", choices.length), 0);
    assert.deepEqual(choices.slice(1), eventRounds(history, diary));
});

test("no diary entries means an empty round, never the last page of another round", () => {
    const rounds = eventRounds([{ round: 4, eventIds: ["news"] }, ...history], diary);
    assert.deepEqual(pagesForRound(diary, rounds[0].diaryRound), []);
    assert.equal(rounds[1].diaryRound, 2);
    assert.equal(eventRounds(history).length, 2);
    assert.deepEqual(eventRounds([], [], { round: 1 }), [{ round: 1, pending: true }]);
});

test("older diary pages remain accessible when world history runs out or has a separate prelude", () => {
    const records = [{ mode: "game-master", round: 3 }, history[0], { mode: "pregame", round: 1 }];
    const rounds = eventRounds(records, diary);
    assert.deepEqual(rounds.map((r) => [r.index, r.diaryRound]), [[0, null], [1, 2], [null, 1], [null, 0], [2, null]]);
    assert.deepEqual(eventRounds([], diary).map((r) => r.diaryRound), [2, 1, 0]);
    assert.deepEqual(pagesForRound(diary, 1), [diary[1]]);
});

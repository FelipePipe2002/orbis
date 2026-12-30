/*! Open Historia — local page retries. AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { firstGoodPage, forOnePage, plainness } from "./personBest.js";

const clean = { date: "2026-07-12", title: "Sunday lunch", text: "“Who brought that much bread to the Book Circle?” asks Pia." };
const options = { pages: [{ title: "The queue", text: "“What happened to the last loaf?”" }], elsewhere: ["Ida Moss"], meeting: "Book Circle", part: "midday" };

test("the next local draft gets the reason for a miss without seeing a rejected passage", async () => {
  const note = "The baker has three loaves left for the morning delivery.";
  const cases = [
    [undefined, /one numbered headline/],
    [{ ...clean, title: " THE QUEUE " }, /headline was missing or used/],
    [{ ...clean, text: "“Who brought bread to the Book Circle?” says Ida." }, /away appeared/],
    [{ ...clean, text: "“What happened to the last loaf?” asks Pia." }, /earlier conversation/],
    [{ ...clean, title: "Tuesday lunch" }, /date or time/],
    [{ ...clean, text: "It is evening. “Who brought bread to the Book Circle?” asks Pia." }, /date or time/],
    [{ ...clean, text: note + " " + clean.text }, /repeated the note/],
    [{ ...clean, text: "Pia brings a spare chair to the Book Circle." }, /Too little dialogue/],
    [{ ...clean, text: "“Who brought bread to the Book Circle?” she whispers softly." }, /Description/],
  ];
  for (const [first, reason] of cases) {
    const hints = [];
    const got = await firstGoodPage(async (again, feedback) => {
      hints.push(feedback);
      assert.equal(again, false);
      return [hints.length === 1 ? first : clean].filter(Boolean);
    }, { ...options, note });
    assert.deepEqual(got, [clean]);
    assert.equal(hints.length, 2);
    assert.equal(hints[0], "");
    assert.match(hints[1], reason);
    assert.doesNotMatch(hints[1], /Book Circle|bread|Ida|Pia|loaves|Tuesday/);
  }
});

test("feedback changes with each miss, preserves the event and finishes in the requested language", async () => {
  const requests = [];
  const base = { userMessage: "An invitation.", systemPrompt: "A life" };
  const drafts = [{ ...clean, title: "The queue" }, { ...clean, text: "Pia sets a loaf on the table at the Book Circle." }, clean];
  const got = await firstGoodPage(async (again, feedback) => {
    const request = forOnePage(base, { ...options, number: 7, attempt: requests.length, feedback, hour: "at midday", language: "Spanish" });
    requests.push(request.userMessage);
    return [drafts.shift()];
  }, options);
  assert.deepEqual(got, [clean]);
  assert.equal(requests.length, 3);
  assert.match(requests[0], /45 to 55 spoken words/);
  assert.doesNotMatch(requests[0], /was missing|Too little dialogue/);
  assert.match(requests[1], /headline was missing/);
  assert.doesNotMatch(requests[1], /Too little dialogue/);
  assert.match(requests[2], /Too little dialogue/);
  assert.doesNotMatch(requests[2], /headline was missing/);
  for (const request of requests) {
    assert.match(request, /^An invitation\./);
    for (const detail of ["Book Circle", "at midday", "# 7."]) assert.ok(request.includes(detail));
    assert.match(request.split("\n").at(-1), /entirely in Spanish/);
  }
});

test("feedback never changes acceptance, relaxed recovery or the final absence retry", async () => {
  const bare = { title: "Lunch", text: "“What now?” Pia puts her basket on the kitchen table." };
  assert.equal(plainness(bare.text), 8);
  const calls = [];
  const ask = page => async (again, feedback) => {
    calls.push({ again, feedback });
    return [page];
  };
  assert.deepEqual(await firstGoodPage(ask(bare), { pages: [], elsewhere: [] }), [bare]);
  assert.equal(calls.length, 1);
  assert.deepEqual(await firstGoodPage(ask(bare), options), [bare]);
  assert.equal(calls.length, 2);

  calls.length = 0;
  const wrong = { ...clean, text: "“Who brought that much bread to the Book Circle?” says Ida." };
  assert.deepEqual(await firstGoodPage(ask(wrong), options), [], "an absent speaker is unavailable even after the last retry");
  assert.equal(calls.length, 4);
  assert.match(calls.at(-1).feedback, /away appeared/);

  calls.length = 0;
  const result = await firstGoodPage(async (again, feedback) => {
    calls.push({ again, feedback });
    return again ? [clean] : [];
  }, { ...options, reread: () => [{ ...bare, title: "The queue" }] });
  assert.deepEqual(result, [clean]);
  assert.deepEqual(calls.map(call => call.again), [false, false, false, true]);
  assert.match(calls.at(-1).feedback, /headline was missing or used/);
});

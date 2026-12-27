/*! Orbis — conversations across round restores, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beginRoundReturn, endRoundReturn, guardConversation, holdRoundReturn, isReturningToRound, watchRoundWrites } from "./roundBarrier.js";
import { startChatReveal } from "../GameUI/chatReveal.js";
import { stepIn, talkWith, tellNext } from "./gameplayLazy.js";

test("private replies and scene continuations cannot start in the middle of a return", async () => {
  assert.ok(beginRoundReturn());
  try {
    for (const send of [stepIn, talkWith, tellNext]) assert.equal(await send({ said: "Hello" }), undefined);
  } finally {
    endRoundReturn();
  }
});

test("a return and a reply cannot overlap, even when the thread is closed", async () => {
  let pending = true;
  const unwatch = watchRoundWrites(() => pending);
  const { promise, resolve } = Promise.withResolvers();
  let calls = 0;
  const reply = guardConversation(async () => { calls++; return promise; });
  try {
    assert.equal(beginRoundReturn(), false);
    pending = false;
    const saved = reply();
    assert.equal(beginRoundReturn(), false);
    resolve("saved");
    assert.equal(await saved, "saved");
    assert.equal(beginRoundReturn(), true);
    assert.equal(isReturningToRound(), true);
    assert.equal(beginRoundReturn(), false);
    await reply();
    assert.equal(calls, 1);
  } finally {
    unwatch();
    endRoundReturn();
  }
  await reply();
  assert.equal(calls, 2);
});

test("a failed reply releases only its own hold and stopping a group reveal releases the last one", async () => {
  const reveal = startChatReveal({ steps: ["a", "b"], onEnd: holdRoundReturn(), schedule: () => 1, cancel: () => {} });
  const fail = guardConversation(async () => { throw new Error("offline"); });
  await assert.rejects(fail(), /offline/);
  assert.equal(beginRoundReturn(), false);
  assert.deepEqual(reveal.stop(), ["a", "b"]);
  try {
    assert.equal(beginRoundReturn(), true);
  } finally {
    endRoundReturn();
  }
});

test("a named return remounts both cached conversations from their saved histories", () => {
  const ui = (name) => readFileSync(new URL(`../GameUI/${name}.jsx`, import.meta.url), "utf8");
  const main = ui("main");
  assert.match(main, /addEventListener\("oh:round-restored", afterReturn\)/);
  for (const panel of ["LazyAdvisorPanel", "Toolbar"]) {
    assert.match(main, new RegExp("<" + panel + "\\s+key=.+restoreCount"));
  }
  assert.match(ui("advisor"), /watchRoundWrites\(\(\) => turnInFlightRef.current/);
  assert.match(ui("advisor"), /loadHistory\(chiefMessages, CHIEF_ADVISOR_THREAD\)/);
  assert.match(ui("chat"), /const fetchLeaderResponse = guardConversation/);
  assert.match(ui("chat"), /const runGroupTurn = guardConversation/);
});

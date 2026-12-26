/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { asPlan, comingUp, dayInWords, forgotten } from "./comingUp.js";
import { normalizePerson } from "./person.js";

const eli = (more = {}) => normalizePerson({
  name: "Eli Marsh", ready: true, people: [{ name: "Oliver Wood", is: "the captain", feels: 50 }, { name: "Tom Boot", is: "a friend", feels: 60 }],
  threads: [
    { id: "a", what: "You owe Tom Boot three coins", who: "Tom Boot", due: "", touched: "1991-11-01" },
    { id: "b", what: "You must practise your grip with Oliver Wood at dawn", who: "Oliver Wood", due: "1991-11-06", else: "He benches you.", stands: "He waits on the pitch." },
    { id: "c", what: "The match with Tom Boot on Sunday", who: "Tom Boot", due: "1991-11-10" },
  ],
  agreed: [{ id: "x", who: "Tom Boot", text: "They play the match together", date: "1991-11-01", day: "1991-11-10" }], ...more,
});

test("what is open stands in one row, what comes first first, one thing once, and its price untold", () => {
  const all = comingUp(eli(), { date: "1991-11-05" });
  assert.deepEqual(all.map((one) => [one.id, one.left, one.planned]), [["b", 1, false], ["x", 5, true], ["a", null, false]]);
  assert.doesNotMatch(JSON.stringify(all), /benches/);
  assert.deepEqual(comingUp(null), []);
});

test("before days pass, what falls into them and is not planned", () => {
  const ids = (person, days, date = "1991-11-05") => forgotten(person, { date, days }).map((one) => one.id);
  assert.deepEqual([ids(eli(), 0.25), ids(eli(), 7), ids(eli(), 7, "1991-11-08")], [["b"], ["b"], ["b"]], "what is agreed is kept by itself, and what has gone by is not forgotten");
  assert.deepEqual(ids(eli({ plans: [{ id: "p", text: "I practise my grip at dawn with Oliver" }] }), 7), []);
  assert.deepEqual(ids(eli({ agreed: [{ id: "x", who: "Tom Boot", text: "They play the match together", date: "1991-11-01", day: "1991-11-10", broken: true }] }), 7), ["b", "c"]);
});

test("said to the player as you, it is written down as I, with its day", () => {
  const plan = (what, on = "") => asPlan({ what }, on);
  assert.equal(plan("You must practise your grip at dawn.", "Wednesday 6 November"), "I practise my grip at dawn, on Wednesday 6 November");
  assert.equal(plan("Graciela expects you to bring the pills on Sunday.", "Sunday 9 August"), "I bring the pills on Sunday, as Graciela asked");
  assert.equal(plan("Ron has agreed to show you how to win if you are free."), "I see to this: Ron has agreed to show me how to win if I am free");
  assert.equal(plan("Le debes tres monedas a Tom."), "I see to this: Le debes tres monedas a Tom");
  assert.equal(dayInWords("1991-11-06"), "Wednesday 6 November");
});

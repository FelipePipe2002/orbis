/*! Orbis — continuity checks shared by the prose and structured writers, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { conflictsWithRecord } from "./pageDetails.js";
import { buildPagesRequest, readPages } from "./personChain.js";
import { readStories } from "./personRequest.js";
import { normalizePerson } from "../../runtime/person.js";

const person = normalizePerson({ name: "Ren Crane", ready: true });
const life = { things: ["North Star", "Boots"], story: [
  { title: "A new boat", date: "2026-09-01", seen: "The team receives the North Star from a sponsor." },
  { title: "Boots", date: "2026-09-06", seen: "The crew polishes their boots." },
], money: { unit: "Crowns", prices: "Twenty pennies buy one crown." } };
const date = "2026-08-12";
const told = "Help the crew unload the crates.";
const event = { date, told, of: "p0" };
const draft = "A sailor takes the North Star out to sea. You watch from the dock.";
const check = (text, more = {}, prior) => conflictsWithRecord(person, { ...event, ...more, text }, life, prior);

test("a distinct future gift cannot be used early without evidence", () => {
  assert.ok(check(draft));
  assert.ok(!check(draft, { date: "2026-09-01" }));
  assert.ok(!check(draft, { told: "I use the North Star for the crossing." }));
  assert.ok(!check(draft, {}, [{ date, text: "Our team won the North Star." }]));
  assert.ok(!check("The crew talk about the North Star."));
  assert.ok(!check("The sailor takes the Boots."));
});

test("an unpriced favour doesn't generate a quoted campaign-currency tip", () => {
  const tip = "“I’ll give you five pennies for the lesson,” she says.";
  assert.ok(check(tip));
  assert.ok(!check(tip, { told: "I charge five pennies." }));
  assert.ok(!check("“I’ll give you my notes for the lesson,” she says."));
  assert.ok(!check("“I’ll give you five minutes for the lesson,” she says."));
});

test("relaxed retries and the alternate reader both reject premature introductions", () => {
  assert.deepEqual(readPages("# 1. By the quay\n" + draft, [event], { life, you: person, again: true, minimum: 20 }), []);
  const plan = { id: "a", text: told, date, comes: "The crates are unloaded.", went: "done", told: true };
  const result = readStories({ plan1: { title: "By the quay", story: draft } }, { life, plans: [plan] }, person);
  assert.equal(result.plans[0].story, plan.comes);
});

test("a shipment with a note cannot leave the promised item in a pocket", () => {
  const told = "Send the watch as promised. A courier delivers the parcel and note.";
  const start = "You walk back with the watch in your pocket. You hand the note to the courier. ";
  assert.ok(check(start + "The courier leaves.", { told }));
  assert.ok(check("You write the note and hand it to the courier.", { told }));
  assert.ok(!check("You wrap the watch. You write the note and hand it to the courier.", { told }));
  assert.ok(!check(start + "The courier leaves with the package and note.", { told }));
  assert.ok(!check(start + "The courier leaves.", { told: "Send a note." }));
});

test("a stowed tool stays away on ordinary pages, retries and structured retellings", () => {
  const plans = [{ id: "x", text: "I keep my drill packed away and send a diagram.", date, went: "done", comes: "The diagram arrives.", told: true }];
  const use = "You pick up your drill and lean over the table. The diagram is finally ready to send.";
  const read = (text, orders = plans) => readPages("# 1. The diagram\n" + text, [event], { you: person, plans: orders, again: true, minimum: 20 });
  assert.match(buildPagesRequest(person, [event], { plans }).userMessage, /No handling or use of these items: drill/);
  assert.equal(read(use).length, 0);
  assert.equal(read("You draw the drill diagram and put it in the post.").length, 1);
  assert.equal(read(use, [{ ...plans[0], date: "2026-09-19" }]).length, 1);
  assert.equal(read(use, [...plans, { ...plans[0], text: "I unpack my drill." }]).length, 1);
  assert.equal(readStories({ plan1: { title: "The drill", story: use } }, { plans }, person).plans[0].story, plans[0].comes);
});

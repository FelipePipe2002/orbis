/*! Orbis — visible custody checks for pages of a life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { contradictsCustody } from "./pageCustody.js";

const date = "2001-04-09";
const yesterday = "2001-04-08";
const earlier = "2001-03-10";
const check = (text, diary = [], told = "", soFar = []) => contradictsCustody({ diary }, { text, date, told }, soFar);

test("a discarded item cannot silently reappear, but recovery and a new one are allowed", () => {
  const lost = { date: earlier, text: "You slide the red badge under the gate." };
  const pocket = "You head to the station, the red badge heavy in your pocket.";
  assert.ok(check(pocket, [lost]));
  assert.ok(check(pocket, [lost, { date: earlier, text: "You slide the red badge under the iron gate." }]));
  assert.ok(check(pocket, [], "", [{ date, text: "You leave the red badge behind." }]));
  assert.ok(check(pocket, [{ date: earlier, lines: [{ who: "", says: lost.text }] }]));
  for (const change of [
    { date: "2001-04-10" }, { private: true }, { text: "The red badge lies on the counter." },
    { text: "You never slide the red badge under the gate." }, { text: "You leave the blue badge behind." },
    { text: "“You leave the red badge behind,” says Alex." }, { text: "[Private] " + lost.text },
    { lines: [{ me: true, says: lost.text }] }, { lines: [{ who: "Alex", says: lost.text }] },
    { lines: [{ hidden: true, says: lost.text }] }, { text: lost.text + " You get it back." },
  ]) assert.equal(check(pocket, [{ ...lost, ...change }]), false, JSON.stringify(change));
  assert.equal(check(pocket, [lost], "I retrieve the red badge."), false);
  assert.equal(check(pocket, [lost], "", [{ date, text: "You recover the red badge." }]), false);
  assert.equal(check("You get another red badge. " + pocket, [lost]), false);
  assert.equal(check("You remember the red badge heavy in your pocket.", [lost]), false);
  assert.equal(check("You look for the red badge in your pocket.", [lost]), false);
});

test("a passing pose can continue through a short break, not across days without explanation", () => {
  const previous = { date: earlier, text: "A cook drops a damp cloth by your feet; you do not move. You are holding the wet cloth." };
  const pose = "You turn the corner, the damp cloth still in your hand.";
  assert.ok(check(pose, [], "", [previous]));
  assert.equal(check(pose, [{ ...previous, date }]), false);
  assert.equal(check(pose, [{ ...previous, date: yesterday }]), false);
  assert.equal(check(pose, [{ ...previous, text: "The cook has a damp cloth." }]), false);
  assert.equal(check(pose, [previous], "You keep the damp cloth for days."), false);
  assert.equal(check("You pick up the cloth. " + pose, [previous]), false);
  assert.equal(check("The damp cloth still in your bag smells of soap.", [previous]), false);
  assert.equal(check("The damp cloth is in your hand.", [previous]), false);
  assert.equal(check("“The damp cloth still in your hand?” he asks.", [previous]), false);
});

test("someone taking an item back prevents the player pocketing it in the next line", () => {
  const taken = "The coach stops at your desk, taking the gauge back without a word. ";
  const stashed = "You slide the gauge into your pack.";
  assert.ok(check(taken + "You nod. " + stashed));
  assert.ok(check("Rae takes the silver jug back. You tuck the silver jug into your coat."));
  for (const line of [
    "You turn, taking the gauge back.", "You take the gauge back.", "The coach never takes the gauge back.",
    "“The coach takes the gauge back,” says Lee.", "The coach takes the gauge back?",
    taken + "He hands it back to you.", taken + "You take the gauge back.", taken + "You pick up another gauge.",
    taken + "The coach gives the silver gauge to you.", "The coach takes the spanner back.",
  ]) assert.equal(check(line + " " + stashed), false, line);
  assert.equal(check(taken + "“You slide the gauge into your pack,” she says."), false);
});

test("a settled return needs a recent source to become yesterday's loan", () => {
  const owner = { kind: "owner", of: "blue jacket", by: "Ari", is: "Ari took it back from Bo.", since: earlier };
  const text = "Ari claims she took the blue jacket back from you, even though you had held it yesterday.";
  const read = (item, soFar = [], told = "") => contradictsCustody({ name: "Bo", facts: [item] }, { date, told, text }, soFar);
  assert.ok(read(owner));
  assert.ok(read(owner, [{ date: earlier, text: "Ari lends you the blue jacket." }]));
  assert.equal(read(owner, [{ date: yesterday, text: "You borrow the blue jacket from Ari." }]), false);
  assert.equal(read(owner, [], "Ari lent me the blue jacket yesterday."), false);
  for (const change of [{ to: "Bo" }, { by: "Bo" }, { private: true }, { of: "red jacket" }, { since: yesterday }, { is: "Hanging on a hook." }]) {
    assert.equal(read({ ...owner, ...change }), false, JSON.stringify(change));
  }
  assert.equal(contradictsCustody({ facts: [owner] }, { date, text: "Ari took the blue jacket back from you last year." }), false);
  assert.equal(contradictsCustody({ facts: [owner] }, { date, text: "Ari wears the blue jacket." }), false);
});

test("an explicit load cannot disappear while carrying it, but weight alone proves nothing", () => {
  const full = "The crate is heavier than it looks, filled with jars and bottles. ";
  const empty = "You keep a firm grip on the empty crate.";
  assert.ok(check(full + "At the second landing, a jar rolls out. " + empty));
  assert.ok(check("The basket is full of peaches. You wave. The basket is now empty."));
  for (const line of [
    "The crate is heavy.", full + "You unpack the jars.", full + "You take the bottles and jars out.",
    full + "The jars and bottles tumble out.", full + "You have another crate.",
    full + "You spill everything.", "The sack is filled with jars and bottles.",
  ]) assert.equal(check(line + " " + empty), false, line);
  assert.equal(check(full + "“You keep a firm grip on the empty crate,” he says."), false);
});

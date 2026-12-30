/*! Orbis — a carried item is not a permanent pose, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { contradictsCustody } from "./pageCustody.js";
import { propGuide } from "./sceneProps.js";

const old = { date: "2002-03-03", text: "You hold out your hand. Sam places the lens cap in your palm." };
const date = "2002-09-22";
const hold = "You set the textbook open on your desk and hold the rag and the lens cap in your left hand.";
const testPage = (text, diary = [old], told = "") => contradictsCustody({ diary }, { date, text, told });

test("the last prop from another scene is no longer held, even in a list, unless picked up again", () => {
  assert.ok(testPage(hold));
  assert.ok(testPage("You stare into the pot, holding your lens cap near the table."));
  assert.equal(testPage("The lens cap is in your bag."), false);
  assert.equal(testPage("Your lens cap is yours to keep."), false);
  assert.equal(testPage("You retrieve the lens cap from your pocket. " + hold), false);
  assert.equal(testPage("You retrieve your workbook. " + hold), true);
  assert.equal(testPage(hold, [old], "I bring the lens cap for the demonstration."), false);
  assert.equal(testPage(hold, [{ ...old, date }]), false);
  assert.equal(testPage(hold, [{ ...old, date: "2003-01-01" }]), false);
  assert.equal(testPage(hold, [{ ...old, private: true }]), false);
  assert.equal(testPage(hold, [{ ...old, lines: [{ ...old, says: old.text, who: "Sam" }] }]), false);
  assert.equal(testPage("You hold your hands still.", [{ ...old, text: "The nurse places a bandage on your hands." }]), false);
});

test("damage belongs to the right equipment until an actual repair, even after a scene ends", () => {
  const broken = { ...old, text: "Sam’s green press is broken. The plate slips and cuts his arm." };
  const use = "Sam's green press works perfectly.";
  assert.ok(testPage(use, [broken]));
  assert.equal(testPage("Sam’s red press works perfectly.", [broken]), false);
  assert.equal(testPage("Ana's green press works perfectly.", [broken]), false);
  assert.equal(testPage("The press jams.", [broken]), false);
  assert.ok(testPage(use, [broken, { date, text: "You plan to repair Sam's green press." }]));
  assert.ok(testPage(use, [broken, { date, text: "“I repaired Sam's green press,” Ana says." }]));
  const repair = { date, text: "Ana repairs Sam's green press." };
  assert.equal(testPage(use, [broken, repair]), false);
  assert.match(propGuide({ diary: [broken] }, date), /sam's green press/);
  assert.doesNotMatch(propGuide({ diary: [broken, repair] }, date), /green press/);
});

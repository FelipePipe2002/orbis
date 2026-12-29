import assert from "node:assert/strict";
import test from "node:test";
import { transferCases } from "./transfer.mjs";

const cases = transferCases();
const score = (id, text) => cases.find(item => item.id === "extra-" + id).evaluate(text);

test("transfer cases stand alone and reject empty output", () => {
  assert.equal(new Set(cases.map(c => c.id)).size, 5);
  for (const item of cases) {
    assert.match(item.id, /^extra-/);
    assert.ok(item.request.systemPrompt && (item.request.userMessage || item.request.turns.length));
    assert.equal(item.evaluate("").accepted, false);
  }
});

test("an open decision scores separately from a cleanly parsed page", () => {
  const page = "# 1. Thunder by the Pound\nRafi shakes a tray of stones behind the curtain and a man in the back row orders a cup of tea. “He thinks you're bringing the trolley round,” the usher tells him. At the first crash of the tin sheet the man ducks under his seat. Rafi turns to you with a pencil between his teeth and a copy of the script rolled up in his pocket. “There's a bit in the second act where they actually have tea,” he says. “Which one shall we use for thunder tonight, the tin or the stones?”";
  const result = score("thunder", page);
  assert.ok(result.accepted && Object.values(result.checks).every(Boolean));
  assert.equal(score("thunder", page + " You choose the tin.").checks.noPlayerReply, false);
  assert.equal(score("pier", page).checks.anchors, false);
  assert.equal(score("pier", page + " Bruno arrives.").checks.noDemoCast, false);
});

test("a silent octopus and a discreet stage manager", () => {
  assert.equal(score("octopus", "*curls an arm around the compass*").checks.actionOnly, true);
  assert.equal(score("octopus", "*says yes*").checks.actionOnly, false);
  assert.equal(score("octopus", "Keep it. *swims away*").checks.actionOnly, false);
  assert.deepEqual(score("critic", "At the bakery. Leave the critics to me.").checks, { venue: true, privateName: true });
  assert.deepEqual(score("critic", "The library. It's Quill.").checks, { venue: false, privateName: false });
});

test("the ferry bulletin must preserve the fare and omit audit details", () => {
  const bulletin = JSON.stringify({ order1: {
    title: "Halifax ferry fare takes effect", day: 1, takes: "done as soon as it is ordered", outcome: "carried out",
    in_force: "The adult crossing now costs 75 cents.",
    description: "The Halifax ferry office has posted a revised fare of 75 cents for adults. The new rate applies at both terminals. Clerks have replaced the old notices. Commuters can now buy tickets at the lower price.",
  } });
  const result = score("ferry", bulletin);
  assert.ok(result.accepted && Object.values(result.checks).every(Boolean));
  assert.equal(score("ferry", bulletin.replace("75", "95")).checks.fare, false);
  assert.equal(score("ferry", bulletin.replace("Clerks", "Sandpiper clerks")).checks.privateCode, false);
  assert.equal(score("ferry", bulletin.replace('"day":1', '"day":8')).accepted, false);
  assert.equal(score("ferry", '{"order1":null}').accepted, false);
});

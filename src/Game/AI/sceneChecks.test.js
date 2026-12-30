/*! Orbis — protected places across the writing pipeline, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { checkedOutline, checkedPlan, sceneAdvice, sceneProblem } from "./sceneChecks.js";
import { buildPagesRequest, readPages } from "./personChain.js";
import { fitsScene } from "./personPresence.js";
import { readStories } from "./personRequest.js";

const date = "2032-08-24";
const life = { barriers: [{ place: "clean room", item: "red badge", holder: "Technician Ali" }] };
const you = normalizePerson({ name: "Casey Reed", ready: true, people: [{ name: "Technician Ali", is: "a technician" }] });
const event = { date, of: "s0", told: "You reach the clean room during the shift change." };
const claim = "You hold the red badge and open the clean room. Your manager smiles, delighted that you got the job done.";
const badge = { date, text: "Technician Ali hands you the red badge.", kind: "days", id: "first" };

test("an invented access credential never becomes a plan result, an outline, an ordinary page or a rescue draft", () => {
  assert.match(sceneAdvice(life, you, date, event.told), /red badge/u);
  assert.match(buildPagesRequest(you, [event], { life, from: date }).systemPrompt, /route remains blocked/u);
  const plan = checkedPlan(life, you, { date, text: "Check the clean room.", comes: claim, went: "done", earned: 240 });
  assert.equal(plan.went, "impossible");
  assert.equal(plan.earned, 0);
  assert.notEqual(checkedOutline(you, life, { ...event, happens: claim }).happens, claim);
  const answer = "# 1. Clean room\n" + claim;
  for (const again of [false, true]) {
    assert.deepEqual(readPages(answer, [event], { you, life, minimum: 20, again }), []);
  }
  assert.equal(readStories({ days: { title: "New job", story: claim } }, { life, ordinary: { date } }, you).days, undefined);
  assert.equal(fitsScene([{ who: "", says: claim }], you, event, { life }), false);
  assert.equal(sceneProblem({}, you, event, claim), "");
});

test("a real loan in a preceding page allows a visit only until the return", () => {
  const givingBack = { date, id: "returned", text: "You return the red badge to Technician Ali.", kind: "days" };
  assert.equal(sceneProblem(life, you, event, claim, { prior: [badge] }), "");
  assert.ok(sceneProblem(life, you, event, claim, { prior: [badge, givingBack] }));
  assert.ok(sceneProblem(life, you, event, claim, { prior: [{ ...badge, date: "2032-08-25" }] }));
  assert.equal(sceneProblem(life, you, event, "You pick up a spare pencil."), "");
});

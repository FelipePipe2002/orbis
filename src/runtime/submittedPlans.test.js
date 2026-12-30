/*! Orbis — the plans recorded with a turn, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeWorldState } from "./gameState.js";
import { cutDays, submittedPlansFor } from "./lifeBack.js";

const work = { id: "bench", text: "Repair the bench. {Show how the joint fits.}" };
const show = { id: "show", text: "Take it to the exhibition." };
const later = { id: "bank", text: "Pay the rent." };
const date = "2017-08-03";
const lived = {
  plans: [{ id: "bench", text: "Repair the bench.", date }, { id: "show", at: "opening", date }],
  story: [{ point: { id: "opening", date }, plan: show }],
};

test("turn history keeps the player's original plans in submission order, once each, and only for what took place", () => {
  const written = [{ ...show, extra: "private" }, later, work];
  const automatic = { id: "agreed", text: "Meet the chair." };
  const saved = submittedPlansFor(written, { ...lived, plans: [automatic, ...lived.plans] });
  assert.deepEqual(saved, [show, work]);
  assert.deepEqual(submittedPlansFor(written, { plans: [automatic], story: lived.story }), [show]);
  assert.deepEqual(submittedPlansFor(written, { plans: [automatic] }), []);
  assert.deepEqual(submittedPlansFor(written, { plans: [automatic], endings: [{ plan: show }] }), [show]);
  const world = { simulationHistory: [{ round: 4, submittedPlans: saved }, { round: 3, submittedPlans: [] }, { round: 2 }] };
  const turns = normalizeWorldState(JSON.parse(JSON.stringify(world))).simulationHistory;
  assert.deepEqual(turns[0].submittedPlans, [show, work]);
  assert.deepEqual(turns[1].submittedPlans, []);
  assert.equal(Object.hasOwn(turns[2], "submittedPlans"), false);
});

test("rewinding before a story page on the same day drops its action and preserves the original snapshot", () => {
  const pages = [{ id: "start", date }, { id: "life-3-p1", date }, { id: "story-opening", date }];
  const days = { lived, ids: { plans: ["life-3-p1", ""] }, submittedPlans: [work, show] };
  const cut = cutDays(days, pages, { upTo: "life-3-p1" }).days;
  assert.deepEqual(cut.lived.plans.map((plan) => plan.id), ["bench"]);
  assert.deepEqual(cut.submittedPlans, [work]);
  assert.deepEqual(cutDays(cut, pages, { upTo: "start" }).days.submittedPlans, []);
  assert.deepEqual(days.submittedPlans, [work, show]);
  assert.equal(Object.hasOwn(cutDays({ lived, ids: days.ids }, pages, { upTo: "start" }).days, "submittedPlans"), false);
});

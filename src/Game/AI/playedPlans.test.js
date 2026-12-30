/*! Orbis — plan outcomes after the writer, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { withLearning } from "../../runtime/curriculum.js";
import { playedPlans } from "./playedPlans.js";

const person = { name: "Sal Reed" };
const date = "2010-08-23";
const life = { subjects: [{ name: "Defence", lessons: [{ name: "Ice Wall" }, { name: "Fire Shot" }] },
  { name: "Carpentry", lessons: [{ name: "mitre cut" }] }] };
const plan = { at: "duel", text: "I ask for a safe defence.", comes: "Sal casts Ice Wall successfully.", went: "done", date };
const learned = text => withLearning(person, life, [{ id: "story-duel", kind: "story", date, plan: plan.text, text }]).learning;

test("a misfire keeps the demonstrated move, actual target and injury on both copies of a plan", () => {
  const story = "“Fire Shot,” she says. A jet of flame shoots from her wand. You try to cast it again, but the spell hits Gray’s arm instead, burning his sleeve.";
  const saved = playedPlans(person, { plans: [plan], story: [{ point: { id: plan.at }, plan, story }] }, life);
  assert.equal(saved.story[0].plan.comes, saved.plans[0].comes);
  assert.equal(saved.plans[0].went, "done in part");
  assert.match(saved.plans[0].comes, /Fire Shot.+Gray’s arm.+burning/);
  assert.doesNotMatch(saved.plans[0].comes, /Ice Wall/);
  const [record, other] = learned(story);
  assert.equal(other, undefined);
  assert.deepEqual([record.name, record.state, record.result], ["Fire Shot", "attempted", "failed"]);
  assert.match(record.detail, /burning his sleeve/);
  assert.equal(plan.went, "done");
});

test("a workshop accident outweighs success in the draft, but a warning or an opponent's injury is no result", () => {
  const story = "You try the mitre cut correctly twice but the saw kicks back and cuts your hand.";
  const read = story => playedPlans(person, { plans: [{ ...plan, at: "", story }] }, life).plans[0];
  assert.equal(read(story).comes, story);
  assert.equal(learned(story)[0].result, "failed");
  for (const sentence of ["“If you cast Fire Shot, it might backfire,” she says.", "You watch. Ana's spell backfires and she falls.", "You try to imagine a misfire.", "You win the contest. An opponent accidentally drops his prize."]) {
    assert.equal(read(sentence).comes, plan.comes);
  }
  const win = "You serve, but the ball goes wide. You try again and win the contest.";
  assert.equal(read(win).went, "done");
  assert.match(read(win).comes, /win the contest/);
  assert.equal(read("You cast Fire Shot perfectly.").comes, "You cast Fire Shot perfectly.");
});

test("a signed note in the plan survives the writer trimming the player's name", () => {
  const text = "I write a note for Kim saying 'Find me at dawn. Sal Reed.'";
  const story = "You hand Kim the note. “Find me at dawn,” you write.";
  const saved = playedPlans(person, { plans: [{ text, story, went: "done" }] });
  assert.match(saved.plans[0].story, /Find me at dawn\. Sal Reed\./);
});

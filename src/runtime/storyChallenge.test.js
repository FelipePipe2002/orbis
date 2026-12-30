/*! Orbis — rules and a turn to react, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { challengeGuide, challengeProblem, immediateDanger, storyChallenge } from "./storyChallenge.js";
import { readScene } from "../Game/AI/personScene.js";
import { normalizePerson, withSceneBeat, canStepIn } from "./person.js";

const point = { id: "course", challenge: {
  rules: "Two players alternate moves. The king cannot be sacrificed.",
  forbidden: ["six sides", "the king moves first", "sacrifice the king"],
  requires: [{ action: "opens the gate", after: "captures the rook" }],
} };

test("the challenge respects play order without treating a bluff or a plan as a completed move", () => {
  assert.match(challengeGuide(point), /Two players/);
  assert.match(challengeProblem(point, {}, "The king moves first."), /violates/);
  assert.equal(challengeProblem(point, {}, "“The king moves first,” says Dai. The judge disagrees."), "");
  assert.match(challengeProblem(point, { lines: [{ me: true, says: "Dai captures the rook." }] }, "Dai opens the gate."), /prerequisite/);
  assert.match(challengeProblem(point, { private: true, text: "Dai captures the rook." }, "Dai opens the gate."), /prerequisite/);
  assert.match(challengeProblem(point, {}, "Dai opens the gate, then captures the rook."), /prerequisite/);
  for (const text of ["Dai captures the rook?", "Dai claims he captures the rook.", "Dai never captures the rook."]) {
    assert.match(challengeProblem(point, { text }, "Dai opens the gate."), /prerequisite/);
  }
  const wrongOrder = "Dai opens the gate, then captures the rook.";
  assert.match(challengeProblem(point, { text: wrongOrder }, wrongOrder), /prerequisite/);
  assert.equal(challengeProblem(point, { text: "Dai captures the rook.", lines: [{ me: true, says: "Open it!" }] }, "Petra opens the gate."), "");
  assert.equal(challengeProblem(point, {}, "Dai captures the rook. Petra opens the gate."), "");
  assert.equal(challengeProblem(point, { lines: [{ says: "Dai captures the rook." }] }, "Petra opens the gate."), "");
  assert.equal(storyChallenge({ rules: "", requires: [], forbidden: [" "] }), undefined);
});

test("a rescue stays open for the endangered person, then ends when safe", () => {
  const event = { challenge: { danger: ["the winch slips"], safe: ["the harness holds"] } };
  assert.ok(immediateDanger(event, "The winch slips."));
  assert.ok(!immediateDanger(event, "The winch slips. The harness holds."));
  assert.ok(immediateDanger(event, "Ana collapses. John is safe."));
  assert.ok(immediateDanger(event, "Ana collapses, but John is safe."));
  assert.ok(immediateDanger({ challenge: { safe: ["is safe"] } }, "Ana collapses. John is safe."));
  assert.ok(!immediateDanger(event, "Ana collapses?"));
  assert.ok(!immediateDanger(event, "Ana collapses. She wakes up."));
  assert.ok(!immediateDanger(event, "If Ana collapses, help will arrive."));
  const page = { kind: "story", id: "story-course", round: 1, date: "2014-05-02", title: "The gate", text: "The gate swings open.",
    lines: Array.from({ length: 8 }, (_, i) => [{ me: true, who: "Jae Kim", says: "Move " + i }, { says: "Done " + i }]).flat() };
  const person = normalizePerson({ name: "Jae Kim", ready: true, people: [{ name: "Ana Wu" }], diary: [page] });
  const said = "*I reach for the cable.*";
  const beat = readScene({ stands: "it ends well for them", scene: [{ who: "-", says: "Ana collapses. The rope slips over the edge of the cliff." }] },
    person, said, page, { life: { story: [point] } });
  assert.equal(beat.ends, "");
  const stepped = withSceneBeat(person, { entryId: page.id, said, beat }, { date: page.date });
  assert.ok(canStepIn(stepped, stepped.diary.at(-1), page.date));
});

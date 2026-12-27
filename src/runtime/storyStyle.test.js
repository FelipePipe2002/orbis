/*! Orbis — tests, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePerson } from "./person.js";
import { styleOf, styleLabel } from "./storyStyle.js";
import { buildIdeasRequest, buildPagesRequest } from "../Game/AI/personChain.js";
import { buildEditorRequest } from "../Game/AI/personBest.js";
import { buildStoriesRequest } from "../Game/AI/personRequest.js";

const person = (storyStyle, age = 21) => normalizePerson({ name: "Jo Vale", ready: true, age, storyStyle });
const date = "2026-08-03";
const events = [{ date, hour: "noon", of: "p1", told: "A reserved seat on the 12.40 train.", happens: "The train arrives." }];
const requests = one => [
  buildIdeasRequest(one, events), buildEditorRequest(one, events), buildPagesRequest(one, events),
  buildStoriesRequest(one, { from: date, days: 1 }),
];

test("the scenario default is unchanged on old saves, unrecognised styles and unavailable choices", () => {
  const standard = person();
  assert.equal(styleLabel(standard), "Scenario default");
  for (const invalid of [undefined, "toString", "arbitrary request", ["mystery"], null]) {
    assert.deepEqual(person(invalid), standard);
  }
  for (const age of [0, 8, 17]) assert.deepEqual(person("romance", age), person("", age));
  assert.equal(styleOf(person("romance", 18)), "romance");
  assert.match(requests(person("romance"))[0].systemPrompt, /established as adults.*Fade to black/);
});

test("changing style follows this person through reload, leaves the certain event intact and reaches all four writing paths", () => {
  const before = requests(person());
  assert.match(before[1].userMessage, /one moment to laugh/);
  for (const style of ["comedy", "mystery", "everyday", "adventure", "romance"]) {
    const one = normalizePerson(JSON.parse(JSON.stringify(person(style))));
    assert.equal(styleOf(one), style);
    const prompts = requests(one);
    for (const [i, request] of prompts.entries()) {
      assert.equal(request.systemPrompt.split("[The player's choice for these pages]").length, 2);
      assert.ok(request.systemPrompt.includes(styleLabel(one)));
      assert.doesNotMatch(request.systemPrompt, /dry sense of humour|nothing is a riddle|At least half of it is warm or funny/);
      if (i < 3) assert.match(request.userMessage, /12\.40 train/);
    }
    assert.doesNotMatch(prompts[1].userMessage, /one moment to laugh/);
  }
  assert.deepEqual(requests(person()), before);
});

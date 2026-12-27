/*! Open Historia — tests for how a life is told in a scenario © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { GUIDE_MOST, normalizeLifeGuide, withLifeGuide } from "./lifeGuide.js";
import { worldWithPerson } from "./person.js";

const world = { life: { cast: {}, story: [] }, startingTimelineText: "It is the summer of the great flood.", lifeGuide: { pages: "Rain on every page.", talk: "They say \"aye\".", judge: "Boats sink.", paper: "", odd: "x" } };

test("each passage goes to those who do that thing, and to nobody else", () => {
  assert.deepEqual(Object.keys(normalizeLifeGuide(world.lifeGuide)), ["pages", "talk", "judge"]);
  assert.equal(normalizeLifeGuide({ pages: "x".repeat(GUIDE_MOST + 5) }).pages.length, GUIDE_MOST);
  assert.match(withLifeGuide("Write.", world, "personStories"), /^Write\.\n\n\[How it is in this world[^]*Rain on every page\.$/);
  assert.match(withLifeGuide("Write.", world, "personScene"), /Rain[^]*aye[^]*Boats/);
  assert.doesNotMatch(withLifeGuide("Write.", world, "personTalk"), /Rain|Boats|flood/);
  assert.match(withLifeGuide("Write.", world, "personBorn"), /\[What lies behind this day\]\nIt is the summer of the great flood\./);
  assert.equal(withLifeGuide("Write.", world, "jumpForward"), "Write.");
  assert.equal(withLifeGuide("Write.", null, "personTalk"), "Write.");
});

test("the local planner, editor and page writer get the author's page guidance exactly once", () => {
  for (const task of ["personIdeas", "personEditor", "personPages"]) {
    const prompt = withLifeGuide("Keep the appointment.", world, task);
    assert.equal(prompt.split("Rain on every page.").length, 2);
    assert.match(prompt, /^Keep the appointment\./);
    assert.doesNotMatch(prompt, /aye|Boats sink|great flood/);
  }
  for (const task of ["personLeft", "personTalk", "personBest", "personWants", "personFacts"]) {
    assert.doesNotMatch(withLifeGuide("Check.", world, task), /Rain on every page/);
  }
});

test("a life that begins on another day has another time behind it", () => {
  const life = { cast: {}, story: [], starts: [{ date: "1991-08-31", behind: "Then." }, { date: "1992-08-15", behind: "Later." }, { date: "1938-08-31", behind: "Long ago." }] };
  const begun = (date) => worldWithPerson({ life, startingTimelineText: "As its author wrote it." }, { name: "Mara" }, { date }).startingTimelineText;
  assert.deepEqual(["1991-08-31", "1992-09-01", "1940-01-01", "1930-01-01"].map(begun), ["As its author wrote it.", "Later.", "Long ago.", "As its author wrote it."]);
});

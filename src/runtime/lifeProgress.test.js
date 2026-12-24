/*! Open Historia — tests for how far the writing of a life has come © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { beginLifeProgress, endLifeProgress, lifeProgress, moveLifeProgress } from "./lifeProgress.js";

test("it goes by the steps there are, and is gone when they are done", () => {
  moveLifeProgress("skills");
  assert.equal(lifeProgress(), null, "nothing is being written");
  beginLifeProgress(["opening", "who", "skills"]);
  assert.deepEqual([lifeProgress().steps, lifeProgress().at], [["who", "skills", "opening"], "who"]);
  moveLifeProgress("story", 1, 3);
  assert.equal(lifeProgress().at, "who", "a step there is not");
  moveLifeProgress("opening");
  assert.equal(lifeProgress().at, "opening");
  endLifeProgress();
  assert.equal(lifeProgress(), null);
});

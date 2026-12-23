/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { canSpread, countsOf, fameOf, followersFrom, followersOfRole, gainedBy, offerSum } from "./fame.js";

test("a life begins as known as it is said to be", () => {
  assert.equal(fameOf(followersFrom("only to the people around them", 0.9)), "unknown");
  assert.equal(fameOf(followersFrom("in the whole country", 0.2)), "known");
  assert.equal(fameOf(followersFrom("all over the world", 0)), "star");
  assert.equal(fameOf(followersFrom("nonsense", 0.5)), "unknown");
});

test("what a post comes to goes by who follows", () => {
  const nobody = countsOf({ followers: 120, lands: "some" });
  const actor = countsOf({ followers: 2000000, lands: "some" });
  assert.ok(nobody.likes <= 5 && nobody.replies === 0, "nobody answers somebody unknown");
  assert.ok(actor.likes > 5000 && actor.replies > 100 && actor.seen > actor.likes);
  assert.ok(countsOf({ followers: 120, lands: "spread" }).likes > 2000, "unless it goes round");
  assert.ok(countsOf({ followers: 2000000, lands: "bad" }).gain < 0);
  assert.ok(countsOf({ followers: 50000000, lands: "many" }).likes < 50000000 * 0.05);
  const share = (followers) => Array.from({ length: 1000 }, (_, index) => canSpread(followers, index / 1000)).filter(Boolean).length;
  assert.ok(share(100) < 50 && share(5000000) > 150);
});

test("a deed that is talked of wins followers, most for who had few", () => {
  assert.equal(gainedBy(300000, "nobody but those who were there"), 0);
  assert.equal(gainedBy(300000, undefined), 0);
  assert.ok(gainedBy(300000, "the whole country") > 50000);
  assert.ok(gainedBy(40000000, "the whole country") / 40000000 < 0.05);
  assert.ok(gainedBy(150, "strangers all over their town, for days") < 300);
});

test("others are followed by what they are, and a paid post pays by who follows", () => {
  assert.ok(followersOfRole("President of France", 0) > followersOfRole("Schoolteacher", 1));
  assert.ok(offerSum(5000000, 800) > offerSum(100000, 800) && offerSum(100000, 800) > 0);
});

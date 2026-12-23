/*! Open Historia — tests of a leader's reply as the model writes it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/diplomaticEnvelope.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { parseDiplomaticEnvelope } from "./diplomaticEnvelope.js";

test("the day and speaker a transcript puts before a line are not part of what is said", () => {
  const said = (raw) => parseDiplomaticEnvelope(raw).reply;
  assert.equal(said("[15 July 2026] [United States]: Buenos Aires, we welcome it."), "Buenos Aires, we welcome it.");
  assert.equal(said("[14 August 2026] Brazil: Our request stems from need.\nREACTION: 👍"), "Our request stems from need.");
  assert.equal(said("[We rise.] Our answer is no."), "[We rise.] Our answer is no.");
  assert.equal(said("Two things: grain and steel."), "Two things: grain and steel.");
});

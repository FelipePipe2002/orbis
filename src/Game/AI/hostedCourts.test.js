import test from "node:test";
import assert from "node:assert/strict";
import { hostedCourts, readHostedCourts } from "./hostedCourts.js";
import { courtForPlayer, publishedCourtTurn, withCourtsTurn, PLAN_KINDS } from "../../runtime/courts.js";
import { foldJumpTool, getGameplayTool } from "./gameplaySchemas.js";
import { geminiDeclaredChars } from "./geminiAnswer.js";
import { FOLDED_SKIP_SCHEMA_BUDGET } from "./foldedSkip.js";

const start = { relations: [{ a: "Home", b: "East", score: 20 }] };
const options = { player: "Home", round: 1, to: "1998-05-02", days: 30, room: true };
const add = (from, days) => {
  assert.deepEqual([from, days], [options.to, 90]);
  return "1998-07-31";
};
const secret = "Arrange an embargo on exports of coal.";
const answer = { country: "East", wants: "Fuel", remembers: "New trade route", feels: "warmer", kind: "pressure", secret };

test("hosted courts fit the ordinary board and history request and wait when full", () => {
  for (const mode of ["jumpForward", "autoJumpForward"]) {
    const base = getGameplayTool(mode);
    assert.equal(base.schema.properties.governments, undefined);
    const full = foldJumpTool(base, { courts: true, board: true, history: true });
    assert.ok(geminiDeclaredChars([full]) <= FOLDED_SKIP_SCHEMA_BUDGET);
    assert.deepEqual(full.schema.properties.governments.items.properties.kind.enum, Object.keys(PLAN_KINDS));
  }
  assert.equal(hostedCourts(start, { ...options, room: false }), null);
  assert.equal(hostedCourts({}, options), null);
});

test("one accepted answer saves public memories separately from a private plan and ignores extra countries", () => {
  const job = hostedCourts(start, options);
  const turn = readHostedCourts(job, { governments: [{ ...answer, sees: secret }, answer, { ...answer, country: "West" }] }, add);
  const next = withCourtsTurn(start, turn, { player: "Home", date: options.to, round: 2 });
  assert.deepEqual(Object.keys(next.courts), ["East"]);
  assert.equal(next.courts.East.plans[0].text, secret);
  assert.equal(next.relations[0].score, 24);
  const seen = courtForPlayer(next, "East");
  assert.equal(seen.sees, "");
  assert.deepEqual(seen.secrets, []);
  const again = hostedCourts(next, { ...options, to: "1998-06-01" });
  assert.ok(again.block.includes("New trade route"));
  assert.ok(!again.block.includes(secret));
  assert.equal(readHostedCourts(again, { governments: [answer] }, add).minds[0].plan, undefined);
  assert.equal(readHostedCourts(job, { governments: [answer], stopDate: "1998-04-20" }, add), null);
  assert.deepEqual(readHostedCourts(job, { governments: [null, {}] }, add).minds, []);
  assert.equal(readHostedCourts(job, { governments: [answer], events: [{ description: secret }] }, add).minds[0].plan, undefined);
});

test("a due plan survives an invented, premature or removed outcome", () => {
  const world = { ...start, courts: { East: { name: "East", plans: [{ id: "s", status: "running", kind: "pressure", text: secret, endsBy: "1998-04-29" }] } } };
  const job = hostedCourts(world, options);
  const event = { title: "Coal embargo", date: "1998-04-30", id: "e" };
  const read = (...events) => readHostedCourts(job, { events, governments: [{ country: "East", outcome: event.title }] }, add);
  assert.equal(read().finished.length, 0);
  assert.equal(read({ ...event, date: "1998-04-10" }).finished.length, 0);
  assert.equal(publishedCourtTurn(read(event), []).finished.length, 0);
  assert.equal(publishedCourtTurn(read(event), [event]).finished[0].eventId, "e");
});

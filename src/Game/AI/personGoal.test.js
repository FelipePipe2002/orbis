/*! Orbis — a player's short-term goal, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { keepFieldEdits } from "../../runtime/characterEditor.js";
import { keepBack, withTakenBack } from "../../runtime/lifeBack.js";
import { GOAL_MOST, describePerson, normalizePerson, publicProfile, withDaysLived } from "../../runtime/person.js";
import { buildIdeasRequest, buildPagesRequest, chainTold, layDays, readIdeas, readPages } from "./personChain.js";
import { buildNextRequest } from "./personNext.js";
import { buildPlansRequest, buildStoriesRequest, readStories } from "./personRequest.js";
import { goalDue } from "./personVariety.js";

const goal = "Become the best shooter on my team";
const player = normalizePerson({ name: "Mira", work: "Goalkeeper", ready: true, people: [{ name: "Jules", is: "Coach" }] });
const aiming = normalizePerson({ ...player, goal });
const from = "2026-02-01";
const week = { from, days: 7, count: 5 };
const skip = { from, to: "2026-02-08", round: 2 };
const save = person => normalizePerson(JSON.parse(JSON.stringify(person)));

test("one optional, private goal survives a reload without taking a plan slot or deciding an outcome", () => {
  assert.deepEqual(save({ ...player, goal: "   Become the best\nshooter on my team  " }), aiming);
  for (const empty of [undefined, " ", null, 17, { goal }]) assert.deepEqual(save({ ...aiming, goal: empty }), player);
  assert.equal(save({ ...aiming, goal: "a".repeat(500) }).goal.length, GOAL_MOST);
  assert.deepEqual(aiming, { ...player, goal });
  assert.equal(publicProfile(aiming), publicProfile(player));
  assert.equal(describePerson(aiming), describePerson(player));
  const plans = [{ id: "a", text: "Return my library book." }];
  assert.deepEqual(buildPlansRequest({ ...aiming, plans }, week), buildPlansRequest({ ...player, plans }, week));
  const entry = { title: "After lunch", date: from, text: "The cook stacks the plates." };
  assert.deepEqual(buildNextRequest(aiming, entry, { wish: "I leave." }), buildNextRequest(player, entry, { wish: "I leave." }));
});

test("a single free hour can offer a choice without displacing a story, an action, a meeting or its preparation", () => {
  const person = normalizePerson({ ...aiming,
    agreed: [{ id: "key", day: "2026-02-10", text: "Return the key", who: "Jules" }],
    week: { hours: [{ id: "club", days: [3], part: "morning", meeting: "Strategy", what: "Review last week", with: "Jules" }] },
  });
  const beats = [
    { id: "s0", date: "2026-02-02", told: "The club announces the draw." },
    { id: "p0", date: "2026-02-03", told: "You pay the fee." },
  ];
  const laid = layDays(person, beats, week);
  assert.equal(laid.length, week.count);
  assert.deepEqual(laid.filter(one => one.of && !one.week).map(one => one.told), beats.map(one => one.told));
  assert.equal(laid.filter(one => one.week === "club").length, 1);
  assert.equal(laid.filter(one => one.dayKind === "prepare").length, 1);
  assert.equal(laid.filter(one => one.dayKind === "goal" && !one.of && !one.week).length, 1);
  assert.equal(layDays(person, beats, { ...week, count: 12 }).filter(one => one.dayKind === "goal").length, 1);
  for (const options of [{ count: 3 }, { partial: true }]) {
    const full = layDays(person, beats, { ...week, ...options });
    assert.equal(buildIdeasRequest(person, full).userMessage.includes(goal), false);
  }
});

test("only the planner sees the cue, and the next few ordinary events have other subjects", () => {
  const laid = layDays(aiming, [], week);
  const asked = buildIdeasRequest(aiming, laid);
  assert.equal(asked.userMessage.split(goal).length, 2);
  assert.equal(asked.systemPrompt.includes(goal), false);
  assert.match(asked.userMessage, /Leave the response to the player/);
  assert.equal(JSON.stringify(laid).includes(goal), false);
  const hidden = { ...aiming, trueName: "Mira Jenkins", goal: "Find a letter addressed to Jenkins" };
  assert.doesNotMatch(buildIdeasRequest(hidden, laid).userMessage, /Jenkins/);
  const events = readIdeas("1. The coach brings a spare ball to practice.", laid.filter(one => one.dayKind === "goal"), aiming);
  assert.equal(JSON.stringify(buildPagesRequest(aiming, events)).includes(goal), false);
  const pages = readPages("# 1. A chance to try\nAt the far end of the field Jules has set two bottles in front of the goal. The rest of the team is packing up for the day. “Want to stay and try a few shots?” he asks.", events, { you: aiming });
  const between = chainTold(pages).between.map(page => ({ ...page, story: page.text }));
  const after = save(withDaysLived(aiming, { between }, skip));
  assert.equal(after.goal, goal);
  assert.equal(after.diary.find(page => page.kind === "days")?.dayKind, "goal");
  assert.equal(JSON.stringify(after.diary).includes(goal), false);
  assert.equal(layDays(after, [], week).some(one => one.dayKind === "goal"), false);
  const away = Array.from({ length: 5 }, () => ({ kind: "days", text: "A separate incident." }));
  assert.equal(goalDue({ ...after, diary: [...after.diary, ...away.slice(1), { ...away[0], hidden: true }] }), false);
  assert.equal(goalDue({ ...after, diary: [...after.diary, ...away] }), true);
});

test("the single-page fallback uses the same spacing as the regular planner", () => {
  const options = { ...week, ordinary: { date: skip.to, side: "work" } };
  const person = save({ ...aiming, goal: "Have an exhibition of my own", work: "Painter" });
  assert.ok(buildStoriesRequest(person, options).userMessage.includes(person.goal));
  const lived = readStories({ days: { title: "The gallery", story: "A shopkeeper offers space for a small painting." } }, options, person);
  const after = save(withDaysLived(person, lived, skip));
  assert.equal(buildStoriesRequest(after, options).userMessage.includes(person.goal), false);
  assert.equal(buildIdeasRequest(after, layDays(after, [], week)).userMessage.includes(person.goal), false);
});

test("taking back a scene or a stretch of days never reinstates a goal the player changed or cleared", () => {
  const page = { id: "a", lines: [{ me: true, says: "Hello" }] };
  const turn = keepBack({ person: player }, { person: { ...aiming, diary: [page] } }, { page: page.id, line: 0 });
  for (const current of [aiming, save({ ...aiming, goal: "Finish my studies" }), player]) {
    const undone = withTakenBack({ ...turn, person: { ...current, diary: [page] } }, { page: page.id, line: 0 });
    assert.deepEqual(undone.person, current);
    assert.deepEqual(keepFieldEdits(aiming, current), current);
  }
});

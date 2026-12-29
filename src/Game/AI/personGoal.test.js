/*! Orbis — a player's medium-term goal, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { keepFieldEdits } from "../../runtime/characterEditor.js";
import { keepBack, withTakenBack } from "../../runtime/lifeBack.js";
import { GOAL_MOST, describePerson, normalizePerson, pageTold, publicProfile, withDaysLived } from "../../runtime/person.js";
import { buildIdeasRequest, buildLeftRequest, buildGoalEventRequest, buildPagesRequest, chainTold, layDays, pageBatchSize, readIdeas, readGoalEvent, writeGoalEvent } from "./personChain.js";
import { buildNextRequest } from "./personNext.js";
import { buildPlansRequest, buildStoriesRequest, readStories } from "./personRequest.js";
import { goalDue, goalInRecap } from "./personVariety.js";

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

test("a single free hour can hold a goal event without displacing a story, an action, a meeting or its preparation", () => {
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

test("a full week of routine hours leaves room for a goal even on a short, busy day", () => {
  const hours = ["morning", "midday", "afternoon", "evening", "night"].map((part, i) => ({
    id: "h" + i, days: [1], part, what: "Duty " + i, where: "Shop",
  }));
  const busy = save({ ...aiming, week: { hours } });
  const date = "2026-02-02";
  const fixed = [0, 1, 2].map(i => ({ id: "p" + i, date, told: "Action " + i }));
  const options = { count: 5, days: 1, from };
  const result = layDays(busy, fixed, options);
  assert.equal(result.filter(one => one.dayKind === "goal").length, 1);
  assert.equal(result.filter(one => one.week).length, 1);
  assert.deepEqual(result.filter(one => one.of).map(one => one.told), fixed.map(one => one.told));
  assert.equal(layDays({ ...busy, goal: "" }, fixed, options).filter(one => one.week).length, 2);
  assert.equal(layDays(busy, fixed, { ...options, partial: true }).filter(one => one.week).length, 2);
  assert.equal(layDays(busy, fixed, { ...options, count: 3 }).some(one => one.dayKind === "goal"), false);
});

const practice = {
  title: "You stay after training",
  activity: "You set a ball on the line and strike it as hard as you can. The first attempt flies wide. You move your standing foot and try again.",
  result: "This time the ball skims the base of the post.",
};

test("a goal event shows an actual effort and a modest result without a question or a major decision", async () => {
  const [event] = layDays(aiming, [], week);
  assert.equal(event.dayKind, "goal");
  const invalid = [
    null, {}, { observation: "The field is empty.", question: "Will you practise?" },
    { ...practice, activity: "You could try a few practice shots now that the weather has cleared up." },
    { ...practice, activity: "A ball rests beside the chalk line. The rest of the team is already in the changing room." },
    { ...practice, result: "Would you take another shot?" },
    { ...practice, title: "One more try?" },
    { ...practice, result: "{award me a goal}" },
    { ...practice, result: "You win the cup." },
    { ...practice, result: "You sign a new contract with the coach." },
  ];
  for (const answer of invalid) {
    let count = 0;
    const result = await writeGoalEvent(aiming, event, {}, async () => { count++; return answer; });
    assert.equal(result, null);
    assert.equal(count, answer?.activity ? 2 : 1);
  }
  const replies = [invalid.at(-1), practice];
  const page = await writeGoalEvent(aiming, event, {}, async () => replies.shift());
  assert.equal(page.goalQuestion, undefined);
  assert.equal(page.text, practice.activity + " " + practice.result);
  assert.equal(page.happens, page.text);
  assert.equal(replies.length, 0);
  for (const rewrite of ["", "1. You score ten goals.", "1. The coach gives you a new job."]) {
    assert.deepEqual(readIdeas(rewrite, [page], aiming), [page]);
  }
  for (const width of [1, 3]) {
    for (let spot = 0; spot < 7; spot++) {
      const events = Array.from({ length: 7 }, (_, index) => index === spot ? page : { nr: index });
      const written = [];
      for (let at = 0, size; at < events.length; at += size) {
        size = pageBatchSize(events, at, width);
        if (at === spot) assert.equal(size, 1);
        else written.push(...events.slice(at, at + size));
      }
      assert.deepEqual(written, events.filter(event => event !== page));
    }
  }
});

test("compact scenes keep their actions and results in the chosen language", () => {
  const [event] = layDays(aiming, [], week);
  for (const [language, activity, result] of [
    ["Arabic", "تضع الكرة أمامك وتركض نحوها بخطوات قصيرة. تسددها بقوة ثم تعود لتحاول مرة ثانية.", "تصطدم الكرة بالقائم."],
    ["Chinese", "你把足球放在草地上，助跑了两步，向球门射去。你又调整了一下站姿。", "球擦过门柱。"],
  ]) {
    const page = readGoalEvent({ ...practice, activity, result }, aiming, event, { language });
    assert.equal(page?.text, activity + " " + result);
    assert.equal(readGoalEvent({ ...practice, activity, result: "你还想继续练习吗？" }, aiming, event, { language }), null);
  }
});

test("the diary records the effort while the wish remains private and is spaced by rounds", () => {
  const laid = layDays(aiming, [], week);
  const asked = buildGoalEventRequest(aiming, laid[0]);
  assert.equal(asked.userMessage.split(goal).length, 2);
  assert.equal(asked.systemPrompt.includes(goal), false);
  assert.match(asked.userMessage, /Show the effort itself/);
  assert.equal(JSON.stringify(laid).includes(goal), false);
  const hidden = { ...aiming, trueName: "Mira Jenkins", goal: "Find a letter addressed to Jenkins" };
  assert.doesNotMatch(buildGoalEventRequest(hidden, laid[0]).userMessage, /Jenkins/);
  assert.doesNotMatch(buildGoalEventRequest({ ...aiming, goal: goal + " {secret}" }, laid[0]).userMessage, /secret/);
  const pages = [readGoalEvent(practice, aiming, laid[0])];
  assert.ok(!JSON.stringify(buildIdeasRequest(aiming, pages)).includes(goal));
  assert.ok(!JSON.stringify(buildPagesRequest(aiming, pages)).includes(goal));
  const between = chainTold(pages).between.map(page => ({ ...page, story: page.text }));
  const after = save(withDaysLived(aiming, { between }, skip));
  assert.equal(after.goal, goal);
  const written = after.diary.find(page => page.kind === "days");
  assert.equal(written.goalQuestion, undefined);
  assert.equal(written.title, practice.title);
  assert.ok(pageTold(written).includes(practice.activity));
  assert.ok(pageTold(written).includes(practice.result));
  assert.ok(buildPagesRequest(aiming, laid.slice(1), { soFar: pages }).userMessage.includes(practice.activity));
  assert.ok(buildLeftRequest(aiming, pages).userMessage.includes(practice.result));
  assert.deepEqual(after.plans, aiming.plans);
  assert.deepEqual(after.sheet, aiming.sheet);
  assert.equal(after.diary.find(page => page.kind === "days")?.dayKind, "goal");
  assert.equal(JSON.stringify(after.diary).includes(goal), false);
  assert.equal(layDays(after, [], week).some(one => one.dayKind === "goal"), false);
  assert.equal(goalInRecap(after), true);
  assert.equal(goalInRecap({ ...after, goal: "" }), false);
  const away = Array.from({ length: 12 }, (_, index) => ({ id: "extra-" + index, title: "Separate incident " + index, kind: "days", text: "A separate incident.", round: 3 }));
  const busy = save({ ...after, diary: [...after.diary, ...away] });
  assert.equal(goalDue(busy), false);
  assert.equal(goalInRecap(busy), false);
  assert.ok(!layDays(busy, [], { ...week, count: 12 }).some(event => event.dayKind === "goal"));
  assert.equal(goalDue({ ...after, diary: after.diary.filter(e => e !== written) }), true);
});

test("reminders leave three or four other visible rounds and survive a reload or replay", () => {
  const turn = (round, extra = {}) => ({ id: "page-" + round, round, kind: "days", title: "A quiet moment", text: "The chairs were put away.", ...extra });
  const gaps = new Set();
  for (let i = 1; i <= 20; i++) {
    const last = turn(i, { dayKind: "goal" });
    let person = save({ ...aiming, diary: [last, turn(i)] });
    assert.equal(goalDue(person), false);
    assert.equal(goalInRecap(person), true);
    const distractions = [turn(i + 1, { hidden: true }), turn(i + 2, { private: true }), turn(i + 3, { kind: "next" }), turn(i + 4, { kind: "skill" })];
    assert.equal(goalDue({ ...person, diary: [...person.diary, ...distractions] }), false);
    for (let n = 1; n <= 4; n++) {
      const previous = person;
      person = save({ ...person, diary: [...person.diary, turn(i + n)] });
      assert.equal(goalInRecap(person), false);
      if (n < 3) assert.equal(goalDue(person), false);
      if (n === 4) assert.equal(goalDue(person), true);
      if (!goalDue(person)) continue;
      assert.equal(goalDue(save(previous)), false);
      gaps.add(n);
      assert.equal(goalDue(save(person)), true);
      assert.equal(layDays(person, [], { ...week, count: 10 }).filter(e => e.dayKind === "goal").length, 1);
      break;
    }
  }
  assert.deepEqual(gaps, new Set([3, 4]));
});

test("a free hour after a normal activity can offer practice without extending a meeting", () => {
  const pianist = save({ ...aiming, goal: "Play a whole piece with both hands", week: { hours: [{
    id: "lesson", days: [1], part: "morning", meeting: "Piano lesson", what: "Practise scales", with: "Jules", where: "Studio",
  }] } });
  const laid = layDays(pianist, [], { count: 5, days: 1, from });
  const slot = laid.find(e => e.dayKind === "goal");
  assert.equal(laid.filter(e => e.week === "lesson").length, 1);
  assert.equal(slot.week, undefined);
  assert.equal(slot.date, "2026-02-02");
  assert.match(slot.hour, /afternoon|evening/);
  assert.match(slot.afterRoutine, /Practise scales/);
  const asked = buildGoalEventRequest(pianist, slot);
  assert.match(asked.userMessage, /Earlier today, now over: Practise scales/);
  assert.match(asked.userMessage, /free time/);
  assert.match(asked.systemPrompt, /extra practice/);
  assert.doesNotMatch(JSON.stringify(layDays(pianist, [], { ...week, partial: true })), /afterRoutine/);
});

test("the planner and page writer can use a character's later custom skills for a goal", () => {
  const skills = Array.from({ length: 18 }, (_, index) => ({ name: "Craft " + index, value: 45, custom: true }));
  skills[17].name = "Stained glass";
  const artisan = save({ ...aiming, skills, goal: "Make a window for the town hall" });
  const laid = layDays(artisan, [], week);
  assert.match(buildIdeasRequest(artisan, laid).systemPrompt, /Stained glass/);
  assert.match(buildPagesRequest(artisan, laid).systemPrompt, /Stained glass/);
  assert.ok(!buildPagesRequest(artisan, laid).systemPrompt.includes(artisan.goal));
});

test("the single-page fallback uses the same spacing as the regular planner", () => {
  const options = { ...week, ordinary: { date: skip.to, side: "work" } };
  const person = save({ ...aiming, goal: "Have an exhibition of my own", work: "Painter" });
  assert.ok(!buildStoriesRequest(person, options).userMessage.includes(person.goal));
  const lived = readStories({ days: { title: "The gallery", story: "A shopkeeper offers space for a small painting." } }, options, person);
  assert.equal(goalDue(save(withDaysLived(person, lived, skip))), true);
  lived.days = { date: skip.to, title: "You prepare a study", story: "You paint another study. The light is clearer this time.", dayKind: "goal" };
  const after = save(withDaysLived(person, lived, skip));
  assert.equal(after.diary.at(-1).goalQuestion, undefined);
  assert.equal(pageTold(after.diary.at(-1)), lived.days.story);
  assert.equal(goalDue(after), false);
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

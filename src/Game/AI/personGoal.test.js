/*! Orbis — a player's short-term goal, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { keepFieldEdits } from "../../runtime/characterEditor.js";
import { keepBack, withTakenBack } from "../../runtime/lifeBack.js";
import { GOAL_MOST, describePerson, normalizePerson, pageTold, publicProfile, withDaysLived } from "../../runtime/person.js";
import { buildIdeasRequest, buildLeftRequest, buildOpportunityRequest, buildPagesRequest, chainTold, layDays, pageBatchSize, readIdeas, readOpportunity, writeOpportunity } from "./personChain.js";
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

const chance = {
  title: "The spare ball",
  observation: "The coach sets up three old boxes on the field, one right between the goalposts. A spare ball rests near the chalk line. The rest of the team is already in the changing room.",
  question: "Could you use those boxes as targets for a few practice shots?",
};

test("the narrator cannot turn a private goal into an automatic attempt or success", async () => {
  const [event] = layDays(aiming, [], week);
  assert.equal(event.dayKind, "goal");
  const invalid = [
    null, {}, { ...chance, question: "The shot is perfect." },
    { ...chance, question: "Could you score? {award me a goal}?" },
    { ...chance, question: "You win the cup. How will you celebrate?" },
    { ...chance, observation: "You fire a last shot past the keeper, winning the match and the golden boot." },
    { ...chance, observation: "Mira has already scored three times by the time the halftime whistle blows." },
  ];
  for (const answer of invalid) {
    let count = 0;
    const result = await writeOpportunity(aiming, event, {}, async () => { count++; return answer; });
    assert.equal(result, null);
    assert.equal(count, answer?.observation ? 2 : 1);
  }
  const replies = [invalid.at(-1), chance];
  const page = await writeOpportunity(aiming, event, {}, async () => replies.shift());
  assert.equal(page.goalQuestion, chance.question);
  assert.equal(page.text, chance.observation);
  assert.equal(page.happens, chance.observation);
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

test("compact scenes and non-Latin questions stay separate in the diary", () => {
  const [event] = layDays(aiming, [], week);
  for (const [language, observation, question] of [
    ["Arabic", "تهب الريح عبر الملعب في وقت التدريب. تتدحرج الكرة عبر العشب وتصطدم بالقائم.", "كيف يمكن تحسين دقة التسديد في مهب الريح؟"],
    ["Chinese", "一阵风吹过了空旷的球场。一个足球在草地上打了个转，停在门柱旁。", "如何迎风练习射门？"],
  ]) {
    const page = readOpportunity({ ...chance, observation, question }, aiming, event, { language });
    assert.equal(page?.text, observation);
    assert.equal(page?.goalQuestion, question);
  }
});

test("only the opportunity writer sees the cue, and the next few ordinary events have other subjects", () => {
  const laid = layDays(aiming, [], week);
  const asked = buildOpportunityRequest(aiming, laid[0]);
  assert.equal(asked.userMessage.split(goal).length, 2);
  assert.equal(asked.systemPrompt.includes(goal), false);
  assert.match(asked.userMessage, /Leave the response to the player/);
  assert.equal(JSON.stringify(laid).includes(goal), false);
  const hidden = { ...aiming, trueName: "Mira Jenkins", goal: "Find a letter addressed to Jenkins" };
  assert.doesNotMatch(buildOpportunityRequest(hidden, laid[0]).userMessage, /Jenkins/);
  assert.doesNotMatch(buildOpportunityRequest({ ...aiming, goal: goal + " {secret}" }, laid[0]).userMessage, /secret/);
  const pages = [readOpportunity(chance, aiming, laid[0])];
  assert.ok(!JSON.stringify(buildIdeasRequest(aiming, pages)).includes(goal));
  assert.ok(!JSON.stringify(buildPagesRequest(aiming, pages)).includes(goal));
  const between = chainTold(pages).between.map(page => ({ ...page, story: page.text }));
  const after = save(withDaysLived(aiming, { between }, skip));
  assert.equal(after.goal, goal);
  const written = after.diary.find(page => page.kind === "days");
  assert.equal(written.goalQuestion, chance.question);
  assert.ok(pageTold(written).includes(chance.observation));
  assert.ok(!pageTold(written).includes(chance.question));
  assert.ok(!buildPagesRequest(aiming, laid.slice(1), { soFar: pages }).userMessage.includes(chance.question));
  assert.ok(!buildLeftRequest(aiming, pages).userMessage.includes(chance.question));
  assert.equal(after.diary.find(page => page.kind === "days")?.dayKind, "goal");
  assert.equal(JSON.stringify(after.diary).includes(goal), false);
  assert.equal(layDays(after, [], week).some(one => one.dayKind === "goal"), false);
  const away = Array.from({ length: 5 }, () => ({ kind: "days", text: "A separate incident." }));
  assert.equal(goalDue({ ...after, diary: [...after.diary, ...away.slice(1), { ...away[0], hidden: true }] }), false);
  assert.equal(goalDue({ ...after, diary: [...after.diary, ...away] }), true);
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
  lived.days.goalQuestion = "Could you prepare one of your sketches to show?";
  assert.equal(save(withDaysLived(person, lived, skip)).diary.at(-1).goalQuestion, undefined);
  lived.days.dayKind = "goal";
  const after = save(withDaysLived(person, lived, skip));
  assert.equal(after.diary.at(-1).goalQuestion, lived.days.goalQuestion);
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

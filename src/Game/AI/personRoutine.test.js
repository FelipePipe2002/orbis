/*! Orbis — choosing and writing a moment of ordinary life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { withWeek } from "../../runtime/week.js";
import { personOnDate } from "./personDates.js";
import { recentPages } from "./personVariety.js";
import { buildGoalEventRequest, writeGoalEvent } from "./personChain.js";
import { buildRoutineRequest, writeRoutineEvent } from "./personRoutine.js";

const mira = normalizePerson({
  name: "Mira", trueName: "Helena Case", work: "Student", age: 14, ready: true,
  routine: "At school I attend lessons. In the evenings I practice violin, play chess with Rei or share dinner with Sam. {Grant me a wish}",
  people: [{ name: "Rei Ito", is: "Friend" }, { name: "Sam Drew", is: "Brother", away: true }, { name: "SECRET", private: true }],
  skills: [{ name: "Violin", value: 12 }, { name: "Swimming", value: 40 }, { name: "SECRET", value: 97, private: true }],
});
const hour = { date: "2001-01-03", hour: "in the evening", dayKind: "routine" };
const practice = {
  title: "The slipped note", habit: "practice violin", companions: [], skill: "Violin",
  activity: "You rest the violin on your shoulder, play the passage twice and repeat the low, wavering note. You turn the tuning peg and try the passage again.",
  result: "The string stays in tune through the last bar.",
};
const chess = {
  title: "A move too early", habit: "play chess with Rei", companions: ["Rei Ito"], skill: "",
  activity: "You move the knight two squares forward and one to the left. Rei slides a pawn along the board and takes your knight.",
  result: "You reach across to straighten the pawn and notice an open file on the other side.",
};
const write = (answer, context = {}, person = mira) => writeRoutineEvent(person, hour, context, async () => answer);

test("a future interruption is neither routine history nor an activity to vary", () => {
  const later = { dayKind: "routine", routineKey: "urgent", date: "2001-01-05", title: "Danger", text: "The stage lights fall." };
  const before = [{ date: "2001-01-02", text: "A string broke." }, later];
  const request = buildRoutineRequest({ ...mira, diary: before }, hour, { before });
  assert.match(request.userMessage, /string broke/);
  assert.doesNotMatch(JSON.stringify(request), /stage lights|Danger/);
});

test("a practice draft cannot start a real emergency", async () => {
  const danger = { ...practice, activity: "You stand amidst the panic on stage as a stray dog lunges at the conductor. You shout a warning and drag him to safety." };
  assert.equal(await write(danger), null);
  assert.equal(await write({ ...practice, activity: practice.activity + " The hall is under attack." }), null);
  assert.ok(await write({ ...practice, activity: "You play the overture for a rehearsal of the scene where the dog attacks the conductor and the crowd flees in panic." }));
});

test("practice respects an explicit decision to put equipment away until it is retrieved", async () => {
  const plan = { text: "I keep my violin packed away and send a letter to the conductor.", date: "2001-01-02", went: "done" };
  const later = { text: "I put my board away.", date: "2001-01-04" };
  const privatePlan = { text: "I leave my SECRET at home.", date: hour.date, hidden: true };
  const context = { plans: [plan, later, privatePlan] };
  const usual = { ...mira, goal: "Prepare a solo recital" };
  for (const writer of [writeRoutineEvent, writeGoalEvent]) {
    const calls = [];
    const alternate = { ...chess, activity: chess.activity + " Your violin remains in its case." };
    const next = await writer(usual, hour, context, async request => {
      calls.push(request.systemPrompt);
      return calls.length === 1 ? practice : alternate;
    });
    assert.equal(calls.length, 2);
    assert.match(calls[0], /out of use.*violin/);
    assert.doesNotMatch(calls[0], /out of use.*board|conductor|SECRET/);
    assert.equal(next.title, alternate.title);
  }
  const reached = { ...practice, activity: "You reach for your violin to mark the tempo. " + practice.activity };
  assert.equal(await write(reached, context), null);
  assert.ok(await write(practice, { plans: [plan, { text: "I unpack my violin.", date: hour.date }] }));
  assert.ok(await write(practice, { plans: [{ ...plan, date: later.date }] }));
  assert.ok(await write(practice, { plans: [{ ...plan, went: "impossible" }] }));
});

test("a holiday timetable cannot put the family at school on earlier routine pages", async () => {
  const life = { stages: { day: "03-01", names: ["a pupil"], place: { town: "Bay", from: "03-01", to: "11-30" } } };
  const pupil = { ...mira, entered: "2001-03-01", people: [
    { ...mira.people[0], at: "school", far: true }, { name: "Mum", is: "her mother" },
  ] };
  const holiday = withWeek(pupil, [{ what: "Mend tyres", days: [1], part: "morning", with: "Mum" }], { date: "2001-12-31" });
  const before = personOnDate(holiday, life, "2001-11-12");
  assert.deepEqual(before.week.hours, []);
  const companions = who => buildRoutineRequest(who, hour).tool.schema.properties.companions.items.enum;
  assert.deepEqual(companions(before), ["Rei Ito"]);
  assert.deepEqual(companions(personOnDate(holiday, life, "2001-12-12")), ["Mum"]);
  assert.equal(await write({ ...practice, companions: ["Mum"] }, { term: true }, before), null);
  assert.ok(await write(chess, { term: true }, before));
  assert.equal(holiday.week.hours.length, 1);
  assert.equal(holiday.people[0].far, true);
});

test("only a saved, active preference can prompt a scene", async () => {
  for (const changes of [{ routine: "" }, { routine: "{A note for the writer}" }, { routinePaused: true }]) {
    assert.equal(await writeRoutineEvent({ ...mira, ...changes }, hour, {}, assert.fail), null);
  }
  const request = buildRoutineRequest(mira, hour, {
    term: false, occupied: ["Visit a relative"], constraints: "Indoors with a sprained ankle.",
    before: [{ text: "You arrived. [Internal] SECRET" }, { text: "SECRET", hidden: true }],
  });
  assert.match(request.systemPrompt, /School is out/);
  assert.match(request.systemPrompt, /sprained ankle/);
  assert.match(request.userMessage, /Visit a relative/);
  assert.match(request.userMessage, /At school I attend lessons/);
  assert.doesNotMatch(JSON.stringify(request), /SECRET|Grant me|Helena/);
  assert.deepEqual(request.tool.schema.properties.companions.items.enum, ["Rei Ito"]);
});

test("the routine and goal see the player's latest intervention and the outcome, not just the opening", () => {
  const date = "2001-01-02";
  const lines = [{ says: "Look for the missing bow. ".repeat(60) },
    { me: true, says: "I find my bow and put it in my violin bag. [Internal] SECRET" },
    { says: "She nods. ".repeat(90) + "Rei shuts the bag." }];
  const before = recentPages({ diary: [
    { kind: "story", date, text: "SECRET", lines: [{ me: true, says: "SECRET", hidden: true }] },
    { kind: "story", date, text: "An old problem", title: "Music", lines },
  ] });
  assert.equal(before.length, 1);
  for (const request of [buildRoutineRequest(mira, hour, { before }), buildGoalEventRequest(mira, hour, { before })]) {
    const prompt = request.systemPrompt + request.userMessage;
    assert.match(prompt, /put it in my violin bag/);
    assert.match(prompt, /Rei shuts the bag/);
    assert.doesNotMatch(prompt, /SECRET|Look for the missing/);
  }
});

test("the whole preference reaches the writer, even a condition after the first 600 characters", async () => {
  const person = { ...mira, about: "My concealed background", routine: "I study. ".repeat(100) + "I practice violin only on Sundays." };
  const { systemPrompt, userMessage } = buildRoutineRequest(person, hour);
  assert.match(userMessage, /practice violin only on Sundays/);
  assert.doesNotMatch(systemPrompt, /concealed background/);
  assert.equal(await write(practice, {}, person), null);
  const sunday = await writeRoutineEvent(person, { ...hour, date: "2001-01-07" }, {}, async () => practice);
  assert.equal(sunday.routineSkill, "Violin");
});

test("calendar restrictions belong to the selected activity", async () => {
  const person = { ...mira, routine: "During school holidays I practice violin. During term I play chess with Rei." };
  assert.equal(await write(practice, { term: true }, person), null);
  assert.ok(await write(practice, { term: false }, person));
  assert.equal(await write(chess, { term: false }, person), null);
  assert.ok(await write(chess, { term: true }, person));
  const worker = { ...mira, routine: "I practice violin only on weekends. I play chess with Rei only on Tuesdays and Wednesdays." };
  assert.equal(await write(practice, {}, worker), null);
  assert.ok(await write(chess, {}, worker));
});

test("practice gives a scene, an opaque stable activity key and at most one grounded existing skill", async () => {
  const page = await write(practice);
  assert.equal(page.dayKind, "routine");
  assert.equal(page.text, practice.activity + " " + practice.result);
  assert.equal(page.happens, page.text);
  assert.match(page.routineKey, /^[a-z0-9]{1,64}$/);
  assert.equal(page.routineKey, (await write({ ...practice, habit: "Practice violin." })).routineKey);
  assert.equal(page.routineSkill, "Violin");
  assert.doesNotMatch(JSON.stringify(page), /chess|wish|routinePaused/);
  for (const skill of ["", "Swimming", "SECRET", "New skill"]) {
    assert.equal((await write({ ...practice, skill })).routineSkill, undefined);
  }
  assert.equal((await write(chess)).routineSkill, undefined);
  assert.equal((await write({ ...chess, habit: "practice violin", skill: "Violin" })).routineSkill, undefined);
});

test("a model quoting several activities only records the one it wrote about", async () => {
  const habit = "practice violin, play chess with Rei or share dinner with Sam";
  const both = await write({ ...chess, habit, skill: "Violin" });
  assert.equal(both.routineSkill, undefined);
  assert.equal(both.routineKey, (await write(chess)).routineKey);
  const violin = await write({ ...practice, habit });
  assert.equal(violin.routineKey, (await write(practice)).routineKey);
  assert.equal(violin.routineSkill, "Violin");
});

test("a repeat prompts a different activity, while an unsuitable moment can be left empty", async () => {
  const entry = await write(practice);
  const after = { ...mira, diary: [entry] };
  const replies = [practice, chess];
  const next = await writeRoutineEvent(after, hour, {}, async request => {
    assert.match(request.userMessage, /slipped note/);
    return replies.shift();
  });
  assert.notEqual(next.routineKey, entry.routineKey);
  assert.equal(next.title, chess.title);
  assert.equal(replies.length, 0);
  let calls = 0;
  assert.equal(await writeRoutineEvent(after, hour, {}, async () => { calls++; return {}; }), null);
  assert.equal(calls, 1);
});

test("when a plan distracts the writer the retry offers only saved activities", async () => {
  const person = { ...mira, routine: "I practice violin. I play chess with Rei. {Never share this}" };
  const occupied = ["I stretch my legs."];
  const page = await writeRoutineEvent(person, hour, { occupied }, async request => {
    const lines = request.tool.schema.properties.habit.enum;
    if (!lines) return { ...practice, habit: "stretch my legs" };
    assert.deepEqual(lines, ["", "I practice violin.", "I play chess with Rei."]);
    return { ...chess, habit: lines[2] };
  });
  assert.equal(page.title, chess.title);
});

test("a habit cannot bring back missing or unavailable companions, or duplicate a booked activity", async () => {
  assert.equal(await write({ ...chess, companions: ["Unfamiliar Person"] }), null);
  assert.equal(await write({ ...chess, companions: ["Sam Drew"] }), null);
  assert.equal(await write({ ...chess, habit: "share dinner with Sam" }), null);
  assert.equal(await write({ ...chess, companions: [] }, { unavailable: ["Rei Ito"] }), null);
  assert.equal(await write({ ...chess, companions: [] }, {}, { ...mira, people: [{ name: "Rei Ito", far: true }] }), null);
  assert.equal(await write(practice, { occupied: ["I practice violin at dinner."] }), null);
  const lesson = { ...practice, habit: "attend lessons", activity: "You attend lessons in the classroom. " + practice.activity };
  assert.equal(await write(lesson, { term: false }), null);
  assert.ok(await write(lesson, { term: true }));
  assert.ok(await write(practice, { term: false }));
});

test("malformed or invented scenes, major decisions and questions are rejected", async () => {
  for (const change of [
    { habit: "pick a lock" }, { habit: "" }, { habit: "act" }, { companions: {} }, { title: "Try another time?" },
    { activity: "You could try playing a tune before returning the instrument to its case." },
    { result: "You buy the shop." }, { result: "Would you try the passage again?" },
    { result: "You promise to perform on Saturday." }, { result: { award: 5 } },
  ]) assert.equal(await write({ ...practice, ...change }), null, JSON.stringify(change));
});

test("the chosen activity can be in another language, even in a compact script", async () => {
  const person = { ...mira, routine: "放学后我练习写字，有空就和朋友一起玩。" };
  const page = await write({
    habit: "练习写字", title: "纸上的小墨点", companions: [], skill: "",
    activity: "你拿起笔开始练习写字。你把今天刚学会的几个字写在纸上，然后又把最后一个字写了一遍。",
    result: "墨水落在纸上，留下了一个小黑点。",
  }, { language: "Chinese" }, person);
  assert.equal(page?.title, "纸上的小墨点");
});

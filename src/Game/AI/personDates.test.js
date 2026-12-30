/*! Open Historia — tests for dates inside a round. AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, withDaysLived } from "../../runtime/person.js";
import { isFar } from "../../runtime/lifeWorld.js";
import { beatsOf, buildIdeasRequest, buildPagesRequest, layDays, readIdeas, readPages } from "./personChain.js";
import { buildPlansRequest, dayName, readPlans } from "./personRequest.js";
import { buildSaidRequest, buildTalkRequest } from "./personTalk.js";
import { calendarChanges, personOnDate, todayForTalk } from "./personDates.js";

const life = {
  stages: { day: "03-01", names: ["an apprentice", "a journeyman"], after: "a master",
    place: { town: "Bay", from: "03-01", to: "11-30" } },
  points: [{ date: "2024-03-01", truth: "the hidden chart" }],
};
const from = "2024-02-29", date = "2024-03-02";
const pupil = normalizePerson({ ready: true, name: "Jo Cook", born: "2006-03-02", age: 17, entered: "2023-03-01",
  town: "Vale", lives: "by the orchard", plans: [{ id: "a", text: "I check the rota." }],
  people: [{ name: "Fran", is: "a friend", talk: [{ date: from, me: true, text: "How old am I?" },
    { date: from, me: false, text: "You are seventeen, an apprentice." }] }] });

test("a story on the day of a change of residence has no spare hours for extra visits", () => {
  const trip = [{ id: "s0", date, told: "The train leaves home and arrives at school." }];
  const from = "2024-03-01";
  const result = layDays(pupil, trip, { from, days: 1, count: 5, changesPlace: day => day === date });
  assert.deepEqual(result.map(o => o.of), ["s0"]);
  assert.ok(layDays(pupil, trip, { from, days: 1, count: 5 }).length > 1);
});

test("the judge, outline and next page receive a completed rescue even with a full world summary", () => {
  const context = { from, days: 2, facts: "An earlier account. ".repeat(100), resolved: "Fran is safe at home after the rescue." };
  const events = [{ date, happens: "Jo goes to check on Fran." }];
  for (const request of [buildPlansRequest(pupil, context), buildIdeasRequest(pupil, events, context), buildPagesRequest(pupil, events, context)]) {
    assert.match(request.systemPrompt, /Fran is safe at home after the rescue/);
    assert.match(request.systemPrompt, /If an action is too late/);
  }
  assert.doesNotMatch(buildPlansRequest(pupil, { from, days: 2 }).systemPrompt, /Already finished before/);
});

test("the first day stays selectable while the referee sees the actual changes after the leap day", () => {
  const calendar = calendarChanges(pupil, { life, from, to: date });
  const plan = buildPlansRequest(pupil, { asOf: from, from: "2024-02-28", days: 3, calendar });
  assert.match(plan.systemPrompt, /29 February/);
  assert.match(plan.userMessage, /2024-03-01 onward, Jo Cook is 17 years old, a journeyman, Bay/);
  assert.match(plan.userMessage, /2024-03-02 onward, Jo Cook is 18 years old/);
  assert.equal(plan.tool.schema.properties.plan1.properties.day.enum[0], dayName(from));
  assert.doesNotMatch(calendar, /hidden chart/);
  assert.doesNotMatch(calendarChanges(pupil, { life, from, to: "2024-03-01" }), /18 years old/);
  assert.equal(calendarChanges(pupil, { life, from, to: from }), "");
});

test("each page uses its date for age and term without moving the player early", () => {
  const page = (day) => buildPagesRequest(personOnDate(pupil, life, day), [{ date: day, happens: "The rota is torn." }], { from: day }).systemPrompt;
  assert.match(page(from), /17 years old.*by the orchard/);
  assert.match(page("2024-03-01"), /17 years old.*Bay/);
  assert.match(page(date), /18 years old.*Bay/);
  assert.equal(pupil.age, 17);
  assert.ok(!pupil.term);
});

test("a plan for the player's birthday stays on the calendar date despite an early answer or a competing event", () => {
  const player = { ...pupil, born: "1980-03-16", plans: [
    { id: "a", text: "I go shopping." },
    { id: "b", text: "On my twelfth birthday in March I save a piece of cake and ask what Fran wanted to say before we were interrupted." },
  ] };
  const context = { from: "1992-02-18", days: 74, attend: [{ id: "concert", title: "The concert", date: "1992-03-14" }] };
  const fields = buildPlansRequest(player, context).tool.schema.properties.plan2.properties;
  assert.deepEqual(fields.day.enum, ["Monday 16 March"]);
  assert.match(fields.comes.description, /Monday 16 March/);
  assert.equal(fields.when, undefined);
  const { plans } = readPlans({ plan1: { day: "16 March", comes: "A new pair of shoes." },
    plan2: { day: "Saturday 14 March", is_at: fields.is_at.enum[1], comes: "Fran shares the cake." } }, player, context);
  assert.deepEqual(plans.map(plan => plan.date), ["1992-03-16", "1992-03-16"]);
  assert.equal(plans[1].at, undefined);
  assert.equal(player.plans[1].day, undefined);
});

test("a named date inside the turn wins over a contradictory postponement", () => {
  const person = { ...pupil, plans: [{ id: "a", text: "On 14 June, at the fair, I thank Fran." }] };
  const context = { from: "1992-06-04", days: 23, attend: [{ id: "fair", title: "The fair", date: "1992-06-14" }] };
  const fields = buildPlansRequest(person, context).tool.schema.properties.plan1.properties;
  assert.deepEqual(fields.day.enum, ["Sunday 14 June"]);
  const later = "only later: it is tied to a day, a feast or an event that comes after the last of these days";
  const answer = { plan1: { when: later, is_at: fields.is_at.enum[1], comes: "Fran accepts the thanks.", went: "done" } };
  const [plan] = readPlans(answer, person, context).plans;
  assert.equal(plan.date, "1992-06-14");
  assert.equal(plan.at, "fair");
  assert.equal(readPlans(answer, person, { ...context, days: 3 }).plans[0].later, true);
  person.plans[0].text = "On January 3rd I take the train.";
  assert.equal(readPlans(answer, person, { from: "2024-12-28", days: 12 }).plans[0].date, "2025-01-03");
});

test("a calendar day outranks a plausible but early story, while the break and preparations retain their windows", () => {
  const life = { country: "United Kingdom", stages: { day: "09-01" },
    scenes: [{ skip: ["12-19", "01-05"] }, { skip: ["12-19", "01-05"] }] };
  const context = { life, from: "1992-12-17", days: 8, attend: [
    { id: "leave", title: "The holidays begin", date: "1992-12-19", where: "School" },
    { id: "meal", title: "Lunch", date: "1992-12-25", where: "School" },
  ] };
  const person = { ...pupil, plans: [
    { id: "a", text: "On Christmas morning I take a card to the hospital wing." },
    { id: "b", text: "During Christmas break I say goodbye at school." },
    { id: "c", text: "Before Christmas I prepare a present." },
  ] };
  const fields = buildPlansRequest(person, context).tool.schema.properties;
  const [on, during, before] = [1, 2, 3].map(i => fields["plan" + i].properties);
  assert.deepEqual(on.day.enum, [dayName("1992-12-25")]);
  assert.deepEqual(during.day.enum.slice(0, 2), [dayName("1992-12-19"), dayName("1992-12-20")]);
  assert.equal(before.day.enum.at(-1), dayName("1992-12-24"));
  assert.doesNotMatch(on.is_at.enum.join(" "), /holidays begin/);
  assert.doesNotMatch(before.is_at.enum.join(" "), /Lunch/);
  const [none, leave, meal] = during.is_at.enum;
  const plans = readPlans({
    plan1: { day: dayName("1992-12-19"), is_at: leave, comes: "The card rests beside the bed.", went: "done" },
    plan2: { day: dayName("1992-12-21"), is_at: leave, comes: "My friends leave.", went: "done" },
    plan3: { day: dayName("1992-12-25"), is_at: meal, comes: "The parcel is wrapped.", went: "done" },
  }, person, context).plans;
  assert.deepEqual(plans.map(plan => [plan.date, plan.at]), [
    ["1992-12-25", undefined], ["1992-12-19", "leave"], ["1992-12-24", undefined],
  ]);
  const visit = { ...person, plans: [person.plans[0]] };
  const short = { ...context, days: 6 };
  assert.deepEqual(readPlans({ plan1: { comes: "A visit.", is_at: none } }, visit, short).plans, [{ id: "a", later: true }]);
  assert.equal(readPlans({ plan1: { comes: "A visit.", is_at: none } }, visit, { ...context, from: "1992-12-23", days: 2 }).plans[0].date, "1992-12-25");
});

test("a calendar interval never spills into unrelated events when a long turn spreads duplicate dates", () => {
  const life = { calendar: { breaks: [{ name: "Workshop shutdown", from: "06-28", to: "07-03" }] } };
  const person = { ...pupil, plans: ["a", "b"].map(id => ({ id, text: "During the workshop shutdown I visit Fran." })) };
  const one = { day: dayName("2026-06-29"), comes: "We meet.", went: "done" };
  const context = { life, from: "2026-04-01", days: 150 };
  assert.deepEqual(readPlans({ plan1: one, plan2: one }, person, context).plans.map(plan => plan.date), ["2026-06-29", "2026-06-29"]);
});

test("a future birthday plan waits through a shorter turn, then runs once", () => {
  const player = { ...pupil, plans: [{ id: "a", text: "I share the cake on my 18th birthday." }] };
  const first = { from: "2024-02-27", days: 3 };
  const fields = buildPlansRequest(player, first).tool.schema.properties.plan1.properties;
  assert.equal(fields.when.enum.length, 1);
  assert.equal(fields.comes, undefined);
  const answer = { plan1: { when: "in these days", day: "28 February", went: "done", comes: "Fran eats the cake." },
    after: { home: "moved", home_now: "At the bakery" } };
  const early = readPlans(answer, player, first);
  assert.deepEqual(early.plans, [{ id: "a", later: true }]);
  assert.deepEqual(early.after, {});
  const next = withDaysLived(player, { ...early, plans: early.plans.filter(item => !item.later) }, { ...first, to: "2024-03-01" });
  assert.equal(next.plans.length, 1);
  const due = readPlans(answer, next, { from: "2024-03-01", days: 1 });
  assert.equal(due.plans[0].date, date);
  assert.equal(withDaysLived(next, due, { from: "2024-03-01", to: date }).plans.length, 0);
});

test("own birthdays follow age changes across New Year, leap days and same-day turns", () => {
  const day = (text, born, from, days, extra) => readPlans({ plan1: { day: "1 January", comes: "The cake arrives." } },
    { ...pupil, born, plans: [{ id: "a", text, ...extra }] }, { from, days }).plans[0];
  assert.equal(day("On my birthday I bake.", "2000-01-05", "2024-12-30", 10).date, "2025-01-05");
  assert.equal(day("On 5 January, my twenty-fifth birthday, I bake.", "2000-01-05", "2024-12-30", 10).date, "2025-01-05");
  assert.equal(day("On my birthday I bake.", "2000-02-29", "2025-02-27", 4).date, "2025-03-01");
  assert.equal(day("On my birthday I bake.", "2000-02-29", "2024-02-29", 0.2).date, "2024-02-29");
  assert.equal(day("On my twenty-first birthday I bake.", "2000-02-29", "2020-02-27", 4).later, true);
  assert.equal(day("On my birthday I bake.", "2000-01-05", "2024-12-30", 10, { day: "2025-01-06" }).date, "2025-01-06");
  for (const text of [
    "Before my birthday I bake.", "The day after my birthday I bake.", "On my sister’s birthday I bake.",
    "On Fran's twelfth birthday I bake.", "I ask what happened on my last birthday.", "I make plans for my birthday.",
    "I ask how things went on my birthday.", "I ask what Fran said on my birthday.", "On 15 January, my birthday, I bake.",
  ]) assert.equal(day(text, "2000-01-05", "2024-12-30", 20).date, "2025-01-01", text);
  assert.equal(day("On my birthday I bake.", "", "2024-12-30", 20).date, "2025-01-01");
});

test("correspondence stays remote through the outline, page and retry, even when a round ends at home", () => {
  const parent = { name: "Pat Cook", is: "her mother" };
  const actor = normalizePerson({ ...pupil, people: [parent, { name: "Kim Hill", is: "her brother", at: "school" }] });
  const plan = { id: "a", date: "2024-11-29", text: "I send my drawings home to ask whether I may stay for the holidays.",
    who: parent.name, went: "done", comes: "Pat Cook agrees and asks for news each week." };
  const lay = (plans, world = life) => layDays(actor, beatsOf(actor, { plans }), {
    from: "2024-11-28", days: 4, count: plans.length, nearby: (one, on) => !isFar(world, actor, one, on),
  });
  const dates = lay([plan, { ...plan, id: "b", date: "2024-12-01", text: "I show Pat the school report at home." }]);
  const [away, home] = readIdeas("1. The signed slip arrives.\n2. Pat sees your report.", dates);
  const restriction = /Pat Cook is elsewhere.*letter/i;
  assert.match(buildIdeasRequest(actor, dates).userMessage, restriction);
  assert.match(buildPagesRequest(actor, [away]).userMessage, restriction);
  assert.doesNotMatch(buildPagesRequest(actor, [home]).userMessage, restriction);
  const room = "# 1. The permission slip\nPat Cook sits down on the sofa and opens the wooden case. She unrolls the drawing, tests the pen on a scrap of paper and signs the permission slip in blue ink.";
  for (const again of [false, true]) assert.deepEqual(readPages(room, [away], { again }), []);
  assert.equal(readPages(room, [home]).length, 1);
  const letter = "# 1. Blue ink\nThe letter from Pat Cook has a drawing in the corner. “Of course you can stay,” Pat writes. “Send me another sketch next weekend.” The signed form slides out of the envelope.";
  assert.equal(readPages(letter, [away]).length, 1);
  const call = "# 1. The telephone\nThe phone rings beside the kitchen window. “I got the drawings,” Pat Cook says. The line crackles, then her voice returns. “Wait until you see this one.”";
  assert.equal(readPages(call, [away]).length, 1);
  const visit = lay([{ ...plan, text: "I show Pat the drawings during her visit.", comes: "Pat Cook visits and brings a letter." }]);
  assert.equal(readPages(room, visit).length, 1);
  assert.doesNotMatch(lay([{ ...plan, who: "Kim Hill", comes: "Kim agrees." }])[0].told, /elsewhere/);
  assert.doesNotMatch(lay([plan], {})[0].told, /elsewhere/);
  assert.ok(!actor.people[0].far);
});

test("a fresh record follows the older conversation and reaches the reader of the reply", () => {
  const person = personOnDate(pupil, life, date);
  const [one] = person.people;
  const context = { life, date };
  const current = todayForTalk(person, one, context);
  assert.match(current, /Jo Cook is 18 years old, a journeyman/);
  assert.doesNotMatch(current, /hidden chart|2006|Bay/);
  const { turns } = buildSaidRequest(person, one.name, "And today?", context);
  assert.ok(turns.some(line => line.text.includes("seventeen")));
  assert.ok(turns.at(-1).text.includes(current));
  assert.ok(turns.at(-1).text.endsWith("Jo Cook: And today?"));
  assert.ok(buildTalkRequest(person, one.name, "And today?", context).systemPrompt.includes(current));
  assert.match(todayForTalk(person, one, { date }), /18 years old/);
  assert.equal(todayForTalk(person, one, { date: from }), "");
});

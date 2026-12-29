/*! Open Historia — tests for dates inside a round. AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { isFar } from "../../runtime/lifeWorld.js";
import { beatsOf, buildIdeasRequest, buildPagesRequest, layDays, readIdeas, readPages } from "./personChain.js";
import { buildPlansRequest, dayName } from "./personRequest.js";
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

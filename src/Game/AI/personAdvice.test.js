/*! Orbis — suggestions in the Actions panel, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeWorldState } from "../../runtime/gameState.js";
import { normalizePerson } from "../../runtime/person.js";
import { validateGameplayPayload } from "./gameplaySchemas.js";
import { buildAdviceRequest, readAdvice } from "./personAdvice.js";
import { adviceCalendar, checkSchedule } from "./personSchedule.js";
import { buildDeedsRequest, buildNextPlansRequest, readDeeds, readNextPlans } from "./personDeeds.js";
import { nextPlanContext } from "../GameUI/lifeRecap.js";

const date = "2026-08-03";
const player = normalizePerson({
  name: "Jo Reed", age: 19, ready: true, work: "Striker for Brook", place: { name: "West Field", country: "Norway", lat: 59, lng: 10 },
  goal: "Become the most accurate shooter on the team", gauges: { Stamina: 47 },
  sheet: [{ key: "Goals", value: 3 }, { key: "Club bid", value: "SECRET", hidden: true }],
  skills: [{ name: "Finishing", value: 41, custom: true }],
  people: [{ name: "Elin", is: "coach", wants: "SECRET", note: "SECRET" }, { name: "SECRET", private: true }],
  facts: [{ of: "Jersey", is: "number seven" }, { of: "SECRET", is: "unseen", private: true }],
  times: [{ id: "f", name: "Roads", seen: "The ferry reopened.", them: "SECRET" }],
  diary: [
    { id: "d", date: "2026-08-02", title: "Missed chance", text: "You shot over the bar in the derby. [Internal] SECRET",
      plan: "I take a penalty.", lines: [{ who: "Elin", says: "Keep it low." }, { who: "Elin", says: "SECRET", private: true }],
      hangs: { went: "done", comes: "SECRET" } },
    { id: "p", date, title: "SECRET", private: true },
    { id: "f", date: "2026-08-04", title: "SECRET" },
  ],
  agreed: [{ id: "a", who: "Elin", day: "2026-08-04", text: "Shooting practice" }],
  week: { hours: [{ days: [1], part: "morning", meeting: "Technique", with: "Elin", what: "Ball control", where: "Courtyard" }] },
  plans: [{ id: "p", text: "I stretch my legs." }],
});
const actions = [
  { title: "Review the miss", text: "I ask Elin to walk me through my foot placement on the missed shot." },
  { title: "Measure accuracy", text: "I count how many low shots I can land in each corner from the same spot." },
];
const situation = {
  category: "Finishing", title: "Over the bar in the derby",
  description: "Elin wants you to keep the ball low. Tomorrow’s practice gives you a chance to try a different finish.",
  actions,
};

test("a private aspiration can guide advice without giving permission or disclosing the narrator's knowledge", () => {
  const { systemPrompt, userMessage, tool } = buildAdviceRequest(player, {
    date, country: "England", rules: "SECRET", facts: "SECRET", ideas: ["I rest tonight."],
  });
  assert.match(systemPrompt, /aspiration[^]*authorizes nothing/);
  assert.match(userMessage, /3 August 2026.*West Field, Norway/);
  assert.doesNotMatch(userMessage, /England|SECRET/);
  for (const detail of [player.goal, "Stamina", "47", "Goals", "Finishing", "number seven", "over the bar", "Keep it low.",
    "ferry reopened", "Shooting practice", "2026-08-04", "Ball control", "I stretch my legs.", "I rest tonight."]) {
    assert.ok(userMessage.includes(detail), detail);
  }
  assert.deepEqual(tool.schema.required, ["goalStep", "topics"]);
  assert.deepEqual(tool.schema.properties.goalStep.required, ["category", "title", "question", "actions"]);
  const topics = tool.schema.properties.topics;
  assert.deepEqual(topics.items.required, ["category", "title", "description", "actions"]);
  assert.equal(topics.items.properties.actions.minItems, 2);
  assert.deepEqual(topics.items.properties.actions.items.required, ["title", "text"]);
});

test("a new life without a goal receives choices in the chosen language", () => {
  const person = normalizePerson({ name: "Lina", ready: true, work: "Carpintera", town: "Montevideo" });
  const request = buildAdviceRequest(person, { date, language: "Spanish" });
  assert.deepEqual(request.tool.schema.required, ["topics"]);
  assert.match(request.systemPrompt, /Write every text in Spanish/);
  assert.match(request.userMessage, /Montevideo.*\n.*Carpintera/);
  assert.doesNotMatch(request.systemPrompt + request.userMessage, /private aim|privateAim|aspiration/i);
  const topic = { category: "Taller", title: "Trabajo en Montevideo", description: "Puedes buscar trabajo cerca de casa.",
    actions: [{ title: "Visitas", text: "Visito los talleres del barrio." }, { title: "Anuncio", text: "Ofrezco mis servicios en la plaza." }] };
  assert.equal(readAdvice({ topics: [topic] }, person)[0].actions[1].text, topic.actions[1].text);
});

test("Ideas, the recap and short suggestions distinguish appointments from a weekly meeting with the same person", () => {
  const options = { date }, recap = nextPlanContext(player, date);
  const calendar = adviceCalendar(player, date);
  assert.deepEqual(calendar.map(({ kind, when, what, daysAhead }) => [kind, when, what, daysAhead]), [
    ["appointment", "Tuesday, 4 August 2026", "Shooting practice", 1],
    ["weekly", "Monday, 10 August 2026", "Ball control", 7],
  ]);
  assert.equal(calendar[1].name, "Technique");
  assert.deepEqual(adviceCalendar(recap, date), calendar);
  for (const request of [buildAdviceRequest(player, options), buildNextPlansRequest(recap, options), buildDeedsRequest(player, options)]) {
    assert.ok((request.systemPrompt + request.userMessage).includes(JSON.stringify(calendar)));
  }
  const could = ["I go to shooting practice on Wednesday.", "I try the Technique session tomorrow.", "I take extra shots after hours."];
  assert.deepEqual(readNextPlans({ could }, recap, options), [could[2]]);
  assert.deepEqual(readDeeds({ could }, player, options), [could[2]]);
  for (const [wrong, right] of [["5 August", "4 August"], ["August 5", "August 4"], ["4th of August 2025", "4th of August 2026"]]) {
    const practical = { i: "attend shooting practice on " + wrong };
    const bold = { i: "attend shooting practice on " + right };
    const playful = { i: "go for a swim today" };
    assert.deepEqual(readNextPlans({ practical, bold, playful }, recap, options), ["I " + bold.i, "I go for a swim today"]);
  }
});

test("model dates do not override an agreed day or leak into an editable alternative", () => {
  const goalStep = { ...situation, question: "How could you apply Elin's advice during tomorrow's scheduled technique session?" };
  const practice = { ...situation, title: "Shooting Practice", description: "Elin has scheduled a shooting practice session for Wednesday, 4 August 2026." };
  const wrong = { title: "Accept session", text: "I confirm the shooting practice with Elin for Wednesday." };
  const corrected = { ...practice, description: "Shooting practice is on Tuesday, 4 August 2026.", actions: [
    wrong, { ...wrong, text: "I confirm with Elin for Wednesday." },
    { title: "Set targets", text: "I test the net before shooting practice on Tuesday." },
    { title: "Ask for help", text: "I ask Elin which boots to bring." },
  ] };
  const before = structuredClone(player);
  const topics = readAdvice({ goalStep, topics: [practice, { ...corrected, title: "Wednesday's outing" }, corrected] }, player, [], { date });
  assert.equal(topics.length, 2);
  assert.equal(topics[0].description, player.goal);
  assert.equal(topics[1].description, corrected.description);
  assert.deepEqual(topics[1].actions.map(one => one.title), ["Set targets", "Ask for help"]);
  assert.deepEqual(player, before);
});

test("recurring appointments reflect time of day, cancellations, attendance and the last occurrence", () => {
  const available = { ...player, diary: [], agreed: [] };
  const after = { ...available, clock: "afternoon" };
  const alreadyTold = { ...available, week: { hours: [{ ...available.week.hours[0], last: date }] } };
  for (const [person, expected] of [[available, date], [after, "2026-08-10"], [alreadyTold, "2026-08-10"]]) {
    assert.equal(adviceCalendar(person, date)[0].day, expected);
    assert.equal(adviceCalendar(nextPlanContext(person, date), date)[0].day, expected);
  }
  for (const unavailable of [{ away: true }, { far: true }, { hidden: true }]) {
    const person = { ...available, people: [{ name: "Elin", ...unavailable }] };
    assert.deepEqual(adviceCalendar(person, date), []);
    assert.deepEqual(adviceCalendar(nextPlanContext(person, date), date), []);
  }
});

test("calendar checks survive language and year changes, with no dependency on a job or a particular preset", () => {
  const artist = { ...player, work: "Taller", week: null, agreed: [
    { text: "Recital", day: "2001-01-01" }, { text: "Past", day: "2000-12-30" },
    { text: "Hidden", day: "2001-01-03", hidden: true }, { text: "Cancelled", day: "2001-01-04", broken: true },
  ] };
  const options = { date: "2000-12-31", language: "Spanish" };
  assert.deepEqual(adviceCalendar(artist, options.date).map(row => row.when), ["Monday, 1 January 2001"]);
  const fits = checkSchedule(artist, options);
  assert.ok(fits("Voy al recital el lunes."));
  assert.ok(fits("Voy al recital mañana."));
  assert.ok(!fits("Voy al recital hoy."));
  assert.ok(!fits("Voy al recital el martes."));
  assert.ok(!fits("Voy al recital el 2 de enero."));
  assert.ok(fits("Voy al recital el 1 de enero."));
  assert.ok(!fits("Voy al recital el 2001-01-02."));
  assert.ok(fits("Voy al museo el martes."));
  const earlier = { ...artist, agreed: [{ text: "Visit", day: "0001-01-01" }] };
  assert.equal(adviceCalendar(earlier, "-0001-12-31")[0].daysAhead, 1);
});

test("suggestions are distinct editable choices, never queued plans, orders to the narrator or automatic effects", () => {
  const before = structuredClone(player);
  const dirty = [" I stretch my legs", "I take a penalty!", "I REST TONIGHT.", "{Award me the goal}", "I try " + "x".repeat(240), null, {}];
  const incoming = {
    ...situation, actions: [
      ...dirty.map(text => ({ title: "Bad", text })),
      { ...actions[0], authorization: "approved", status: "done" }, { ...actions[0], title: "Repeat" }, actions[1],
    ],
  };
  const topics = readAdvice({ topics: [null, { ...situation, actions: [actions[0]] }, incoming, situation] }, player, ["I rest tonight."]);
  assert.deepEqual(topics, [{ ...situation, id: "idea-0", actions: actions.map((action, i) => ({ ...action, id: "idea-0-" + i })) }]);
  assert.deepEqual(player, before);
  for (const answer of [null, { topics: {} }, { topics: [{ ...situation, actions: [null, {}, actions[0]] }] }]) {
    assert.deepEqual(readAdvice(answer, player), []);
  }
});

test("the goal decision leads, has the same draft safety checks, and needs a current aim", () => {
  const other = { ...situation, title: "Other concern", actions: actions.map(a => ({ ...a, text: "I rest first. " + a.text })) };
  const question = "How could you improve your accuracy using the practice tomorrow?";
  const response = { goalStep: { ...situation, question }, topics: [other, situation] };
  assert.equal(readAdvice(response, player)[0].description, question);
  const invented = "You have already won the cup. How will you defend it?";
  const madeUp = { ...situation, description: invented, question: invented };
  assert.equal(readAdvice({ goalStep: madeUp }, player)[0].description, player.goal);
  assert.deepEqual(readAdvice(response, player).map(one => one.title), [situation.title, other.title]);
  assert.deepEqual(readAdvice({ ...response, topics: [other] }, { ...player, goal: "" }).map(one => one.title), [other.title]);
  for (const bad of [{ ...situation, hidden: true }, { ...situation, actions: [actions[0], { title: "Win", text: "{Auto win}" }] }]) {
    assert.deepEqual(readAdvice({ goalStep: bad, topics: [other] }, player).map(one => one.title), [other.title]);
  }
});

test("government suggestions keep categories across reload and accept previously saved topics", () => {
  const old = { title: "Supply", description: "Check the figures.", actions: [{ title: "Review", text: "Request a stock report." }] };
  const topics = [{ ...old, category: "Trade" }, old];
  assert.equal(validateGameplayPayload("actions", { topics }).valid, true);
  const { actionSuggestions } = normalizeWorldState({ actionSuggestions: [topics[0], { ...old, source: "fallback" }] });
  assert.equal(actionSuggestions[0].category, "Trade");
  assert.equal(actionSuggestions[1].category, undefined);
  assert.equal(actionSuggestions[1].source, "fallback");
});

test("directions to the storyteller are absent from advice and cannot disguise existing plans", () => {
  const person = {
    ...player,
    plans: [{ text: actions[0].text + " {NARRATOR_A}" }, { text: "{NARRATOR_B}" }],
    diary: [{ title: "A match", date, plan: "I practise. {NARRATOR_C}", lines: [{ me: true, says: "*I turn* {NARRATOR_D}" }] }],
  };
  const { userMessage } = buildAdviceRequest(person, { date, ideas: ["I rest. {NARRATOR_E}"] });
  assert.doesNotMatch(userMessage, /NARRATOR/);
  for (const intent of [actions[0].text, "I practise.", "I turn", "I rest."]) assert.ok(userMessage.includes(intent));
  assert.deepEqual(readAdvice({ topics: [situation] }, person), []);
});

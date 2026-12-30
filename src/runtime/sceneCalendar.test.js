/*! Orbis — term, weather and venue checks on the scene's own day, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { addGameDays } from "./gameDates.js";
import { scenesFor } from "./lifeWorld.js";
import { normalizePerson } from "./person.js";
import { historyOn, sceneAllowed, sceneConflict, sceneGuide } from "./sceneCalendar.js";
import { buildRoutineRequest, writeRoutineEvent } from "../Game/AI/personRoutine.js";

const before = "2032-09-15", eve = "2032-11-08", opener = "2032-11-09";
const spectator = { id: "crowd", where: "The stands of the Harbour pitch", seen: "A crowd fills the bleachers. It is sixty all." };
const practice = { id: "practice", where: "On the Harbour pitch", seen: "A timed training drill. A few fans watch the practice." };
const match = { id: "cup", date: opener, for: ["pupil"], where: "the Harbour pitch", title: "A secret rescue",
  seen: "The first match of the year. A chair collapses.", truth: "Reese knew the bolts had been loosened." };
const school = {
  scenes: [spectator, practice], story: [match],
  stages: { day: "09-01", names: ["First year", "Second year"], tags: ["pupil"], after: "Graduate",
    place: { from: "09-01", to: "06-30", town: "Portside" } },
  calendar: { breaks: [{ name: "Closed for repairs", from: "12-19", to: "01-05" }] },
};
const student = normalizePerson({
  name: "Gabi", work: "Student", ready: true, age: 17, latitude: 52, entered: "2032-09-01", tags: ["pupil"],
  routine: "During term I practise violin. During school holidays I play chess.",
});
const problem = (text, date = before, life = school, person = student) => sceneConflict(life, person, { date, text });
const eventsOn = (date, life = school) => scenesFor(life, {}, student, { from: addGameDays(date, -1), to: date, roll: () => 0 });

test("an opener keeps the stands empty until the fixture while practice and unrelated venues stay available", () => {
  assert.equal(eventsOn(before)[0]?.scene, "practice");
  assert.equal(eventsOn(eve)[0]?.scene, "practice");
  assert.equal(eventsOn(opener)[0]?.scene, "crowd");
  assert.ok(problem("You watch the match at the Harbour pitch."));
  assert.ok(problem("You watch from the stands of the pitch. The score is level."));
  assert.equal(problem("You watch a practice match on the Harbour pitch."), "");
  assert.equal(problem("You watch a match at the River pitch."), "");
  assert.equal(problem("You buy tickets for the upcoming match on the Harbour pitch."), "");
  assert.equal(problem("You attend the match at the Harbour pitch.", opener), "");
  assert.equal(problem("You attend the match at the Harbour pitch.", "2032-11-10"), "");
  const location = sceneGuide(school, student, eve);
  assert.match(location, /first fixture/u);
  assert.doesNotMatch(location, /rescue|chair|Reese|bolts|November|11-09/u);
});

test("unrelated, hidden, cancelled and next-season fixtures cannot silently close a venue", () => {
  const matchHere = "You watch the match at the Harbour pitch.";
  for (const point of [
    { ...match, hidden: true }, { ...match, for: ["other"] }, { ...match, date: "2033-11-09" },
    { ...match, seen: "A league match between local teams." },
  ]) assert.equal(problem(matchHere, before, { ...school, story: [point] }), "");
  assert.equal(sceneConflict(school, student, { date: before, text: matchHere }, matchHere, { points: { cup: { standing: "off" } } }), "");
  const annual = { ...school, story: [{ ...match, date: "11-09", yearly: { from: 2030, to: 2035, except: [2033] } }] };
  assert.ok(problem(matchHere, before, annual));
  assert.equal(problem(matchHere, "2033-09-15", annual), "");
});

test("an earlier disruption cannot be remembered before the fixture without a separate recorded incident", () => {
  const text = "You practise at home and steady your hands after the earlier chaos on the pitch.";
  assert.ok(problem(text, eve));
  const incident = { date: before, text: "An accident on the Harbour pitch interrupts practice." };
  assert.equal(problem(text, eve, school, { ...student, diary: [incident] }), "");
  assert.ok(problem(text, eve, school, { ...student, diary: [{ ...incident, private: true }] }));
  assert.ok(problem(text, eve, school, { ...student, diary: [{ ...incident, date: opener }] }));
});

test("seasonal snow follows the scene location and hemisphere, but authored exceptions and memories stand", () => {
  const snow = "You stand on the steps as the ball drops toward the snow.";
  assert.ok(problem(snow));
  assert.equal(problem(snow, "2032-12-22"), "");
  assert.equal(problem(snow, "2032-07-11", school, { ...student, place: { lat: -46 } }), "");
  assert.ok(problem(snow, "2032-12-22", school, { ...student, place: { lat: -46 } }));
  assert.equal(problem(snow, before, school, {}), "");
  assert.equal(problem("You remember last year's snow.", before), "");
  assert.equal(problem("You dust the snow globe and paint a snowy owl."), "");
  assert.equal(problem("You step into the artificial snow."), "");
  assert.equal(problem(snow, before, { ...school, facts: [{ from: before, to: before, text: "Unusual snow covers the region." }] }), "");
  assert.equal(sceneConflict(school, student, { date: before, point: { seen: "Snow falls in a freak storm." }, text: snow }), "");
});

test("a rotating school break suspends class, keeps personal practice and projects stage for its own date", () => {
  const lecture = "You attend classes in the main hall.";
  assert.equal(problem(lecture, "2032-12-18"), "");
  assert.ok(problem(lecture, "2032-12-19"));
  assert.ok(problem(lecture, "2033-01-05"));
  assert.equal(problem(lecture, "2033-01-06"), "");
  assert.ok(problem(lecture, "2033-07-01"));
  assert.equal(problem("You practice violin in the main hall.", "2033-01-02"), "");
  assert.match(sceneGuide(school, student, "2032-12-22"), /First year.*Outside teaching/u);
  assert.match(sceneGuide(school, student, "2033-09-01"), /Second year/u);
});

test("a dated workshop closure blocks the workplace, not another site, waiting outside or reopening", () => {
  const closed = { from: before, to: eve, text: "The East workshop is closed for repairs." };
  const work = { facts: [closed, { from: before, to: opener, private: true, text: "The West workshop is closed." }],
    scenes: [{ id: "east", where: "The East workshop", seen: "A lathe starts." }, { id: "west", where: "The West workshop", seen: "A jig slips." }] };
  const order = "You clock in at the East workshop.";
  assert.ok(problem(order, eve, work));
  assert.equal(problem(order, opener, work), "");
  assert.equal(problem("You wait outside the East workshop.", eve, work), "");
  assert.equal(problem("You clock in at the West workshop.", eve, work), "");
  assert.equal(eventsOn(before, work)[0]?.scene, "west");
  assert.equal(eventsOn(opener, work)[0]?.scene, "east");
  assert.doesNotMatch(sceneGuide(work, student, before), /west/iu);
});

test("a public closure differs from a ban on all training", () => {
  for (const text of ["The Harbour pitch is closed to spectators.", "No visitors are allowed at the Harbour pitch."]) {
    const league = { scenes: [practice, spectator], facts: [{ text, from: before, to: eve }] };
    const allowed = sceneAllowed(league, student, before);
    assert.equal(allowed(spectator), false);
    assert.equal(allowed({ ...practice, seen: "You practise passing to a teammate." }), true);
    assert.equal(problem("You train at the Harbour pitch.", before, league), "");
    assert.ok(problem("You watch from the stands at the Harbour pitch.", before, league));
    assert.equal(problem("You watch from the stands at the Harbour pitch.", opener, league), "");
  }
});

test("a long period and successive days agree about eligible scenes for every selected date", () => {
  const campaign = { ...school, facts: [{ from: "2032-09-21", to: "2032-10-15", text: "The Harbour pitch is closed." }] };
  const candidates = [...campaign.scenes, { id: "library", where: "Library", seen: "An atlas is missing." }];
  const between = { from: "2032-09-01", to: "2032-12-18", roll: () => 0.4 };
  const long = scenesFor({ ...campaign, scenes: candidates }, {}, student, between);
  assert.equal(long.length, 3);
  for (const event of long) {
    const single = eventsOn(event.date, { ...campaign, scenes: candidates.filter(one => event.scene === one.id) });
    assert.equal(single[0]?.scene, event.scene);
    if (event.scene === "crowd") assert.ok(event.date >= opener);
  }
});

test("future and expired emergency blocks and future residence changes stay out of a routine request", () => {
  const later = { date: opener, text: "An accident in the stands.", title: "A bent chair" };
  const emergency = "From 2032-11-09 through 2032-11-09, current circumstances: emergency on the pitch.";
  const residence = "[Calendar changes override older notes and conversations]\nFrom 2032-09-01 onward, Gabi is at school.\nFrom 2033-07-01 onward, Gabi is in Riverton.";
  const context = { before: [later, { date: before, text: "You tune your violin." }], settled: [emergency, residence, "An appointment on 2032-11-10."], constraints: emergency };
  const request = buildRoutineRequest(student, { date: eve }, context);
  assert.doesNotMatch(JSON.stringify(request), /accident|emergency|chair|Riverton/iu);
  assert.match(JSON.stringify(request), /tune your violin/u);
  assert.match(JSON.stringify(request), /at school/u);
  assert.match(JSON.stringify(request), /appointment/u);
  assert.match(historyOn(opener, context).constraints, /emergency/u);
  assert.equal(historyOn("2032-11-10", context).constraints, "");
});

test("a routine with impossible history is retried before crediting practice", async () => {
  const event = { date: eve, dayKind: "routine" };
  const practice = { title: "A short warm-up", habit: "During term I practise violin.", companions: [], skill: "",
    activity: "You play a scale on the violin and keep an even tempo. You adjust the bridge and repeat the phrase twice more.",
    result: "A clearer note rings as you loosen your wrist." };
  const answers = [{ ...practice, result: "You try to forget the earlier chaos on the pitch." }, practice];
  const result = await writeRoutineEvent(student, event, { life: school, term: true }, async () => answers.shift());
  assert.ok(result);
  assert.equal(answers.length, 0);
  assert.doesNotMatch(result.text, /chaos/u);
});

test("living on site during the school break does not activate a term-only routine", async () => {
  const event = { date: "2032-12-24", dayKind: "routine" };
  const context = { life: school, term: true };
  const practice = { title: "A scale on the violin", habit: "During term I practise violin.", companions: [], skill: "",
    activity: "You play a long scale on the violin. You change your bowing arm and repeat the phrase, this time in reverse.",
    result: "The last three notes are cleaner." };
  assert.match(buildRoutineRequest(student, event, context).systemPrompt, /School is out/u);
  assert.equal(await writeRoutineEvent(student, event, context, async () => practice), null);
  assert.ok(await writeRoutineEvent(student, { ...event, date: "2033-01-06" }, context, async () => practice));
});

test("dated closures respect an actual cancellation and do not block a parallel workplace", () => {
  const closure = { id: "damage", date: before, seen: "A supply failure." };
  const covered = { story: [closure], facts: [
    { from: before, to: opener, by: closure.id, text: "The turbine hall is closed." },
    { from: before, to: opener, for: ["outsiders"], text: "The storage area is closed." },
  ] };
  const done = { points: { damage: { standing: "done" } } };
  const cancelled = { points: { damage: { standing: "off" } } };
  const text = "You enter the turbine hall.";
  assert.ok(sceneConflict(covered, student, { date: eve, text }, text, done));
  assert.equal(sceneConflict(covered, student, { date: eve, text }, text, cancelled), "");
  assert.equal(sceneConflict(covered, student, { date: eve, text: "You enter the storage area." }, undefined, done), "");
});

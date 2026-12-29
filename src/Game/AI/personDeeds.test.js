/*! Open Historia — tests for the words to the storyteller, and what could be done next © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { canStepIn, normalizePerson, withSceneBeat, withSceneClosed } from "../../runtime/person.js";
import { readCould, buildDeedsRequest, buildNextPlansRequest, couldField, buildNotesRequest, hasNotes, readDeeds, readNextPlans, readNotes } from "./personDeeds.js";
import { buildPlansRequest, buildStoriesRequest, readStories } from "./personRequest.js";
import { buildSceneRequest, readScene } from "./personScene.js";

const plans = [{ id: "a", text: "I board the train and read {stop the simulation when I arrive}" }, { id: "b", text: "*I wave* to my aunt {she waves back} {tell it short}" }];
const person = normalizePerson({ name: "Mara Reed", ready: true, work: "Student", money: { unit: "$", usual: 800 }, plans, people: [{ name: "Ina Vance", is: "her aunt" }], diary: [{ id: "s", kind: "start", date: "2001-09-01", title: "Student" }] });

test("a word between braces is first asked what it is", () => {
  assert.deepEqual([hasNotes(plans), hasNotes([{ text: "I read." }])], [true, false]);
  const { tool, userMessage } = buildNotesRequest(person, plans, { from: "2001-08-31", days: 2, date: "2001-09-01" });
  const { note1, note3 } = tool.schema.properties;
  const [stops, so, how] = note1.properties.is.enum;
  assert.match(userMessage, /note1\. The plan: I board the train and read\nThe word to the storyteller: stop the simulation/);
  assert.equal(note3.properties.day.enum.length, 2);
  const read = readNotes({ note1: { is: stops, until: "Mara arrives.", day: note1.properties.day.enum[0], part: "evening" }, note2: { is: so }, note3: { is: how } }, plans, { from: "2001-08-31", days: 2 });
  assert.deepEqual(read.stop, { until: "Mara arrives.", day: "2001-09-01", part: "evening" });
  assert.deepEqual(read.plans.map((plan) => [plan.text, plan.tell]), [["I board the train and read", undefined], ["*I wave* to my aunt {she waves back}", "tell it short"]]);
  assert.deepEqual(readNotes({}, plans, { from: "2001-08-31", days: 2 }), { plans, stop: null }, "without an answer they stay as they are");
});

test("where time stops, the page ends there and says what could be done", () => {
  const stop = "Mara Reed arrives.";
  assert.match(buildPlansRequest(person, { from: "2001-08-31", days: 1, stop }).userMessage, /Time stops in this very moment: Mara Reed arrives\./);
  const plan = { ...plans[0], text: "I board the train", date: "2001-09-01", went: "done", comes: "She reads.", who: "", tell: "short" };
  const { tool, userMessage } = buildStoriesRequest(person, { plans: [plan], from: "2001-08-31", days: 1, stop });
  assert.match(userMessage, /So the player wants it told: short[^]*The page ends in this very moment[^]*Mara Reed arrives\./);
  assert.equal(tool.schema.properties.plan1.properties.could.minItems, 3);
  assert.equal(buildStoriesRequest(person, { plans: [plan], from: "2001-08-31", days: 1 }).tool.schema.properties.plan1.properties.could, undefined);
  const told = readStories({ plan1: { title: "The train", story: "Rain runs down the window.", moment: "The doors open, and there is the lake.", could: ["\"I get off.\"", "I get off.", "", "I wait until all are gone."] } }, { plans: [plan], stop }, person);
  assert.equal(told.plans[0].story, "Rain runs down the window. Mara Reed arrives. The doors open, and there is the lake.");
  assert.deepEqual(told.plans[0].could, ["I get off.", "I wait until all are gone."]);
});

test("what is the player's to decide is not decided on the page", () => {
  const point = { id: "h", title: "The choosing", opens: "The hat asks what matters most.", leftOpen: ["Red", "Blue", "Not yet"] };
  const page = (...lines) => readStories({ story1: { title: "The hat", opens: "The hall is full.", talk: lines.map(([who, says]) => ({ who, says })), closes: "She sits down with the others." } }, { points: [point] }, person).story[0].lines.map((line) => line.says);
  assert.deepEqual(page(["A pupil", "Sit with us at the Blue table!"], ["Sorting Hat", "Clever, not greedy, and brave. Better be..."], ["Sorting Hat", "RED!"], ["A teacher", "Red table, please."]), ["The hall is full.", "Sit with us at the Blue table!", "Clever, not greedy, and brave. Better be...", "The hat asks what matters most."]);
  assert.equal(page(["Sorting Hat", "What matters most to you?"]).at(-1), "She sits down with the others.");
});

test("a scene goes on with things to do, and days with ideas that are not planned yet", () => {
  assert.equal(buildSceneRequest(person, { id: "p", date: "2001-09-01", kind: "opening", title: "The quay", text: "Rain." }, "Hello.").tool.schema.properties.could.maxItems, 3);
  assert.match(buildDeedsRequest(person, { date: "2001-09-01", ideas: ["I read."] }).userMessage, /something else than these\]\n- I read\./);
  assert.deepEqual(readDeeds({ could: ["I write to my aunt about the ring."] }), ["I write to my aunt about the ring."]);
  assert.deepEqual(readDeeds({ could: [{ i: "Write to my aunt." }, { i: "I ask Pim why." }, { i: "ask McGonagall about it." }] }), ["I write to my aunt.", "I ask Pim why.", "I ask McGonagall about it."]);
  assert.equal(couldField("Mara", "Spanish").could.items.type, "string");
});

test("a scene ends when the player says so, and it is known when nobody is left in it", () => {
  const entry = { id: "p", date: "2001-09-01", round: 0, kind: "opening", title: "The quay", who: "Ina Vance", could: ["I wait for the boat."], lines: [{ who: "Ina Vance", says: "Well?" }] };
  const begun = normalizePerson({ ...person, diary: [...person.diary, entry] });
  const { left } = buildSceneRequest(begun, entry, "Goodbye.").tool.schema.properties;
  const beat = readScene({ scene: [{ who: "Ina Vance", does: `shifts her weight from foot to foot, clutching her book against her chest, and looks at ${"Mara ".repeat(12)}with a mixture of`, says: "Safe journey, then." }], left: left.enum[1], stands: "it goes on", could: ["I look out over the water."] }, begun, "Goodbye.", entry);
  assert.equal(beat.alone, true);
  assert.doesNotMatch(beat.lines[0].says, /mixture/, "a deed that was cut off ends where it still makes sense");
  const on = withSceneBeat(begun, { entryId: "p", said: "Goodbye.", beat }, { date: "2001-09-01" });
  assert.deepEqual([on.diary.at(-1).alone, on.diary.at(-1).could], [true, ["I look out over the water."]]);
  const closed = withSceneClosed(on, "p");
  assert.deepEqual([closed.diary.at(-1).over, closed.diary.at(-1).alone, closed.diary.at(-1).could, canStepIn(closed, closed.diary.at(-1), "2001-09-01")], [true, undefined, undefined, false]);
});

test("what could be done is said in the first person, whatever came", () => {
  assert.deepEqual(readCould([{ i: "nods and begins to push the crate" }, { i: "watch her wand and tries again" }, { i: "press the button twice" }]), ["I nod and begin to push the crate", "I watch her wand and tries again", "I press the button twice"]);
});

test("a personal goal gets one concrete option, with or without an English first-person prefix", () => {
  const goal = "Mejorar mi puntería";
  const options = { date: "1999-04-12", language: "Spanish" };
  const request = buildNextPlansRequest({ ...person, goal }, options);
  assert.deepEqual(request.tool.schema.required, ["goalStep", "bold", "playful"]);
  assert.equal(request.tool.schema.properties.goalStep.type, "string");
  assert.match(request.systemPrompt, /Write every text in Spanish/);
  assert.equal(JSON.parse(request.userMessage).privateAim, goal);
  assert.doesNotMatch(request.userMessage, /stop the simulation|she waves back|tell it short/);
  assert.deepEqual(readNextPlans({ goalStep: "Practico tiros libres.", bold: "{I win}" }), ["Practico tiros libres."]);
  assert.deepEqual(readNextPlans({ goalStep: { i: "practise free kicks." } }), ["I practise free kicks."]);
  const cleared = buildNextPlansRequest(person, options);
  assert.deepEqual(cleared.tool.schema.required, ["practical", "bold", "playful"]);
  assert.doesNotMatch(JSON.stringify(cleared), /goalStep|privateAim|private aim/);
});

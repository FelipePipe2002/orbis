/*! Orbis — consequences for patients, witnesses and visitors, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { AS_WRITTEN } from "./castProfile.js";
import { auditConditions, conditionGuide, conditionHistory, conditionProblem, conditionsAt, storyConditions } from "./storyConditions.js";
import { recoveryAt, recoveryGuide, recoveryProblem } from "./recovery.js";

const day = "2030-04-09", next = "2030-04-10", rescue = "2030-04-20", later = "2030-06-01";
const life = {
  cast: {
    scout: { name: "Mr Bolt", aliases: ["Mr. Bolt", "Bolt"], animal: true },
    rider: { name: "Dara Mei", aliases: ["Dara"] },
    guest: { name: "Cam Dorn", aliases: ["Cam"] },
    nurse: { name: "Chief Rao", manner: "Mr Bolt always accompanies the chief." },
  },
  story: [
    { id: "incident", date: day, who: ["Chief Rao"], truth: "The poisoned clip came from the captain.",
      outcomes: [{ id: "fell", result: "The carriage fell." }, { id: "caught", result: "The carriage was caught.", when: ["raised the net"] }],
      conditions: [
        { name: "Mr Bolt", text: "Unconscious.", state: "still", ends: "cure" },
        { name: "Dara", text: "In a ward with a broken arm.", state: "bed", until: rescue, visits: "brief", conflicts: ["Nurse fixed it", "Nurse mended it"] },
        { name: "Cam Dorn", text: "In a coma.", state: "still", from: next, ends: "cure", visits: "closed" },
        { name: "Chief Rao", text: "Sprained fingers.", state: "limited", conflicts: ["plays piano"], outcome: "caught" },
      ] },
    { id: "cure", date: rescue, outcomes: [{ id: "awake" }, { id: "missed" }] },
  ],
};
const done = { standing: "done", observation: "observed", how: AS_WRITTEN };
const state = (incident = {}, cure = {}) => ({ points: { incident: { ...done, outcome: "fell", ...incident }, cure: { ...done, outcome: "awake", ...cure } } });
const history = state();
const names = (now, date) => conditionsAt(life, now, date).map(row => row.name);
const check = (page, speaker = "", date = next, now = history) => conditionProblem(life, now, date, page, speaker);

test("apply a visible effect on the day of the incident, never just because of the calendar", () => {
  assert.deepEqual(names(null, later), []);
  assert.deepEqual(names(history, "2030-04-08"), []);
  assert.deepEqual(names({ ...history, open: "incident" }, day), []);
  for (const change of [{ standing: "off" }, { standing: "changed" }, { observation: "unresolved" }, { how: "The carriage was unharmed." }]) {
    assert.deepEqual(names(state(change), day), []);
  }
  assert.deepEqual(names(history, day), ["Mr Bolt", "Dara Mei"]);
  assert.deepEqual(names(state({ observation: "missed" }), next), ["Mr Bolt", "Dara Mei", "Cam Dorn"]);
  const prevented = state({ outcome: "caught", how: "The carriage was caught." });
  assert.deepEqual(names(prevented, day), ["Chief Rao"]);
  assert.equal(check("Mr Bolt runs around the office.", "", day, prevented), "");
  assert.ok(check("Chief Rao plays piano.", "", day, prevented));
  assert.equal(check("Chief Rao paces outside.", "", day, prevented), "");
  assert.match(conditionGuide(life, history, day, "I ask about Bolt."), /Unconscious/iu);
  assert.doesNotMatch(conditionGuide(life, history, day), /poison|captain|04-20|Cam Dorn|sprained/iu);
});

test("a named animal cannot chase a page while unresponsive, including next-day summaries", () => {
  for (const page of [
    "You lay a drawing on the table. Mr. Bolt bats it away.",
    "“What is it?” he asks, where Mr. Bolt begins to bat it away.",
    "The drawing drops and Mr Bolt launches himself across the room.",
    "You see Mr. Bolt, batting at it with a paw.",
    "Bolt darts across the room, tail twitching.",
    { text: "Nothing happened here.", turned: "Mr Bolt chased the paper." },
    [{ who: "Mr Bolt", says: "*nuzzles your hand*" }],
    [{ who: "", says: "Mr Bolt runs through the gate." }],
  ]) assert.match(check(page), /Mr Bolt/u, JSON.stringify(page));
  for (const page of [
    "Mr Bolt lies motionless while Dara waits.", "Mr Bolt used to run across the yard.",
    "“How is Mr Bolt?”", "You ask about Bolt.", "The nurse carries Mr Bolt to the clinic.",
    [{ who: "Dara", says: "Is Mr Bolt awake?" }], [{ me: true, says: "Mr Bolt darts across the room." }],
    [{ hidden: true, says: "Bolt runs away." }],
  ]) assert.equal(check(page), "", JSON.stringify(page));
  assert.equal(check("Mr Bolt runs again.", "", rescue), "");
});

test("a bedside visit or a question about a patient is different from release", () => {
  assert.equal(check("You visit Dara in the hospital wing. Dara says hello."), "");
  assert.equal(check("The arm still aches.", "Dara Mei"), "");
  assert.equal(check("Can I visit Cam?", "Dara"), "");
  assert.ok(check("The nurse mended it.", "Dara"));
  assert.ok(check("Dara says the nurse fixed it.", "Chief Rao"));
  assert.ok(check("You sit beside Dara all morning."));
  assert.ok(check("You visit Cam in the clinic."));
  assert.ok(check("Cam is sitting in the library."));
  for (const patient of ["Cam", "Dara"]) {
    assert.ok(check(patient + " is helping me in the library."));
    assert.ok(check(patient + " is walking around the ward."));
    assert.ok(check(patient + " is running around the library."));
  }
  assert.equal(check("Dara is helping me in the ward."), "");
  assert.ok(check("Dara walks through the market."));
  assert.ok(check("I'm walking around the ward.", "Dara"));
  assert.ok(check("I run to the library.", "Dara"));
  assert.ok(check("Dara is discharged from the hospital."));
  assert.ok(check("Dara runs, but not too far."));
  assert.equal(check("I cannot walk to the market.", "Dara"), "");
  assert.equal(check("The doctor walks me to the door.", "Dara"), "");
  assert.equal(check("The library is closed. You sit beside Dara in the ward."), "");
  assert.equal(check("I used to visit Cam.", "Dara"), "");
  assert.ok(check("I'm feeling better.", "Cam"));
});

test("a skipped cure, a changed ending and undo all use actual outcomes", () => {
  assert.deepEqual(names(history, later), []);
  const failed = state({}, { outcome: "missed", how: "The rescuers missed the signal." });
  assert.deepEqual(names(failed, later), ["Mr Bolt", "Cam Dorn"]);
  const undo = { points: { incident: history.points.incident } };
  assert.deepEqual(names(undo, later), names(failed, later));
  const owner = { name: "Jo", diary: [
    { id: "story-incident", date: next, text: "Cam is in the hospital." },
    { id: "x", date: next, text: "Dara is on medical leave." },
  ] };
  const test = now => recoveryProblem(life, owner, later, "Cam runs around the park.", [], now);
  assert.ok(test(undo));
  assert.equal(test(history), "");
  assert.deepEqual(recoveryAt(life, owner, later, [], history).map(row => row.kind), ["duty"]);
  owner.diary.push({ id: "another", date: later, text: "Cam is admitted to the hospital." });
  assert.ok(test(history), "an earlier cure does not undo an independent admission");
});

test("a return cannot import firsthand memories of the missing days", () => {
  const one = { name: "Cam Dorn", own: [{ date: day, text: "Read a book." }, { date: next, text: "Cam cared for the rider in the library." },
    { date: rescue, text: "Learned the result from the papers." }], memory: [{ date: next, text: "Cam ran to the ward." }], matter: { date: next, text: "Diagnosis" } };
  const updated = conditionHistory(life, history, rescue, one);
  assert.equal(one.own.length, 3);
  assert.deepEqual(updated.own.map(q => q.date), [day, rescue]);
  assert.deepEqual(updated.memory, []);
  assert.equal(updated.matter, undefined);
  assert.equal(conditionHistory(life, history, rescue, { ...one, name: "Dara" }).own.length, 3);
  assert.match(conditionGuide(life, history, rescue, "", "Cam"), /could not witness.*04-10.*04-20/u);
  assert.ok(check("I helped Dara while I was unconscious.", "Cam", rescue));
  assert.equal(check("They told me about Dara after I woke.", "Cam", rescue), "");
});

test("preview warns about contradictory permanent descriptions and missing cast entries", () => {
  const broken = structuredClone(life);
  broken.story[0].conditions.push({ name: "An absent scout", text: "Asleep.", state: "still", ends: "unknown", until: day });
  broken.story[0].conditions[0].endOutcome = "unknown";
  const issues = auditConditions(broken);
  assert.ok(issues.some(row => row.id === "scout" && /always accompanies/.test(row.detail)));
  assert.ok(issues.some(row => row.name === "An absent scout" && /cast/.test(row.issue)));
  assert.ok(issues.some(row => /recovery event/.test(row.issue)));
  assert.ok(issues.some(row => /recovery outcome/.test(row.issue)));
  assert.ok(issues.some(row => /before/.test(row.issue)));
  assert.deepEqual(storyConditions([null, { name: "Jo", text: "[Secret] Hidden." }, { name: "Jo", text: "Unseen.", private: true }]), []);
});

test("the actual result date controls the duration and a hidden cause never becomes a public symptom", () => {
  const late = state({ date: next }, { date: later });
  assert.deepEqual(names(late, day), []);
  assert.deepEqual(names(late, rescue), ["Mr Bolt", "Cam Dorn"]);
  assert.deepEqual(names(late, later), []);
  const scenario = structuredClone(life);
  scenario.story[0].outcomes[0].secrets = ["poisoned clip"];
  scenario.story[0].conditions[0].text = "Unconscious after swallowing a poisoned clip.";
  assert.doesNotMatch(conditionGuide(scenario, history, day), /poisoned/iu);
  assert.doesNotMatch(conditionProblem(scenario, history, day, "Mr Bolt runs home."), /poisoned/iu);
  assert.match(conditionProblem(scenario, history, day, "Mr Bolt runs home."), /Unable to move/iu);
});

test("a minor injury needs fresh evidence, a lasting one does not expire on its own", () => {
  const date = "2030-09-14";
  const entry = { date: day, text: "The coach leaves with Cam, who is led off to the hospital with a broken wrist." };
  const player = { name: "Jo", diary: [entry], people: [{ name: "Cam Dorn", talk: [
    { date: rescue, me: true, text: "You do not have a broken wrist." },
    { date, text: "I don't have a broken wrist. It is tired from writing." },
  ] }] };
  assert.match(recoveryGuide(life, player, "2030-09-12"), /Old report/iu);
  assert.match(recoveryGuide(life, player, date), /denied/iu);
  const check = words => recoveryProblem(life, player, date, words);
  assert.ok(check('“Cam is not here,” you say. “He has a broken wrist.” “He is in the hospital,” says Dara.'));
  assert.ok(check("Cam has a broken wrist."));
  assert.equal(check("Did Cam break his wrist?"), "");
  assert.equal(check("Cam falls down the stairs and breaks his wrist."), "");
  assert.equal(check("Cam says he doesn't have a broken wrist."), "");
  assert.equal(check("Dara has a broken wrist."), "");
  assert.equal(check("Cam remembers a broken wrist from spring."), "");
  const lasting = { ...player, people: [], diary: [{ ...entry, text: "Cam has a permanent wrist fracture." }] };
  assert.match(recoveryGuide(life, lasting, date), /Lasting condition/iu);
  assert.equal(recoveryProblem(life, lasting, date, "Cam has a wrist fracture."), "");
});

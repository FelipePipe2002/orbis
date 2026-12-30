/*! Orbis — what reached the player must be what the referee saw, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, withSceneBeat } from "../../runtime/person.js";
import { buildSceneRequest, missedDisclosure, readPlay, readScene } from "./personScene.js";
import { respondingContact, sceneSpeakers } from "./sceneSpeakers.js";

const chief = { name: "Marin Ortiz", is: "an instructor", feels: 55, wants: "A clean workshop" };
const witness = { name: "Sol Rivers", is: "a classmate", feels: 59 };
const life = { cast: {
  instructor: { ...chief, aliases: ["Ortiz", "Professor Ortiz"] },
  pupil: { ...witness, aliases: ["Sol"] },
} };
const entry = {
  id: "practical", date: "2030-05-09", round: 2, kind: "story", title: "The pressure test",
  text: "Sol looks at the gauge. “Hand it in,” the examiner says, holding out a tray.",
};
const person = normalizePerson({ name: "Ari Evans", ready: true, people: [chief, witness], diary: [entry] });
const said = "*I put the sheet on the examiner’s tray.* Could I do that again?";
const proposed = [
  "Professor Ortiz snatches the sheet. Ortiz slides it back across the bench.",
  "Marin Ortiz: *taps the table* Use a fresh sheet and start here.",
  "Sol Rivers: *steps aside* I'll make room.",
  "Ari Evans: Thank you so much.",
  "The examiner points to the gauge.",
].join("\n");
const review = {
  stands: "it goes on", who: chief.name, feels: "colder", wants: "An apology",
  learnt: "Marin found out about Ari's secret.", changed: "Professor Ortiz is offended.", ask: "How dare you?",
};

test("an anonymous speaker's action, answer and description survive together before review and after reload", () => {
  const play = readPlay(proposed, person, entry, { said, life });
  assert.equal(play.comes, "The examiner snatches the sheet. The examiner slides it back across the bench.");
  assert.deepEqual(play.scene[0], { who: "The examiner", does: "taps the table", says: "Use a fresh sheet and start here." });
  assert.doesNotMatch(JSON.stringify(play), /Ortiz|Thank you/);
  const played = [play.comes, ...play.scene.map(line => line.who === "-" ? line.says : line.who + ": " + (line.does ? "*" + line.does + "* " : "") + line.says)].join("\n");
  const prompt = buildSceneRequest(person, entry, said, { life, played });
  assert.doesNotMatch(prompt.userMessage, /Ortiz|Thank you/);
  assert.match(prompt.systemPrompt, /unnamed person/);
  assert.deepEqual(prompt.tool.schema.properties.who.enum, ["nobody they know", witness.name]);
  assert.equal(buildSceneRequest(person, { ...entry, hangs: {} }, said, { life, played }).tool.schema.properties.stand, undefined);
  const beat = readScene({ ...review, ...play }, person, said, entry, { life, voice: true });
  assert.equal(beat.lines.map(line => (line.who ? line.who + ": " : "") + line.says).join("\n"), played);
  assert.equal(beat.who, "");
  assert.equal(beat.feels, "the same");
  assert.equal(beat.wants, "");
  assert.equal(beat.learnt, undefined);
  assert.doesNotMatch(JSON.stringify(beat), /Ortiz|Marin/);
  const saved = withSceneBeat(person, { entryId: entry.id, said, beat }, { date: entry.date });
  const reloaded = normalizePerson(JSON.parse(JSON.stringify(saved)));
  assert.equal(reloaded.people[0].feels, 55);
  assert.equal(reloaded.people[0].wants, chief.wants);
  assert.doesNotMatch(JSON.stringify(reloaded.diary), /Ortiz|Marin/);
  assert.match(JSON.stringify(reloaded.diary), /Use a fresh sheet/);
});

test("the only answer need not be thrown out with a guessed name, even without a preset", () => {
  const gate = { ...entry, text: "A ferry is about to leave.", lines: [{ who: "The deck officer", says: "Can I see your ticket?" }] };
  const said = "Will this do?";
  const play = readPlay("Elias Shore pockets the stub.\nElias Shore: *waves you on* Take the next ferry.", person, gate, { said });
  assert.equal(play.comes, "The deck officer pockets the stub.");
  assert.equal(play.scene[0].who, "The deck officer");
  assert.equal(readScene(play, person, said, gate, { voice: true }).lines.at(-1).says, "*waves you on* Take the next ferry.");
  const met = readPlay("The deck officer: My name is Elias Shore.\nElias Shore: Take the next ferry.", person, gate, { said });
  assert.equal(readScene(met, person, said, gate).introduced.name, "Elias Shore");
});

test("keep the existing role when only the narration or a first name guessed a familiar face", () => {
  for (const who of ["The examiner", "Marin"]) {
    const play = readPlay("Professor Ortiz takes the sheet.\n" + who + ": Please try again.", person, entry, { said, life });
    assert.equal(play.comes, "The examiner takes the sheet.");
    assert.equal(play.scene[0].who, "The examiner");
  }
});

test("an actual name, explicit contact or unambiguous alias identifies a witness, a mention does not", () => {
  const role = { who: "The examiner", says: "Please take a seat." };
  const named = { who: "Professor Ortiz", says: "You can start now." };
  const page = { ...entry, text: "Professor Ortiz takes a sheet." };
  const reply = readScene({ ...review, scene: [named] }, person, said, page, { voice: true, life });
  assert.equal(reply.who, chief.name);
  assert.equal(reply.feels, "colder");
  assert.equal(reply.wants, review.wants);
  assert.equal(readScene({ ...review, scene: [named] }, person, "Professor Ortiz, come in!", entry, { life }).who, chief.name);
  assert.equal(readScene({ scene: [named] }, person, said, entry, { life, absent: [chief.name] }), null);
  const speaker = lines => respondingContact(person, entry, lines, chief.name, { life });
  assert.equal(speaker([role, { who: witness.name, says: "Ask Professor Ortiz." }]), "");
  assert.equal(speaker([{ ...named, me: true }, { ...named, hidden: true }, { ...named, says: " " }]), "");
  assert.equal(speaker([named]), chief.name);
  assert.equal(speaker([{ who: "Marin", says: "*shakes their head*" }]), chief.name);
  const two = { ...person, people: [...person.people, { name: "Marin Fletcher" }] };
  assert.equal(respondingContact(two, entry, [{ who: "Marin", says: "Over here." }], chief.name, { life }), "");
});

test("a discarded answer cannot close the exchange or be counted as the listener's help", () => {
  const repeated = { who: chief.name, says: "You can start now." };
  const existing = { ...entry, lines: [repeated] };
  const other = { who: witness.name, says: "I need a pencil." };
  const result = { ...review, stands: "it ends well for them", scene: [repeated, other] };
  assert.equal(readScene(result, person, said, existing, { life, voice: true }), null);
  assert.equal(readScene(result, person, said, existing, { life }), null);
  assert.equal(readPlay("Marin Ortiz: You can start now.\nSol Rivers: I need a pencil.", person, existing, { life, said }), null);
  const play = readPlay("Sol Rivers: I need a pencil.\nMarin Ortiz: You can start now.", person, existing, { life, said });
  assert.deepEqual(play.scene.map(line => line.who), [witness.name]);
  assert.equal(missedDisclosure({ response: repeated.says }, said, play, "Help!"), "Help!");
  const beat = readScene({ ...review, ...play }, person, said, existing, { life });
  assert.equal(beat.who, "");
  assert.equal(beat.feels, "the same");
});

test("a genuine arrival keeps its identity and a missing person cannot borrow another's role", () => {
  const lines = [{ who: "", says: "Professor Ortiz enters from the corridor." }, { who: chief.name, says: "Did you call?" }];
  assert.deepEqual(sceneSpeakers(person, entry, lines, { life, said }), lines);
  assert.equal(sceneSpeakers(person, entry, lines, { life, said, away: [chief.name] }), null);
});

test("compare prior speech per speaker, keeping a deliberate refusal but never the player's own words", () => {
  const said = "Would you take double the price?";
  const read = (words, who, next = said) => {
    const page = { ...entry, lines: [{ me: true, who: person.name, says: "Can I buy it?" }, { who: chief.name, says: words }] };
    return readPlay(who + ": *shakes their head* " + words, person, page, { life, said: next });
  };
  for (const words of ["No.", "I will not sell it."]) {
    assert.equal(read(words, chief.name).scene[0].says, words);
    assert.equal(read(words, chief.name, words), null);
  }
  const words = "It belongs to the school.";
  assert.equal(read(words, "Professor Ortiz"), null);
  assert.equal(read(words, witness.name).scene[0].says, words);
});

test("a new scene can introduce different people without borrowing the previous speaker's role", () => {
  const page = { ...entry, lines: [{ who: "The coxswain", says: "That is the final crossing." }] };
  const newArrival = [{ who: "Sam Park", says: "Welcome to the island." }];
  assert.deepEqual(sceneSpeakers(person, page, newArrival), newArrival);
  const continued = [...newArrival, { who: "", says: "The coxswain pulls the rope taut." }];
  assert.equal(sceneSpeakers(person, page, continued)[0].who, "The coxswain");
});

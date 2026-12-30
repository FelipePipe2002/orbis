/*! Orbis — respect what the cast can do and say, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePerson } from "../../runtime/person.js";
import { castDirection } from "../../runtime/castProfile.js";
import { buildSaidRequest, freshAnswers } from "./personTalk.js";
import { absentOnPage, fitsScene } from "./personPresence.js";
import { fitsCastQuotes, fitsCastSpeech } from "./castSpeech.js";

const date = "2004-07-01";
const one = {
  name: "Rui Dean", is: "a teammate", aliases: ["Rui"], voice: { calls: "by the surname" },
  guardian: "Raised by his aunt", appearance: "Green eyes and silver hair.",
  keeps: ["Hides a stolen copper astrolabe."], friends: ["Collects brass windmills."],
  from: "2004-03-10", school: [{ from: "2004-03-10", to: "2006-05-22" }],
  roles: [{ text: "captain", from: "2005-07-01" }],
};
const life = { cast: { teammate: one }, stages: { names: ["First", "Second"], day: "09-01", place: { from: "09-01", to: "06-01", town: "Hill" } } };
const person = normalizePerson({ name: "Jo Ray", entered: "2003-09-01", age: 13, town: "Port", people: [{ ...one, feels: 45 }] });
const context = { date, life };
test("stranger, confidant and public scene have different audiences without giving a motive away", () => {
  const who = one.name;
  const asked = buildSaidRequest(person, who, "Who signs your forms?", { ...context, note: castDirection(life, one, date), keeps: one.keeps[0] });
  assert.match(asked.systemPrompt, /whom you call "Ray"/);
  assert.match(asked.systemPrompt, /Raised by his aunt/);
  assert.doesNotMatch(asked.systemPrompt, /windmills|astrolabe/);
  const drafts = ["Jo. My aunt will sign the form.", "I stole a copper astrolabe.", "My parents would be furious.", "I collect brass windmills.", "Ray, I'll ask my aunt."];
  assert.deepEqual(freshAnswers(person, who, "Who signs your forms?", drafts, context), [drafts.at(-1)]);
  const friends = { ...person, people: [{ ...person.people[0], feels: 84 }] };
  assert.ok(fitsCastSpeech(friends, who, drafts[3], { ...context, direct: true }));
  assert.ok(!fitsCastSpeech(friends, who, drafts[3], context));
  assert.ok(!fitsCastSpeech(friends, who, drafts[1], { ...context, direct: true }));
});

test("check only the speaker's public record in direct, attributed and follow-up dialogue", () => {
  const answer = words => fitsCastSpeech(person, one.name, words, context);
  for (const words of ["My parents will sign it.", "What would my parents say?", "I'm the captain.", "My red hair.", "Look at my blue eyes.", "Hello Jo, come in."]) assert.equal(answer(words), false, words);
  for (const words of ["I miss my parents.", "My aunt will sign.", "Your red hair.", "My green eyes.", "Ray! Come in."]) assert.ok(answer(words), words);
  assert.ok(fitsCastSpeech(person, one.name, "I'm the captain.", { ...context, date: "2005-07-01" }));
  assert.ok(!fitsCastQuotes(person, "“My parents would say no,” says Rui.", context));
  assert.ok(!fitsCastQuotes(person, "Rui Dean asks, “Will my parents sign?” Then Rui says, “My parents will sign.”", context));
  assert.ok(fitsCastQuotes(person, "Rui watches. “My parents would say no,” says Pat.", context));
  assert.ok(!fitsScene([{ who: "Rui", says: "I am the captain." }], person, { date, text: "Rui is here." }, { life }));
});

test("a schoolmate at home needs a visit, even outside the active contact list", () => {
  const home = { ...person, people: [], entered: "2003-09-01" };
  const visible = "You remember the box. “It's hollow,” says Rui, sitting on your floor.";
  const wrong = (text, told) => absentOnPage(home, { date, text, told }, life);
  assert.ok(wrong(visible));
  assert.ok(!wrong(visible, "Rui visits for the day."));
  assert.ok(!wrong("“It's hollow,” Rui writes in the note tucked into your box."));
  assert.ok(!wrong("“It's hollow,” says Rui over the radio."));
  assert.ok(!wrong("You remember how Rui sits beside you."));
});

test("a future arrival cannot speak, be introduced by alias or appear in narration", () => {
  const page = { date: "2004-03-01", text: "A professional photographer arrives." };
  for (const line of [{ who: "Rui", says: "Hello." }, { says: "Rui Dean arrives with his camera." }]) {
    assert.equal(fitsScene([line], person, page, { life, near: [one.name], wish: "Bring Rui in." }), false);
  }
  assert.equal(fitsScene([{ says: "The photographer hands you the camera." }], person, page, { life }), true);
});

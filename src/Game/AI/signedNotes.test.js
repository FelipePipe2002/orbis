/*! Orbis — the reader of a signed note, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { deliveredNotes, signedProse } from "./signedNotes.js";
import { normalizePerson } from "../../runtime/person.js";

const date = "1972-05-06", later = "1972-05-08";
const words = "If you're lost, come and find me. Ria Chan.";
const plan = "I pack a note for the newcomers that says '" + words + "' and take the train.";
const text = "You pack the note in your bag. “If you’re lost, come and find me,” you write.";
const person = { name: "Ria Chan", people: [{ name: "Tom Bell" }], diary: [{ plan, date, text, went: "done" }] };

test("keep a signed invitation literal, including contractions, even when the narrator stops before the name", () => {
  const fixed = signedProse(person, plan, text);
  assert.ok(fixed.includes(words));
  assert.equal(signedProse(person, plan, fixed), fixed);
  assert.equal(signedProse(person, plan, "You pack the note. “If you’re lost, come and find me,” Leo says."), "You pack the note. “If you’re lost, come and find me,” Leo says.");
  assert.equal(signedProse(person, "{" + plan + "}", text), text);
});

test("the actual recipient can read the entire original text on delivery, even in an older abbreviated save", () => {
  assert.equal(deliveredNotes(person, "Tom Bell", later), "");
  const handed = { ...person, diary: [...person.diary, { date: later, text: "You hand Tom the note. “If you’re lost, come and find me,” he reads." }] };
  assert.equal(deliveredNotes(handed, "Tom Bell", date), "");
  assert.equal(deliveredNotes(handed, "Ted Bell", later), "");
  assert.ok(deliveredNotes(handed, "Tom Bell", later).includes("Ria Chan to Tom Bell (exact written words): “" + words + "”"));
  const unread = { ...handed, diary: [person.diary[0], { ...handed.diary[1], private: true }] };
  assert.equal(deliveredNotes(unread, "Tom Bell", later), "");
  assert.equal(deliveredNotes({ ...handed, people: [...person.people, { name: "Tom Chu" }] }, "Tom Bell", later), "");
});

test("a posted letter awaits receipt, and a proposed or failed delivery cannot reveal anything", () => {
  const plan = "I post a card to Tom Bell saying 'The bell is yours. Love, Ria.'";
  const read = (text, went = "done") => deliveredNotes({ ...person, diary: [{ date, plan, text, went }] }, "Tom Bell", date);
  assert.equal(read("You post the card to Tom Bell."), "");
  assert.equal(read("You try to hand the card to Tom Bell."), "");
  assert.equal(read("You hand the card to Tom Bell.", "refused"), "");
  assert.match(read("You hand the card to Tom Bell."), /Love, Ria\./);
  assert.match(deliveredNotes({ ...person, diary: [{ date, plan, text: "You post the card.", went: "done" },
    { date: later, text: "Tom Bell receives your card." }] }, "Tom Bell", later), /Love, Ria\./);
});

test("a reader takes the signed note just offered, even with a quotation in between", () => {
  const give = text => deliveredNotes({ ...person, diary: [{ plan, date, text, went: "done" }] }, "Tom Bell", later);
  assert.ok(give("You step up and hold out the note you have written. “" + words + "” Tom takes it and reads it.").includes(words));
  assert.equal(give("You offer the note. “No.” Dan takes it instead."), "");
  assert.equal(give("You offer the note. You reach for a key. Tom takes it."), "");
  assert.equal(give("You do not hold out the note. Tom takes it."), "");
  assert.equal(give("You hold out the note and a key. Tom takes it."), "");
});

test("pronouns need one addressed, completed, visibly received document", () => {
  const plan = "I write a note saying '" + words + "' and hand it to Tom Bell.";
  const text = "You write a note. Tom Bell looks up. You hand it to him, and he takes it. He puts the note in his pocket.";
  const read = (body, went = "done") => deliveredNotes({ ...person, people: [...person.people, { name: "Dan" }], diary: [{ plan, date, text: body, went }] }, "Tom Bell", later);
  assert.ok(read(text).includes(words));
  assert.equal(read(text, "part"), "");
  assert.equal(read(text.replace("Tom Bell", "Tom Bell watches as Dan")), "");
  assert.equal(read(text.replace("and he takes it", "but he refuses")), "");
  assert.equal(read(text.replace("puts the note", "puts a key")), "");
});

test("an addressed, folded message can be handed over by name", () => {
  const plan = "I write a note saying '" + words + "' and hand it to Tom Bell.";
  const read = text => deliveredNotes({ ...person, diary: [{ plan, date, text, went: "done" }] }, "Tom Bell", later);
  assert.ok(read("You write a note. “" + words + "” You fold it once and hand it to Tom Bell, who catches it without looking up.").includes(words));
  assert.ok(read("You write the note on a scrap of paper, fold it twice, and hand it to Tom Bell.").includes(words));
  assert.equal(read("You write a note. You fetch a key. You hand it to Tom Bell."), "");
  assert.equal(read("You write a note, pick up the key and hand it to Tom Bell."), "");
  assert.equal(read("You write a note. You hand it to Tom Bell?"), "");
});

test("an addressed handoff can refer to the person just approached, not another person nearby", () => {
  const plan = "I write a note saying '" + words + "' and hand it to Tom Bell.";
  const read = where => deliveredNotes({ ...person, diary: [{ plan, date, text: "You find Tom Bell " + where + ". “Hello,” he says. You hand him the note.", went: "done" }] }, "Tom Bell", later);
  assert.ok(read("at the gate").includes(words));
  assert.equal(read("with his friend"), "");
  assert.equal(read("at the gate. You meet Morgan"), "");
  assert.equal(read("at the gate. He walks away"), "");
});

test("a delivered note survives a reload with the sender intact and disappears on undo", () => {
  const before = normalizePerson({ ...person, diary: [] });
  const plan = "I write a note saying '" + words + "' and hand it to Tom Bell.";
  const row = { id: "train", kind: "plan", date, title: "At the station", plan, went: "done",
    text: "You write the note, fold it twice and hand it to Tom Bell. He puts the note away." };
  const after = normalizePerson(JSON.parse(JSON.stringify({ ...before, diary: [row] })));
  assert.ok(deliveredNotes(after, "Tom Bell", later).includes(words));
  assert.equal(deliveredNotes(after, "Jo", later), "");
  assert.equal(deliveredNotes(before, "Tom Bell", later), "");
});

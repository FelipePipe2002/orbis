/*! Open Historia — tests for the first scene of a life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { canStepIn, describePerson, hasLived, isFirstTurn, normalizePerson, withSceneBeat } from "../../runtime/person.js";
import { buildOpeningRequest, readOpening } from "./personOpening.js";

const person = normalizePerson({ name: "Mara Reed", trueName: "Mara Vance", about: "Eleven.", opening: "I sit in the last compartment. {it rains}", ready: true, money: { unit: "$", usual: 800 }, people: [{ name: "Ina Vance", is: "her mother" }], diary: [{ id: "life-start", date: "2001-09-01", round: 0, kind: "start", title: "Pupil" }] });
const answer = { where: "York, England", title: "The Last Compartment", opens: "Rain runs down the window of the last compartment, and the lamps have been lit although it is noon.", talk: [{ who: "Pim Jansen", says: "Is this seat free, Vance?" }, { who: "Mara Reed", says: "Yes." }], closes: "Pim puts one foot over the threshold and waits.", who: "Pim Jansen", could: ["I nod.", "I say that it is taken.", "I close the door."] };
const named = [{ name: "Pim Jansen", is: "a pupil" }];

test("the first page is asked for in the player's words, with what comes that day", () => {
  const { systemPrompt, userMessage, tool } = buildOpeningRequest(person, { named, ahead: ["The car. Two boys are not on the train."], date: "2001-09-01" });
  assert.match(userMessage, /1 September[^]*I sit in the last compartment\. it rains/);
  assert.match(systemPrompt, /Two boys are not on the train/);
  assert.match(systemPrompt, /has not met yet\]\n- Pim Jansen, a pupil/);
  assert.deepEqual(tool.schema.properties.who.enum.slice(1), ["Ina Vance", "Pim Jansen"]);
});

test("nobody says a word for the player, nor a name they do not know", () => {
  const { entry, where } = readOpening(answer, person, { date: "2001-09-01", named });
  assert.deepEqual([where, entry.kind, entry.who, entry.could[0]], ["York, England", "opening", "Pim Jansen", "I say that it is taken."]);
  const asked = normalizePerson({ ...person, asks: [{ who: "Pim Jansen", text: "Is this seat free?", date: "2001-09-01" }, { who: "Ina Vance", text: "Did you arrive?", date: "2001-09-01" }], diary: [entry] });
  assert.deepEqual(asked.asks.map((ask) => ask.who), ["Ina Vance"], "what is asked in the scene is answered there");
  assert.match(buildOpeningRequest({ ...person, opening: undefined }).systemPrompt, /has left it to you where and how it begins/);
  assert.deepEqual(entry.lines.map((line) => line.who), ["", "Pim Jansen", ""]);
  assert.equal(entry.lines[1].says, "Is this seat free, Reed?");
  assert.equal(readOpening({}, person), null);
});

test("it is stepped into, and until then who they are can be written anew", () => {
  const { entry } = readOpening(answer, person, { date: "2001-09-01", named });
  const begun = normalizePerson({ ...person, diary: [...person.diary, entry] });
  assert.deepEqual([hasLived(begun), isFirstTurn(begun), canStepIn(begun, begun.diary.at(-1), "2001-09-01")], [false, true, true]);
  assert.match(describePerson(begun), /Where it has begun, on 2001-09-01[^]*Rain runs down the window/);
  const played = withSceneBeat(begun, { entryId: entry.id, said: "Sit down.", beat: { lines: [{ who: "Pim Jansen", says: "Thanks." }], ends: "", changed: "", who: "", feels: "the same", wants: "", ask: "" } }, { date: "2001-09-01" });
  assert.deepEqual([hasLived(played), isFirstTurn(played)], [true, true]);
});

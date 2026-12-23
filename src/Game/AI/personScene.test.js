/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { SCENE_MOST, buildSceneRequest, readScene } from "./personScene.js";
import { normalizePerson } from "../../runtime/person.js";

const carlos = normalizePerson({ name: "Carlos Rivera", ready: true, work: "Engineer", money: { unit: "$", inHand: 100, usual: 800 }, people: [{ name: "Ana Lopez", is: "a recruiter", wants: "proof", feels: 30 }] });
const page = (lines = []) => ({ id: "p", date: "2026-07-24", kind: "plan", title: "Rejection", text: "She sent him away.", who: "Ana Lopez", ...(lines.length ? { lines } : {}) });
const mine = { who: "Carlos Rivera", says: "Look.", me: true };

test("what is done in a scene is told as done, and the first word settles nothing", () => {
  const first = buildSceneRequest(carlos, page(), "Wait. *opens the laptop*", {});
  assert.match(first.userMessage, /She sent him away\.[\s\S]*Carlos Rivera: Wait\.\n\[Carlos Rivera does this, and it has really happened before their eyes: opens the laptop\]/);
  assert.deepEqual([first.tool.schema.properties.stands.enum.length, "new_work" in first.tool.schema.properties], [1, false]);
  assert.equal(buildSceneRequest(carlos, page([mine]), "Well?", {}).tool.schema.properties.stands.enum.length, 3);
  assert.equal(buildSceneRequest(carlos, page([mine]), "Well?", { luck: "against" }).tool.schema.properties.stands.enum.length, 4, "badly only where luck is against them");
  assert.equal(buildSceneRequest(carlos, page(Array(SCENE_MOST - 1).fill(mine)), "Well?", {}).tool.schema.properties.stands.enum.includes("it goes on"), false, "and it comes to an end");
});

test("those speak who are there or are called in, and nobody says the same again", () => {
  const seen = page([{ who: "", says: "Rain." }, { who: "the porter", says: "Closed today." }, mine]);
  const who = (said) => buildSceneRequest(carlos, seen, said, {}).tool.schema.properties.scene.items.properties.who.enum;
  assert.deepEqual(who("Wait."), ["Ana Lopez", "the porter", "somebody who comes in now", "-"]);
  const beat = readScene({ scene: [{ who: "the porter", does: "shrugs", says: "Closed today." }, { who: "somebody who comes in now", does: "", says: "Let him in." }], stands: "it goes on" }, carlos, "Wait.", seen);
  assert.deepEqual(beat.lines, [{ who: "A newcomer", says: "Let him in." }]);
  assert.equal(readScene({ scene: [{ who: "Ana Lopez", does: "nods", says: "Wait." }], stands: "it goes on" }, carlos, "*stops her* Wait.", seen), null, "the player's own words are no answer");
});

test("nobody speaks for the player, and work is given only where a scene ends so", () => {
  const answer = { scene: [{ who: "Carlos Rivera", says: "I accept everything." }, { who: "Ana Lopez", does: "*closes the laptop.*", says: "\"You start on Monday.\"" }, { who: "-", says: "She holds out her hand." }], stands: "it ends well for them", changed: "He has work.", who: "Ana Lopez", feels: "closer", new_work: "Engineer at TandilTech", pay: "the same", ask: "" };
  const beat = readScene(answer, carlos, "Well?");
  assert.deepEqual(beat.lines, [{ who: "Ana Lopez", says: "*closes the laptop* You start on Monday." }, { who: "", says: "She holds out her hand." }]);
  assert.deepEqual([beat.ends, beat.work], ["well", "Engineer at TandilTech"]);
  assert.equal(readScene({ ...answer, stands: "it ends badly for them" }, carlos, "x").work, undefined);
  assert.equal(readScene({ scene: [] }, carlos, "x"), null);
});

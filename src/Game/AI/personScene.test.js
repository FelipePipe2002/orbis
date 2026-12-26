/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readPlay, SCENE_MOST, buildEndRequest, buildSceneRequest, isSaid, readEnd, readScene, sceneSoFar } from "./personScene.js";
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

test("whoever stands on a told page can answer, named or not, and somebody who is spoken to does", () => {
  const told = { id: "t", date: "2026-07-24", kind: "plan", title: "On the train", text: "Carlos sits down opposite a boy with a long nose, who holds his book tight." };
  const { there, reply, scene } = buildSceneRequest(carlos, told, "Do you play football?", {}).tool.schema.properties;
  assert.ok(reply);
  assert.equal(buildSceneRequest(carlos, told, "*nods*", {}).tool.schema.properties.reply, undefined, "nothing was said");
  assert.deepEqual(readScene({ there: ["the boy with a long nose"], spoken_to: "the boy with a long nose", reply: { does: "", says: "Quidditch, you mean?" }, scene: [], stands: "it goes on" }, carlos, "Do you play football?", told, { voice: true }).lines.length, 1);
  assert.ok(there);
  assert.equal(scene.items.properties.who.enum, undefined);
  const answer = { there: ["the boy with a long nose"], scene: [{ who: "-", says: "Carlos sits down opposite a boy with a long nose, who holds his book tight. The train slows down at last." }, { who: "the boy with a long nose", says: "Quidditch, you mean?" }], stands: "it goes on" };
  assert.deepEqual(readScene(answer, carlos, "Do you play football?", told, { voice: true }).lines, [{ who: "", says: "The train slows down at last." }, { who: "the boy with a long nose", says: "Quidditch, you mean?" }]);
  assert.equal(readScene({ ...answer, scene: answer.scene.slice(0, 1) }, carlos, "Do you play football?", told, { voice: true }), null, "nobody says a word");
  assert.ok(readScene({ ...answer, scene: answer.scene.slice(0, 1) }, carlos, "Do you play football?", told));
  assert.deepEqual([isSaid("*nods*"), isSaid("Yes. *nods*"), isSaid("{he wins}")], [false, true, false]);
  assert.equal(readScene({ scene: [{ who: "Ana Lopez", says: "Here I am." }], stands: "it goes on" }, carlos, "Ana?", told, { absent: ["Ana Lopez"] }), null);
});

test("what hangs in the balance says how it stands, moves with the player, and is decided soon", () => {
  const match = { ...page(), title: "The match", hangs: { went: "refused", comes: "They lose by a goal." }, lines: [{ who: "", says: "One to two, and a minute left." }, { who: "Ana Lopez", says: "Shoot!" }] };
  const { tool, systemPrompt } = buildSceneRequest(carlos, match, "*shoots*", {});
  assert.ok(tool.schema.properties.stand);
  assert.ok(!systemPrompt.includes("They lose by a goal"), "it does not know how it would have ended");
  assert.match(systemPrompt, /comes off in part/);
  assert.match(buildSceneRequest(carlos, match, "*shoots*", { luck: "with" }).systemPrompt, /comes off, and wins them ground/);
  assert.equal(buildSceneRequest(carlos, { ...match, lines: [...match.lines, mine, mine, mine] }, "*shoots*", {}).tool.schema.properties.stands.enum.includes("it goes on"), false);
  const beat = readScene({ scene: [{ who: "Ana Lopez", says: "It is in!" }], stand: "Two to two, half a minute left", stands: "it goes on" }, carlos, "*shoots*", match);
  assert.equal(beat.lines.at(-1).says, "Two to two, half a minute left.");
  assert.match(buildEndRequest(carlos, match, {}).userMessage, /would have ended so: They lose/);
  assert.deepEqual(readEnd({ stands: "it ends well for them", told: "They won by one goal, which was his." }), { went: "done", told: "They won by one goal, which was his." });
  assert.equal(readEnd({ stands: "x" }), null);
});

test("a great moment goes where the player goes, and whoever is far away does not speak in it", () => {
  const request = buildSceneRequest(carlos, page([{ who: "the porter", says: "Closed." }]), "I run. Ana!", { story: { along: [] }, absent: ["Ana Lopez"] });
  const { comes, scene } = request.tool.schema.properties;
  assert.match(comes.description, /is where they were running to/);
  assert.ok(!scene.items.properties.who.enum.includes("Ana Lopez"));
  const later = buildSceneRequest(carlos, page([mine]), "I run.", { story: { along: ["Ana Lopez"] } });
  assert.match(later.userMessage, /\[Ana Lopez is in it with Carlos Rivera/);
  assert.equal(later.tool.schema.properties.stands.enum.length, 1, "it is not over with the second word");
  const played = (count) => buildSceneRequest(carlos, page(Array(count).fill(mine)), "I run.", { story: { along: [] } });
  assert.match(played(1).systemPrompt, /it is far from over/);
  assert.deepEqual([played(3), played(4), played(8)].map((request) => request.tool.schema.properties.stands.enum.length), [1, 3, 2]);
  assert.doesNotMatch(buildSceneRequest(carlos, page(), "I run.", {}).tool.schema.properties.comes.description, /running to/);
  const beat = readScene({ comes: "Carlos stands in the street.", scene: [{ who: "a driver", says: "Get in, then." }], stands: "it goes on" }, carlos, "I run.", page());
  assert.deepEqual(beat.lines.map((line) => line.says), ["Carlos stands in the street.", "Get in, then."]);
});

test("a scene is told what comes of the deed first, and is not shown the last round of the others to give back", () => {
  const lines = [{ who: "", says: "The pitch." }, { who: "Nell", says: "I race him.", me: true }, { who: "Draco", says: "Go on." }, { who: "Ron", says: "Is this a match?" }, { who: "Ida", says: "It is not." }];
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [] });
  const entry = { id: "p", date: "1992-09-19", title: "The pitch", lines, now: "Draco is ahead." };
  const asked = (more) => buildSceneRequest(nell, entry, "I stay low.", more).userMessage;
  assert.deepEqual([/Go on/, /Is this a match/, /It is not/, /Draco is ahead/].map((one) => one.test(asked())), [true, false, true, true]);
  assert.deepEqual([/Go on/, /It is not/, /Draco is ahead/].map((one) => one.test(asked({ again: true }))), [false, false, true]);
  assert.match(sceneSoFar(nell, entry), /Is this a match/);
  const beat = readScene({ comes: "She clips the post and stretches out her hand.", scene: [{ who: "Draco", says: "I was first." }], stands: "it goes on", changed: "Draco has won." }, nell, "I stay low.", entry);
  assert.deepEqual(beat.lines.map((line) => line.says), ["She clips the post and stretches out her hand.", "I was first."]);
});

test("nobody is given the player's own words, and who only does something says nothing", () => {
  const { scene } = readPlay("Filch: *points a finger* You are out of bed.\nFilch: I can hear you breathing. I won't tell.\nMrs Norris: *stares at the needle*\nMrs Norris: *yawns* …", { name: "Eli Whit" }, {}, { said: "*I look down.* \"I can hear you breathing. I won't tell.\"" });
  assert.deepEqual(scene.map(({ who, does, says }) => [who, does, says]), [["Filch", "points a finger", "You are out of bed."], ["Mrs Norris", "", "*stares at the needle*"], ["Mrs Norris", "", "*yawns*"]]);
});

test("an animal does something in a scene, and its words are left out", () => {
  const raised = normalizePerson({ name: "Arn Holt", ready: true, people: [{ name: "Mother", is: "his adoptive mother, a bear", animal: true, feels: 85 }, { name: "Ada Quill", is: "a teacher", feels: 50 }] });
  const den = { id: "p", date: "1991-05-15", kind: "opening", title: "The den", text: "Mother stands beside you, and Ada Quill waits.", who: "Ada Quill" };
  const { lines } = readScene({ there: ["Mother"], scene: [{ who: "Mother", does: "steps forward", says: "Danger is not food." }, { who: "Mother", does: "", says: "He stays." }, { who: "Ada Quill", does: "", says: "Good morning to you both." }], stands: "it goes on" }, raised, "Pip not eat you.", den);
  assert.deepEqual(lines, [{ who: "Mother", says: "*steps forward*" }, { who: "Ada Quill", says: "Good morning to you both." }]);
});

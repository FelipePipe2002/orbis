/*! Open Historia — tests for who may know the story behind the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildLoreRequest, buildSeemsRequest, readLore, readSeems } from "./personLore.js";
import { buildPostRequest } from "./personPost.js";
import { buildBornRequest, readStories } from "./personRequest.js";
import { buildSceneRequest } from "./personScene.js";
import { buildTalkRequest } from "./personTalk.js";

const passages = [{ id: "a", text: "The Vances live by the sea." }, { id: "b", text: "They helped the old king to flee. Only Orr and the minister know." }, { id: "c", text: "Mara has told nobody of her dream." }];
const lore = [{ ...passages[0], title: "Home", known: "all", who: [], family: false }, { ...passages[1], title: "The king", known: "some", who: ["Edmund Orr"], family: true }];
const person = normalizePerson({ name: "Mara Reed", trueName: "Mara Vance", about: "Eleven. In truth a spy.", lore, seems: "A quiet girl from the coast.", ready: true, work: "Student", money: { unit: "$", usual: 800 }, people: [{ name: "Edmund Orr", is: "a teacher", feels: 60 }, { name: "Pim Jansen", is: "a friend", feels: 60 }] });

test("each passage is asked about in the player's words, and keeps them", () => {
  const request = buildLoreRequest(person, passages);
  assert.match(request.userMessage, /passage2\. They helped the old king to flee\. Only Orr/);
  const { secret, family } = request.tool.schema.properties.passage1.properties;
  const said = (hidden, alone, who) => ({ title: "T", secret: secret.enum[hidden], family: family.enum[alone], who });
  const read = readLore({ passage1: said(0, 0, "Pim"), passage2: said(1, 0, "Orr, the minister and the family"), passage3: said(1, 1, "") }, passages, { nameOf: (name) => (name === "Orr" ? "Edmund Orr" : name) });
  assert.deepEqual(read.map((one) => one.text), passages.map((one) => one.text));
  assert.deepEqual(read.map((one) => [one.known, one.who, one.family]), [["all", [], false], ["some", ["Edmund Orr", "the minister"], true], ["none", [], false]]);
  const [one] = readLore({ passage1: said(1, 1, "her friend Pim") }, passages.slice(0, 1));
  assert.deepEqual([one.known, one.family, one.who], ["some", false, ["her friend Pim"]], "told to a friend, and not to the family");
  assert.deepEqual(readLore({ passage1: said(1, 0, "Mara, Mara Reed and Pim") }, passages.slice(0, 1), { own: ["Mara Reed", "Mara Vance"] })[0].who, ["Pim"]);
  assert.deepEqual(readLore({}, passages.slice(0, 1))[0].known, "all");
});

test("what people take them for does not say what is hidden, nor the name", () => {
  assert.match(buildSeemsRequest(person).userMessage, /what is hidden\]\n- They helped the old king/);
  assert.equal(readSeems({ seems: "A quiet girl of the Vance family who says little about home." }, person), "");
  assert.equal(readSeems({ seems: "A quiet girl from the coast, polite, always reading." }, person), "A quiet girl from the coast, polite, always reading.");
});

test("each is told what is theirs to know, and no word of the rest", () => {
  const talk = (who, shared) => buildTalkRequest(person, who, "Hello.", { shared }).systemPrompt;
  const orr = talk("Edmund Orr", [lore[1]]);
  assert.match(orr, /real name of Mara Reed is Mara Vance/);
  assert.match(orr, /\(a secret you share\) They helped the old king/);
  const pim = talk("Pim Jansen", [lore[0]]);
  assert.match(pim, /As people see Mara Reed: A quiet girl/);
  assert.doesNotMatch(pim, /Vance:|Mara Vance|spy|old king|secret/);
  const post = JSON.stringify(buildPostRequest(person, "Hello!", [{ key: "fan1", role: "a follower", mind: "who likes it", tones: ["kind"] }], {}));
  assert.doesNotMatch(post, /spy|Mara Vance|old king/);
});

test("a scene is led by somebody who knows, and is told what nobody there may say", () => {
  const { systemPrompt } = buildSceneRequest(person, { id: "p", date: "2001-01-01", kind: "story", title: "The quay", text: "Rain." }, "Hello.", { lore: [lore[1]] });
  assert.match(systemPrompt, /known only to the family, Edmund Orr\) They helped/);
  assert.match(systemPrompt, /nobody says it, guesses it/);
});

test("a life is set up from all that was written", () => {
  const typed = normalizePerson({ name: "Mara Reed", trueName: "Mara Vance", loreText: `${"The Vances are old. ".repeat(300)}Her aunt Ilse keeps the light.` });
  const { userMessage, tool } = buildBornRequest(typed, { country: "Nowhere", date: "2001-01-01" });
  assert.match(userMessage, /Her aunt Ilse keeps the light/);
  assert.match(userMessage, /The real name is Mara Vance: a secret/);
  assert.equal(tool.schema.properties.people.minItems, 7);
});

test("in a page, a letter and a talk the name nobody knows is not said by who does not know it", () => {
  const told = readStories({ act1: { title: "A word", opens: "Rain.", talk: [{ who: "Jansen", says: "You stand too close to the flame, Vance." }], ask: "Well?" }, act2: { title: "A letter", comes: "The boat is late.", letter: "Dear Mara Vance, come soon. Pim", ask: "When?" }, act3: { title: "Old days", opens: "Fog.", talk: [{ who: "Edmund Orr", says: "Good evening, Miss Vance." }], ask: "Tea?" } },
    { acts: [{ who: "Pim Jansen", date: "2001-01-01" }, { who: "Pim Jansen", date: "2001-01-02", letter: "by boat" }, { who: "Edmund Orr", date: "2001-01-03" }] }, person);
  assert.deepEqual(told.acts.map((act) => act.lines.at(-1)?.says ?? act.story), ["You stand too close to the flame, Reed.", "The boat is late. “Dear Mara Reed, come soon. Pim”", "Good evening, Miss Vance."]);
});

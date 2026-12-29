/*! Open Historia — tests for who may know the story behind the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildLoreRequest, isSaidHidden, buildSeemsRequest, buildToldRequest, privateStartingLore, readLore, readSeems, readTold } from "./personLore.js";
import { loreKnownTo } from "../../runtime/lore.js";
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

test("what the player says is known to few is a secret, whatever is made of it", () => {
  const said = (text) => isSaidHidden(person, { text });
  for (const text of ["Outside the family only three men know of it.", "Nobody will ever know.", "None of them knows for whom they work; only my family knows.", "I have told nobody of it.", "Lord Vance is my father."]) assert.equal(said(text), true, text);
  for (const text of ["I was taught at home by my aunt.", "The only shop in the village sold bread.", "Everybody knows the old mill."]) assert.equal(said(text), false, text);
  assert.equal(buildLoreRequest(person, passages, { hidden: true }).tool.schema.properties.passage1.properties.secret.enum.length, 1);
});

test("what people take them for does not say what is hidden, nor the name", () => {
  assert.match(buildSeemsRequest(person).userMessage, /what is hidden\]\n- They helped the old king/);
  assert.equal(readSeems({ seems: "A quiet girl of the Vance family who says little about home." }, person), "");
  assert.equal(readSeems({ seems: "A quiet girl from the coast, polite, always reading." }, person), "A quiet girl from the coast, polite, always reading.");
});

test("an isolated childhood is private by default, including on a missing or overconfident reply", () => {
  const child = { ...person, trueName: "", setupFacts: { isolated: true } };
  const memories = [{ id: "a", text: "Aprendí a pescar a los cinco años." }, { id: "b", text: "Pim Jansen me enseñó a coser." }];
  const fields = buildLoreRequest(child, memories).tool.schema.properties.passage1.properties;
  assert.equal(fields.secret.enum.length, 1);
  const [open, hidden] = buildLoreRequest(person, memories).tool.schema.properties.passage1.properties.secret.enum;
  const judged = readLore({
    passage1: { secret: open, family: fields.family.enum[0], who: "Pim Jansen" },
    passage2: { secret: hidden, family: fields.family.enum[1], who: "Pim Jansen", evidence: memories[1].text },
  }, memories, { person: child });
  assert.deepEqual(judged.map(one => one.known), ["none", "some"]);
  assert.deepEqual(loreKnownTo({ ...child, lore: judged }, child.people[0]), []);
  assert.deepEqual(loreKnownTo({ ...child, lore: judged }, child.people[1]).map(one => one.id), ["b"]);
  assert.equal(readLore({}, memories, { person: child })[0].known, "none");
  const later = [{ ...lore[0], told: [{ who: "Pim Jansen", date: "2001-01-01" }] }, lore[1]];
  const corrected = privateStartingLore(child, later);
  assert.equal(corrected[0].known, "none");
  assert.equal(corrected[0].told, later[0].told);
  assert.equal(corrected[1], lore[1]);
  assert.equal(later[0].known, "all");
  assert.equal(privateStartingLore(person, later), later);
});

test("unusual strength never turns an isolated child into a visible adult or exposes their backstory", () => {
  const child = { ...person, age: 11, setupFacts: { isolated: true, appearance: "A small child wearing a green coat." } };
  const prompt = buildSeemsRequest(child);
  assert.match(prompt.systemPrompt, /Age 11/);
  assert.doesNotMatch(prompt.userMessage, /king|Vances|spy/);
  const reply = { seems: "A muscular young man of twenty who knows all the royal secrets." };
  assert.equal(readSeems(reply, child), child.setupFacts.appearance);
  assert.equal(readSeems(undefined, child), child.setupFacts.appearance);
  assert.equal(readSeems(reply, { ...child, setupFacts: { isolated: true } }), "");
  assert.equal(readSeems(reply, { ...child, setupFacts: { isolated: true, appearance: "Mara Vance" } }), "");
});

test("a private thought, narrator note or previous speaker's words cannot disclose a memory", () => {
  const secret = "We hid the king.";
  const about = { ears: [person.people[1]], passages: [lore[1]], words: "Pim: " + secret };
  const fields = buildToldRequest(person, about).tool.schema.properties.secret1.properties;
  const answer = { secret1: { by: secret, told: fields.told.enum[3] } };
  for (const byPlayer of ["Hello.", "{GM: We hid the king.}", "*I remember that we hid the king.*", "", "We hid {something} the king."]) {
    assert.deepEqual(readTold(answer, { ...about, byPlayer, words: byPlayer + "\n" + about.words }), []);
  }
  const thought = "*I remember that we hid the king.*";
  const shown = { secret1: { ...answer.secret1, witnessed: "shown" } };
  assert.deepEqual(readTold(shown, { ...about, byPlayer: thought, words: thought }), []);
  const deed = "I show Pim the king's seal.";
  assert.deepEqual(readTold({ secret1: { ...shown.secret1, by: deed } }, { ...about, byPlayer: "*" + deed + "*", words: deed }), [{ id: "b", who: "Pim Jansen" }]);
  assert.deepEqual(readTold(answer, { ...about, byPlayer: secret, words: "Mara: " + secret }), [{ id: "b", who: "Pim Jansen" }]);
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
  const told = readStories({ story1: { title: "Tuesday. Mara set out to (in her own words:", opens: "Rain.", talk: [{ who: "A teacher", says: "Vance, Mara." }] }, story2: { title: "The hall", opens: "Rain falls on the lake.", talk: [{ who: "A teacher", says: "Vance, Mara." }] } }, { points: [{ id: "a", title: "The quay" }, { id: "b" }] }, person).story;
  assert.deepEqual(told.map((one) => [one.title, one.lines.at(-1).says]), [["The quay", "Reed, Mara."], ["The hall", "Reed, Mara."]], "in the scenario's own story, too, nobody says the name; and a question is no headline");
  assert.match(userMessage, /The real name is Mara Vance: a secret/);
  assert.equal(tool.schema.properties.people.minItems, 0);
  assert.equal(tool.schema.properties.people.maxItems, 10, "long biographies still have room for a large household");
});

test("in a page, a letter and a talk the name nobody knows is not said by who does not know it", () => {
  const told = readStories({ act1: { title: "A word", opens: "Rain.", talk: [{ who: "Jansen", says: "You stand too close to the flame, Vance." }], ask: "Well?" }, act2: { title: "A letter", comes: "The boat is late.", letter: "Dear Mara Vance, come soon. Pim", ask: "When?" }, act3: { title: "Old days", opens: "Fog.", talk: [{ who: "Edmund Orr", says: "Good evening, Miss Vance." }], ask: "Tea?" } },
    { acts: [{ who: "Pim Jansen", date: "2001-01-01" }, { who: "Pim Jansen", date: "2001-01-02", letter: "by boat" }, { who: "Edmund Orr", date: "2001-01-03" }] }, person);
  assert.deepEqual(told.acts.map((act) => act.lines.at(-1)?.says ?? act.story), ["You stand too close to the flame, Reed.", "The boat is late. “Dear Mara Reed, come soon. Pim”", "Good evening, Miss Vance."]);
});

test("what was told is asked of those who heard it, and a part stays a part", () => {
  const ears = person.people;
  const about = { ears, passages: [lore[1]], name: true, words: "Mara Reed: We are the Vances.", others: ["Ada Moe"] };
  const { properties } = buildToldRequest(person, about, { date: "2001-01-01" }).tool.schema;
  const [, hint, part, whole] = properties.secret1.properties.told.enum;
  const [heard, missed] = properties.heard1.enum;
  const [keeps, confides] = properties.then1.properties.does.enum;
  const answer = { secret1: { by: "We are the Vances.", told: whole }, name: properties.name.enum[1], heard1: missed, heard2: heard, then1: { does: keeps }, then2: { does: confides, whom: "Ada Moe" } };
  assert.deepEqual(readTold(answer, about, { date: "2001-01-01", roll: () => 0 }), [{ id: "b", passes: { to: "Ada Moe", on: "2001-01-04" }, who: "Pim Jansen" }, { id: "name", who: "Pim Jansen", passes: { to: "Ada Moe", on: "2001-01-04" } }]);
  assert.deepEqual(readTold({ ...answer, name: "no", secret1: { by: "x y z", told: hint } }, about), []);
  assert.deepEqual(readTold({ ...answer, name: "no", then2: undefined, secret1: { by: "We hid a king.", told: part } }, { ...about, words: "We hid a king.", learnt: "They hid a king." }), [{ id: "b", part: "They hid a king.", who: "Pim Jansen" }]);
  assert.deepEqual(readTold({ ...answer, name: "no", secret1: { by: "", told: part } }, { ...about, learnt: "Mara is friendly." }), [], "what no words gave away was not told");
});

test("only whoever talks with somebody who has secrets is asked what they have learnt, and not that there are any", () => {
  const { tool } = buildTalkRequest(person, "Pim Jansen", "Hello.", {});
  assert.doesNotMatch(tool.schema.properties.learnt.description, /secret/i);
  assert.equal(buildTalkRequest({ ...person, lore: undefined, trueName: undefined }, "Pim Jansen", "Hello.", {}).tool.schema.properties.learnt, undefined);
  const quiet = buildTalkRequest(person, "Pim Jansen", "Hello.", { shared: [{ ...lore[1], quiet: true, from: "Edmund Orr" }] });
  assert.match(quiet.systemPrompt, /Edmund Orr told you of it, and Mara Reed does not know that you know/);
  assert.equal(quiet.tool.schema.properties.shows.enum.length, 2);
});

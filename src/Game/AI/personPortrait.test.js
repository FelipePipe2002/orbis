/*! Open Historia — tests for who the people around somebody are © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildPortraitRequest, lackingPortraits, readPortraits, withPortraits } from "./personPortrait.js";
import { buildPlayRequest, readPlay, readScene } from "./personScene.js";
import { buildSaidRequest, buildTalkRequest, readSaid } from "./personTalk.js";
import { normalizePerson, wasThere, withDaysLived } from "../../runtime/person.js";

const tomas = () => normalizePerson({
  name: "Tomas Paz", ready: true, about: "I mend radios.", money: { unit: "$", inHand: 5, usual: 80 },
  people: [{ name: "Vera", is: "a flatmate", feels: 50 }, { name: "Graciela Paz", is: "his mother", feels: 85, away: true }, { name: "Pancho", is: "his dog", animal: true, feels: 85 }],
});

test("everybody but an animal gets a portrait once, and what is hidden stands by itself", () => {
  const person = tomas(), others = lackingPortraits(person);
  assert.deepEqual(others.map((one) => one.name), ["Vera", "Graciela Paz"]);
  assert.match(buildPortraitRequest(person, others).userMessage, /1\. Vera, a flatmate[\s\S]*2\. Graciela Paz/);
  const found = readPortraits("1. Vera: She carries a thermos and knows every form the hospital has. One notices that she likes somebody when she sits down.\nTalks: dryly, with a nickname, often saying \"Don't get your hopes up\".\nHides: she pays her sister's debt.\n\n2. Graciela always sends sweets and asks after the neighbours for an hour. She talks fast and warmly. She hides the fact that her roof leaks.", others);
  assert.match(found.Vera.portrait, /^She carries a thermos/);
  assert.deepEqual([found.Vera.talks, found.Vera.hides], ["dryly, with a nickname.", "she pays her sister's debt."], "a phrase they are known by is not kept");
  assert.deepEqual([found["Graciela Paz"].portrait.includes("hides"), /roof leaks/.test(found["Graciela Paz"].hides)], [false, true], "also where it comes in one piece");
  const drawn = normalizePerson(withPortraits(person, found));
  assert.equal(lackingPortraits(drawn).length, 0);
  assert.equal(drawn.people[0].voice.way, "dryly, with a nickname.");
});

test("in a talk they are themselves, know the pages they were on, and are on the phone where they live elsewhere", () => {
  const person = normalizePerson({ ...tomas(), diary: [{ id: "b", kind: "days", date: "2026-07-16", round: 1, you: true, title: "Sauce", text: "You cook, and Vera gets sauce on her shirt." }] });
  assert.deepEqual(["Vera", "Graciela Paz"].map((name) => wasThere(person.diary[0], name)), [true, false]);
  const asked = buildSaidRequest({ ...person, people: person.people.map((one) => ({ ...one, portrait: "Knows every form.", hides: "A debt.", talk: [{ me: true, text: "Hi.", date: "2026-07-15" }, { me: false, text: "Late.", date: "2026-07-15" }] })) }, "Vera", "Sorry about the shirt.", { date: "2026-07-17" });
  assert.match(asked.systemPrompt, /Knows every form[\s\S]*keep to yourself[\s\S]*A debt[\s\S]*sauce on her shirt/);
  assert.deepEqual(asked.turns.map((line) => line.me), [true, false, true]);
  assert.match(asked.turns.at(-1).text, /^\[Today, Friday 17 July\] Tomas Paz: Sorry/);
  assert.match(buildSaidRequest(person, "Graciela Paz", "Hi Mum.", { date: "2026-07-17" }).systemPrompt, /live in another town/);
  assert.equal(readSaid("[Today] Vera: *sits down* \"It matches my shift.\" *drinks*", person, "Vera"), "*sits down* It matches my shift. *drinks*");
  const { properties } = buildTalkRequest(person, "Vera", "Sorry.", { date: "2026-07-17", replied: "It matches my shift." }).tool.schema;
  assert.deepEqual(["says", "asked", "fact", "thinks"].filter((key) => key in properties), []);
  assert.ok(properties.agreed);
});

test("a scene is read from plain lines: what comes of it, who does and says what, and nothing of the player's", () => {
  const entry = { id: "p", date: "2026-07-17", title: "The door", lines: [{ who: "", says: "The bell rings." }, { who: "Vera", says: "Open it." }] };
  const play = readPlay("The door swings open, and your brother stands there with a cake.\n\nVera: *puts the cup down* \"You are early.\"\n**Tomas Paz:** Come in.\nThe postman: Somebody has to sign this.", tomas(), entry);
  assert.deepEqual(play, { comes: "The door swings open, and your brother stands there with a cake.", scene: [{ who: "Vera", does: "puts the cup down", says: "You are early." }, { who: "The postman", does: "", says: "Somebody has to sign this." }] });
  const beat = readScene({ ...play, stands: "it goes on" }, tomas(), "I open.", entry);
  assert.deepEqual(beat.lines.map((line) => line.says), ["The door swings open, and your brother stands there with a cake.", "*puts the cup down* You are early.", "Somebody has to sign this."]);
  assert.match(buildPlayRequest(tomas(), entry, { systemPrompt: "S", userMessage: "U" }).userMessage, /^U[\s\S]*each on a line of its own/);
  assert.equal(readPlay("", tomas(), entry), null);
});

test("what the days did between them is felt, with its reason, and whom one met stays", () => {
  const after = withDaysLived(tomas(), { bonds: [{ who: "Vera", up: true, because: "You cooked for her." }], met: [{ name: "Lola Ruiz", is: "a neighbour" }] }, { from: "2026-07-15", to: "2026-07-17", round: 2 });
  const vera = after.people.find((one) => one.name === "Vera");
  assert.ok(vera.feels > 50);
  assert.deepEqual(vera.why, { text: "You cooked for her.", date: "2026-07-17", up: true });
  assert.equal(after.people.find((one) => one.name === "Lola Ruiz").is, "a neighbour");
});

test("what was asked about somebody and stands there again is no part of who they are", () => {
  const found = readPortraits("1. Bruna, his brother's wife. likes them. Wants: to sell the boat before the winter comes\nBruna grew up on the river and still wants to see the sea; she laughs first.\nTalks: warmly, about everybody.\nHides: She has sold it already.", [{ name: "Bruna" }]);
  assert.match(found.Bruna.portrait, /^Bruna grew up/);
});

test("the labels are found inside a paragraph too, and are no part of what is told", () => {
  const { Pim } = readPortraits("1. Pim has kept bees for thirty years and wants somebody to leave them to; he is patient with everybody but his brother. Talks: he laughs at rain and asks about your mother. Hides: he is allergic to them.", [{ name: "Pim" }]);
  assert.deepEqual([Pim.talks, Pim.hides], ["he laughs at rain and asks about your mother.", "he is allergic to them."]);
  assert.doesNotMatch(Pim.portrait, /Talks|Hides/);
});

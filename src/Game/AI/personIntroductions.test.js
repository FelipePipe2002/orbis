/*! Orbis — introductions across visible pages, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { speakerOnPage } from "../../runtime/speakerOnPage.js";
import { introduction, introductions, withIntroductions } from "./personIntroductions.js";
import { readLeft } from "./personChain.js";
import { readNext } from "./personNext.js";
import { readOpening } from "./personOpening.js";
import { readScene } from "./personScene.js";

const date = "2001-04-01";
const jo = { name: "Jo Reed", aliases: ["Jo", "Jay"], is: "an apprentice", manner: "patient", voice: { way: "quietly" } };
const other = { name: "Jo Gale", aliases: ["Jo", "Jay"], is: "a courier" };
const life = { cast: { jo, guard: { name: "Ren Dale", aliases: ["Ren"] } } };
const both = { cast: { jo, other } };
const person = normalizePerson({ name: "Mira Chen", age: 18, town: "Lisbon" });
const page = { id: "boat", date, round: 1, kind: "story", text: "Ren Dale checks tickets. A nervous passenger, Jo, sits beside you. “I'm Mira,” you say. “I'm Jo.” The whistle blows." };
const names = (entry, cast = life, player = person) => introductions(player, entry, { life: cast }).map(one => one.name);

test("a brief exchange inside an earlier page gives the player a real contact after the sequence", () => {
  const next = { ...page, id: "dock", text: "Across the room Ren Dale waves to the captain." };
  const logged = { ...person, diary: [page, next] };
  const met = logged.diary.reduce((p, entry) => withIntroductions(p, entry, { life }), logged);
  const again = normalizePerson(JSON.parse(JSON.stringify(met)));
  assert.deepEqual(again.people.map(one => one.name), [jo.name]);
  const [known] = again.people;
  assert.deepEqual([known.is, known.voice.way, known.manner, known.met], [jo.is, "quietly", "patient", date]);
  assert.equal(speakerOnPage(again, page, "Jay"), jo.name);
  assert.equal(withIntroductions(again, page, { life }), again);
  for (const text of [
    "You say, “I'm Mira.” “My name’s Jay,” the passenger replies.",
    "“Call me Jo,” says the passenger. “I'm Mira,” you reply.",
    "“I'm Jo.” You say, “I'm Mira.”", "You and Jo Reed exchange names.", "You exchange names with Jay.",
  ]) assert.deepEqual(names({ ...page, text }), [jo.name], text);
});

test("resolve a first name against the people present and leave ambiguous names alone", () => {
  assert.deepEqual(names(page, both), []);
  const withJo = { ...page, text: "Jo Reed sits beside you. “I'm Mira,” you say. “I'm Jo.”" };
  assert.deepEqual(names(withJo, both), [jo.name]);
  assert.deepEqual(names({ ...withJo, text: withJo.text + " Jo Gale greets you." }, both), []);
  assert.deepEqual(names({ ...page, text: "“I'm Mira,” you say. “I'm Jo,” says Jo Dale." }, both), ["Jo Dale"]);
  const first = { who: jo.name, says: "I'm Jo." };
  const last = { who: other.name, says: "Call me Jo." };
  assert.deepEqual(names({ ...page, text: "", lines: [first, last, first] }, both), [jo.name, other.name]);
  const player = { ...person, people: [jo, other] };
  assert.equal(speakerOnPage(player, page, "Jo"), "");
  assert.equal(speakerOnPage(player, withJo, "Jo"), jo.name);
  assert.equal(speakerOnPage(player, { lines: [first, last] }, "Jay"), "");
  assert.equal(speakerOnPage(player, { lines: [first, last] }, other.name), other.name);
  assert.equal(speakerOnPage(player, { lines: [first, { ...last, secret: true }] }, "Jay"), jo.name);
  assert.equal(speakerOnPage(player, { text: "“Jo Gale says hello,” he adds." }, "Jo"), "");
  assert.equal(speakerOnPage(player, { ...withJo, private: true }, jo.name), "");
});

test("the first name can belong to an archived contact, with the original history intact", () => {
  const old = { ...jo, feels: 84, met: "1999-03-05", talk: [{ date, text: "One more trip!" }] };
  const archived = normalizePerson({ ...person, archive: [old], people: [other] });
  const returning = { ...page, lines: [{ who: jo.name, says: "My name is Jo." }] };
  assert.equal(speakerOnPage(archived, page, "Jo"), "");
  const result = withIntroductions(archived, returning, { life: both });
  assert.deepEqual(result.people.map(one => one.name), [other.name, jo.name]);
  assert.equal(result.archive.length, 0);
  assert.equal(result.people[1], archived.archive[0]);
  assert.equal(result.people[1].talk[0].text, "One more trip!");
  assert.equal(result.people[1].met, old.met);
  assert.equal(speakerOnPage(result, returning, "Jo"), jo.name);
});

test("an adjacent continuation can finish a mutual introduction on the same day only", () => {
  const begin = { ...page, text: "Jo Reed sits next to you. “I'm Mira,” you say." };
  const finish = { ...page, id: "next", kind: "next", text: "“I'm Jo.” The whistle blows." };
  const player = { ...person, diary: [begin, finish] };
  assert.deepEqual(names(finish, both, player), [jo.name]);
  assert.equal(introductions(person, finish, { previous: begin, life: both })[0].name, jo.name);
  assert.deepEqual(names({ ...finish, date: "2001-04-02" }, life, player), []);
  assert.deepEqual(names({ ...finish, kind: "story" }, life, player), []);
  assert.deepEqual(names(finish, life, { ...person, diary: [{ ...begin, hidden: true }, finish] }), []);
});

test("do not introduce bystanders, distant or private speakers, lost contacts or invented player lines", () => {
  for (const text of [
    "You see Jo Reed through the window.", "“I'm Jo,” says the passenger across the room.",
    "“I'm Mira,” you say. Across the hall, a clerk says, “I'm Jo.”",
    "“I'm Mira,” you say. “I'm Jo,” you joke.", "“I'm Mira,” you say. “You should ask Jo.”",
    "“I'm Mira,” you say. “I'm Jo,” says Ren Dale.",
    "You ask Jo for the time.", "You overhear two people talking. “I'm Jo.” “I'm Mira.”",
    "You wish you could exchange names with Jo.", "“I'm Mira,” you say. “I'm not Jo.”",
    "“I'm Mira,” you say. “I am Sorry.”", "“I'm Mira,” you say. [Private] “I'm Jo.”",
  ]) assert.deepEqual(names({ ...page, text }), [], text);
  for (const change of [{ private: true }, { kind: "news" }, { kind: "heard" }, { kind: "start" }]) {
    assert.deepEqual(names({ ...page, ...change }), []);
  }
  for (const change of [{ hidden: true }, { animal: true }, { apart: true }, { dies: "1999-02-03" }, { from: "2002-01-01" }, { gone: [{ from: date }] }]) {
    assert.deepEqual(names(page, { cast: { jo: { ...jo, ...change } } }), [], JSON.stringify(change));
  }
  assert.deepEqual(names(page, life, { ...person, lost: [{ name: jo.name }] }), []);
  assert.deepEqual(names({ ...page, text: "", lines: [{ me: true, says: "{I'm Mira.}" }, { says: "“I'm Jo.”" }] }), []);
  assert.deepEqual(names({ ...page, text: "", lines: [{ who: "Visitor", says: "I'm Jo.", hidden: true }] }), []);
});

test("single-speaker readers preserve a preset identity without creating a second first-name contact", () => {
  const start = { ...page, text: "Jo Reed sits beside you." };
  const talk = [{ who: "Jo", says: "I'm Jo." }, { who: "Jo", says: "Could you hold this?" }];
  const answer = { title: "The ticket", opens: "Jo Reed sits beside you and takes out a ticket for the ferry.", talk };
  assert.equal(readOpening(answer, { ...person, opening: start.text }, { date, life, named: [jo] }).introduced.name, jo.name);
  assert.equal(readNext(answer, person, start, { life }).introduced.name, jo.name);
  assert.equal(readScene({ scene: talk }, person, "Hello.", start, { life }).introduced.name, jo.name);
  assert.equal(introduction(person, talk, { life: both, entry: page }), null);
  assert.equal(introduction(person, [{ who: "Ana Silva", says: "Me llamo Ana." }]).name, "Ana Silva");
  assert.equal(introduction(person, [{ who: "A stranger", says: "My name is Lea." }]).was, "A stranger");
});

test("a suggested contact still needs a real introduction or direct interaction on the pages", () => {
  const review = (name, pages, preset = life) => readLeft({ met: [{ name, is: "a new acquaintance" }] }, person, { pages, life: preset }).met;
  const seen = { ...page, text: "You see Ren Dale checking tickets across the room. At the door Jo Reed waits for a colleague." };
  for (const name of ["Jo Reed", "Ren Dale", "Jo", "Bo", "Somebody Else"]) assert.deepEqual(review(name, [seen]), [], name);
  for (const text of [
    "Will you meet Jo Reed?", "You hope to meet Jo tomorrow.", "‘Jo’ appears on a sign.",
    "“You meet Jo at the gate,” says Ren.", "You never meet Jo Reed.", "[Private] Jo Reed greets you.",
    "Jo Reed looks out of the window.", "You see Jo Reed and Jo Gale standing together.",
  ]) assert.deepEqual(review("Jo", [{ ...page, text }]), [], text);
  const spoken = { ...page, text: "“Mira,” says Jo Reed, handing you a pen. “Can you draw me a map?”" };
  const [contact] = review("Jo", [spoken, seen]);
  assert.deepEqual([contact.name, contact.is, contact.met], [jo.name, jo.is, date]);
  assert.deepEqual(review("Jo", [page], both), []);
  assert.deepEqual(review("Jo Reed", [page], both), []);
  const one = { ...page, text: "You meet Jo Gale at the pier." };
  assert.equal(review("Jo", [one], both)[0].name, other.name);
  assert.deepEqual(review("Jo", [one, spoken], both), []);
  assert.deepEqual(review("Jo", [{ date, text: "You meet Jo Lin. Jo Dale speaks to you." }], {}), []);
  assert.equal(review("Jo", [{ date, text: "You meet Jo Lin." }], {})[0].name, "Jo Lin");
  assert.deepEqual(review("Jo", [{ ...one, private: true }]), []);
  assert.deepEqual(review("Jo", [{ ...one, of: "n1" }]), []);
  assert.deepEqual(review("Jo", [{ ...one, of: "o2" }]), []);
  const neighbour = { date, text: "You meet Mina Wu at the lift." };
  assert.equal(review("Mina Wu", [neighbour])[0].name, "Mina Wu");
  assert.deepEqual(review("Mina Park", [neighbour]), []);
});

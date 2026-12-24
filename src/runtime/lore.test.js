/*! Open Historia — tests for the story behind the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { LORE_MOST, asCalled, isFamily, isShortLore, knowsNothing, knowsOf, knowsTrueName, loreKnownTo, loreTold, normalizeLore, passagesOf, seemsOf } from "./lore.js";
import { describePerson, normalizePerson, worldWithPerson } from "./person.js";

const squeeze = (value) => value.replace(/\s+/g, " ").trim();

test("what was written is kept word for word, in passages that end where a sentence does", () => {
  const written = `The Vances are old.\n\nThey left the world in 1642. ${"They wrote no letters and kept no servants. ".repeat(30)}\n\nMara is the last.`;
  const passages = passagesOf(written);
  assert.equal(squeeze(passages.map((one) => one.text).join(" ")), squeeze(written));
  assert.ok(passages.length >= 3 && passages.every((one) => one.text.length <= 900 && /[.!?]$/.test(one.text)));
  assert.equal(new Set(passages.map((one) => one.id)).size, passages.length);
  const endless = "word ".repeat(700);
  assert.equal(squeeze(passagesOf(endless).map((one) => one.text).join(" ")), squeeze(endless), "also where no sentence ends");
  assert.deepEqual(passagesOf("  \n\n "), []);
});

test("family is who is theirs, not whoever is a mother or a son", () => {
  for (const is of ["his mother", "her stern grandmother", "their twin sister", "his aunt, his mother's sister", "older brother", "his uncle and guardian"]) assert.equal(isFamily({ is }), true, is);
  for (const is of ["the mother of the seven Weasley children", "the son of a rich old wizarding family", "Lucius Malfoy's wife", "his brother's friend", "her foreman", ""]) assert.equal(isFamily({ is }), false, is);
  assert.equal(isFamily({ is: "her sister", animal: true }), false);
});

const lore = normalizeLore([
  { id: "a", title: "The house", text: "They live by the sea.", known: "all", who: ["x"] },
  { id: "b", title: "The name", text: "They are the last Vances.", known: "some", who: ["Edmund Orr", "the minister"], family: true },
  { id: "c", title: "The dream", text: "Mara dreams of the fire.", known: "none", family: true },
]);
const person = normalizePerson({ name: "Mara Reed", trueName: "Mara Vance", about: "Eleven, quiet.", lore, ready: true, people: [{ name: "Ina Vance", is: "her mother" }, { name: "Edmund Orr", is: "a teacher" }, { name: "Pim Jansen", is: "a friend" }] });

test("a passage is known to those it is written of, and to nobody else", () => {
  const [mother, orr, pim] = person.people;
  assert.deepEqual([mother, orr, pim].map((one) => loreKnownTo(person, one).map((passage) => passage.id).join("")), ["ab", "ab", "a"]);
  assert.deepEqual([mother, orr, pim].map((one) => knowsTrueName(person, one)), [true, true, false]);
  assert.equal(knowsOf(lore[1], { name: "Orr", is: "a teacher" }), true, "by a part of the name");
  assert.deepEqual(lore[0].who, [], "of what is no secret nobody is set down");
  assert.equal(lore[2].family, false);
});

test("whoever writes is told what is a secret and whose, and the name they go by", () => {
  assert.match(loreTold(lore)[1], /^- \(a secret: known only to the family, Edmund Orr, the minister\) They are/);
  const told = describePerson(person, { lore: lore.slice(1) });
  assert.match(told, /Everybody calls them Mara Reed\. Their real name is Mara Vance: a secret/);
  assert.match(told, /\(a secret: nobody knows it\) Mara dreams/);
  assert.match(told, /nobody says it, guesses it, hints at it/);
  assert.doesNotMatch(describePerson(person), /last Vances/, "only what it has to do with is told");
  assert.equal(seemsOf(person), "", "what the player wrote is not what strangers see");
  assert.equal(seemsOf({ about: "A baker." }), "A baker.");
});

test("nobody says a name they do not know, whatever they were given to say", () => {
  const [mother, orr, pim] = person.people;
  assert.equal(asCalled(person, pim, "Careful, Vance. Mara Vance! The Vances' house, Mara."), "Careful, Reed. Mara Reed! The Vances' house, Mara.");
  assert.equal(asCalled(person, orr, "Careful, Vance."), "Careful, Vance.");
  assert.equal(asCalled(person, pim, "The Vance family is a tale.", "Did you ever hear of a family called Vance?"), "The Vance family is a tale.", "asked about it, they may speak of it");
  assert.equal(asCalled(person, mother, "Mara Vance!"), "Mara Vance!");
  assert.equal(asCalled({ name: "Mara" }, pim, "Vance"), "Vance");
  assert.match(knowsNothing(person, pim), /Pim Jansen knows no secret of Mara Reed/);
  assert.deepEqual([knowsNothing(person, mother), knowsNothing(person, orr), knowsNothing({ name: "Mara" }, pim)], ["", "", ""]);
});

test("a life begins with its story as it was typed, however long", () => {
  const typed = "The Vances are old. ".repeat(2000);
  const { person: one } = worldWithPerson({}, { name: "Mara Reed", trueName: "Mara Vance", loreText: typed }, { date: "2001-01-01" });
  assert.equal(one.loreText.length, LORE_MOST);
  assert.equal(one.trueName, "Mara Vance");
  assert.equal(normalizePerson({ name: "Mara", trueName: "mara" }).trueName, undefined);
  assert.equal(isShortLore(lore), true);
  assert.equal(isShortLore(passagesOf(typed)), false);
});

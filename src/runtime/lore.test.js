/*! Open Historia — tests for the story behind the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { LORE_MOST, NAME_TOLD, asCalled, asPublic, isFamily, isShortLore, knowsNothing, knowsOf, knowsTrueName, learntOn, loreKnownTo, loreTold, normalizeLore, passagesOf, saysTrueName, seemsOf, withKnowingShown, withNothingTold, withSecretsPassed, withSecretsTold } from "./lore.js";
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

test("public names do not give away a shared first or last name, and a shared first name can belong to a friend", () => {
  assert.equal(asPublic(person, "Mara, Mara Vance, Vance’s, the Vances, Vanceford"), "Mara, Mara Reed, Reed’s, the Reeds, Vanceford");
  assert.equal(saysTrueName(person, "Mara and Vanceford are on the list"), false);
  const sameFamily = { name: "Ada Chen", trueName: "Jin Chen", people: [{ name: "Jin Martin" }] };
  assert.equal(asPublic(sameFamily, "Jin Martin sees Jin Chen. Jin waves to Ada Chen."), "Jin Martin sees Ada Chen. Jin waves to Ada Chen.");
  assert.equal(saysTrueName(sameFamily, "Ada Chen"), false);
  assert.equal(saysTrueName(sameFamily, "Jin Chen"), true);
  const apostrophe = { name: "Mae Hill", trueName: "Mae O’Rourke" };
  assert.equal(asPublic(apostrophe, "MAE O'ROURKE. O’Rourke!"), "Mae Hill. Hill!");
  assert.equal(saysTrueName(apostrophe, "O'Rourke"), true);
  assert.equal(asPublic({ name: "Mae Hill" }, "Mae O’Rourke"), "Mae O’Rourke");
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

test("whoever is told a secret knows it from then on, and only that one", () => {
  const [, , pim] = person.people;
  const told = normalizePerson(withSecretsTold(person, [{ id: "c", who: "Pim Jansen" }, { id: "b", who: "Pim Jansen", part: "They are an old family." }], { date: "2001-02-01" }));
  assert.deepEqual(loreKnownTo(told, pim).map((passage) => passage.text), ["They live by the sea.", "They are an old family.", "Mara dreams of the fire."]);
  assert.equal(knowsTrueName(told, pim), false, "a secret without the name in it does not give the name away");
  assert.equal(knowsOf(told.lore[2], person.people[0]), false, "the family has not been told");
  assert.match(loreTold(told.lore)[1], /minister, Pim Jansen \(only this of it: "They are an old family\."\)\)/);
  assert.match(loreTold(told.lore)[2], /known only to Pim Jansen\)/);
  const whole = normalizePerson(withSecretsTold(told, [{ id: "b", who: "Pim Jansen" }, { id: "a", who: "Pim Jansen" }], { date: "2001-02-03" }));
  assert.deepEqual([whole.lore[1].told.length, whole.lore[1].told[0].part, whole.lore[0].told], [1, undefined, undefined]);
  assert.equal(knowsTrueName(whole, pim), true, "the last Vances: the name is in it");
  assert.deepEqual(learntOn(whole, "Pim Jansen", "2001-02-01"), ["The name", "The dream"]);
});

test("the real name is told by itself", () => {
  const [, , pim] = person.people;
  assert.equal(saysTrueName(person, "I am a Vance."), true);
  assert.equal(saysTrueName(person, "We advance."), false);
  const told = normalizePerson(withSecretsTold(person, [{ id: NAME_TOLD, who: "Pim Jansen" }], { date: "2001-02-01" }));
  assert.equal(knowsTrueName(told, pim), true);
  assert.equal(asCalled(told, pim, "Mara Vance!"), "Mara Vance!");
  assert.deepEqual(learntOn(told, "Pim Jansen", "2001-02-01"), [""]);
  assert.equal(knowsTrueName(normalizePerson(withNothingTold(told, "Pim Jansen", "2001-02-01")), pim), false, "the talk was begun anew");
});

test("what is not kept reaches somebody else, and the player learns of it when they let it be seen", () => {
  const [, orr] = person.people;
  const told = withSecretsTold(person, [{ id: "c", who: "Pim Jansen", passes: { to: "Edmund Orr", on: "2001-02-08" } }], { date: "2001-02-01" });
  assert.equal(knowsOf(withSecretsPassed(told, "2001-02-07").lore[2], orr), false);
  const passed = normalizePerson(withSecretsPassed(told, "2001-02-10"));
  assert.deepEqual(passed.lore[2].told.map((one) => [one.who, one.from, one.quiet, one.passes]), [["Pim Jansen", undefined, undefined, undefined], ["Edmund Orr", "Pim Jansen", true, undefined]]);
  assert.deepEqual(learntOn(passed, "Edmund Orr", "2001-02-08"), [], "the player's person does not know");
  assert.equal(loreKnownTo(passed, orr).at(-1).from, "Pim Jansen");
  assert.equal(withKnowingShown(passed, "Edmund Orr").lore[2].told[1].quiet, undefined);
  assert.deepEqual(withSecretsPassed(passed, "2001-03-01").lore, passed.lore, "once");
});

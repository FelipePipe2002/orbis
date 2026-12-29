/*! Orbis — companion identities in a saved life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { asKnown, companionIdentity } from "../../runtime/lifeWorld.js";
import { normalizePerson, withLost, withNamedAgain } from "../../runtime/person.js";
import { buildBornRequest, readBorn } from "./personRequest.js";

const date = "2071-07-09";
const player = normalizePerson({ name: "Ari", ready: true, work: "Courier" });
const [human, creature] = buildBornRequest(player, {}).tool.schema.properties.people.items.properties.kind.enum;
const save = value => normalizePerson(JSON.parse(JSON.stringify(value)));

test("missing records and stale creature fields do not turn humans into silent animals", () => {
  for (const record of [null, undefined, [], ""]) assert.deepEqual(companionIdentity(record), {});
  for (const kind of ["human", human]) {
    const identity = companionIdentity({ kind, species: "mist wolf", animal: true });
    assert.equal(identity.animal, false);
    assert.equal(identity.species, undefined);
  }
});

test("a long relationship label cannot truncate the identity of an invented creature", () => {
  const species = "a silver marsh glider";
  const { people } = readBorn({ work: "Courier", people: [
    { first_name: "Vale", kind: creature, species, is: "his close companion since the first long expedition across the winter ice" },
    { first_name: "Mika", kind: human, species, is: "his guide" },
  ] }, player);
  const [vale, mika] = save({ ...player, people }).people;
  assert.equal(vale.species, species);
  assert.equal(vale.animal, true);
  assert(!mika.animal && !mika.species);
});

test("additional named companions keep a matching kind without partial word matches", () => {
  const person = { ...player, opening: "Ember and Sable wait.", loreText: "Companions: Ember: another sun cat. Sable: the sun caterer." };
  const { people } = readBorn({ work: "Courier", people: [
    { first_name: "Gold", kind: creature, species: "a sun cat", is: "a sun cat" },
  ] }, person);
  assert.equal(people[0].is, "a sun cat");
  assert.equal(people.find(one => one.name === "Ember").species, "a sun cat");
  assert.equal(people.find(one => one.name === "Sable").animal, undefined);
});

test("cast identity wins over an accidental relabel and survives archive, return and loss", () => {
  const known = asKnown({ name: "Spar", is: "the messenger", animal: true, species: "苍鹰",
    aliases: ["Ash", "ASH", "Spar", "灰", "[private] hidden", null, { hidden: true }], private: true },
  { is: "the messenger pigeon", species: "pigeon" });
  const archived = save({ ...player, archive: [known] });
  const active = save(withNamedAgain(archived, "Spar returns.", { date }));
  const lost = save(withLost(active, ["Spar"], { date }));
  for (const one of [archived.archive[0], active.people[0], lost.lost[0]]) {
    assert.equal(one.is, "the messenger");
    assert.equal(one.species, "苍鹰");
    assert.equal(one.animal, true);
    assert.deepEqual(one.aliases, ["Ash", "灰"]);
    assert.equal(one.private, true);
  }
});

test("being allowed to speak preserves a creature's identity through reload", () => {
  const silent = save({ ...player, people: [{ name: "Wind", species: "sky mantis" }] }).people[0];
  assert.equal(silent.animal, true);
  for (const override of [{ speaks: true }, { animal: false }]) {
    const known = asKnown({ name: "Wind", is: "a talking horse", animal: true, species: "horse", ...override });
    const [one] = save({ ...player, people: [known] }).people;
    assert.equal(one.animal, false);
    assert.equal(one.species, "horse");
  }
});

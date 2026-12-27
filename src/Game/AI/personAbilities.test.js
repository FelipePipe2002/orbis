/*! Orbis — earned techniques, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { abilityList, normalizeSkills, withPractice } from "../../runtime/skills.js";
import { normalizePerson, planFor, planLuck, practiceFor, withDaysLived } from "../../runtime/person.js";
import { lifeProperty } from "../GameUI/lifeProperty.js";
import { buildLeftRequest, readLeft } from "./personChain.js";
import { buildNeedsRequest, readNeeds } from "./personSkills.js";

const subject = { name: "Bookbinding", practice: "daily", value: 34.99 };
const person = normalizePerson({ name: "Ada", age: 26, ready: true, skills: [subject] });
const turn = { from: "2027-04-01", to: "2027-04-11", round: 3 };
const what = "Rebind a loose section";
const steps = practiceFor(person, {}, 10).crossed;
const left = readLeft({ ability1: what }, person, { steps });
const after = normalizePerson(withDaysLived(person, left, turn));

test("crossing a step within a single level names a new ability without an extra request", () => {
  assert.deepEqual(steps, [{ skill: subject.name, at: 35 }]);
  const field = buildLeftRequest(person, [], { steps }).tool.schema.properties.ability1;
  assert.match(field.description, /Bookbinding/);
  assert.equal(buildLeftRequest(person, []).tool.schema.properties.ability1, undefined);
  assert.deepEqual(lifeProperty(person), []);
  assert.deepEqual(lifeProperty(after), [{ label: "What you can do", items: ["Bookbinding · " + what] }]);
  assert.deepEqual(lifeProperty(normalizePerson(JSON.parse(JSON.stringify(after)))), lifeProperty(after));
  assert.deepEqual(lifeProperty(withDaysLived(person, left, { ...turn, to: turn.from })), []);
  assert.deepEqual(lifeProperty(withDaysLived(after, left, turn)), lifeProperty(after));
});

test("several steps can be earned in a long skip, including with no writer, but cannot be invented", () => {
  const skills = normalizeSkills([{ ...subject, value: 19, talent: "a prodigy" }]);
  const given = [{ at: 80, skill: subject.name, what }, { at: 20, skill: "Another craft", what }];
  const grown = withPractice(skills, { days: 120, abilities: given });
  assert.deepEqual(abilityList(grown.skills).map(one => one.at), [20, 35]);
  assert.ok(abilityList(grown.skills).every(one => one.title && one.title !== what));
  const raw = [{ at: 35, what, hidden: true }, { at: 80, what }];
  assert.deepEqual(abilityList(normalizeSkills([{ ...subject, value: 48, abilities: raw }])), []);
  assert.deepEqual(abilityList(withPractice(skills, { days: 120, earn: false }).skills), []);
  assert.deepEqual(abilityList(after.skills.map(skill => ({ ...skill, private: true }))), []);
});

test("a later matching test can use the earned ability without a guaranteed win", () => {
  const plan = { id: "section", text: "I rebind the loose section of a book." };
  const fields = buildNeedsRequest(after, [plan]).tool.schema.properties.plan1.properties;
  const technique = "Bookbinding · " + what;
  assert.ok(fields.technique.enum.includes(technique));
  assert.equal(buildNeedsRequest(person, [plan]).tool.schema.properties.plan1.properties.technique, undefined);
  const asked = { kind: fields.kind.enum.find(kind => kind.startsWith("it tries")), needs: "somebody who is good at it", uses: subject.name, technique };
  const read = changes => ({ ...plan, ...readNeeds({ plan1: { ...asked, ...changes } }, after, [plan])[0] });
  const earned = read({}), other = read({ technique: "Bookbinding · Invented" });
  assert.equal(earned.technique, what);
  assert.equal(other.technique, undefined);
  assert.equal(read({ uses: "Sailing" }).technique, undefined);
  assert.equal(read({ kind: fields.kind.enum.at(-1) }).technique, undefined);
  assert.match(planFor(earned, after.money), /Rebind a loose section/);
  assert.ok(Array.from({ length: 200 }, (_, round) => planLuck(after, earned, round) !== planLuck(after, other, round)).some(Boolean));
  assert.equal(planLuck(after, read({ needs: "one of the best alive" }), 1), "beyond");
});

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
const plan = { text: "I rebind a loose section.", learned: { name: subject.name }, went: "done" };
const page = { of: "p0", date: turn.to, title: "A new spine", text: "You rebind a loose section. Afterwards you write a letter with shaking hands." };
const practice = { steps, pages: [page], given: { plans: [plan] } };
const left = readLeft({ ability1: what }, person, practice);
const after = normalizePerson(withDaysLived(person, left, turn));

test("crossing a step within a single level names a new ability without an extra request", () => {
  assert.deepEqual(steps, [{ skill: subject.name, at: 35 }]);
  const field = buildLeftRequest(person, practice.pages, practice).tool.schema.properties.ability1;
  assert.match(field.description, /Bookbinding/);
  assert.equal(buildLeftRequest(person, []).tool.schema.properties.ability1, undefined);
  assert.deepEqual(lifeProperty(person), []);
  assert.deepEqual(lifeProperty(after), [{ label: "What you can do", items: ["Bookbinding · " + what] }]);
  assert.deepEqual(lifeProperty(normalizePerson(JSON.parse(JSON.stringify(after)))), lifeProperty(after));
  assert.deepEqual(lifeProperty(withDaysLived(person, left, { ...turn, to: turn.from })), []);
  assert.deepEqual(lifeProperty(withDaysLived(after, left, turn)), lifeProperty(after));
});

test("the last incident cannot lend a technique to an unrelated course", () => {
  const unrelated = { ...page, of: "s0", text: "You fold the silvery fabric and write a letter with shaking hands." };
  const session = { steps, pages: [unrelated] };
  assert.equal(buildLeftRequest(person, session.pages, session).tool.schema.properties.ability1, undefined);
  const label = (source, title) => readLeft({ ability1: title }, person, source).abilities[0].what;
  assert.equal(label(session, "Fold the silvery fabric"), "");
  assert.equal(label(practice, "Write a letter with shaking hands"), "");
  assert.equal(label(practice, "Rebind a letter"), "");
  assert.equal(label(practice, "Bind a loose section"), "", "no partial word matches");
  assert.equal(label(practice, "Rebind a loose section [Internal] hidden note"), "");
  assert.equal(label({ ...practice, pages: [{ ...page, private: true }] }, what), "");
  assert.equal(label({ ...practice, pages: [{ ...page, text: "[Internal] You rebind a loose section." }] }, what), "");
  assert.equal(label({ ...practice, given: { plans: [{ ...plan, went: "turned down" }] } }, what), "");
  const generic = withDaysLived(person, readLeft({ ability1: "Fold the silvery fabric" }, person, session), turn);
  assert.deepEqual(abilityList(generic.skills), [{ skill: subject.name, at: 35, title: "Correct a common mistake" }]);
  assert.equal(generic.skills.find(one => one.name === subject.name).value, after.skills.find(one => one.name === subject.name).value);
});

test("techniques stay with the practised subject, including attached plans and routine scenes", () => {
  const pages = [{ ...page, of: "s0" }];
  const session = { pages, steps: [{ skill: "Sailing", at: 20 }, ...steps], given: { points: [{ plan }] } };
  const { properties } = buildLeftRequest(person, pages, session).tool.schema;
  assert.equal(properties.ability1, undefined);
  assert.match(properties.ability2.description, /Bookbinding/);
  assert.deepEqual(readLeft({ ability1: what, ability2: what }, person, session).abilities.map(one => one.what), ["", what]);
  const exercise = { date: turn.to, dayKind: "routine", routineKey: "r", routineSkill: "Dibujo", text: "En dibujo aprendes a trazar líneas paralelas. Después decides abrir la ventana." };
  const label = title => readLeft({ ability1: title }, person, { pages: [exercise], steps: [{ skill: "Dibujo", at: 20 }] }).abilities[0].what;
  assert.equal(label("Trazar líneas paralelas"), "Trazar líneas paralelas");
  assert.equal(label("Abrir la ventana"), "");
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

/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildGiftsRequest, buildNeedsRequest, lackingSkills, readGifts, readNeeds, buildOthersRequest, readOthers } from "./personSkills.js";
import { buildPlansRequest } from "./personRequest.js";
import { GENERAL, hasSkills, normalizeSkills } from "../../runtime/skills.js";
import { describePerson, normalizePerson, planFor, teacherOf, withDaysLived, worldWithPerson } from "../../runtime/person.js";

const general = Object.keys(GENERAL).map((name) => ({ name, value: 50 }));
const leo = (more = {}) => normalizePerson({ name: "Leo Paz", ready: true, work: "Warehouse worker", money: { unit: "$", inHand: 100, usual: 800 }, skills: [...general, { name: "Boxing", value: 12 }], ...more });

test("the player's own figures stand, and the AI fills in the rest", () => {
  const typed = worldWithPerson({}, { name: "Leo Paz", skills: [{ name: "Charisma", value: 80, set: true }, { name: "Piano", value: 100, set: true }] }).person;
  const { properties } = buildGiftsRequest(typed).tool.schema;
  assert.deepEqual(["charisma" in properties, "strength" in properties, "skills" in properties, "talent1" in properties], [false, true, false, true]);
  const skills = normalizeSkills(readGifts({ strength: "low", talent1: "ordinary" }, typed));
  assert.ok(hasSkills(skills));
  assert.equal(skills.find((one) => one.name === "Charisma").value, 80);
  assert.equal(skills.find((one) => one.name === "Piano").talent, "a prodigy", "a legend has what it takes");
  assert.ok(skills.find((one) => one.name === "Strength").value < 38);
  const made = normalizeSkills(readGifts({ skills: [{ name: "welding", level: "professional", talent: "gifted" }] }, normalizePerson({ name: "Ana" })));
  assert.equal(made.at(-1).name, "Welding");
});

test("training tries nothing out, a contest does, and what is new is learned from nothing", () => {
  const person = leo();
  const plans = [{ id: "a", text: "Train all day" }, { id: "b", text: "Fight the champion" }, { id: "c", text: "Learn German" }, { id: "d", text: "Visit Eva" }];
  const request = buildNeedsRequest(person, plans, { days: 7 }).tool.schema.properties.plan1.properties;
  assert.equal(request.practises.enum.includes("Intelligence"), false);
  const [contest, ...kinds] = request.kind.enum;
  const fresh = request.practises.enum.at(-1);
  const hard = "one of the best of the country";
  for (const index of [0, 1]) {
  const read = readNeeds({
    plan1: { kind: kinds[0], uses: "Boxing", needs: hard, practises: "Boxing", hours: "every day", talent: "ordinary" }, plan2: { kind: kinds[1], uses: "Boxing", needs: hard, practises: "Boxing", hours: "every day" },
    plan3: { kind: kinds[0], subject: "german", uses: "nothing", practises: index ? fresh : "nothing", hours: "every day", talent: "gifted" }, plan4: { kind: kinds[2], uses: "nothing", practises: "nothing", hours: "not at all" },
  }, person, plans);
  assert.deepEqual([read[0].needs, read[0].learned.hours, read[1].needs, read[1].learned.hours, read[2].learned.name], [undefined, "every day", hard, "once", "German"]);
  assert.deepEqual(read[3], { simple: true });
  }
});

test("against somebody they know it goes by how good that one is, and only in a contest", () => {
  const person = leo({ people: [{ name: "Sofia Paz", is: "his sister", feels: 70, skills: [...general, { name: "Boxing", value: 40 }] }] });
  const plans = [{ id: "a", text: "Beat my sister in the ring" }, { id: "b", text: "Ask Sofia for money" }];
  const [contest, , tries] = buildNeedsRequest(person, plans).tool.schema.properties.plan1.properties.kind.enum;
  const read = readNeeds({ plan1: { kind: contest, uses: "Boxing", needs: "a professional", practises: "nothing", hours: "once" }, plan2: { kind: tries, uses: "Charisma", needs: "somebody who is good at it", practises: "nothing", hours: "once" } }, person, plans);
  assert.deepEqual([read[0].rival, read[0].needs, read[1].rival, read[1].needs], [{ name: "Sofia Paz", value: 40 }, undefined, undefined, "somebody who is good at it"]);
  assert.match(planFor({ ...plans[0], ...read[0] }, person.money), /against Sofia Paz, who is skilled at it; they are beginner/);
});

test("those they know are asked about once, share the names of skills, and can teach", () => {
  const person = leo({ people: [{ name: "Raul Sosa", is: "his uncle", feels: 80 }, { name: "Eva Paz", is: "his mother", feels: 90, skills: general, manner: "Says little.", voice: { way: "dryly" } }] });
  const others = lackingSkills(person);
  assert.deepEqual(others.map((one) => one.name), ["Raul Sosa"]);
  const found = readOthers({ person1: { being: "a person", talks: "making a joke of the worst of it", calls: "\"Leo.\"", manner: "Laughs at everything.", skill: "boxing", level: "professional", strong: "Strength", weak: "nothing stands out" } }, person, others);
  assert.equal(found["Raul Sosa"].skills.at(-1).name, "Boxing");
  assert.equal(found["Raul Sosa"].manner, "Laughs at everything.");
  assert.deepEqual(found["Raul Sosa"].voice, { way: "making a joke of the worst of it", calls: "Leo" });
  const taught = normalizePerson({ ...person, people: person.people.map((one) => ({ ...one, ...found[one.name] })) });
  assert.equal(teacherOf(taught, "Boxing").name, "Raul Sosa");
  const week = (who) => withDaysLived(normalizePerson({ ...who, skills: who.skills.map((one) => (one.name === "Boxing" ? { ...one, practice: "daily" } : one)) }), { plans: [], after: {} }, { from: "2026-07-18", to: "2026-07-25", round: 4 }).skills.at(-1).value;
  assert.ok(week(taught) > week(person), "who is shown how learns faster");
});

test("what is far beyond them cannot be done, and the referee is told why", () => {
  const plan = { id: "a", text: "Fight the champion", luck: "beyond", skill: { name: "Boxing", value: 12 }, needs: "one of the best alive" };
  assert.deepEqual(buildPlansRequest({ ...leo(), plans: [plan] }, { from: "2026-07-15", days: 3 }).tool.schema.properties.plan1.properties.went.enum, ["turned down", "impossible"]);
  assert.match(planFor(plan, leo().money), /asks for one of the best alive; they are beginner at it/);
  assert.doesNotMatch(planFor({ ...plan, text: "Fight the champion {I win}" }, leo().money), /beginner/, "but the player's word stands above it");
  assert.match(describePerson(leo()), /Boxing: beginner/);
});

test("practice shows on the page, a new level is a page of its own, and a life lived with them is no longer rewritten", () => {
  const lived = { plans: [{ id: "a", text: "Train", date: "2026-07-20", went: "done", title: "At the gym", comes: "He trains.", learned: { name: "Boxing", hours: "every day", talent: "ordinary" } }], after: {} };
  const next = withDaysLived(leo({ skillsOpen: true, skills: [...general, { name: "Boxing", value: 19.5 }] }), lived, { from: "2026-07-18", to: "2026-07-25", round: 4 });
  assert.equal(next.skillsOpen, false);
  assert.ok(next.diary.find((entry) => entry.kind === "plan").grew > 0);
  assert.deepEqual(next.diary.filter((entry) => entry.kind === "skill").map((entry) => [entry.title, entry.what]), [["Boxing", "trained"]]);
  const going = withDaysLived(leo(), { plans: [{ ...lived.plans[0], went: "under way", learned: { ...lived.plans[0].learned, keeps: true } }], after: {} }, { from: "2026-07-18", to: "2026-07-25", round: 4 });
  assert.deepEqual([going.pursuits.length, going.skills.at(-1).practice], [0, "daily"], "training goes on, and is not waited for");
  const refused = withDaysLived(leo(), { plans: [{ ...lived.plans[0], went: "turned down" }], after: {} }, { from: "2026-07-18", to: "2026-07-25", round: 4 });
  assert.equal(refused.skills.at(-1).value, 12);
});

test("whoever is known to be an animal is asked for as one: no voice, and nothing to call anybody", () => {
  const person = leo({ people: [{ name: "Mother", is: "his adoptive mother, a bear", feels: 85, animal: true }] });
  const { tool, userMessage } = buildOthersRequest(person, person.people);
  assert.deepEqual(Object.keys(tool.schema.properties.person1.properties), ["manner", "skill", "level", "strong", "weak"]);
  assert.match(userMessage, /Mother, his adoptive mother, a bear\. An animal\./);
  const found = readOthers({ person1: { manner: "Puts herself between him and whoever comes.", skill: "tracking", level: "professional", strong: "Strength", weak: "nothing stands out" } }, person, person.people);
  assert.equal(found.Mother.animal, true);
  assert.equal(found.Mother.voice, undefined);
});

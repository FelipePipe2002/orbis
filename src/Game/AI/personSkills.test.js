/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildGiftsRequest, buildNeedsRequest, readGifts, readNeeds } from "./personSkills.js";
import { buildPlansRequest } from "./personRequest.js";
import { GENERAL, hasSkills, normalizeSkills } from "../../runtime/skills.js";
import { describePerson, normalizePerson, planFor, withDaysLived, worldWithPerson } from "../../runtime/person.js";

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
  const [kinds, fresh] = [request.kind.enum, request.practises.enum.at(-1)];
  const hard = "one of the best of the country";
  for (const index of [0, 1]) {
  const read = readNeeds({
    plan1: { kind: kinds[0], uses: "Boxing", needs: hard, practises: "Boxing", hours: "every day", talent: "ordinary" }, plan2: { kind: kinds[1], uses: "Boxing", needs: hard, practises: "Boxing", hours: "every day" },
    plan3: { kind: kinds[0], subject: "german", uses: "nothing", practises: index ? fresh : "nothing", hours: "every day", talent: "gifted" }, plan4: { kind: kinds[2], uses: "nothing", practises: "nothing", hours: "not at all" },
  }, person, plans);
  assert.deepEqual([read[0].needs, read[0].learned.hours, read[1].needs, read[1].learned.hours, read[2].learned.name], [undefined, "every day", hard, "once", "German"]);
  assert.deepEqual(read[3], {});
  }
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

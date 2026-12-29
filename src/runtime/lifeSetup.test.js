/*! Orbis — a life before the first day of school, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildBornRequest, readBorn, readPlans } from "../Game/AI/personRequest.js";
import { readGifts } from "../Game/AI/personSkills.js";
import { applyLifeSetup, normalizeSetupFacts, setupContext, updateEnrollment } from "./lifeSetup.js";
import { lessonDays, nearness, personFromCast, placeInWorld, schoolWork, tagsOn, termAt, withLeft, withSheet } from "./lifeWorld.js";
import { normalizeSkills, withPractice } from "./skills.js";

const life = {
  roles: [{ id: "student", says: "Apprentice", tags: ["student", "guild"], stage: true, paid: false }, { id: "master", says: "Master", tags: ["guild", "staff"] }],
  sheet: [{ key: "Clan", of: ["East", "West"], tag: true }, { key: "Team", of: ["Red", "Blue", "Pending"], unset: "Pending" }],
  subjects: [{ name: "Botánica" }, { name: "Dibujo" }],
  stages: { names: ["First year", "Second year"], tags: ["student", "guild"], day: "09-01", place: { town: "Port", from: "09-01", to: "06-30" } },
};
const date = "2012-05-15";
const person = {
  name: "Leo", born: "2000-09-12", age: 12, health: 80, mood: 63, gauges: { Fatigue: 70 },
  work: "Apprentice", trouble: "Never saw anyone", tags: ["student", "guild", "east", "artist"], entered: "2011-09-01", term: { town: "Port" },
  sheet: [{ key: "Clan", value: "East" }, { key: "Team", value: "Pending" }], meant: { Clan: "East", Team: "Red" },
  people: [], diary: [{ kind: "start", title: "Apprentice" }], followers: 87,
  money: { inHand: 2, usual: 60, pay: 0, costs: 0, log: [] },
  skills: normalizeSkills([{ name: "Charisma", value: 13, set: true }, { name: "Botánica", value: 2, lesson: true, set: true, talent: "no gift for it" }]),
};
const facts = {
  birthplace: "León", nationality: "Española", language: "Very little speech", inventory: ["A rope"], knowledge: ["Colours"],
  ancestry: "Unknown", unknownFields: ["Clan"], enrollment: "eligible", occupation: "Fisher",
  isolated: true, untrained: ["Botánica", "Dibujo"], history: [{ date: "2006-04-02", text: "Left home" }],
  trouble: "Has been alone since age five", appearance: "Worn coat",
};
const newLife = () => applyLifeSetup(person, life, { date, facts });

test("verified starting facts correct stale guesses without inventing vitals or changing entered scores", () => {
  const next = newLife();
  assert.deepEqual(normalizeSetupFacts({ isolated: "true", inventory: [null, {}, ""], startsOn: "2012-02-30", enrollment: "maybe" }), null);
  assert.deepEqual(next.setupFacts, facts);
  assert.equal(next.age, 11);
  assert.equal(next.work, "Fisher");
  assert.equal(next.trouble, facts.trouble);
  assert.deepEqual(next.sheet, [person.sheet[1]]);
  assert.deepEqual(next.meant, { Team: "Red" });
  assert.deepEqual(next.tags, ["artist"]);
  assert.equal(next.entered, undefined);
  assert.equal(next.term, undefined);
  assert.equal(next.followers, 0);
  assert.deepEqual(next.money, { ...person.money, inHand: 0 });
  assert.deepEqual(next.skills[0], person.skills[0]);
  assert.equal(next.skills[1].lesson, undefined);
  assert.equal(next.skills[1].value, 2);
  assert.equal(next.skills[1].talent, "ordinary");
  for (const field of ["health", "mood", "gauges"]) assert.deepEqual(next[field], person[field]);
  for (const value of ["A rope", "Colours", "Very little speech", "Worn coat", "León"]) assert.ok(setupContext(next).includes(value));
  assert.equal(person.money.inHand, 2);
  assert.equal(person.skills[1].lesson, true);
});

test("old saves, paid work, earned money and previous fame are left alone", () => {
  assert.equal(applyLifeSetup(person, life), person);
  assert.equal(updateEnrollment(person, life, date), person);
  const worker = { ...person, typedPay: 180, money: { ...person.money, pay: 180 }, fame: [{ by: 4 }] };
  const next = applyLifeSetup(worker, life, { date, facts });
  assert.deepEqual(next.money, worker.money);
  assert.equal(next.followers, worker.followers);
  const paid = { ...person, money: { ...person.money, log: [{ by: 2 }] } };
  assert.deepEqual(applyLifeSetup(paid, life, { date, facts }).money, paid.money);
  assert.deepEqual(placeInWorld(life, { role: "master", setupFacts: facts }, date).tags, ["guild", "staff"]);
});

test("the opening accepts only quoted authored evidence across languages and omits unknown sheet values", () => {
  const source = { name: "Ana", about: "Sin familia conocida. Tengo un silbato. Todavía no soy alumna." };
  const request = buildBornRequest(source, { life, date });
  assert.ok(request.tool.schema.properties.sheet1.enum.includes("unknown"));
  const born = readBorn({ people: [{ name: "Lu" }], work: "Vendo pan", role: "Apprentice", stage: "First year", sheet1: "unknown", sheet2: "Pending",
    setup: {
      inventory: ["silbato", "libro"], language: "Hablo inglés.",
      enrollment: "eligible", enrollmentEvidence: "Todavía no soy alumna.", isolation: "No conozco a nadie.",
    } }, source, { life });
  assert.deepEqual(born.setupFacts, { unknownFields: ["Clan"], inventory: ["silbato"], enrollment: "eligible" });
  const start = placeInWorld(life, born.place, date);
  assert.deepEqual(start.sheet, [{ key: "Team", value: "Pending" }]);
  assert.equal(start.entered, undefined);
  assert.deepEqual(start.tags, []);
});

test("an offer alone cannot enroll, train or move someone, even on the first day of term", () => {
  const next = newLife();
  const text = "Acepto la plaza.";
  const plan = { id: "a", text, went: "done", enrollment: { choice: "accept", evidence: text } };
  for (const changes of [{ hangs: true }, { pursuit: true }, { went: "turned down" }, { went: "under way" }, { text: "No. " + text }, { date: "2013-01-01" }]) {
    assert.equal(updateEnrollment(next, life, date, [{ ...plan, ...changes }]), next);
  }
  assert.equal(updateEnrollment(next, life, "2012-09-01"), next);
  assert.equal(lessonDays(life, { ...next, skills: person.skills }, date, "2012-09-10"), 0);
  const prepared = { ...next, plans: [{ id: "a", text }] };
  const answer = { plan1: { ...plan, comes: "Queda confirmada.", others: "agree" } };
  const lived = readPlans(answer, prepared, { from: date });
  assert.deepEqual(lived.plans[0].enrollment, plan.enrollment);
  assert.equal(readPlans({ plan1: { ...answer.plan1, others: "have not answered yet" } }, prepared, { from: date }).plans[0].enrollment, undefined);
  const accepted = updateEnrollment(next, life, "2012-05-16", lived.plans);
  assert.equal(accepted.setupFacts.enrollment, "scheduled");
  assert.equal(accepted.entered, "2012-09-01");
  assert.equal(termAt(life, accepted, "2012-08-31"), null);
  assert.equal(accepted.work, "Fisher");
  assert.deepEqual(tagsOn(life, accepted, "2012-08-31"), ["artist"]);
  assert.equal(lessonDays(life, accepted, date, "2012-09-03"), 3);
  const active = updateEnrollment(accepted, life, "2012-09-03");
  assert.equal(active.setupFacts.enrollment, "attending");
  assert.equal(active.work, "Apprentice");
  assert.equal(schoolWork(life, active, "2012-09-03"), "Apprentice");
  assert.equal(termAt(life, active, "2012-09-03").town, "Port");
  assert.ok(active.skills[1].lesson);
  assert.equal(lessonDays(life, active, "2013-06-30", "2013-08-31"), 0);
  const declined = updateEnrollment(accepted, life, "2012-06-01", [{ ...plan, text: "Renuncio.", enrollment: { choice: "decline", evidence: "Renuncio." } }]);
  assert.equal(declined.setupFacts.enrollment, "none");
  assert.equal(declined.entered, undefined);
  assert.equal(lessonDays(life, declined, date, "2012-09-03"), 0);
  const gone = withLeft(life, { leaves: { who: ["Leo"], as: "Fisher" } }, active);
  assert.equal(updateEnrollment(gone, life, "2012-10-01").entered, undefined);
  assert.equal(lessonDays(life, gone, "2012-09-05", "2012-10-01"), 0);
});

test("untrained means lack of lessons, not an aptitude cap, and explicit talents and scores survive", () => {
  const skills = normalizeSkills([...person.skills, { name: "Música", value: 0, set: true, talent: "no gift for it", talentSet: true }]);
  const student = { ...person, setupFacts: { ...facts, untrained: [...facts.untrained, "Música"] }, skills };
  const gifts = normalizeSkills(readGifts({ subject1: "trained", talent1: "no gift for it", talent2: "gifted" }, student, life));
  const botany = gifts.find(skill => skill.name === "Botánica");
  assert.equal(botany.value, 2);
  assert.equal(botany.talent, "ordinary");
  assert.equal(gifts.find(skill => skill.name === "Dibujo").value, 0);
  assert.equal(gifts.find(skill => skill.name === "Música").talent, "no gift for it");
  const trained = withPractice(gifts, { days: 15, learned: [{ name: "Botánica", hours: "every day", talent: "no gift for it", shown: true }] }).skills;
  assert.equal(trained.find(skill => skill.name === "Botánica").talent, "ordinary");
  assert.ok(trained.find(skill => skill.name === "Botánica").value > 2);
});

test("a current role, possessions and isolated start override contradictory scenario guesses", () => {
  const source = { name: "Kai", about: "I live beyond the last settlement. Possessions: A map. Boots. Goal: Explore.", setupRules: "Role: Cartographer.\nI may attend the school next year.", loreText: "My clan is unknown." };
  const answer = { people: [{ name: "Vale" }], work: "Apprentice", role: "Apprentice", stage: "First year", sheet1: "East",
    setup: { isolation: "I live beyond the last settlement.", enrollment: "eligible", enrollmentEvidence: "I may attend the school next year.", unknown0: "My clan is unknown.", inventory: ["Boots"] } };
  const born = readBorn(answer, source, { life });
  assert.equal(born.work, "Cartographer");
  assert.deepEqual(born.setupFacts.inventory, ["A map.", "Boots."]);
  assert.equal(born.setupFacts.isolated, true);
  assert.deepEqual(born.setupFacts.unknownFields, ["Clan"]);
  assert.equal(placeInWorld(life, born.place, date).entered, undefined);
});

test("an isolated life keeps its people, possessions and private history when generation omits setup details", () => {
  const source = { name: "Luz", about: "Inventory: Water. Lantern.", opening: "I have not seen another person for nine years.",
    setupRules: "Role: Lighthouse keeper.\nEligible to attend training in the autumn.",
    loreText: "Language: Understands a few words.\nKnowledge of history: Has never heard of the capital.\nI live with Luna." };
  const born = readBorn({
    role: "Apprentice", sheet1: "East", work: "Student", people: [
      { name: "Luna", is: "My dog" }, { name: "Uncle", is: "my missing relative" }, { name: "Teacher", is: "local teacher" },
    ],
  }, source, { life });
  assert.deepEqual(born.people.map(one => one.name), ["Luna"]);
  assert.deepEqual(born.setupFacts.unknownFields, ["Clan"]);
  assert.equal(born.setupFacts.enrollment, "eligible");
  assert.equal(born.setupFacts.language, "Understands a few words.");
  assert.deepEqual(born.setupFacts.knowledge, ["Knowledge of history: Has never heard of the capital."]);
  assert.equal(buildBornRequest(source, { life }).tool.schema.properties.people.minItems, 0);
  const alone = readBorn({ work: "Keeper", people: [] }, source, { life });
  assert.deepEqual(alone.people, []);
  assert.equal(alone.setupFacts.isolated, true);
});

const academy = {
  ...life,
  sheet: [
    { key: "Academy", type: "text", initial: "No school", unset: "No school", onEnrollment: "Navigation College" },
    { key: "Crew", initial: "Undecided", unset: "Undecided", of: ["North", "South", "Undecided"], tag: true, requiresEnrollment: true },
  ],
};
const ceremony = { date: "2012-09-01", for: ["student"], own: true, sets: { key: "Crew" } };
const waiting = [{ key: "Academy", value: "No school" }, { key: "Crew", value: "Undecided" }];

test("a guessed role or predicted choice cannot enrol someone in a bound school or preselect their group", () => {
  const player = { name: "Sam", about: "Eleven years old. I live on the coast." };
  const born = readBorn({ role: "Apprentice", work: "Fisher", stage: "First year", sheet1: "Navigation College", sheet2: "North", people: [{ name: "Ren" }] }, player, { life: academy });
  assert.equal(born.setupFacts.enrollment, "eligible");
  const first = placeInWorld(academy, { ...born.place, meant: { Crew: "South" } }, date);
  assert.deepEqual(first.sheet, waiting);
  assert.equal(first.meant, undefined);
  assert.equal(first.entered, undefined);
  assert.deepEqual(first.tags, []);
  assert.equal(nearness(ceremony, first, academy), "far");
  assert.equal(withSheet(academy, first, "Crew", "North"), first);
});

test("joining and a later group assignment are separate decisions, including over a calendar jump", () => {
  const initial = { ...person, sheet: waiting, tags: [], setupFacts: { enrollment: "eligible" }, entered: "" };
  const text = "I accept my place at the college.";
  const accept = { date, went: "done", text, enrollment: { choice: "accept", evidence: text } };
  const scheduled = updateEnrollment(initial, academy, "2012-08-31", [accept]);
  assert.deepEqual(scheduled.sheet, waiting);
  assert.equal(withSheet(academy, scheduled, "Crew", "South"), scheduled);
  assert.equal(nearness({ ...ceremony, date: "2012-08-31" }, scheduled, academy), "far");
  const declined = updateEnrollment(scheduled, academy, ceremony.date, [{ ...accept, text: "I decline.", enrollment: { choice: "decline", evidence: "I decline." } }]);
  assert.deepEqual(declined.sheet, waiting);
  assert.equal(nearness(ceremony, declined, academy), "far");
  const joined = updateEnrollment(scheduled, academy, ceremony.date);
  assert.deepEqual(joined.sheet, [{ key: "Academy", value: "Navigation College" }, waiting[1]]);
  assert.equal(nearness(ceremony, joined, academy), "mine");
  assert.deepEqual(updateEnrollment(initial, academy, "2012-10-01", [accept]).sheet, joined.sheet);
  assert.equal(withSheet(academy, joined, "Crew", "West"), joined);
  const assigned = withSheet(academy, joined, "Crew", "South");
  assert.equal(assigned.sheet[1].value, "South");
  assert(assigned.tags.includes("south"));
  assert.equal(withSheet(academy, assigned, "Crew", "North"), assigned);
  assert.deepEqual(updateEnrollment(assigned, academy, "2013-09-01").sheet, assigned.sheet);
});

test("a preset cast start uses the date of entry and preserves an established group", () => {
  const settings = { ...academy, cast: {
    starter: { name: "Mika", play: { from: date, entered: "2012-09-01", tags: ["student"] } },
    veteran: { name: "Jo", play: { from: date, entered: "2011-09-01", tags: ["student"], sheet: { Crew: "North" } } },
  } };
  const newStudent = personFromCast(settings, "starter");
  assert.deepEqual(newStudent.sheet, waiting);
  assert.equal(updateEnrollment(newStudent, settings, ceremony.date).sheet[0].value, "Navigation College");
  assert.deepEqual(personFromCast(settings, "veteran").sheet.map(row => row.value), ["Navigation College", "North"]);
});

test("named companions present at the start survive an incomplete generated roster", () => {
  const source = { name: "Ada", opening: "I sit at the shore. ".repeat(30) + "Rin, Bo and Sol stand by me. I have not seen another person for two years.",
    loreText: "Family and friends: Rin: A red fox. Bo: A young fox. Sol: Missing since spring. Una: A fox I used to know." };
  const fields = buildBornRequest(source, { life }).tool.schema.properties.people;
  assert.equal(fields.minItems, 2);
  const born = readBorn({ work: "Forager", people: [{ name: "Rin", kind: fields.items.properties.kind.enum[1], species: "fox", is: "companion", at: "at the school" }] }, source, { life });
  assert.deepEqual(born.people.map(one => [one.name, one.animal]), [["Rin", true], ["Bo", true]]);
  assert.equal(born.people[0].at, undefined, "a default school assignment must not remove an isolated child's companion");
});

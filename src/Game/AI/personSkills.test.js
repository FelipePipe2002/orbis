/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildGiftsRequest, buildNeedsRequest, lackingSkills, readGifts, readNeeds, buildOthersRequest, readOthers } from "./personSkills.js";
import { buildPlansRequest, readPlans } from "./personRequest.js";
import { GENERAL, hasSkills, normalizeSkills } from "../../runtime/skills.js";
import { describePerson, luckOf, normalizePerson, planFor, planLuck, teacherOf, withDaysLived, withHangSettled, worldWithPerson } from "../../runtime/person.js";
import { buildStakesRequest, readStakes } from "./personDeeds.js";
import { beatsOf } from "./personChain.js";

const general = Object.keys(GENERAL).map((name) => ({ name, value: 50 }));
const leo = (more = {}) => normalizePerson({ name: "Leo Paz", ready: true, work: "Warehouse worker", money: { unit: "$", inHand: 100, usual: 800 }, skills: [...general, { name: "Boxing", value: 12 }], ...more });

test("the optional preview can see only the action and cannot settle a plan", () => {
  for (const words of ["{keep it secret}", "Enter {private", "Try *again* {win}"]) assert.equal(buildStakesRequest(words), null);
  const request = buildStakesRequest("Enter the race");
  assert.equal(request.userMessage, "Enter the race");
  assert.equal(readStakes({ kind: "ordinary", hint: "a side effect" }), "");
  assert.equal(readStakes({ kind: "challenge", hint: "{hidden}" }), "");
  assert.equal(readStakes({ kind: "challenge", hint: "A prize or a wasted afternoon." }), "A prize or a wasted afternoon.");
});

test("only a genuine challenge changes the same roll, and it never overrides the skill floor", () => {
  const person = leo();
  const base = { id: "match", text: "Enter the match" };
  const [contest, practice, trial, simple] = buildNeedsRequest(person, [base]).tool.schema.properties.plan1.properties.kind.enum;
  const ask = kind => readNeeds({ plan1: { kind } }, person, [base])[0];
  for (const kind of [contest, trial]) {
    const plan = { ...base, ...ask(kind) };
    const gains = [0, 0, 0];
    for (let i = 0; i < 1000; i++) {
      const rolls = ["careful", undefined, "bold"].map(approach => planLuck(person, { ...plan, approach }, i));
      assert.equal(rolls[1], luckOf(i + ":match"));
      const ranks = rolls.map(roll => ["against", "even", "with"].indexOf(roll));
      assert.ok(ranks[0] >= ranks[1] && ranks[1] >= ranks[2]);
      ranks.forEach((r, index) => { if (r === 2) gains[index]++; });
    }
    assert.ok(gains[0] > gains[1] && gains[1] > gains[2]);
    for (const approach of ["careful", undefined, "bold"]) {
      assert.equal(planLuck(person, { ...plan, approach, skill: { value: 5 }, needs: "a professional" }, 2), "beyond");
      assert.equal(planLuck(person, { ...plan, approach, skill: { value: 5 }, rival: { value: 95 } }, 2), "beyond");
    }
  }
  for (let i = 0; i < 50; i++) {
    assert.equal(planLuck(person, { ...base, ...ask(practice), approach: "bold" }, i), "with");
    for (const irrelevant of [ask(simple), {}, { ...ask(trial), text: "Play {and win}" }, { ...ask(trial), pursuit: true }])
      assert.equal(planLuck(person, { ...base, ...irrelevant, approach: "bold" }, i), luckOf(i + ":match"));
  }
});

test("old and directed plans keep their shape while choices survive a save and inform the referee", () => {
  const old = { id: "go", text: "Play a match" };
  const base = [old, { ...old, id: "two", approach: "bold" }, { ...old, id: "three", approach: "careful" }, { id: "four", text: "Play {win}" }];
  const person = leo({ plans: [{ ...old, approach: "untrusted" }, base[1], base[2], { ...base[3], approach: "bold" }] });
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(person))).plans, base);
  const message = tried => buildPlansRequest({ ...person, plans: person.plans.map(plan => ({ ...plan, tried })) }, { from: "2003-05-01" });
  assert.match(message(true).userMessage, /bold attempt/);
  assert.match(message(true).userMessage, /careful attempt/);
  assert.match(message(true).systemPrompt, /concrete loss and one new opening/);
  assert.doesNotMatch(message(false).userMessage, /bold attempt|careful attempt/);
});

test("only an explicit up-front cost is paid before a decision and survives failure exactly once", () => {
  const frame = { from: "2003-05-01", to: "2003-05-02", round: 1 };
  const action = { id: "a", text: "Pay $8 to enter the contest" };
  const normal = leo({ plans: [action] });
  const person = { ...normal, plans: [{ ...action, tried: true, luck: "against" }] };
  const fields = p => buildPlansRequest(p, frame).tool.schema.properties.plan1.properties;
  const fee = fields(person).sum.enum.at(-1);
  assert.ok(!fields(person).went.enum.includes("done"));
  assert.ok(fields(person).opening.minLength > 0);
  assert.match(fields(person).sum.enum[0], /only if successful/);
  assert.ok(fields({ ...person, plans: [{ ...person.plans[0], luck: "even" }] }).went.enum.includes("done"));
  assert.ok(fields({ ...person, plans: [{ ...person.plans[0], simple: true }] }).went.enum.includes("done"));
  const turn = fields(person).turns.enum.at(-1);
  assert.match(fee, /already paid/);
  assert.ok(!fields(normal).sum.enum.includes(fee));
  assert.ok(!fields(normal).opening);
  const response = { comes: "He misses the last place.", opening: "A judge offers a private lesson.", went: "turned down", sum: fee };
  const play = (changes, state = person) => {
    const found = readPlans({ plan1: { ...response, ...changes } }, state, frame);
    return withDaysLived(state, found, frame);
  };
  const paid = play({});
  assert.deepEqual([paid.money.inHand, paid.diary.at(-1).money], [92, -8]);
  assert.match(paid.diary.at(-1).text, /private lesson/);
  const pending = normalizePerson(JSON.parse(JSON.stringify(play({ turns: turn }))));
  const entry = pending.diary.at(-1);
  assert.ok(entry.hangs);
  assert.deepEqual([pending.money.inHand, entry.money], [92, -8]);
  const ended = withHangSettled(pending, entry.id);
  assert.equal(ended.money.inHand, 92);
  assert.match(ended.diary.at(-1).turned, /private lesson/);
  assert.equal(withHangSettled(ended, entry.id), ended);
  assert.equal(play({ sum: fields(person).sum.enum[0] }).money.inHand, 100);
  assert.equal(play({ sum: fields(person).sum.enum[1] }).money.inHand, 100);
  assert.equal(play({}, normal).money.inHand, 100);
  assert.equal(play({ went: "done" }).money.inHand, 92);
  assert.doesNotMatch(play({ went: "done" }).diary.at(-1).text, /private lesson/);
  assert.equal(play({}, { ...person, money: { ...person.money, inHand: 5 } }).money.inHand, 5);
});

test("a quoted expense is read before the outcome and cannot turn into a prize", () => {
  const person = leo(), plan = { id: "a", text: "I spend $12 on materials and enter the contest." };
  const fields = buildNeedsRequest(person, [plan]).tool.schema.properties.plan1.properties;
  const before = { kind: fields.kind.enum[0], spending: fields.spending.enum[0], expense: "I spend $12 on materials" };
  const classify = (action, answer = before) => readNeeds({ plan1: answer }, person, [action])[0];
  const prepared = { ...plan, ...classify(plan), luck: "against" };
  assert.equal(prepared.prepaid, true);
  for (const changes of [{ expense: "I spend $99" }, { expense: "" }, { spending: fields.spending.enum[1] }, { kind: fields.kind.enum[1] }]) {
    assert.equal(classify(plan, { ...before, ...changes }).prepaid, undefined);
  }
  for (const changes of [{ pursuit: true }, { text: "Win $12 in the contest" }, { text: plan.text + " {win}" }]) {
    assert.equal(classify({ ...plan, ...changes }).prepaid, undefined);
  }
  const judged = { ...person, plans: [prepared] };
  const frame = { from: "2003-05-01", to: "2003-05-02", round: 1 };
  const choices = buildPlansRequest(judged, frame).tool.schema.properties.plan1.properties.sum.enum;
  assert.equal(choices.length, 1);
  const result = readPlans({ plan1: { went: "turned down", comes: "He loses on points.", sum: "Leo Paz receives the sum on success" } }, judged, frame);
  assert.equal(withDaysLived(person, result, frame).money.inHand, 88);
});

test("the writer sees the ledger amount, including a cost before a decision and the balance left", () => {
  const plans = [
    { id: "a", text: "Match the glaze", date: "2003-05-02", went: "turned down", paid: "pocket money" },
    { id: "b", text: "Pay $8 to compete", date: "2003-05-02", went: "turned down", named: "pays", upfront: true, hangs: true },
    { id: "c", text: "Try again", date: "2003-05-02", went: "turned down", paid: "pocket money" },
    { id: "d", text: "Spend $5", date: "2003-05-02", went: "done", named: "pays" },
  ];
  // 22 paid days at $60. Pocket money is 30% of a day's pay.
  const person = leo({ money: { unit: "$", inHand: 30, pay: 1320, usual: 1000, costs: 0 } });
  const beats = beatsOf(person, { plans });
  const next = withDaysLived(person, { plans }, { from: "2003-05-01", to: "2003-05-02", round: 1 });
  assert.deepEqual(next.money.log.map(line => line.amount), [-18, -8, -4]);
  for (const [index, amount] of [18, 8, 4].entries()) assert.ok(beats[index].told.includes("pay $" + amount));
  assert.doesNotMatch(beats[3].told, /Show why you pay/);
  assert.equal(person.money.inHand, 30);
});

test("a lead cut at the field limit leaves the complete outcome alone", () => {
  const plan = { id: "a", text: "Enter the contest", tried: true, luck: "against" };
  const person = { ...leo(), plans: [plan] };
  const first = "The judge rejects the bowls but invites another attempt on Friday.";
  const row = { comes: first, opening: "The judge suggests " + "another ".repeat(13), went: "turned down" };
  assert.equal(readPlans({ plan1: row }, person, { from: "2003-05-01" }).plans[0].comes, first);
});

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

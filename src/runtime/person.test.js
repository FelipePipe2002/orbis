/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { CALLED_UP, ballotOf, canPay, describePerson, livesAsPerson, moneyText, normalizePerson, overlooked, paidThrough, planFor, purseOf, sizeOf, sumNamed, usualPay, whoActs, withBallot, withDaysLived, worldDue, worldWithPerson } from "./person.js";

const carlos = (more = {}) => normalizePerson({
  name: "Carlos Gomez", town: "Rosario", ready: true, age: 34, work: "Electrician", lives: "A flat with Ana", health: 80, mood: 60, worldSince: "2026-07-15",
  money: { unit: "pesos", inHand: 1000000, pay: 1450000, costs: 1300000, usual: 1500000 },
  people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home of their own", feels: 85 }, { name: "Sergio Paz", is: "his boss", wants: "the job done", feels: 50 }],
  plans: [{ id: "a", text: "Ask Sergio for a raise" }, { id: "b", text: "Buy tools for 200,000 pesos" }], ...more,
});

test("a game is a life only where somebody with a name lives in it", () => {
  assert.equal(livesAsPerson({}), false);
  assert.equal(livesAsPerson({ person: { name: " " } }), false);
  const world = worldWithPerson({ relations: [1] }, { name: "Carlos Gomez", about: "34", pay: 1450000, unit: "pesos" }, { date: "2026-07-15" });
  assert.equal(livesAsPerson(world), true);
  assert.deepEqual([world.relations, world.person.ready, world.person.typedPay, world.person.money.unit, world.person.worldSince], [[1], false, 1450000, "pesos", "2026-07-15"]);
  assert.deepEqual(normalizePerson(world.person), world.person);
  assert.equal(normalizePerson(null), null);
});

test("a purse is worked out from words, and a pay the player typed stands", () => {
  const world = { countryStats: { Argentina: { economy: { gdpPerCapita: 13822 } } } };
  assert.equal(usualPay(world, "Argentina"), 810);
  assert.equal(usualPay({}, "Nowhere"), 700);
  const typed = purseOf({ pay: "below the average wage", home: "a third of the pay", savings: "in debt" }, { typed: 1450000, unit: "pesos", usual: 810 });
  assert.deepEqual([typed.pay, typed.unit, typed.inHand < 0, typed.costs < typed.pay], [1450000, "pesos", true, true]);
  const told = purseOf({ pay: "above the average wage", home: "nothing: it is theirs, or somebody else pays", savings: "some weeks of pay" }, { usual: 800 });
  assert.deepEqual([told.pay, told.unit, told.costs], [1200, "$", 540]);
  assert.equal(purseOf({ pay: "no pay of their own" }, { usual: 800 }).costs, 0);
});

test("pay and costs fall due on the first of each month", () => {
  const { money } = carlos();
  assert.equal(paidThrough(money, "2026-07-15", "2026-07-31").inHand, 1000000);
  const after = paidThrough(money, "2026-07-15", "2026-09-01");
  assert.equal(after.inHand, 1000000 + 2 * 150000);
  assert.deepEqual(after.log.map((entry) => entry.date), ["2026-08-01", "2026-08-01", "2026-09-01", "2026-09-01"]);
});

test("a sum is read in the person's own money, and nothing beyond their means is offered", () => {
  assert.equal(sumNamed("lend Lucho 300.000 pesos", "pesos"), 300000);
  assert.equal(sumNamed("spend $250 on tools", "$"), 250);
  assert.equal(sumNamed("ask for 20% more in 2026", "$"), 0);
  assert.equal(sumNamed("invite 12 friends", "pesos"), 0);
  const { money } = carlos();
  assert.match(planFor({ text: "Buy a car for 9,000,000 pesos" }, money), /do not have that much/);
  assert.equal(planFor({ text: "Visit my mother" }, money), "Visit my mother");
  assert.ok(canPay(money).includes("some weeks of pay") && !canPay(money).includes("some months of pay"));
  assert.deepEqual(canPay({ ...money, inHand: -5 }), ["nothing"]);
  assert.equal(moneyText(-1450000, "pesos"), "-1,450,000 pesos");
  assert.equal(moneyText(806, "$"), "$806");
});

test("what a small model reads of a person has no sums in it", () => {
  const told = describePerson(carlos({ asks: [{ who: "Ana Ruiz", text: "When do we move?", date: "2026-07-16" }] }));
  assert.doesNotMatch(told, /1450000|1,450,000|1000000/);
  assert.match(told, /Ana Ruiz, his wife: loves or trusts them/);
  assert.match(told, /When do we move/);
  assert.doesNotMatch(describePerson(carlos({ asks: [{ who: "Ana Ruiz", text: "When do we move?" }] }), { asks: false }), /When do we move/);
});

test("the days leave their mark on money, people, work and the diary", () => {
  const before = carlos({ asks: [{ who: "Sergio Paz", text: "Are you coming on Monday?", date: "2026-07-14" }] });
  const after = withDaysLived(before, {
    plans: [
      { id: "a", text: "Ask Sergio for a raise", date: "2026-07-17", went: "turned down", who: "Sergio Paz", feels: "colder", comes: "Sergio says no.", paid: "nothing", earned: "nothing", title: "No raise", story: "He said no.", ask: "" },
      { id: "b", text: "Buy tools for 200,000 pesos", date: "2026-07-16", went: "done", who: "", feels: "the same", comes: "He has them.", paid: "nothing", earned: "nothing", named: "pays", title: "New pliers", story: "A bag of tools." },
    ],
    acts: [{ who: "Ana Ruiz", date: "2026-07-18", title: "Ana counts", story: "She counts the money.", ask: "When do we move?", wants: "an answer about the flat" }],
    news: [], after: { work: "new", workNow: "Works on his own", pay: "a little less", home: "same", health: "the same", mood: "worse", met: { name: "Lucho Benitez", is: "a customer" } }, newsRead: true,
  }, { from: "2026-07-15", to: "2026-07-22", round: 2 });
  assert.equal(after.money.inHand, 800000);
  assert.deepEqual(after.diary.map((entry) => entry.title), ["New pliers", "No raise", "Ana counts"]);
  assert.equal(after.people.find((one) => one.name === "Sergio Paz").feels, 42);
  assert.deepEqual(after.asks, [{ who: "Ana Ruiz", text: "When do we move?", date: "2026-07-18" }]);
  assert.equal(after.people.at(-1).name, "Lucho Benitez");
  assert.deepEqual([after.work, after.money.pay, after.plans.length, after.newsSince, after.mood < 60], ["Works on his own", 1200000, 0, "2026-07-22", true]);
  assert.equal(withDaysLived(before, { after: { work: "lost", workNow: "Without work" } }, { from: "2026-07-15", to: "2026-07-16" }).money.pay, 0);
  // Never more than they have, and nothing for what could not be done.
  const poor = withDaysLived(carlos({ money: { unit: "pesos", inHand: 100, pay: 1450000 } }), { plans: [{ id: "a", text: "Party", date: "2026-07-16", went: "done", paid: "some weeks of pay", earned: "nothing", comes: "x" }, { id: "b", text: "Buy the moon", date: "2026-07-16", went: "impossible", paid: "some weeks of pay", earned: "nothing", comes: "x" }] }, { from: "2026-07-15", to: "2026-07-16" });
  assert.equal(poor.money.inHand, 0);
  // A car they cannot pay for costs them nothing; a loan that was refused brings nothing.
  const wish = withDaysLived(carlos(), { plans: [{ id: "a", text: "Buy a car for 9,000,000 pesos", date: "2026-07-16", went: "done", named: "pays", comes: "x" }, { id: "b", text: "Ask Lucho for 500,000 pesos", date: "2026-07-16", went: "turned down", named: "receives", comes: "x" }] }, { from: "2026-07-15", to: "2026-07-16" });
  assert.equal(wish.money.inHand, 1000000);
});

test("somebody they know acts in a week, never one already in the plans", () => {
  const acts = whoActs(carlos(), { days: 7, round: 3, date: "2026-07-15", busy: ["Ana Ruiz"] });
  assert.deepEqual(acts.map((act) => act.who), ["Sergio Paz"]);
  assert.ok(acts[0].day >= 1 && acts[0].day <= 7);
  assert.deepEqual(whoActs(carlos(), { days: 0.25, round: 3 }), []);
});

test("the world has its turn once a week, and what was planned meanwhile is not lost", () => {
  assert.equal(worldDue(carlos(), "2026-07-20"), false);
  assert.equal(worldDue(carlos(), "2026-07-22"), true);
  const events = [{ id: "x", date: "2026-07-18" }, { id: "y", date: "2026-07-10" }, { id: "z", date: "2026-08-01" }];
  assert.deepEqual(overlooked(events, carlos(), "2026-07-20").map((event) => event.date), ["2026-07-21", "2026-07-10", "2026-08-01"]);
  assert.equal(overlooked(events, null, "2026-07-20"), events);
  assert.ok(sizeOf(carlos().money, "some days of pay") > 0);
});

test("a life begun before there were talks and agreements is read whole", () => {
  const old = carlos();
  delete old.agreed;
  old.people = old.people.map(({ talk: _talk, ...one }) => one);
  const read = normalizePerson(old);
  assert.deepEqual([read.agreed, read.people[0].talk], [[], []]);
  assert.doesNotThrow(() => describePerson(read));
});

test("prices move what living costs every month, and pay only once a quarter", () => {
  const { money } = carlos();
  const summer = paidThrough(money, "2026-07-15", "2026-09-15", { inflation: 32.5 });
  assert.deepEqual([summer.pay, summer.costs > money.costs], [money.pay, true]);
  const year = paidThrough(money, "2026-07-15", "2027-07-15", { inflation: 32.5 });
  assert.ok(Math.abs(year.pay / money.pay - 1.325) < 0.02 && Math.abs(year.costs / money.costs - 1.325) < 0.02);
  const lived = withDaysLived(carlos(), {}, { from: "2026-09-20", to: "2026-10-05", round: 4, inflation: 32.5 });
  assert.deepEqual(lived.diary.map((entry) => [entry.kind, entry.date, entry.money > 0]), [["raise", "2026-10-01", true]]);
});

test("the news that reaches a life does something to it, once or for good", () => {
  const news = (does, mood = "the same") => withDaysLived(carlos(), { news: [{ date: "2026-07-17", title: "The docks close", story: "x", does, mood }] }, { from: "2026-07-15", to: "2026-07-18", country: "Argentina" });
  assert.ok(news("work stops for some days, unpaid").money.inHand < 1000000);
  assert.equal(news("living gets dearer for them").money.costs, 1352000);
  assert.ok(news("their pay is cut").money.pay < 1450000);
  assert.deepEqual([news("nothing but talk").money.inHand, news("nothing but talk").diary[0].what], [1000000, undefined]);
  assert.equal(news(CALLED_UP).work, "Soldier in the army of Argentina");
  assert.ok(news("nothing but talk", "much worse").mood < 60);
});

test("they can vote once an election is near, and it is told once", () => {
  const world = { home: { country: "Argentina", election: { date: "2026-08-30" } } };
  assert.equal(ballotOf(world, "Argentina", "2026-07-15"), "2026-08-30");
  assert.equal(ballotOf(world, "Argentina", "2026-05-15"), "");
  assert.equal(ballotOf(world, "Chile", "2026-07-15"), "");
  const vote = { date: "2026-08-30", winner: "Fuerza Patria", kept: false };
  const after = withBallot(carlos({ vote: { date: "2026-08-30", party: "PRO" } }), vote, { from: "2026-08-25", to: "2026-09-01", round: 7 });
  assert.deepEqual([after.diary[0].kind, after.diary[0].title, after.diary[0].what, after.vote], ["vote", "Fuerza Patria", "PRO", null]);
  assert.equal(withBallot(after, vote, { from: "2026-08-25", to: "2026-09-01" }).diary.length, 1);
  assert.equal(withBallot(carlos(), vote, { from: "2026-09-02", to: "2026-09-09" }).diary.length, 0, "an old election is no news");
});

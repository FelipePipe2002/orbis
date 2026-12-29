/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { CALLED_UP, alsoPlanned, bornIn, ballotOf, canPay, describePerson, inTheirWords, livesAsPerson, moneyText, normalizePerson, overlooked, paidThrough, planFor, pursuitPlan, pursuitsDue, purseOf, sizeOf, splitWords, stoppedAt, canStepIn, leanFor, luckOf, wordsAsRead, withSceneBeat, withSceneClosed, withHangSettled, withStoryEnding, hangingPages, stepsBack, withTalk, sumNamed, usualPay, whoActs, withBallot, withDaysLived, worldDue, worldWithPerson } from "./person.js";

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
  // (Eight colder, and a little of it healed by the days that passed.)
  assert.equal(after.people.find((one) => one.name === "Sergio Paz").feels, 43);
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

test("what is done between asterisks is done, and what stands between braces is so", () => {
  assert.deepEqual(splitWords("Look *shows the links* well? {TO THE AI he finds one}").map(({ kind, text }) => [kind, text]), [["says", "Look"], ["does", "shows the links"], ["says", "well?"], ["note", "he finds one"]]);
  assert.match(wordsAsRead("*shows her the links*", "Carlos"), /^\[Carlos does this, and it has really happened before their eyes: shows her the links\]$/);
  assert.equal(wordsAsRead("Good day.", "Carlos"), "Carlos: Good day.");
  assert.match(planFor({ text: "Look for a job {he finds one}", luck: "against" }, carlos().money), /^Look for a job \(It is settled, by the player: he finds one/);
  assert.match(planFor({ text: "Look for a job", luck: "with" }, carlos().money), /luck is with them/);
});

test("luck falls the same way twice, and kinder in an easier life", () => {
  const share = (difficulty) => Array.from({ length: 2000 }, (_, index) => luckOf(`r${index}`, difficulty)).filter((luck) => luck === "with").length / 2000;
  assert.equal(luckOf("3:a", "medium"), luckOf("3:a", "medium"));
  assert.ok(share("very-easy") > share("medium") + 0.1 && share("medium") > share("impossible") + 0.1);
  const won = (lean) => Array.from({ length: 2000 }, (_, index) => luckOf(`r${index}`, "medium", lean)).filter((luck) => luck === "with").length;
  const warm = { people: [{ name: "Ana Lopez", feels: 80, memory: [{ text: "He showed her the work." }] }, { name: "Beto Paz", feels: 20, memory: [] }] };
  assert.ok(won(leanFor(warm, "Ask Ana for a trial month")) > won(leanFor(warm, "Ask somebody")) && won(leanFor(warm, "Ask Beto Paz for work")) < won(0), "who knows and likes them is easier won");
});

test("what is under way comes back by itself, until it ends", () => {
  const lived = (went, more = {}) => ({ plans: [{ id: "a", text: "Apply in Lisbon {please}", date: "2026-07-16", went, who: "", takes: "some weeks", comes: "They will write.", paid: "nothing", earned: "nothing", ...more }] });
  const begun = withDaysLived(carlos(), lived("under way"), { from: "2026-07-15", to: "2026-07-18", round: 2 });
  assert.deepEqual(begun.pursuits.map((one) => [one.text, one.so, one.next]), [["Apply in Lisbon", "They will write.", "2026-07-22"]]);
  assert.equal(pursuitsDue(begun, "2026-07-20").length, 0);
  const [due] = pursuitsDue(begun, "2026-07-25");
  assert.match(pursuitPlan(due).text, /begun on 2026-07-16: Apply in Lisbon/);
  const ended = withDaysLived(begun, lived("done", { id: due.id, pursuit: true, origin: due.text, since: due.since }), { from: "2026-07-18", to: "2026-07-25", round: 3 });
  assert.deepEqual([ended.pursuits.length, ended.diary.at(-1).plan], [0, "Apply in Lisbon"]);
});

test("time stops where somebody waits, and what was still to come is kept", () => {
  const plan = (id, date, more = {}) => ({ id, text: id, date, went: "done", who: "Ana Ruiz", comes: "x", ...more });
  const period = { from: "2026-07-15", to: "2026-07-22" };
  const { to, lived } = stoppedAt({ plans: [plan("b", "2026-07-17", { hangs: true }), plan("a", "2026-07-20")], acts: [], news: [{ date: "2026-07-21" }], after: { work: "new", workNow: "x", mood: "better" } }, period);
  assert.deepEqual([to, lived.plans.length, lived.news.length, lived.after.work], ["2026-07-17", 1, 0, undefined]);
  const after = withDaysLived(carlos(), lived, { from: period.from, to, round: 2 });
  assert.deepEqual([after.plans.map((one) => one.id), after.work], [["a"], "Electrician"]);
  assert.equal(stoppedAt({ plans: [plan("b", "2026-07-17", { ask: "Later?", waits: true }), plan("a", "2026-07-20")] }, period).to, "", "a question does not hold up the next plan");
  const visit = { who: "Sergio Paz", date: "2026-07-17", ask: "Will you come?", waits: true };
  assert.equal(stoppedAt({ acts: [visit] }, period).to, "2026-07-17");
  assert.equal(stoppedAt({ plans: [plan("a", "2026-07-20")], acts: [visit] }, period).to, "", "a visit does not hold up what they set out to do");
  assert.equal(stoppedAt({ acts: [{ ...visit, waits: false }] }, period).to, "");
});

test("a page stepped into can end another way", () => {
  const before = withDaysLived(carlos(), { plans: [{ id: "a", text: "Ask Sergio", date: "2026-07-17", went: "turned down", who: "Sergio Paz", feels: "colder", comes: "No.", title: "No", story: "He said no." }] }, { from: "2026-07-15", to: "2026-07-18", round: 2 });
  const page = before.diary[0];
  assert.equal(canStepIn(before, page, "2026-07-18"), true);
  const once = withSceneBeat(before, { entryId: page.id, said: "Wait. *shows the work*", beat: { lines: [{ who: "Sergio Paz", says: "Let me see." }], ends: "", feels: "the same", who: "Sergio Paz" } }, { date: "2026-07-18" });
  assert.deepEqual([once.diary[0].lines.length, once.diary[0].lines[1].me, once.diary[0].went], [3, true, "refused"]);
  const twice = withSceneBeat(once, { entryId: page.id, said: "Well?", beat: { lines: [{ who: "Sergio Paz", says: "You are foreman." }], ends: "well", changed: "He is foreman.", feels: "closer", who: "Sergio Paz", work: "Foreman", pay: "a little more" } }, { date: "2026-07-18" });
  assert.deepEqual([twice.diary[0].went, twice.diary[0].over, twice.work, twice.money.pay > 1450000], ["done", true, "Foreman", true]);
  assert.equal(canStepIn(twice, twice.diary[0], "2026-07-18"), false);
});

test("a month that was asked for passes whole, and what lies between two people comes back with time", () => {
  const waiting = { plans: [], acts: [{ who: "Sergio Paz", date: "2026-07-20", waits: true, ask: "Tonight?", title: "At the door" }], after: {} };
  assert.equal(stoppedAt(waiting, { from: "2026-07-15", to: "2026-07-22" }).to, "2026-07-20");
  assert.equal(stoppedAt(waiting, { from: "2026-07-15", to: "2026-08-14" }).to, "", "nobody's invitation ends it");
  const cold = normalizePerson({ ...carlos(), people: [{ name: "Raul Gomez", is: "his father", feels: 6, base: 60 }], asks: [{ who: "Raul Gomez", text: "Are you coming tonight?", date: "2026-07-15" }] });
  const later = withDaysLived(cold, { plans: [], acts: [], after: {} }, { from: "2026-07-15", to: "2026-08-14", round: 2 });
  assert.ok(later.people[0].feels > 25 && later.people[0].feels < 45);
  assert.deepEqual(later.asks, [], "and nobody waits a month to hear of tonight");
});

test("what is done again and again brings its money each time, and a new job is not the old one in other words", () => {
  const night = { id: "a", text: "Play at the bar every Friday", date: "2026-07-17", went: "done", title: "Fridays", comes: "He plays.", earned: "a day of pay" };
  const hand = (times) => withDaysLived(carlos(), { plans: [{ ...night, times }], after: {} }, { from: "2026-07-15", to: "2026-07-31", round: 2 }).money.inHand;
  const start = carlos().money.inHand;
  assert.equal(hand(4) - start, 4 * (hand(1) - start));
  const cook = normalizePerson({ name: "Lucia", ready: true, work: "Line cook at a busy restaurant", money: { unit: "$", inHand: 1, usual: 800, pay: 500 }, people: [{ name: "Mateo Ruiz", is: "her boss", feels: 50 }] });
  const said = withTalk(cook, { who: "Mateo Ruiz", said: "Yes.", reply: { says: "Good.", feels: "closer", work: "Keep cooking as line cook at the restaurant", pay: "the same", beside: true }, sum: 0 }, { date: "2026-07-15" });
  assert.deepEqual([said.work, said.money.pay], [cook.work, 500]);
});

test("one ending for an open story and the player's action within it, even across reload", () => {
  const open = "rescue";
  const id = "story-" + open;
  const entry = { id, date: "2026-01-02", round: 1, kind: "story", title: "The crossing", text: "The rope caught on a rock.",
    hangs: { went: "refused", comes: "You cannot untie the rope." }, could: ["I get help"] };
  const separate = { ...entry, id: "another", kind: "plan", title: "Another plan" };
  const user = { me: true, who: "Sam", says: "I run to fetch help." };
  for (const played of [false, true]) {
    const person = normalizePerson({ name: "Sam", ready: true, diary: [{ ...entry, lines: played ? [user] : [] }, separate] });
    assert.deepEqual(hangingPages(person, open).map(page => page.id), [separate.id]);
    assert.equal(hangingPages(person).length, 2);
    const end = { went: "done", told: "A rescuer got everyone to shore.", turned: "They reached the bank." };
    const next = withStoryEnding(person, id, end);
    const saved = normalizePerson(JSON.parse(JSON.stringify(next)));
    const page = saved.diary[0];
    assert.deepEqual([page.over, page.turned, page.went, page.hangs], [true, end.turned, played ? "done" : "refused", undefined]);
    assert.deepEqual(hangingPages(saved).map(other => other.id), [separate.id]);
    assert.equal(withStoryEnding(saved, id, end).mood, saved.mood);
    assert.equal(saved.diary.length, 2);
  }
});

test("a match stops where it can still go either way, and ends by itself where it is left alone", () => {
  const person = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 100, usual: 800 }, people: [{ name: "Ron", is: "a friend", feels: 50 }], diary: [{ id: "s", date: "2026-01-01", round: 0, kind: "start", title: "Begun" }] });
  const plan = { id: "a", text: "I play the match", date: "2026-01-03", went: "turned down", hangs: true, comes: "They lose by a goal.", title: "The match", lines: [{ who: "", says: "One to two." }], could: ["I shoot"], earned: "a week's pay" };
  const lived = { plans: [plan], acts: [{ who: "Ron", date: "2026-01-05", title: "Later", story: "x" }] };
  const { to, lived: cut } = stoppedAt(lived, { from: "2026-01-01", to: "2026-01-07" });
  assert.deepEqual([to, cut.acts.length], ["2026-01-03", 0]);
  const next = withDaysLived(person, cut, { from: "2026-01-01", to, round: 1 });
  const entry = next.diary.at(-1);
  assert.deepEqual([entry.went, entry.hangs, next.money.inHand, next.pursuits.length], [undefined, { went: "refused", comes: "They lose by a goal." }, 100, 0]);
  assert.equal(canStepIn(next, entry, to), true);
  assert.ok(withSceneClosed(next, entry.id).diary.at(-1).hangs, "walking away does not decide it");
  const alone = withHangSettled(next, entry.id).diary.at(-1);
  assert.deepEqual([alone.went, alone.turned, alone.over, alone.hangs], ["refused", "They lose by a goal.", true, undefined]);
  assert.equal(withHangSettled(next, entry.id, { went: "done", told: "She saved it." }).diary.at(-1).went, "done");
  const won = withSceneBeat(next, { entryId: entry.id, said: "*I shoot*", beat: { lines: [{ who: "", says: "Goal." }], ends: "well", changed: "They win.", who: "", feels: "the same" } }, { date: to }).diary.at(-1);
  assert.deepEqual([won.went, won.hangs, won.over], ["done", undefined, true]);
});

test("whoever is hurt in a scene is not well the next day", () => {
  const person = normalizePerson({ name: "Nell", ready: true, health: 80, trouble: "No money.", diary: [{ id: "r", date: "2026-01-03", round: 1, kind: "plan", title: "The race", text: "x" }] });
  const beat = (hurt) => ({ lines: [{ who: "", says: "She falls." }], ends: "", changed: "She has broken her arm.", who: "", feels: "the same", hurt });
  const hurt = withSceneBeat(person, { entryId: "r", said: "*I turn*", beat: beat("hurt: it needs somebody to look after it") }, { date: "2026-01-03" });
  assert.equal(hurt.health, 52);
  assert.match(hurt.trouble, /broken her arm/);
  assert.deepEqual([withSceneBeat(person, { entryId: "r", said: "x", beat: beat("nothing") }, {}).health, withSceneBeat(person, { entryId: "r", said: "x", beat: beat("a scratch or a bruise") }, {}).trouble], [80, "No money."]);
});

test("whoever tells their name in a scene is somebody they know from then on", () => {
  const person = normalizePerson({ name: "Nell", ready: true, diary: [{ id: "r", date: "1991-09-10", round: 1, kind: "people", title: "At the telescope", lines: [{ who: "a girl with a scarf", says: "It is cold." }] }] });
  const beat = { lines: [{ who: "a girl with a scarf", says: "I'm Sally-Anne Perks." }], ends: "", changed: "", who: "", feels: "the same", introduced: { name: "Sally-Anne Perks", is: "a girl in the same year", was: "a girl with a scarf" } };
  const next = withSceneBeat(person, { entryId: "r", said: "What is your name?", beat }, { date: "1991-09-10" });
  assert.deepEqual(next.people.map((one) => [one.name, one.is]), [["Sally-Anne Perks", "a girl in the same year"]]);
  assert.equal(next.diary[0].lines.at(-1).who, "Sally-Anne Perks");
});

test("a page that others follow is stepped into by going back to it", () => {
  const page = (id, date, more = {}) => ({ id, date, round: 2, kind: "story", title: id, text: "x", ...more });
  const person = normalizePerson({ name: "Nell", ready: true, diary: [page("match", "1991-11-09"), page("letter", "1991-11-20"), page("end", "1991-11-20"), { id: "s", date: "1991-11-20", round: 2, kind: "skill", title: "Charms", what: "beginner" }] });
  const [match, , end] = person.diary;
  assert.deepEqual([canStepIn(person, match, "1991-11-21"), stepsBack(person, match, true), stepsBack(person, match, false), stepsBack(person, end, true)], [false, true, false, false]);
});

test("what two people have been through stays between them", () => {
  let person = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 0, usual: 800 }, people: [{ name: "Ron", is: "a friend", feels: 50, base: 50 }, { name: "Draco", is: "a rival", feels: 50, base: 50 }], diary: [{ id: "s", date: "1991-09-01", round: 0, kind: "start", title: "Begun" }] });
  let from = "1991-09-01";
  for (let round = 1; round <= 5; round += 1) {
    const to = `1991-${String(9 + Math.min(3, round)).padStart(2, "0")}-0${round}`;
    person = withDaysLived(person, { plans: [{ id: `a${round}`, text: "With Ron", date: to, went: "done", who: "Ron", feels: "closer", comes: "x", title: "x" }, { id: `b${round}`, text: "Against Draco", date: to, went: "done", who: "Draco", feels: "colder", comes: "x", title: "x" }] }, { from, to, round });
    from = to;
  }
  const alone = withDaysLived(person, { plans: [] }, { from: "1991-12-05", to: "1992-02-05", round: 9 });
  const [ron, draco] = alone.people;
  assert.ok(ron.feels >= 57 && ron.base > 53, `${ron.feels} ${ron.base}`);
  assert.ok(draco.feels <= 42 && draco.base < 47, `${draco.feels} ${draco.base}`);
});

test("what the player wrote when the life began is dated once months have gone by", () => {
  const nell = (last) => normalizePerson({ name: "Nell", ready: true, about: "I start my first year.", money: { unit: "$", inHand: 1, usual: 80 }, people: [], diary: [{ id: "a", kind: "start", date: "1991-09-01", title: "Pupil", text: "Begins." }, { id: "b", kind: "plan", date: last, title: "A day", text: "It rains." }] });
  assert.equal(inTheirWords(nell("1991-10-01")), "In the player's words: I start my first year.");
  assert.match(describePerson(nell("1992-12-25")), /written on 1991-09-01: what it says of that time is over by now: I start my first year/);
});

test("how what stood open has ended is the first page of the new days", () => {
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [], diary: [{ id: "story-a", kind: "story", date: "1992-12-25", round: 3, title: "The brew", text: "Three glasses.", over: true }] });
  const after = withDaysLived(nell, { endings: [{ id: "a", title: "Whiskers", text: "It was a cat's hair, and Hermione has fur on her face." }], plans: [{ id: "p", text: "I read to her", date: "1992-12-27", went: "done", comes: "She listens.", title: "Reading", story: "She listens." }] }, { from: "1992-12-25", to: "1993-01-02", round: 4 });
  assert.deepEqual(after.diary.filter((entry) => entry.round === 4).map((entry) => entry.title), ["Whiskers", "Reading"]);
});

test("what was agreed and is planned as well is done once", () => {
  const person = normalizePerson({ name: "Mara Pohl", people: [{ name: "Pim", is: "a neighbour", feels: 50 }], plans: [{ id: "a", text: "I buy foam and quieten the fridge" }] });
  assert.equal(alsoPlanned(person, { text: "Mara will buy the foam today for the fridge" }), true);
  assert.equal(alsoPlanned(person, { text: "Mara comes to dinner with Pim" }), false);
});

test("one day does not make a friend for life", () => {
  const person = normalizePerson({ name: "Mara Pohl", people: [{ name: "Pim", is: "a neighbour", feels: 50 }] });
  const lived = { bonds: [{ who: "Pim", up: true, because: "you shared a meal" }, { who: "Pim", up: true, because: "you lent him a saw" }] };
  const once = withDaysLived(person, lived, { from: "2001-02-01", to: "2001-02-02" });
  assert.equal(once.people[0].feels, 58);
  assert.equal(withDaysLived(normalizePerson(once), lived, { from: "2001-02-02", to: "2001-02-03" }).people[0].feels > 58, true);
});

test("somebody's owl is an animal, whatever was made of it", () => {
  const { people } = normalizePerson({ name: "Mara", people: [{ name: "Archie", is: "her owl" }, { name: "Pim", is: "the man with the dog cart" }] });
  assert.deepEqual(people.map((one) => one.animal === true), [true, false]);
});

test("a birthday the player has written is theirs", () => {
  assert.deepEqual(["I am Eli, eleven, born on 17 February 1980.", "Born: February 17th, 1980, in York", "born 1980-02-17", "born the 3rd of May 1995", "I was born in Porto and never left", "born on 40 February 1980"].map(bornIn), ["1980-02-17", "1980-02-17", "1980-02-17", "1995-05-03", "", ""]);
  assert.equal(normalizePerson({ name: "Eli", about: "Eli, born on 17 February 1980.", born: "1979-10-01" }).born, "1980-02-17");
});

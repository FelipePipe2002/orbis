/*! Open Historia — tests of what other governments want, remember and hide © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/courts.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { courtForPlayer, isCovertOrder, knownPlans, planCourts, pressRumour, runningPlans, withCitedPlans, withCourtsTurn } from "./courts.js";
import { withTalkOf } from "./socialFeed.js";
import { normalizeWorldState } from "./gameState.js";

const relation = (b, score) => ({ id: `r-${b}`, a: "Argentina", b, score });

test("an unconfirmed report reveals only the activity and country, once and before discovery", () => {
  const period = { from: "2000-01-01", to: "2000-02-01", player: "West" };
  const plan = { date: period.from, endsBy: "2000-06-01", status: "running", kind: "pressure", against: "North", text: "The secret price is 88." };
  const world = (id, extra = {}) => ({ courts: { East: { name: "East", plans: [{ ...plan, id, ...extra }] } } });
  const trials = Array.from({ length: 100 }, (_, n) => "s" + n);
  const id = trials.find((key) => pressRumour(world(key), period));
  assert.ok(id && trials.some((key) => !pressRumour(world(key), period)));
  const state = world(id);
  const hint = pressRumour(state, period);
  assert.deepEqual(hint, { country: "East", activity: "Preparing economic pressure" });
  const feed = withTalkOf([], [{ author: "Desk", text: hint.activity }], { country: hint.country, date: period.to, round: 3 });
  assert.equal(feed.length, 1);
  assert.doesNotMatch(JSON.stringify(feed), /88|North|secret price/);
  assert.deepEqual(knownPlans(state), []);
  const middle = "2000-01-15";
  assert.equal([pressRumour(state, { ...period, to: middle }), pressRumour(state, { ...period, from: middle })].filter(Boolean).length, 1);
  assert.equal(pressRumour(world(id, { known: "agent" }), period), null);
  assert.equal(pressRumour(world(id, { status: "done" }), period), null);
  assert.equal(pressRumour(world(id, { endsBy: period.to }), period), null);
  assert.equal(pressRumour(state, { ...period, player: "East" }), null);
});

test("only an answered order quoting an already known secret records a use", () => {
  const world = normalizeWorldState({ courts: { South: { plans: [{ ...plan, known: "inquiry", id: "found" }] } } });
  const event = { id: "front", title: "Border strengthened", date: "2017-01-05", impacts: { actionIds: ["a"] } };
  const action = { id: "a", status: "planned", text: `Guard the pass. Our report says “${plan.text}”` };
  const check = (changes, before = world) => withCitedPlans(world, before, { player: "North", actions: [action], events: [event], ...changes });
  assert.equal(check({}, {}), world);
  assert.equal(check({ outcomes: { a: "refused" } }), world);
  assert.equal(check({ events: [] }), world);
  assert.equal(check({ actions: [{ ...action, text: "Meet the South." }] }), world);
  const [record] = knownPlans(normalizeWorldState(JSON.parse(JSON.stringify(check()))));
  assert.deepEqual(record.secret.lastUse, { eventId: "front", orderId: "a", by: "North", title: event.title, date: event.date });
  assert.equal(knownPlans(world)[0].secret.lastUse, undefined);
});

test("Intelligence pools only discovered plans across countries, newest discovery first", () => {
  const saved = normalizeWorldState({ courts: {
    South: { plans: [{ ...plan, text: "Unseen" }, { ...plan, known: "agent", knownDate: "2001-05-01" }] },
    East: { plans: [{ ...plan, known: "outcome", status: "done", knownDate: "2001-05-09" }] },
    West: { plans: [{ ...plan, text: "Do not show this", known: "unknown" }] },
  } });
  const found = knownPlans(saved);
  assert.deepEqual(found.map(({ country, secret }) => [country, secret.known]), [["East", "outcome"], ["South", "agent"]]);
  assert.doesNotMatch(JSON.stringify(found), /Unseen|Do not show/);
  assert.deepEqual(knownPlans({}), []);
});
const base = { relations: [relation("Chile", 55), relation("Brazil", 45), relation("Peru", -10), relation("Uruguay", 30), relation("Bolivia", 5)] };
const mind = (name, extra) => ({ name, wants: "Copper", fears: "Isolation", sees: "A loud neighbour.", remembers: "It broke its word.", feels: "colder", ...extra });
const plan = { kind: "arming", text: "It trains two new brigades in the north.", against: "Argentina", endsBy: "2017-03-01" };
const hiding = withCourtsTurn(base, { minds: [mind("Chile", { plan })] }, { player: "Argentina", round: 9, date: "2016-11-16" });

test("a mind is kept, and what it hides is not shown", () => {
  const seen = courtForPlayer(normalizeWorldState(hiding), "Chile");
  assert.deepEqual([seen.wants, seen.memory[0].text, seen.secrets, "plans" in seen], ["Copper", "It broke its word.", [], false]);
  assert.equal(JSON.stringify(seen).includes("brigades"), false);
  assert.equal(hiding.relations.find((entry) => entry.b === "Chile").score, 50);
  assert.equal(courtForPlayer(hiding, "Peru"), null);
});

test("a secret comes out when its time is up, or when it is found", () => {
  const due = planCourts(hiding, { player: "Argentina", round: 13, to: "2017-03-05" });
  assert.deepEqual(due.finished.map((entry) => entry.country), ["Chile"]);
  const over = withCourtsTurn(hiding, due, { player: "Argentina", round: 13, date: "2017-03-05" });
  assert.deepEqual([runningPlans(over).length, courtForPlayer(over, "Chile").secrets[0].found], [0, "It came out"]);
  // An agent on the spot finds it in time, and a look into it by order sooner.
  const watched = { ...hiding, spies: [{ owner: "Argentina", target: "Chile", status: "active" }] };
  const rounds = Array.from({ length: 40 }, (_, index) => index + 10);
  const share = (world, options = {}) => rounds.filter((round) => planCourts(world, { player: "Argentina", round, to: "2016-12-16", ...options }).found.length).length / rounds.length;
  const [alone, agent, asked] = [share(hiding), share(watched), share(watched, { orders: [{ id: "o", title: "Find out what Chile is planning" }] })];
  assert.ok(alone < 0.25 && agent > alone && asked > agent, `${alone} ${agent} ${asked}`);
  const told = rounds.map((round) => planCourts(watched, { player: "Argentina", round, to: "2016-12-16", orders: [{ id: "o", title: "Investigate Chile" }] }).inquiries.o);
  assert.ok(told.includes("") && told.some((text) => text.includes("two new brigades")));
});

test("nobody abroad reads the player's secret orders", () => {
  assert.deepEqual(["Plant a spy in Chile", "Investigate what Chile is planning", "Offer Chile a gas deal"].map((title) => isCovertOrder({ title })), [true, true, false]);
  const drawn = (title) => planCourts(base, { player: "Argentina", round: 9, orders: [{ title }], most: 1 }).guests[0].name;
  assert.deepEqual([drawn("Offer Bolivia a gas deal"), drawn("Plant a spy in Bolivia") === "Bolivia"], ["Bolivia", false]);
  const twice = withCourtsTurn(hiding, { minds: [mind("Chile")] }, { player: "Argentina", round: 10 });
  assert.equal(courtForPlayer(twice, "Chile").memory.length, 1, "the same thing is remembered once");
});

test("a few act each turn, each in a way of its own, and those the player deals with first", () => {
  const { guests } = planCourts(base, { player: "Argentina", round: 9, to: "2016-12-16", orders: [{ title: "Offer Bolivia a gas deal" }] });
  assert.equal(guests.length, 4);
  assert.ok(guests.some((guest) => guest.name === "Bolivia" && guest.first));
  assert.ok(guests.filter((guest) => guest.move === "letter").length <= 1 && guests.some((guest) => guest.move === "secret"));
  assert.equal(planCourts(base, { player: "Argentina", round: 9, onMap: new Set(["chile"]) }).guests.length, 1);
});

test("a war of the player's is one every neighbour has to take a stand on, once", () => {
  const war = { id: "w", status: "active", sideA: ["Argentina"], sideB: ["Bolivia"] };
  const { guests } = planCourts({ ...base, wars: [war] }, { player: "Argentina", round: 10 });
  assert.ok(guests.filter((guest) => guest.move === "stance").length >= 3);
  assert.equal(guests.some((guest) => guest.name === "Bolivia" && ["stance", "letter"].includes(guest.move)), false);
  const stood = withCourtsTurn({ ...base, wars: [war] }, { minds: [mind("Chile", { stance: { warId: "w", what: "condemns it" } })] }, { player: "Argentina", round: 10 });
  assert.notEqual(planCourts(stood, { player: "Argentina", round: 11 }).guests.find((guest) => guest.name === "Chile")?.move, "stance");
});

test("nobody writes where nobody is there to read a letter: the player is one person", () => {
  const world = { relations: ["Chile", "Brazil", "Peru", "Bolivia"].map((name) => ({ a: "Argentina", b: name, score: 40 })) };
  const moves = (letters) => Array.from({ length: 9 }, (_, round) => planCourts(world, { player: "Argentina", round: round + 1, to: "2016-12-16", letters }).guests.map((guest) => guest.move)).flat();
  assert.ok(moves(true).includes("letter"));
  assert.equal(moves(false).includes("letter"), false);
});

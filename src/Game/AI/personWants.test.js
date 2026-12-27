/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildNextWantsRequest, buildWantsRequest, readWants, withNextWants, wishersNow } from "./personWants.js";
import { normalizePerson, wantsDue, withWants } from "../../runtime/person.js";

const carlos = (more = {}) => normalizePerson({
  name: "Carlos Rivera", ready: true, town: "Tandil", work: "Data entry clerk", money: { unit: "$", inHand: 500, pay: 490 },
  people: [{ name: "Elena Rivera", is: "his mother", feels: 95, wants: "him to start working" }, { name: "Roberto Rivera", is: "his father", feels: 77, wants: "him to find a stable job" }, { name: "Sofia Rivera", is: "his sister", feels: 66 }, { name: "Volta", is: "his cat", animal: true, wants: "the oven" }],
  diary: [{ id: "a", date: "2026-07-27", kind: "plan", plan: "Accept the data entry job {he gets it}", went: "done", title: "The Badge", who: "Elena Rivera" }], ...more,
});
const MET = "it has happened, wholly or in what matters";

test("wishes are held against what was done, once", () => {
  assert.equal(wantsDue(carlos()), true, "a life begun before this was asked is asked about");
  assert.equal(wantsDue(carlos({ wantsSince: "2026-07-28" })), false);
  assert.equal(wantsDue(carlos({ diary: [] })), false, "nothing was done");
  const talked = carlos({ wantsSince: "2026-07-28" });
  talked.people[1].talk = [{ me: true, text: "I have a job now.", date: "2026-07-28" }];
  assert.equal(wantsDue(talked), true);
  talked.people[1].talk[0].me = false;
  assert.equal(wantsDue(talked), false, "what they write by themselves is no answer to their wish");
});

test("everybody who wishes for something is asked about, with what was done, whoever was there", () => {
  const { systemPrompt, userMessage, tool } = buildWantsRequest(carlos(), { plans: [{ date: "2026-08-02", text: "Buy a phone", went: "done", comes: "He buys it." }], date: "2026-08-03" });
  assert.deepEqual(Object.keys(tool.schema.properties), ["wish1", "wish2"]);
  assert.match(systemPrompt, /2\. 2026-07-27 Carlos Rivera set out to: Accept the data entry job \(done\)[\s\S]*3\. 2026-08-02 .*Buy a phone \(done\)/);
  assert.match(userMessage, /Roberto Rivera, his father, .* wants: him to find a stable job/);
  assert.deepEqual(tool.schema.properties.wish1.properties.where.enum, ["none of them", "1", "2", "3"]);
});

test("a wish is over only where a line shows it, and another comes in its place", () => {
  const answer = { wish1: { where: "none of them", so: "He bought it.", stands: MET }, wish2: { where: "2", so: "Carlos Rivera accepted the job.", stands: MET } };
  const settled = readWants(answer, carlos());
  assert.deepEqual(settled, [{ who: "Roberto Rivera", met: true, so: "Carlos Rivera accepted the job." }]);
  assert.doesNotMatch(JSON.stringify(buildNextWantsRequest(carlos(), settled, { date: "2026-08-03" })), /stable job/, "the old wish is not shown");
  const after = withWants(carlos(), withNextWants(settled, { wish1: "to help him clean the garage," }), { date: "2026-08-03" });
  const [mother, father] = after.people;
  assert.deepEqual([mother.wants, father.wants, father.feels, father.memory.at(-1).text, after.wantsSince], ["him to start working", "to help him clean the garage", 82, "Carlos Rivera accepted the job.", "2026-08-03"]);
  assert.deepEqual(normalizePerson(after), after);
});

test("a wish made after the first assessment cannot use the same memories in the second", () => {
  const before = carlos();
  const changed = withWants(before, [{ who: "Elena Rivera", wants: "to help a neighbour", met: true,
    so: "Carlos started work." }], { date: "2026-08-03" });
  assert.deepEqual(wishersNow(changed, { before }).map(one => one.name), ["Roberto Rivera"]);
  assert.ok(wishersNow(changed).some(one => one.name === "Elena Rivera"));
  assert.equal(changed.people[0].memory.length, 1);
});

test("each assessment checks the cited line against the evidence actually sent with it", () => {
  const plans = [{ text: "I start work", date: "2026-07-28", went: "done", comes: "Carlos started work." }];
  const read = (where, more = {}, context = { plans }) => readWants({ wish1: {
    where, so: "Carlos started work.", stands: MET, proof: "what was wanted actually happened", ...more,
  } }, carlos(), context);
  assert.equal(read("3").length, 1);
  assert.deepEqual(read("3", {}, {}), []);
  for (const where of [undefined, "", "0", "4", "-1", "1.5", "3 letters"]) assert.deepEqual(read(where), []);
  assert.deepEqual(read("3", { proof: "a plan or agreement only" }), []);
  assert.deepEqual(read("3", { action: "" }), []);
  assert.deepEqual(read("3", { action: "Carlos signs his contract." }), []);
  assert.equal(read("3", { action: "Carlos started work." }).length, 1);
  assert.equal(read("3", { action: "I start work ... Carlos started work." }).length, 1);
  assert.deepEqual(read("3", { action: "Carlos started work. … I start work" }), []);
  assert.deepEqual(read("3", { action: "I start work ... he gets paid" }), []);
  assert.deepEqual(read("3", { so: " " }), []);
});

test("a complete new wish keeps the last word even at the requested length", () => {
  const wish = "to help the neighbourhood committee write a letter asking for space in the old station where people can bring their broken bicycles before the weekend";
  assert.ok(wish.length >= 142 && wish.length <= 150);
  assert.equal(withNextWants([{}], { wish1: wish })[0].wants, wish);
});

test("only those are asked about whom these days have to do with", () => {
  const one = (name, is, more = {}) => ({ name, is, wants: "a hand", talk: [], ...more });
  const person = { name: "Nell", diary: [{ date: "1991-12-01", title: "Chess", text: "Ron moves his queen.", plan: "" }], people: [one("Ron Weasley", "a friend"), one("Mary Harker", "her mother"), one("Oliver Wood", "a captain"), one("Hagrid", "the gamekeeper"), one("Lavender Brown", "a girl", { talk: [{ me: true, date: "1991-12-03" }] }), one("Harry Potter", "a boy")] };
  const now = (more) => wishersNow(person, { since: "1991-11-20", plans: [{ text: "I train with Oliver", who: "Oliver Wood", comes: "He throws." }], ...more }).map((other) => other.name);
  assert.deepEqual(now(), ["Ron Weasley", "Oliver Wood", "Lavender Brown", "Mary Harker"]);
  assert.deepEqual(now({ fixed: (other) => other.name.startsWith("Ron") }), ["Oliver Wood", "Lavender Brown", "Mary Harker"]);
});

test("a finished job on an ordinary day counts even without a plan", () => {
  const day = { id: "d", date: "2026-07-29", kind: "days", you: true, title: "The evening shift", text: "Elena is there. " + "You pack another box. ".repeat(15) + "Your employer gives you a permanent contract." };
  const person = carlos({ diary: [day], wantsSince: "2026-07-28" });
  assert.equal(wantsDue(person), true);
  assert.match(buildWantsRequest(person).systemPrompt, /permanent contract/);
  assert.match(buildWantsRequest(person).tool.schema.properties.wish1.properties.where.description, /Prefer seeing the thing happen/);
  assert.equal(wantsDue(withWants(person, [], { date: "2026-07-29", since: "2026-07-30" })), false);
  assert.doesNotMatch(buildWantsRequest(carlos({ diary: [{ ...day, you: false }] })).systemPrompt, /permanent contract/);
});

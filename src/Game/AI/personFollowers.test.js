/*! Orbis — optional recognition in a life, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { isActiveFeatureEnabled, setActiveFeatures } from "../../runtime/gameFeatures.js";
import { deedOf, describePerson, inThePapers, normalizePerson, withDaysLived, withFame, withPosted } from "../../runtime/person.js";
import { withPlayerPost } from "../../runtime/socialFeed.js";
import { postsOf, needsWords } from "./personOthers.js";
import { roundStatChanges } from "../GameUI/roundStats.js";
import { buildBornRequest, buildPlansRequest, readBorn, readPlans } from "./personRequest.js";
import { buildPostRequest, readPost, repliers } from "./personPost.js";

const from = "2026-07-15";
const to = "2026-07-17";
const plan = { id: "a", text: "Compete in the finals", date: to, went: "done", title: "First place", comes: "They win.", talked: "the whole country" };
const person = normalizePerson({
  name: "Rae Snow", ready: true, work: "Runner", followers: 90000,
  people: [{ name: "Lee Lake", is: "coach", feels: 80 }], plans: [plan],
  offer: { who: "Fast", sum: 300, wants: "Show the shoes.", until: "2026-07-23" },
  money: { unit: "$", inHand: 100, usual: 800 },
});
const play = who => withDaysLived(who, { plans: [plan], after: {} }, { from, to, round: 2 });
const state = who => ({ game: { country: "West", gameDate: to }, world: { person: who } });
const setup = (t, scenario, overrides = null) => {
  t.after(() => setActiveFeatures(null, null));
  setActiveFeatures(scenario, overrides);
};

test("followers are independent of social media, default on and overridable in either direction", t => {
  setup(t, { socialMedia: false });
  assert.equal(isActiveFeatureEnabled("followers"), true);
  assert.match(describePerson(person), /known throughout the country/);
  assert.doesNotMatch(describePerson(person), /Rostra/);
  assert.ok(play(person).followers > person.followers);
  setActiveFeatures({ followers: false }, { followers: true });
  assert.equal(isActiveFeatureEnabled("followers"), true);
  assert.ok(buildBornRequest(person).tool.schema.properties.known);
  assert.ok(buildPlansRequest(person, { from }).tool.schema.properties.plan1.properties.talked);
  setActiveFeatures({ followers: true }, { followers: false });
  assert.equal(isActiveFeatureEnabled("followers"), false);
  assert.equal(isActiveFeatureEnabled("socialMedia"), true);
});

test("when disabled, creation and plans neither ask for nor apply recognition from stale model answers", t => {
  setup(t, { followers: false });
  const born = buildBornRequest(person);
  const plans = buildPlansRequest(person, { from, days: 2 });
  assert.equal(born.tool.schema.properties.known, undefined);
  assert.equal(plans.tool.schema.properties.plan1.properties.talked, undefined);
  assert.doesNotMatch(plans.systemPrompt, /many recognise the name|follow them on Rostra/);
  const birth = readBorn({ age: 22, work: "Runner", town: "Green", lives: "A flat", people: [{ name: "Lee Lake", is: "coach" }], known: "all over the world" }, person);
  assert.equal(birth.known, undefined);
  const result = readPlans({ plan1: { ...plan, day: "Friday 17 July", who: "Lee Lake" }, after: {} }, person, { from, days: 2 });
  assert.equal(result.plans[0].talked, undefined);
  assert.equal(deedOf({ plans: [plan] }), null);
});

test("switching off keeps prior history, suspends gains, and hides news and return stats", t => {
  setup(t, null);
  const famous = play(person);
  assert.ok(inThePapers(famous).length);
  const changed = () => roundStatChanges(state(person), state(famous)).some(row => row.label === "Know your name");
  assert.ok(changed());
  setActiveFeatures({ followers: false });
  assert.equal(changed(), false);
  assert.deepEqual(inThePapers(famous), []);
  assert.equal(withFame(famous, -500), famous);
  const later = play(famous);
  assert.equal(later.followers, famous.followers);
  assert.deepEqual(later.fame, famous.fame);
  assert.ok(!later.diary.at(-1).followers);
  const unknown = play({ ...person, followers: 0 });
  assert.equal(unknown.followers, 0);
  setActiveFeatures(null, null);
  assert.ok(inThePapers(later).length);
  assert.ok(play(later).followers > famous.followers);
});

test("ordinary posts, quoted authors, relationships and polls still work without fans, ratings or sponsors", t => {
  setup(t, { followers: false });
  const quoted = { name: "Jo Hill", role: "Actor", followers: 90000000 };
  const poll = ["Yes", "No"];
  const slots = repliers(person, { roll: 0.95, spreads: true, quoted });
  assert.deepEqual(slots.map(slot => slot.name), ["Jo Hill", "Lee Lake"]);
  const request = buildPostRequest(person, "Next year?", slots, { quoted, poll, spreads: true, paid: "Fast", offer: true });
  assert.ok(request.tool.schema.properties.poll);
  assert.equal(request.tool.schema.properties.offer, undefined);
  assert.doesNotMatch(JSON.stringify(request), /paid by|follow them on Rostra|everybody passes it on|many recognise the name/);
  const answer = readPost({
    lands: "many like it", poll: { choice1: 65, choice2: 35 },
    reply2: { feels: "closer", text: "See you at practice." },
    offer: { brand: "Sneakers", wants: "Show the shoes." },
  }, slots, person, { poll });
  assert.deepEqual(answer.shares, [65, 35]);
  assert.equal(answer.offer, undefined);
  assert.notEqual(readPost({ lands: "everybody passes it on" }, [], person).lands, "spread");
  const made = withPlayerPost({ person }, { by: "West", date: to, text: "Next year?", paid: "Fast", choices: poll });
  assert.equal(made.post.paid, undefined);
  assert.deepEqual(made.post.poll.choices, poll);
  assert.equal(answer.replies[0].author, "Lee Lake");
  const after = withPosted(person, {
    id: "p", words: "Next year?", gain: 1000, paid: true, offer: { who: "Sneakers", sum: 200 },
    saw: [{ who: answer.replies[0].author, feels: answer.replies[0].feels }],
  }, { date: to });
  assert.equal(after.people[0].memory.length, 1);
  assert.equal(after.followers, person.followers);
  assert.deepEqual(after.fame, person.fame);
  assert.deepEqual(after.offer, person.offer);
  assert.equal(after.money.inHand, person.money.inHand);
});

test("a contact can post without an audience calculated from their job, while social media off skips the request", t => {
  setup(t, { followers: false, socialMedia: true });
  const move = { who: "Lee Lake", date: to, post: "Today's results", posts: true };
  const actor = normalizePerson({ ...person, people: [{ name: "Lee Lake", is: "actor" }] });
  assert.ok(needsWords(move));
  assert.deepEqual(postsOf(actor, [move], to)[0].reach, postsOf(person, [move], to)[0].reach);
  setActiveFeatures({ socialMedia: false });
  assert.equal(needsWords(move), false);
  assert.ok(needsWords({ ...move, tells: true }));
});

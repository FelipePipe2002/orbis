/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildPostRequest, buildTalkedRequest, postAsRead, readPost, readVoices, repliers, talkers } from "./personPost.js";
import { normalizePerson, withPosted, withDaysLived, describePerson } from "../../runtime/person.js";
import { mentionsPlayer, normalizeSocialFeed, postEngagement, socialFeedPromptBlock, socialFeedView, withPlayerPost, withReactions, withTalkOf } from "../../runtime/socialFeed.js";

const person = (followers, more = {}) => normalizePerson({ name: "Leo Paz", ready: true, work: "Boxer", followers, money: { unit: "$", inHand: 100, usual: 800 }, people: [{ name: "Eva Paz", is: "his sister", feels: 80 }, { name: "Raul Sosa", is: "his rival", feels: 10 }], ...more });

test("somebody unknown is answered by their own or by nobody, a star by many", () => {
  assert.deepEqual(repliers(person(100), { roll: 0.1 }), []);
  assert.deepEqual(repliers(person(100), { roll: 0.9 }).map((slot) => slot.name), ["Eva Paz"]);
  assert.ok(repliers(person(20000000), { roll: 0.1 }).length >= 5);
  assert.equal(repliers(person(100), { roll: 0.1, spreads: true }).length, 3);
  const president = { name: "Ana Rey", role: "President", followers: 9000000 };
  assert.equal(repliers(person(100), { roll: 0.1, quoted: president }).length, 0, "the great do not answer them");
  assert.equal(repliers(person(2000000), { roll: 0.1, quoted: president })[0].name, "Ana Rey");
});

test("a picture shows what it says, and a post goes round only where it can", () => {
  assert.equal(postAsRead("*photo of me holding the belt* easy fight"), "[With a picture, and it is genuine. It shows: me holding the belt]\neasy fight");
  const lands = (options, post = "Hi") => buildPostRequest(person(100), post, [], options).tool.schema.properties.lands.enum;
  assert.equal(lands({}).includes("everybody passes it on"), false);
  assert.equal(lands({ spreads: true }).includes("everybody passes it on"), true);
  assert.deepEqual(buildPostRequest(person(100), "Hi {everybody loves it}", [], {}).tool.schema.properties.so.enum, ["everybody loves it"]);
});

test("what is answered is kept under the post, and moves followers and those who saw it", () => {
  const who = person(90000);
  const slots = repliers(who, { roll: 0.95 });
  const answer = Object.fromEntries(slots.map((slot, index) => [slot.key, { first_name: "Mia", family_name: `Ruiz${index}`, feels: "closer", text: `Line ${index}` }]));
  const read = readPost({ ...answer, lands: "many like it", sums_up: "They love it.", offer: { brand: "Toro Gloves", wants: "Show the gloves." } }, slots, who);
  assert.deepEqual([read.lands, read.replies.length, read.replies[0].author, read.offer.who], ["many", slots.length, "Eva Paz", "Toro Gloves"]);
  assert.equal(readVoices({ reply1: { first_name: "Leo", family_name: "Paz", text: "Me" } }, [{ key: "reply1", role: "Follower" }], who).length, 0, "nobody writes for the player");
  const made = withPlayerPost({ person: who, socialFeed: [] }, { by: "Aland", text: "*photo of the belt*", date: "2026-07-20", round: 3 });
  const feed = withReactions(made.world.socialFeed, { id: made.post.id, reach: { seen: 9000, likes: 700, reposts: 40, replies: 30, gain: 42, lands: "many", sumsUp: "They love it." }, replies: read.replies }, { date: "2026-07-20", round: 3 });
  assert.equal(postEngagement(feed[0], feed, 3).likes, 700);
  assert.ok(postEngagement(feed[1], feed, 3).likes < 60, "an answer carries no farther than what it answers");
  assert.deepEqual(socialFeedView(feed).map((post) => post.id), [made.post.id], "answers are read under it");
  assert.equal(mentionsPlayer(feed[1], { feed, country: "Aland", names: ["Leo Paz"] }), true);
  const after = withPosted(who, { id: made.post.id, words: "the belt", gain: 42, saw: [{ who: "Eva Paz", feels: "closer" }], offer: { who: "Toro Gloves", wants: "Show them.", sum: 500 } }, { date: "2026-07-20" });
  assert.deepEqual([after.followers, after.fame[0].by, after.offer.sum, after.people[0].memory.length], [90042, 42, 500, 1]);
  const paid = withPosted(after, { id: "p9", words: "gloves", gain: 0, paid: true }, { date: "2026-07-22" });
  assert.deepEqual([paid.offer, paid.money.inHand], [null, 600]);
});

test("a win the country talks of brings followers, and its page says how many", () => {
  const lived = { plans: [{ id: "a", text: "Fight for the title", date: "2026-07-20", went: "done", title: "The belt", comes: "He wins.", talked: "the whole country" }], after: {} };
  const next = withDaysLived(person(90000), lived, { from: "2026-07-18", to: "2026-07-21", round: 4 });
  assert.ok(next.followers > 95000 && next.diary.at(-1).followers === next.followers - 90000);
  assert.match(describePerson(next), /known in the country/);
  assert.equal(withDaysLived(person(90000), { plans: [{ ...lived.plans[0], talked: "nobody but those who were there" }], after: {} }, { from: "2026-07-18", to: "2026-07-21", round: 4 }).followers, 90000);
  assert.deepEqual([talkers("the whole country").length, talkers("nobody but those who were there").length], [3, 0]);
  assert.match(buildTalkedRequest(next, "He wins the belt.", talkers("the whole country")).userMessage, /He wins the belt/);
  assert.equal(withTalkOf([], [{ author: "Mia Ruiz", role: "Journalist", text: "Leo Paz did it." }], { date: "2026-07-20", round: 5 }).length, 1);
});

test("the world hears of a person's post only where it went round, and never as an order", () => {
  const post = (id, seen) => ({ id, author: "Leo Paz", role: "Boxer", text: `Post ${id}`, date: "2026-07-20", round: 3, kind: "player", by: "Aland", reach: { seen, likes: 1 } });
  const block = socialFeedPromptBlock({ feed: normalizeSocialFeed([post("p1", 40), post("p2", 900000)]), players: ["Aland"], round: 3, person: "Leo Paz" });
  assert.ok(!block.includes("Post p1") && block.includes("Post p2") && !block.includes("like those of an order"));
});

/*! Orbis — supporting characters, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { activeAt, auditCast, canReceiveMail, castDirection, castOf, castRole, forCastPrompt, previewCast } from "./castProfile.js";
import { asKnown, castNamed, factsAt, isLost, livesAmong, metIn, peersOf, scenesFor, thereIn } from "./lifeWorld.js";
import { addGameDays } from "./gameDates.js";
import { lifeDraft, lifePatch, lifeProblem } from "./lifeEditor.js";

const player = { name: "Lee Fox", sheet: [{ key: "Crew", value: "Kite" }] };
const deck = {
  name: "Ari Hart", aliases: ["Ari", "Hart"], is: "Deckhand", from: "1981-03-30",
  qualifications: ["Rope work"], school: [{ from: "1981-03-30" }],
  affiliations: [{ key: "Crew", value: "Kite", from: "1981-03-30" }],
  roles: [{ text: "First mate", minStage: 2, by: "vote", requires: "Rope work" }],
  relationships: [{ id: "lee", text: "Old friends", feels: 78, by: "trip", from: "1981-03-01" }],
  friends: ["Makes paper boats."], keeps: ["Plans to resign next summer."],
  gone: [{ from: "1982-04-08", to: "1982-04-10", by: "injury" }],
};
const life = {
  stages: { day: "04-01" },
  cast: { deck, lee: { name: player.name, relationships: [{ id: "deck", text: "A mentor", from: "1981-05-01" }] } },
  facts: [{ text: "An injury.", by: "injury" }],
  story: [
    { id: "vote", date: "1981-03-31", title: "The election" },
    { id: "trip", date: "1981-05-01", title: "Crossing" },
    { id: "injury", date: "1982-04-08", title: "An accident" },
  ],
};
const done = { standing: "done" };
const now = { points: { trip: done, vote: done, injury: done } };
const date = "1982-04-01";

test("an interruption to mail has its own dates and outcome without removing the recipient", () => {
  const courier = { ...deck, noMail: [{ from: "1981-04-30", to: "1981-05-06", by: "trip" }, { from: "12-26", to: "01-03" }] };
  const preset = { ...life, cast: { ...life.cast, deck: courier } };
  const contact = asKnown(deck, { life, storyNow: now, to: player.name, date });
  for (const to of [contact, deck.name, deck.aliases[0]]) {
    assert.equal(canReceiveMail(preset, to, "1981-04-30", now), true);
    assert.equal(canReceiveMail(preset, to, "1981-05-01", now), false);
    assert.equal(canReceiveMail(preset, to, "1981-05-06", now), false);
    assert.equal(canReceiveMail(preset, to, "1981-05-07", now), true);
    assert.equal(canReceiveMail(preset, to, "1981-05-03", { ...now, open: "trip" }), true);
    assert.equal(canReceiveMail(preset, to, "1981-05-03", { points: { trip: { ...done, how: "Went by air" } } }), true);
    assert.equal(canReceiveMail(preset, to, "1982-01-01", now), false);
  }
  assert.equal(canReceiveMail(preset, player, "1982-01-01", now), true);
  assert.equal(canReceiveMail(preset, "Unknown", "1982-01-01", now), true);
  assert.equal(isLost(preset, player, contact, "1982-01-01", now), false);
});

test("rank and friendship have independent events, qualifications and dates", () => {
  assert.doesNotMatch(castRole(life, deck, "1981-03-31", now), /First mate/);
  assert.match(castRole(life, deck, "1981-04-01", now), /First mate/);
  assert.equal(castRole(life, { ...deck, qualifications: [] }, date, now), deck.is);
  const after = previewCast(life, "deck", date);
  const before = previewCast(life, "deck", "1981-04-30");
  assert.deepEqual(before.relationships, []);
  assert.deepEqual(after.relationships, [{ name: player.name, outgoing: "Old friends (78/100)", incoming: "A mentor" }]);
  assert.match(after.friend, /paper boats/);
  assert.doesNotMatch(after.public, /boats|resign/);
  assert.doesNotMatch(after.friend, /resign/);
  assert.match(after.private, /resign/);
  for (const trip of [undefined, { standing: "off" }, { standing: "done", how: "Cancelled" }, { standing: "changed" }]) {
    const storyNow = { points: { trip, vote: done } };
    assert.doesNotMatch(castDirection(life, deck, date, storyNow), /Old friends/);
    assert.equal(asKnown(deck, { life, storyNow, to: player.name, date }).feels, 50);
    assert.match(castRole(life, deck, date, storyNow), /First mate/);
  }
  const contact = asKnown(deck, { life, storyNow: now, to: player.name, date });
  assert.equal(contact.feels, 78);
  assert.equal(contact.is, "Deckhand");
  const brief = forCastPrompt(life, contact, date, { points: { trip: done } }, { trust: contact.feels });
  assert.match(brief.note, /paper boats/);
  assert.doesNotMatch(JSON.stringify(brief), /resign|First mate/);
  assert.equal(asKnown(deck, { life, storyNow: now, to: player.name, date, feels: 0 }).feels, 0);
});

test("an injury takes effect with its own outcome, expires and can be undone", () => {
  const day = "1982-04-08";
  const point = { ...life.story[2], who: ["Ari Hart"], meets: ["deck"] };
  const open = { points: {}, open: "injury" };
  assert.equal(factsAt(life, day, [], open), "");
  assert.equal(factsAt(life, day, [], now), "An injury.");
  assert.equal(isLost(life, player, deck, day, open), false);
  assert.equal(thereIn(life, point, player, now).length, 1);
  assert.equal(metIn(life, { ...point, id: "party" }, now).length, 0);
  assert.equal(thereIn(life, { ...point, id: "party" }, player, now).length, 0);
  assert.deepEqual(castNamed(life, "Ari", day, now), []);
  assert.deepEqual(peersOf(life, player, day, now), []);
  assert.equal(peersOf(life, player, "1982-04-11", now)[0].name, deck.name);
  assert.equal(peersOf(life, player, day, open)[0].name, deck.name);
  const partner = { name: "Pat Stone", affiliations: deck.affiliations };
  assert.deepEqual(livesAmong({ ...life, cast: { deck, partner } }, player, deck, date, now).around.map(row => row.name), [partner.name]);
});

test("the visiting photographer can work before a future pupil arrives", () => {
  const crew = { ...life, cast: { deck, photo: { name: "Jo Hart", aliases: ["Hart"], is: "Photographer" } } };
  const march = "1981-03-01";
  assert.equal(castOf(crew, "Hart"), null);
  assert.deepEqual(castNamed(crew, "I greet Hart", date), []);
  assert.deepEqual(castNamed(crew, "Ari and Jo Hart are here", march).map(row => row.name), ["Jo Hart"]);
  const group = { date: march, who: ["Ari Hart", "Jo Hart"] };
  assert.deepEqual(thereIn(crew, group, player).map(row => row.name), ["Jo Hart"]);
  assert.deepEqual(metIn(crew, group).map(row => row.name), ["Jo Hart"]);
});

test("annual events and incomplete future participants are audited without inventing a biography", () => {
  const annual = { id: "fair", yearly: { from: 1981, except: [1982] }, date: "06-15", title: "Fair", who: ["Nobody", player.name] };
  const preset = { ...life, story: [...life.story, annual] };
  const flags = auditCast(preset, date);
  assert.ok(flags.some(row => row.name === "Nobody" && row.issue.includes("No cast")));
  assert.ok(flags.some(row => row.name === deck.name && row.issue.includes("before its event")));
  assert.equal(flags.filter(row => row.name === player.name).length, 3);
  const profile = { by: annual.id };
  assert.ok(!activeAt(profile, "1982-06-15", null, preset));
  assert.ok(!activeAt(profile, "1983-06-15", { points: { "fair@1981": done } }, preset));
  assert.ok(activeAt(profile, "1983-06-15", { points: { "fair@1983": done } }, preset));
});

test("a recurring scene needs all its participants, can substitute speakers and resumes after recovery", () => {
  const scene = { id: "rounds", seen: "The handler and her dog pass.", with: ["deck", "standIn"], skip: ["12-22", "01-04"] };
  const dog = { name: "Dot", animal: true, is: "Dog", gone: [{ from: "1982-04-09", to: "1982-04-10" }] };
  const original = { ...life, scenes: [scene], cast: { deck, standIn: { name: "Relief handler" }, dog } };
  const draft = lifeDraft(original);
  const row = draft.cast.find(one => one.id === "dog");
  row.value = { ...row.value, requiredIn: ["unknown"] };
  assert.ok(lifeProblem(original, draft, date));
  row.value.requiredIn = ["rounds", "rounds"];
  const saved = lifePatch(original, draft, date).life;
  assert.deepEqual(saved.cast.dog.requiredIn, ["rounds"]);
  const visit = from => scenesFor(saved, now, player, { from, to: addGameDays(from, 1), roll: () => 0 });
  assert.deepEqual(visit("1982-04-07")[0].meets, ["standIn"]);
  assert.deepEqual(visit("1982-04-08"), []);
  assert.deepEqual(visit("1982-04-10")[0].meets, ["deck"]);
  assert.deepEqual(visit("1982-12-22"), []);
});

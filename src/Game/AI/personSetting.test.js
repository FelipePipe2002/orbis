/*! Orbis — where a scene happens, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { ABOUT_MOST, OPENING_MOST, normalizePerson } from "../../runtime/person.js";
import { buildIdeasRequest, buildPagesRequest } from "./personChain.js";
import { personOnDate } from "./personDates.js";
import { buildNextPlansRequest } from "./personDeeds.js";
import { buildJoinsRequest } from "./personJoins.js";
import { buildNextRequest } from "./personNext.js";
import { buildComesRequest, buildGoesOnRequest, buildOpeningRequest } from "./personOpening.js";
import { buildEndRequest, buildSceneRequest } from "./personScene.js";
import { buildSettleRequest } from "./personStory.js";
import { buildLinesRequest, buildSaidRequest, buildTalkRequest } from "./personTalk.js";
import { buildWeekRequest } from "./personWeek.js";

const date = "1991-05-15";
const context = { country: "United Kingdom", date, from: date, rules: "A school stands in Scotland." };
const forest = { name: "Bergen", country: "Norway", lng: 5.32, lat: 60.39 };
const harbour = { name: "Aarhus", country: "Denmark", lng: 10.2, lat: 56.15 };
const page = { id: "page", kind: "opening", title: "A visitor", text: "Somebody asks you the way.", date };
const player = extra => normalizePerson({
  name: "Ash", about: "I am a traveller.", opening: "I start in a forest in Norway.", town: "London",
  people: [{ name: "Jo", is: "my neighbour" }], diary: [page], place: forest, ...extra,
});
const actions = [{ date, hour: "morning", goes: "A visitor knocks." }];

test("a saved page retains its own country and takes precedence over a later move", () => {
  const person = player({ place: harbour, diary: [{ ...page, at: forest }] });
  const entry = person.diary[0];
  assert.deepEqual(entry.at, forest);
  assert.deepEqual(person.place, harbour);
  for (const request of [
    buildSceneRequest(person, entry, "Where are we?", context), buildEndRequest(person, entry, context),
    buildNextRequest(person, entry, context), buildSettleRequest(person, { date }, entry, context),
  ]) {
    assert.match(request.systemPrompt, /Bergen, Norway/);
    assert.doesNotMatch(request.systemPrompt, /Aarhus|in United Kingdom/);
  }
});

test("the new pin follows actual travel into the next scene, local conversation and ordinary days", () => {
  const person = player({ place: harbour, term: { town: "Edinburgh", lives: "the dormitory" } });
  for (const request of [
    buildSceneRequest(person, page, "Where are we?", context), buildNextRequest(person, page, context),
    buildTalkRequest(person, "Jo", "Where are we?", context), buildSaidRequest(person, "Jo", "Where are we?", context),
    buildLinesRequest(person, "Jo", context), buildIdeasRequest(person, actions, context), buildPagesRequest(person, actions, context),
    buildWeekRequest(person, context), buildJoinsRequest(person, [], context),
  ]) {
    assert.match(request.systemPrompt, /Aarhus, Denmark/);
    assert.doesNotMatch(request.systemPrompt, /Norway|in United Kingdom|In London/);
  }
  assert.match(buildNextPlansRequest(person, context).userMessage, /Aarhus, Denmark/);
});

test("a scheduled change of residence affects its own date, while a real trip within a term stands", () => {
  const life = { stages: { day: "03-01", names: ["a pupil"], place: { town: "Bay", from: "03-01", to: "11-30" } } };
  const before = player({ entered: "1991-03-01" });
  const term = personOnDate(before, life, date);
  assert.match(buildPagesRequest(term, actions, context).systemPrompt, /Current location: Bay/);
  const away = personOnDate({ ...term, place: harbour }, life, date);
  assert.match(buildPagesRequest(away, actions, context).systemPrompt, /Current location: Aarhus, Denmark/);
  const back = personOnDate(away, life, "1991-12-01");
  assert.match(buildPagesRequest(back, actions, context).systemPrompt, /Current location: London/);
  assert.deepEqual(before.place, forest);
});

test("the player's opening can place the scene abroad before a pin exists", () => {
  const person = player({ place: null });
  for (const request of [buildOpeningRequest(person, context), buildGoesOnRequest(person, { ...context, comes: "Somebody asks the way." })]) {
    assert.match(request.userMessage, /forest in Norway/);
    assert.doesNotMatch(request.systemPrompt, /in United Kingdom|in London/);
  }
});

test("a long unbroken opening keeps the setting at the very end", () => {
  const end = "I wait in a clearing near Bergen.";
  const opening = "An ordinary day. ".repeat(160).slice(0, OPENING_MOST - end.length) + end;
  const person = player({ opening });
  for (const make of [buildOpeningRequest, buildComesRequest, buildGoesOnRequest]) {
    assert.ok(make(person, context).userMessage.includes(end));
  }
});

test("legacy town and pin names work without appending an unrelated national setting", () => {
  for (const person of [player({ place: null, town: "Bergen, Norway" }), player({ place: { ...forest, country: "" } })]) {
    const request = buildNextRequest(person, page, context);
    assert.match(request.systemPrompt, /Bergen/);
    assert.doesNotMatch(request.systemPrompt, /in United Kingdom|Bergen, United Kingdom/);
  }
  const person = player({ place: { ...forest, name: "A clearing, western Norway" } });
  assert.match(buildNextRequest(person, page, context).systemPrompt, /Current location: A clearing, western Norway\./);
});

test("a legacy page inherits a confirmed country only at the same map point", () => {
  const person = player();
  const oldPoint = { ...forest, country: "" };
  assert.match(buildNextRequest(person, { ...page, at: oldPoint }, context).systemPrompt, /Bergen, Norway/);
  assert.doesNotMatch(buildNextRequest(person, { ...page, at: { ...oldPoint, lat: 2 } }, context).systemPrompt, /Norway/);
});

test("letters and distant calls do not disclose the player's location to the other person", () => {
  const person = player({ people: [{ name: "Jo", is: "my neighbour", away: true }] });
  for (const request of [
    buildSaidRequest(person, "Jo", "How are you?", context),
    buildTalkRequest(person, "Jo", "How are you?", { ...context, letters: "by post" }),
    buildLinesRequest(person, "Jo", context),
    buildLinesRequest(player(), "Jo", { ...context, letters: "by post" }),
  ]) assert.doesNotMatch(request.systemPrompt, /Bergen|Norway|in United Kingdom/);
});

test("an animal in the scene gets the same place, without human dialogue instructions", () => {
  const person = player({ people: [{ name: "Rex", is: "a terrier", animal: true }] });
  for (const make of [buildSaidRequest, buildTalkRequest]) {
    const request = make(person, "Rex", "Come here.", context);
    assert.match(request.systemPrompt, /Bergen, Norway/);
    assert.doesNotMatch(request.systemPrompt, /dialogue|in United Kingdom/);
  }
});

test("a detail at the end of a full character sheet reaches the narrators, never an uninformed speaker", () => {
  const detail = "A yellow fishing hat.";
  const about = "An ordinary life. ".repeat(250).slice(0, ABOUT_MOST - detail.length) + detail;
  const person = player({ about });
  for (const request of [
    buildOpeningRequest(person, context), buildSceneRequest(person, page, "Hello.", context),
    buildNextRequest(person, page, context), buildPagesRequest(person, actions, context),
  ]) assert.ok(request.systemPrompt.includes(detail));
  assert.ok(!buildSaidRequest(person, "Jo", "Hello.", context).systemPrompt.includes(detail));
});

test("a place carries no private directions, identity or withheld biography into public prompts", () => {
  const place = { ...forest, name: "Bergen [private] The lighthouse" };
  for (const person of [
    player({ about: "I am a traveller. [private] The red key is under the floor.", place }),
    player({ trueName: "Ash Rowan", about: "I carry the red key.", place: { ...forest, name: "Rowan House" } }),
  ]) {
    for (const request of [buildNextRequest(person, page, context), buildPagesRequest(person, actions, context), buildSaidRequest(person, "Jo", "Hello.", context)]) {
      assert.doesNotMatch(request.systemPrompt, /lighthouse|red key|Rowan/);
      assert.match(request.systemPrompt, /Norway/);
    }
  }
});

test("long scenes keep their opening once and retain earlier replies in both paths", () => {
  const person = player();
  const lines = [{ says: page.text }, ...Array.from({ length: 21 }, (_, i) => ({ me: i % 2 === 0, who: i % 2 ? "Jo" : "", says: "Line number " + i + "." }))];
  const entry = { ...page, lines };
  for (const request of [buildSceneRequest(person, entry, "What about it?", context), buildNextRequest(person, entry, context)]) {
    assert.equal(request.userMessage.split(page.text).length, 2);
    assert.match(request.userMessage, /Line number 1\./);
    assert.match(request.userMessage, /Line number 20\./);
  }
  const full = { ...page, lines: [...lines, ...lines.slice(1)] };
  assert.equal(buildNextRequest(person, full, context).userMessage.split(page.text).length, 2);
});

test("direct conversations remember more than fourteen lines without exposing hidden notes", () => {
  const person = player();
  person.people[0].talk = Array.from({ length: 20 }, (_, i) => ({ date, text: "Old remark " + i + ".", me: i % 2 === 0, private: i === 3 }));
  for (const text of [JSON.stringify(buildSaidRequest(person, "Jo", "Go on.", context).turns), buildTalkRequest(person, "Jo", "Go on.", context).userMessage]) {
    assert.match(text, /Old remark 1\./);
    assert.doesNotMatch(text, /Old remark 3\./);
  }
});

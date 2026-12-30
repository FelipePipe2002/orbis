/*! Orbis — who can see, hear or infer an event, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/storyAudience.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { lifeDraft, lifePatch } from "../../runtime/lifeEditor.js";
import { normalizeStoryNow, storyDue, storyHolds, withStory } from "../../runtime/lifeWorld.js";
import { normalizePerson, withTalk } from "../../runtime/person.js";
import { audiencePreview, discoveryFor } from "../../runtime/storyAudience.js";
import { fitsCastSpeech } from "./castSpeech.js";
import { buildJoinsRequest } from "./personJoins.js";
import { buildComesRequest, buildGoesOnRequest, buildOpeningRequest, openingAhead } from "./personOpening.js";
import { publishedByDay } from "./personRequest.js";
import { readPlay, sceneOutcome } from "./personScene.js";
import { publicEvent } from "./personStory.js";
import { buildLinesRequest, buildSaidRequest, buildTalkRequest, conversationView, freshAnswers, publishedForTalk, readTalk, recentScenes } from "./personTalk.js";

const from = "2122-04-04", date = "2122-04-05", later = "2122-04-07";
const pilot = "Aria Cruz", engineer = "Mei Kai", medic = "Bo Tran", stranger = "Jo Park";
const point = {
  id: "fault", date, title: "A fault in orbit", where: "the cargo bay", who: [pilot, engineer],
  seen: "The scanner lights up.", opens: "The docking clamps begin to slip.",
  truth: "A damaged regulator caused the fault.", answers: ["regulator", "auxiliary fuse"], clues: ["amber light", "low voltage"],
  headline: "Harbour announcement", public: "Docking is suspended.",
};
const hidden = { id: "codes", date, title: "New access codes", seen: "Lena changes the locks.", who: [pilot] };
const cast = {
  a: { name: pilot, is: "pilot" }, b: { name: engineer, is: "engineer" },
  c: { name: medic, is: "medic" }, d: { name: stranger, is: "visitor" },
};
const reload = value => JSON.parse(JSON.stringify(value));
const life = reload(lifePatch(undefined, lifeDraft({ cast, story: [point, hidden] }), from).life);
const make = (name, extra = {}) => normalizePerson({ name, ready: true,
  people: Object.values(cast).filter(other => other.name !== name), ...extra });
const player = make(pilot);
const storyNow = normalizeStoryNow(reload(withStory(null, {
  points: life.story.map(row => ({ id: row.id, standing: "done" })),
}, { date })));
const options = { date, life, storyNow };
const question = "Where shall we go?";
const leak = "I need to inspect the regulator before we go.";
const safe = "We should find the instructions before we go.";

test("a fresh campaign keeps a pause, private page and public report distinct after a reload", () => {
  const draft = lifeDraft(life);
  assert.deepEqual(draft.story[0], point);
  assert.equal(draft.story[1].public, undefined);
  assert.deepEqual(lifePatch(life, draft, from), {});
  assert.deepEqual(audiencePreview(life, point), {
    participant: point.seen + " " + point.opens, invited: true, friend: point.public, stranger: point.public, emptyPause: false,
  });
  assert.equal(audiencePreview(life, hidden).stranger, "");
  assert.equal(audiencePreview(life, { ...point, who: ["Unknown"] }).emptyPause, true);
  assert.equal(audiencePreview(life, { ...point, who: [], own: true, for: ["crew"] }).emptyPause, false);
  assert.equal(audiencePreview({ cast: { a: { ...cast.a, born: later } } }, { ...point, who: [pilot] }).emptyPause, true);
  assert.equal(storyHolds(storyDue(life, null, player, { from, to: date })).id, point.id);
  const visitor = make(stranger);
  assert.equal(storyHolds(storyDue(life, null, visitor, { from, to: date })), null);
  assert.deepEqual(openingAhead(life, null, visitor, from), []);
  assert.equal(publicEvent(hidden, life), null);
  const events = reload(life.story.map(row => publicEvent(row, life)).filter(Boolean)
    .map(event => ({ ...event, source: "scenario" })));
  assert.deepEqual(events.map(event => event.description), [point.public]);
  assert.deepEqual(publishedByDay(events, from, storyNow), []);
  assert.equal(publishedForTalk(visitor, medic, { ...options, date: from, events }), "");
  assert.equal(publishedForTalk(visitor, medic, { ...options, events, storyNow: { ...storyNow, open: point.id } }), "");
  const published = publishedForTalk(visitor, medic, { ...options, events });
  assert.match(published, /Docking is suspended/u);
  for (const build of [buildSaidRequest, buildTalkRequest]) {
    const request = build(visitor, medic, question, { ...options, published });
    assert.match(request.systemPrompt, /Docking is suspended/u);
    assert.doesNotMatch(JSON.stringify(request), /scanner lights|docking clamps|regulator|locks|access codes/iu);
  }
  const saved = normalizePerson(reload(withTalk(visitor, { who: medic, said: question,
    reply: readTalk({ says: point.public, remembers: leak, wants: leak, learnt: leak }, visitor, medic, question, options),
  }, { date })));
  assert.equal(saved.people.find(one => one.name === medic).talk.at(-1).text, point.public);
  assert.doesNotMatch(JSON.stringify([saved, storyNow, events]), /regulator|changes the locks|access codes/iu);
});

test("the opening, continuation, fallback and invitation writers can see only the visible setup", () => {
  const row = { ...point, title: "Hidden regulator", seen: point.seen + " [private] Wiring diagram." };
  const world = { ...life, story: [row] };
  const ahead = openingAhead(world, null, player, from);
  const requests = [buildOpeningRequest, buildComesRequest, buildGoesOnRequest]
    .map(build => build(player, { life: world, date: from, ahead }));
  requests.push(buildJoinsRequest(make(medic), [row], { life: world, date: from }));
  for (const request of requests) {
    assert.match(JSON.stringify(request), /scanner lights/u);
    assert.doesNotMatch(JSON.stringify(request), /regulator|wiring diagram|low voltage|docking clamps/iu);
  }
  assert.equal(sceneOutcome(row, null), "");
  assert.equal(sceneOutcome(row, storyNow), "");
});

const page = (who, text, more) => ({ id: who, title: "Readout", date, kind: "days", you: true, text, who, ...more });
test("only the friend who received both clues can make the inference, across a save and reload", () => {
  const readings = make(pilot, { diary: [page(medic, "There is an amber light."), page(engineer, "There is an amber light.")] });
  const told = normalizePerson(reload(withTalk(readings, {
    who: medic, said: "I measured low voltage.", reply: { says: "Thank you for the reading." },
  }, { date })));
  for (const build of [buildSaidRequest, buildTalkRequest]) {
    assert.match(build(told, medic, question, options).systemPrompt, /infer: regulator/u);
    assert.doesNotMatch(build(told, engineer, question, options).systemPrompt, /regulator|low voltage/iu);
  }
  assert.equal(readTalk({ says: leak }, told, medic, question, options).says, leak);
  assert.deepEqual(freshAnswers(told, engineer, question, [leak, safe], options), [safe]);
  assert.equal(fitsCastSpeech(told, engineer, leak, options), false);
  assert.equal(fitsCastSpeech(told, medic, leak, options), true);
  assert.equal(fitsCastSpeech(told, "A new acquaintance", leak, options), false);
  assert.equal(discoveryFor(told, medic, { ...options, date: from }).guide, "");
  assert.equal(discoveryFor(told, medic, { ...options, storyNow: { points: { fault: { standing: "off" } } } }).guide, "");
});

test("a guess, a private note, an undelivered message and one answer are not proof of another", () => {
  const diary = [
    page(engineer, "Low voltage.", { private: true }), page(engineer, "Low voltage.", { date: later }),
    page(engineer, "Low voltage.", { unanswered: [engineer] }), page(engineer, "Low voltage.", { lines: [
      { me: true, says: "Read this. {Low voltage.}" }, { who: engineer, says: "I cannot see it." },
    ] }), page(engineer, "An amber light."),
  ];
  const person = { ...player, diary };
  for (const said of ["Was there low voltage?", "There was no low voltage.", "{Low voltage.}", "*I think of low voltage.*"]) {
    assert.equal(discoveryFor(person, engineer, { ...options, said }).guide, "");
    assert.equal(readTalk({ says: leak }, person, engineer, said, options), null);
  }
  const one = { ...options, said: "I just checked the regulator." };
  assert.equal(discoveryFor(person, engineer, one, leak).reveals, false);
  assert.equal(discoveryFor(person, engineer, one, "It is the auxiliary fuse.").reveals, true);
  assert.match(discoveryFor(person, engineer, { ...options, published: "Low voltage." }).guide, /regulator/u);
});

test("a legacy private identification cannot slip into a stepped scene through another speaker", () => {
  const legacy = { ...point, answers: [], clues: [], truth: "The pilot has understood that it is a regulator, damaged in flight." };
  const world = { ...life, story: [legacy] };
  const entry = page(engineer, point.seen, { id: "story-fault", kind: "story" });
  const read = answer => readPlay("The lights flicker overhead as Mei Kai pulls out a torch.\n" + engineer + ": " + answer,
    player, entry, { ...options, life: world, said: question });
  assert.ok(read(safe));
  assert.equal(read(leak), null);
  assert.equal(sceneOutcome(legacy, null), "");
  assert.equal(fitsCastSpeech(player, engineer, leak, { ...options, life: world, said: "It is the regulator." }), true);
});

test("a recovered speaker cannot recall a page, memory or conversation from a time they could not observe", () => {
  const fault = { ...point, conditions: [{ name: engineer, state: "still", text: "Under anaesthetic.", until: later }] };
  const context = { ...options, life: { ...life, story: [fault] }, date: later };
  const words = "An amber light and low voltage.";
  const person = { ...player, diary: [page(engineer, words), page(engineer, "Sealed dispatch.", { date: later, unanswered: [engineer] })],
    people: player.people.map(one => one.name === engineer ? { ...one,
      moment: { date, text: words }, talk: [{ date, me: true, text: words }], memory: [{ date, text: words }],
    } : one) };
  const before = reload(person);
  const view = conversationView(person, engineer, context);
  const other = view.people.find(one => one.name === engineer);
  assert.equal(recentScenes(view, other, later), "");
  assert.deepEqual(other.memory, []);
  assert.equal(discoveryFor(person, engineer, context).guide, "");
  for (const request of [buildLinesRequest(person, engineer, context), buildTalkRequest(person, engineer, question, context),
    buildSaidRequest(person, engineer, question, context)]) {
    assert.doesNotMatch(JSON.stringify(request), /amber light|low voltage|regulator|sealed dispatch/iu);
  }
  assert.deepEqual(reload(person), before);
});

test("authored phrases work without English labels and cannot override an outcome secret", () => {
  const puzzle = { ...point, clues: ["红色", "水位"], answers: ["火山"] };
  const context = { ...options, life: { story: [puzzle] }, said: "水位升高。灯变成红色。" };
  assert.match(discoveryFor(player, medic, context).guide, /火山/u);
  const secret = { ...puzzle, public: "火山", outcomes: [{ secrets: ["火山"] }] };
  const world = { story: [secret] };
  assert.equal(discoveryFor(player, medic, { ...context, life: world }, "警报是火山。").reveals, true);
  assert.equal(audiencePreview(world, secret).friend, "");
});

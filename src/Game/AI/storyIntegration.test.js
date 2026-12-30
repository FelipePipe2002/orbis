/*! Orbis — an authored rescue from its calendar slot to later conversations, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { lifeDraft, lifePatch } from "../../runtime/lifeEditor.js";
import { normalizeStoryNow, storyDue, withStory } from "../../runtime/lifeWorld.js";
import { normalizePerson } from "../../runtime/person.js";
import { conditionsAt } from "../../runtime/storyConditions.js";
import { outcomeRecord, revisitGuide } from "../../runtime/storyOutcomes.js";
import { beatsOf, buildPagesRequest, layDays, readPages } from "./personChain.js";
import { readNext } from "./personNext.js";
import { publicEvent, settleStory } from "./personStory.js";
import { buildSaidRequest, readTalk } from "./personTalk.js";
import { headlineProblem, sceneProblem, storyThroughPages } from "./sceneChecks.js";

const from = "2043-08-13", day = "2043-08-14", later = "2043-08-17", end = "2043-08-26";
const skipper = "Ada Meyer", medic = "Mara Wills", rescuer = "Rio Silva";
const accident = {
  id: "ferry", title: "High tide", date: day, where: "the upper lock",
  seen: "The ferry lists. The lock operator reaches for the alarm.", who: [rescuer], for: ["crew"],
  truth: "Sabotage by the old mechanic caused a flood.",
  headline: "A rescue at the lock", public: "Rescue crews attend a ferry accident.",
  challenge: {
    rules: "The boat must be secured before lowering the ladder.",
    requires: [{ action: "lower the ladder", after: "secure the boat" }],
    forbidden: ["jump the gates"], danger: ["sinks under the water"], safe: ["reaches dry land"],
  },
  outcomes: [
    { id: "delay", result: "Ada Meyer is injured.", names: ["Ada", skipper], places: ["upper lock"], about: ["ferry", "lock"],
      evidence: ["injured", "unconscious"], conflicts: ["unhurt"], secrets: ["sabotage"], revisit: "The damaged ferry is moored at the upper lock." },
    { id: "safe", when: ["secure the boat"], result: "Ada Meyer reaches dry land.", names: ["Ada", skipper],
      places: ["upper lock"], about: ["ferry", "lock"], evidence: ["reaches dry land", "unhurt"], conflicts: ["seriously injured"],
      revisit: "The ferry has been secured." },
  ],
  conditions: [{ name: skipper, state: "still", text: "Under observation in the ward.", outcome: "delay", ends: "release", endOutcome: "well" }],
};
const release = { id: "release", date: end, title: "Discharge", seen: "The hospital announces its decision.",
  outcomes: [{ id: "well", result: "Ada leaves the ward." }, { id: "wait", when: ["relapse"], result: "Ada stays in the ward." }] };
const reload = value => JSON.parse(JSON.stringify(value));
const draft = lifeDraft({ cast: {
  a: { name: skipper, is: "a skipper" }, b: { name: medic, is: "a medic" }, c: { name: rescuer, is: "a sailor" },
}, story: [accident, release] });
const life = reload(lifePatch(undefined, draft, from).life);
const player = normalizePerson({ name: rescuer, ready: true, people: [{ name: skipper, is: "a skipper" }, { name: medic, is: "a medic" }] });
const [point] = storyDue(life, null, player, { from, to: day });
const page = { id: "story-ferry", date: day, kind: "story", title: point.title, text: point.seen, you: true };
const body = "Ada Meyer is injured. The crew slips a stretcher under her and backs away from the waves. You hear voices calling for a doctor as the ferry lists.";
const rescue = "You lower the ladder. Ada Meyer reaches dry land with a rope in her hands. The porters lift her clear of the rushing water.";
const slots = (person, due) => layDays(person, beatsOf(person, { points: [due] }), { from, days: 1, count: 2 })
  .filter(slot => slot.of === "s0");
const render = (person, due, prose, title = "A list to port") =>
  readPages("# 1 " + title + "\n" + prose, slots(person, due), { you: person, life, minimum: 80 });
const save = (record, now, event = point) => normalizeStoryNow(reload(withStory(now, {
  points: [{ id: event.id, standing: "done", ...record }], open: "",
}, { date: event.date })));

test("editor rules survive the scheduled slot without putting a private answer in a page or its heading", () => {
  const [slot] = slots(player, point);
  assert.deepEqual([slot.storyId, slot.near, slot.pause], ["ferry", "mine", false]);
  const request = buildPagesRequest(player, [slot], { life, date: day });
  assert.match(request.systemPrompt, /The boat must be secured/u);
  assert.doesNotMatch(JSON.stringify(request), /sabotage|old mechanic/iu);
  assert.equal(render(player, point, body).length, 1);
  for (const forbidden of ["You jump the gates.", "You lower the ladder.", "Ada is unhurt.", "You find evidence of sabotage."]) {
    assert.deepEqual(render(player, point, forbidden + " " + body), [], forbidden);
  }
  assert.deepEqual(render(player, point, body, "Sabotage"), []);
  assert.deepEqual(render(player, point, body + " Ada runs down the road."), []);
  assert.equal(render(player, point, "Ada runs for the rail. " + body).length, 1);
  const talk = [{ who: medic, says: "Please keep the gate clear." }, { who: medic, says: "The stretcher is on its way." }];
  assert.ok(readNext({ title: "A new arrival", talk }, player, page, { life }));
  assert.equal(readNext({ title: "Sabotage", talk }, player, page, { life }), null);
});

test("the world changes for an absent player and a bystander without creating a false eyewitness account", () => {
  const outside = "The ferry vanishes behind the sluice. You wait on the road while the lock operator hurries down towards the iron gate, out of sight.";
  for (const [name, tags, expected, prose] of [[rescuer, [], "mine", body], [medic, ["crew"], "near", outside], ["Jai", [], "far", ""]]) {
    const person = { ...player, name, tags };
    const [due] = storyDue(life, null, person, { from, to: day });
    assert.equal(due.near, expected);
    const [entry] = prose ? render(person, due, prose) : [];
    if (prose) assert.ok(entry);
    const record = outcomeRecord(due, entry?.text, { person, page: entry });
    const persisted = save(record);
    assert.equal(persisted.points.ferry.outcome, "delay");
    assert.equal(persisted.points.ferry.observation, expected === "mine" ? "observed" : "missed");
    assert.deepEqual(conditionsAt(life, persisted, day).map(row => row.name), [skipper]);
    const again = revisitGuide(life, persisted, "I go back to see the ferry.", later);
    assert.match(again, /upper lock/u);
    assert.equal(again.includes("Ada Meyer is injured."), expected === "mine");
    assert.doesNotMatch(JSON.stringify([publicEvent(due), persisted, again]), /sabotage|old mechanic/iu);
  }
  assert.deepEqual(render(player, point, outside), [], "a participant still needs to see the result");
});

test("only a completed prerequisite can earn an alternative, and a retry cannot authorize itself", async () => {
  const act = { who: rescuer, me: true, says: "I secure the boat." };
  const proposal = { ...page, lines: [act] };
  const rejected = await settleStory(async () => ({ told: "You secure the boat. " + rescue }), player, point, proposal, { life, date: day });
  assert.equal(rejected, null);
  const completed = { ...page, lines: [act, { who: "", says: "You secure the boat." }] };
  const replies = [body, rescue];
  const accepted = await settleStory(async request => {
    assert.doesNotMatch(JSON.stringify(request), /sabotage|old mechanic/iu);
    return { told: replies.shift() };
  }, player, point, completed, { life, date: day });
  assert.equal(replies.length, 0);
  const changed = save(accepted.record);
  assert.equal(changed.points.ferry.outcome, "safe");
  assert.match(revisitGuide(life, changed, "the ferry", later), /has been secured/u);
  assert.deepEqual(conditionsAt(life, changed, later), []);
  assert.ok(readTalk({ says: "Ada walks beside me." }, player, medic, "Where is Ada?", { life, date: later, storyNow: changed }));
});

test("the same patient in the diary and in a conversation stays incapacitated until a successful discharge", () => {
  const injury = save(outcomeRecord(point, body, { person: player, page }));
  const discharge = outcome => save({ outcome, observation: "missed" }, injury, release);
  const question = "How is Ada after the ferry rescue?";
  const ask = (storyNow, date, says) => readTalk({ says }, player, medic, question, { life, date, storyNow });
  const prompt = buildSaidRequest(player, medic, question, { life, date: later, storyNow: injury });
  assert.match(prompt.systemPrompt, /Under observation in the ward/u);
  assert.doesNotMatch(prompt.systemPrompt, /sabotage|old mechanic/iu);
  assert.ok(ask(injury, later, "Ada is in the ward under observation."));
  assert.equal(ask(injury, later, "Ada runs to the library."), null);
  assert.equal(ask(injury, later, "We go back to the harbour and visit the ferry."), null);
  const active = "Ada walks beside me.";
  assert.equal(ask(discharge("wait"), end, active), null);
  const healed = discharge("well");
  assert.equal(ask(healed, later, active), null);
  assert.ok(ask(healed, end, active));
  assert.equal(ask(injury, end, active), null, "restoring the earlier state restores the restriction");
  const returned = buildSaidRequest(player, skipper, "What did you see?", { life, date: end, storyNow: healed });
  assert.match(returned.systemPrompt, /could not witness anything/u);
});

test("an advance applies a confirmed injury and recovery in page order, even on the same day", () => {
  const [first] = render(player, point, body);
  const initial = { points: {} };
  const walk = { date: day, happens: "Ada walks towards you." };
  const scene = (event, words, prior) => sceneProblem(life, player, event, words, { prior, storyNow: initial });
  const active = "Ada walks into the lobby.";
  assert.equal(scene(walk, active, []), "");
  assert.equal(scene(walk, active, [{ ...first, pause: true }]), "");
  assert.equal(scene(walk, active, [{ ...first, private: true }]), "");
  assert.equal(scene(walk, active, [{ ...first, text: "It begins to rain." }]), "");
  assert.match(scene(walk, active, [first]), /Under observation/u);
  assert.match(headlineProblem(life, walk, "Ada runs", initial, [first], player), /Under observation/u);
  assert.match(buildPagesRequest(player, [walk], { life, soFar: [first] }).systemPrompt, /Under observation/u);
  const second = { date: end, storyId: release.id, near: "mine", text: "Ada leaves the ward." };
  assert.equal(scene(second, second.text, [first]), "");
  assert.equal(scene({ ...walk, date: end }, active, [first, second]), "");
  assert.match(scene({ ...walk, date: later }, active, [first, second]), /Under observation/u);
  assert.match(scene({ ...walk, date: end }, active, [first, { ...second, text: "No decision yet." }]), /Under observation/u);
  const far = storyThroughPages(life, initial, player, [{ date: day, storyId: accident.id, near: "far" }]);
  assert.deepEqual(conditionsAt(life, far, day).map(row => row.name), [skipper]);
  assert.equal(far.points.ferry.observation, "missed");
  assert.deepEqual(initial, { points: {} });
  const oneRound = readPages("# 1 High water\n" + body + "\n# 2 Welcome back\n" + active
    + " The visitors move aside, looking up as the bell rings for the last sailing of the afternoon.", [slots(player, point)[0], walk],
  { you: player, life, minimum: 80 });
  assert.equal(oneRound.length, 1);
  assert.equal(oneRound[0].storyId, accident.id);
});

test("settlement, news and unrelated titles keep private causes hidden", async () => {
  const secret = "Suspicion of sabotage";
  for (const property of ["headline", "public"]) assert.equal(publicEvent({ ...point, [property]: secret }), null);
  assert.equal(publicEvent({ id: "other", title: "Unrest", public: secret }, life), null);
  assert.ok(headlineProblem(life, { date: day }, secret, null));
  assert.ok(sceneProblem(life, player, { date: day }, secret));
  for (const extra of [{ title: secret }, { did: "You uncover sabotage." }, { did: "You jump the gates." }, { title: "You jump the gates" }]) {
    const ending = await settleStory(async () => ({ told: body, ...extra }), player, point, page, { life, date: day });
    assert.equal(ending, null);
  }
  const injury = save(outcomeRecord(point, body, { person: player, page }));
  const other = { id: "visit", date: later, seen: "You reach the ward.", title: "A visit", truth: "You leave the clinic." };
  const during = await settleStory(async () => ({ told: "Ada runs along the path. You leave the clinic before the doctor arrives." }),
    player, other, { date: later, text: other.seen }, { life, date: later, storyNow: injury });
  assert.equal(during, null);
  const cured = await settleStory(async () => ({ told: "Ada leaves the ward. The staff walk her to the gate." }),
    player, release, { date: end, text: release.seen }, { life, date: end, storyNow: injury });
  assert.equal(cured.record.outcome, "well");
});

test("an earned branch does not kill a survivor simply named alongside a casualty", async () => {
  const fatal = { ...point, dead: [skipper, medic], outcomes: [point.outcomes[0],
    { ...point.outcomes[1], result: "Ada Meyer reaches dry land but Mara Wills dies." }] };
  const saved = await settleStory(async () => ({ told: "Ada Meyer reaches dry land. Despite the best efforts of the crew, Mara Wills dies." }),
    player, fatal, { ...page, lines: [{ says: "You secure the boat." }] }, { life, date: day });
  assert.equal(saved.record.outcome, "safe");
  assert.equal(saved.how, fatal.outcomes[1].result);
  assert.deepEqual(saved.dead, [medic]);
});

test("earlier calendar changes outside the named endings stay in effect", async () => {
  const how = "The lock is closed and the ferry stays at its berth.";
  const storyNow = { open: "ferry", points: { ferry: { standing: "changed", how, dead: [] } } };
  const saved = await settleStory(async request => {
    assert.doesNotMatch(JSON.stringify(request), /sabotage|old mechanic/iu);
    assert.match(request.userMessage, /ferry stays at its berth/u);
    return { told: "The gates remain shut all morning. You can see the ferry tied up beside the office." };
  }, player, point, page, { life, date: day, storyNow });
  assert.equal(saved.how, how);
  assert.equal(saved.record.outcome, undefined);
  assert.deepEqual(saved.dead, []);
  assert.deepEqual(conditionsAt(life, save({ how: saved.how, ...saved.record }), later), []);
});

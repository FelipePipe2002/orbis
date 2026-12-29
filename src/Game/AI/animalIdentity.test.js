/*! Orbis — protect the cast when revising a story, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { animalFocus, animalGuide, animalPassage, animalReader, checkedPlot } from "./animalIdentity.js";
import { animalSafeStories, silentNames } from "./personAnimals.js";
import { buildEditorRequest, firstGoodPage, forOnePage, withNotes } from "./personBest.js";
import { beatsOf, buildIdeasRequest, buildPagesRequest, layDays, readIdeas, writeGoalEvent } from "./personChain.js";
import { writeRoutineEvent } from "./personRoutine.js";

const cast = [
  { name: "Vale Grey", aliases: ["Vale", "Wing", "灰"], species: "winter glider", is: "foster brother", animal: true },
  { name: "Vale North", is: "a sailor" },
  { name: "Ember", animal: false, species: "dune wolf", is: "the talking sentinel" },
  { name: "Dawn", is: "your guardian, Cloud Fox", animal: true },
];
const person = normalizePerson({ name: "Mila", work: "Messenger", ready: true, people: cast, routine: "I run with Dawn." });
const slot = { nr: 0, date: "2032-01-20", hour: "in the morning", goes: "Something is lost." };
const good = "Dawn watches a heron catch a fish beside the lake.";
const bad = "Dawn flaps her wings. The heron lands on your arm.";
const reader = animalReader(person, [], async request => ({
  verdict: request.userMessage.includes(bad) ? "wrong identity" : "consistent",
}));

test("the planner, editor, rewrite and final writer all keep established creatures ahead of suggested changes", () => {
  const plan = buildIdeasRequest(person, [slot]);
  const editor = buildEditorRequest(person, [{ ...slot, happens: good }]);
  const revised = withNotes(plan, [{ ...slot, happens: good }], "Make the guardian a bird.");
  const pages = buildPagesRequest(person, [slot]);
  for (const request of [plan, editor, revised, pages]) {
    const writing = request.systemPrompt + request.userMessage;
    assert.match(writing, /Dawn.*Cloud Fox.*cannot speak/);
    assert.match(writing, /Ember.*dune wolf.*may speak/);
    assert.match(writing, /Vale Grey.*winter glider/);
    assert(!writing.includes(person.routine));
  }
  assert.match(revised.userMessage, /Keep the original/);
});

test("an animal encounter can stand on action alone, including a regular hour with a companion", async () => {
  const page = { ...slot, week: "daily", title: "Rain", ordinary: "Out walking with Dawn", happens: "An umbrella blows away." };
  assert.equal(animalFocus(person, [page]), true);
  const request = buildPagesRequest(person, [page]);
  assert.doesNotMatch(request.systemPrompt, /two to four times somebody speaks/);
  assert.doesNotMatch(forOnePage(request, { quiet: true }).userMessage, /45 to 55 spoken/);
  const written = { ...page, text: "Dawn waits by the well." };
  let count = 0;
  const pages = await firstGoodPage(() => { count++; return [written]; }, { quiet: true, pages: [], elsewhere: [] });
  assert.deepEqual(pages, [written]);
  assert.equal(count, 1);
  for (const happens of ["Ember asks Dawn to wait.", "Vale North calls to Dawn."]) {
    assert.equal(animalFocus(person, [{ ...page, happens }]), false);
  }
});

function visit(who, along = "", does = "Dawn nudges a loose stone down the hillside.", is = "") {
  const acts = [{ who, date: slot.date, idea: { along, does, is, spirit: "contest", part: "midday" } }];
  const events = layDays(person, beatsOf(person, { acts }), { count: 1, from: "2032-01-19" });
  return readIdeas("1. The stone rolls past your feet.", events, person);
}

test("a visit from a silent creature stays physical through the plot, final page and retry instructions", async () => {
  for (const along of ["", "Wing"]) {
    const events = visit("Dawn", along);
    assert.equal(events[0].of, "a0");
    const quiet = animalFocus(person, events);
    assert.equal(quiet, true);
    const request = buildPagesRequest(person, events, { last: true, cliff: "asks" });
    assert.doesNotMatch(request.systemPrompt, /two to four times somebody speaks/);
    assert.doesNotMatch(request.userMessage, /asks you to decide/);
    assert.match(request.userMessage, /without speaking/);
    assert.match(request.userMessage, /Stop where the player can respond/);
    assert.doesNotMatch(forOnePage(request, { quiet, attempt: 1 }).userMessage, /45 to 55 spoken/);
    let tries = 0;
    const written = { ...events[0], title: "A footrace", text: "Dawn darts up the slope and looks back at you." };
    await firstGoodPage(() => { tries++; return [written]; }, { pages: [], elsewhere: [], quiet });
    assert.equal(tries, 1);
  }
});

test("visitors who can speak and other fixed events keep normal dialogue even if the plot only mentions an animal", () => {
  for (const events of [
    visit("Vale North"), visit("Ember"), visit("Someone new"), visit("Dawn", "a visitor"),
    visit("Dawn", "", "Dawn walks up the hill.", "a new messenger"),
    visit("Dawn", "Wing and Ember"), visit("Dawn", "Vale North"),
    visit("Dawn", "", "Dawn looks to Vale North for help."),
    [{ ...visit("Dawn")[0], happens: "Ember asks for a race." }],
    [{ ...slot, of: "p0", told: "I call to Dawn." }], [{ ...slot, of: "a0", told: "A letter about Dawn." }],
    [...visit("Dawn"), slot],
  ]) {
    assert.equal(animalFocus(person, events), false);
    assert.match(buildPagesRequest(person, events).systemPrompt, /two to four times somebody speaks/);
  }
});

test("only relevant visible animals trigger review, including aliases, archives and names in compact scripts", async () => {
  const archived = { name: "Dust", animal: true, is: "a grey owl" };
  const other = { name: "Asta", species: "winged eel", animal: true };
  const hidden = { name: "Shadow", animal: true, private: true, is: "hidden cat" };
  const requests = [];
  const check = animalReader({ ...person, archive: [archived] }, [other, hidden], async request => {
    requests.push(request);
    return { verdict: "consistent" };
  });
  assert.equal(await check.accepts("Vale waves to Dusty. Shadow hides. Wingate arrives."), true);
  assert.equal(requests.length, 0);
  for (const text of ["WING takes off.", "灰在窗台上。", "Asta swims.", "Dust hoots.", "Ember says hello."]) {
    assert.equal(await check.accepts(text), true);
  }
  assert.equal(requests.length, 5);
  assert(!JSON.stringify(requests).includes("hidden cat"));
  assert(!requests[0].systemPrompt.includes("Ember"));
  assert(!animalGuide({ ...person, archive: [archived] }).includes("Dust"));
  assert(!silentNames(person).includes("Vale"));
  assert(!silentNames(person).includes("Ember"));
});

test("consecutive reviews reuse the instructions while binding each decision to its own cast and draft", async () => {
  const requests = [];
  const check = animalReader(person, [], async request => {
    requests.push(request);
    return { verdict: requests.length === 1 ? "consistent" : "wrong identity" };
  });
  const second = "Wing lands at your feet. The parrot folds its wings.";
  assert.deepEqual(await check.filter([good, second], text => text), [good]);
  const [a, b] = requests;
  assert.equal(a.systemPrompt, b.systemPrompt);
  assert(!a.systemPrompt.includes("Dawn"));
  assert.deepEqual(a.tool.schema.properties.named.enum, ["Dawn"]);
  assert.deepEqual(b.tool.schema.properties.named.enum, ["Vale Grey"]);
  assert(a.userMessage.includes(good));
  assert.match(a.userMessage, /Dawn.*Cloud Fox.*cannot speak/);
  assert(!a.userMessage.includes("Vale Grey"));
  assert(b.userMessage.includes(second));
  assert.match(b.userMessage, /Vale Grey.*Wing.*winter glider.*cannot speak/);
  assert(!b.userMessage.includes("Dawn"));
});

test("a bad editorial suggestion falls back first to the draft, then the original slot without losing another event", async () => {
  const unaffected = { ...slot, nr: 1, happens: "The bell rings." };
  const original = { ...slot, happens: good };
  const edited = { ...slot, happens: bad };
  const choices = [edited, unaffected];
  const result = await checkedPlot(reader, choices, [original, unaffected], [slot, unaffected]);
  assert.equal(result[0], original);
  assert.equal(result[1], unaffected);
  assert.deepEqual(await checkedPlot(reader, [edited], [edited], [slot]), [{ ...slot, happens: "" }]);
  const unavailable = animalReader(person, [], async () => null);
  assert.deepEqual(await unavailable.filter(choices, one => one.happens), [unaffected]);
  assert.deepEqual(await unavailable.filter([{ title: bad, text: "A visitor leaves." }], animalPassage), []);
});

test("a structured fallback rechecks just the affected entry and cannot restore an invalid scene", async () => {
  const batch = { plans: [{}, {}] };
  const plan1 = { story: good };
  let calls = 0;
  const first = { plan1, plan2: { scene: [{ who: "-", says: bad }] } };
  const result = await animalSafeStories(batch, silentNames(person), async pages => {
    calls++;
    if (pages === batch) return first;
    assert.equal(pages.plans.length, 1);
    return { plan1: { story: bad } };
  }, reader);
  assert.deepEqual(result, { plan1 });
  assert.equal(calls, 2);
});

test("routine and goal incidents must pass the same review before earning a place in the diary", async () => {
  for (const [kind, write] of [["goal", writeGoalEvent], ["routine", writeRoutineEvent]]) {
    const tried = [];
    const page = await write({ ...person, goal: "Improve my pace" }, { ...slot, dayKind: kind }, { animals: reader }, async () => {
      const action = tried.length ? good : bad;
      tried.push(action);
      return { habit: "run with Dawn", companions: ["Dawn"], title: "A bend in the path",
        activity: "You sprint down the path beside the reeds and slow down at the old bridge. " + action,
        result: "You pause for a moment and catch your breath." };
    });
    assert.deepEqual(tried, [bad, good]);
    assert(page.text.includes(good));
  }
});

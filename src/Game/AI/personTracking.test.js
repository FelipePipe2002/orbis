/*! Orbis — the character sheet through setup, play and take-back, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildBornRequest, buildPlansRequest, buildStoriesRequest, readBorn } from "./personRequest.js";
import { buildSceneRequest, buildEndRequest } from "./personScene.js";
import { buildNextRequest } from "./personNext.js";
import { buildFieldsRequest, eventText, readFieldSuggestions, recordTracking, trackPages } from "./personTracking.js";
import { normalizePerson, withDaysLived, worldWithPerson } from "../../runtime/person.js";
import { keepBack, withTakenBack } from "../../runtime/lifeBack.js";
import { fieldValue, profileRows, sheetValues, withProfileChanges } from "../../runtime/lifeProfile.js";
import { keepFieldEdits, readCharacter, saveCharacter, withTrackedEvents } from "../../runtime/characterEditor.js";
import { livesInWorld, placeInWorld } from "../../runtime/lifeWorld.js";

const today = "2026-06-03";
const tomorrow = "2026-06-04";
const profile = {
  sheet: [
    { key: "Victory year", type: "number", when: { key: "Winner", value: "Yes" }, dynamic: true, asks: "Year of the win" },
    { key: "Winner", type: "choice", of: ["Yes", "No"], initial: "No", dynamic: true },
    { key: "District", type: "number", initial: "4" },
    { key: "School", type: "text", asks: "Only if enrolled" },
    { key: "Rank", type: "choice", of: ["Senior", "Apprentice"] },
  ],
  gauges: [{ name: "Energy", usual: 0, what: "Rises after a good rest." }],
};
const setup = { name: "River", about: "An adult studying at the coast", fields: { District: 0 } };
const base = worldWithPerson({ life: profile }, setup, { date: today }).person;
const answer = { work: "Student", age: 28, people: [{ name: "Van", is: "a friend" }], sheet1: "2001", sheet2: "Yes", sheet3: "9", sheet4: "Coastal Academy", sheet5: "Senior" };

test("fields without a script work for ordinary characters and explicit choices win at setup", () => {
  assert.equal(livesInWorld({ life: profile }), null);
  const request = buildBornRequest(base, { profile });
  assert.equal(request.tool.schema.properties.sheet2, undefined);
  assert.equal(request.tool.schema.properties.sheet3, undefined);
  assert.match(request.tool.schema.properties.sheet4.description, /Only if enrolled/);
  assert.equal(request.tool.schema.properties.sheet5, undefined);
  assert.match(request.systemPrompt, /District/);
  assert.deepEqual(sheetValues(readBorn(answer, base, { profile }).sheet), { Winner: "No", District: "0", School: "Coastal Academy" });
  const life = { ...profile, roles: [{ id: "visitor", tags: [] }] };
  const born = readBorn(answer, base, { life });
  assert.deepEqual(sheetValues(placeInWorld(life, born.place, today).sheet), { Winner: "No", District: "0", School: "Coastal Academy" });
});

test("stats respect zero, the custom rule, changes and bounds over long turns", () => {
  assert.deepEqual(base.gauges, { Energy: 0 });
  const request = buildPlansRequest({ ...base, plans: [{ id: "p", text: "Rest" }] }, { from: today, days: 2, profile });
  assert.match(request.tool.schema.properties.after.properties.gauge1.description, /Rises after a good rest/);
  const advance = (person, change) => withDaysLived(person, { after: { gauges: { Energy: change } } }, { profile, from: today, to: "2026-08-10" });
  assert.equal(advance(base, "the same").gauges.Energy, 0);
  assert.equal(advance(base, "better").gauges.Energy, 6);
  assert.equal(advance(base, "worse").gauges.Energy, 0);
  assert.equal(advance({ ...base, gauges: { Energy: 99 } }, "better").gauges.Energy, 100);
});

test("conditional rows resolve in either order and cannot set fixed or story-owned facts", () => {
  assert.equal(fieldValue({ type: "number" }, "7 points"), "");
  assert.deepEqual(profileRows(profile, { Winner: "maybe", "Victory year": "100" }), [{ key: "Winner", value: "No" }, { key: "District", value: "4" }]);
  const updates = [{ key: "District", value: "55" }, { key: "Victory year", value: "2026" }, { key: "Winner", value: "yes" }];
  const won = withProfileChanges(base, profile, updates);
  assert.deepEqual(sheetValues(won.sheet), { District: "0", Winner: "Yes", "Victory year": "2026" });
  const reset = withProfileChanges(won, profile, [{ key: "Winner", value: "No" }]);
  assert.deepEqual(sheetValues(reset.sheet), sheetValues(base.sheet));
  const scripted = { ...profile, story: [{ sets: { key: "Winner" } }] };
  assert.deepEqual(sheetValues(withProfileChanges(base, scripted, updates).sheet), sheetValues(base.sheet));
  assert.equal(withProfileChanges(base, profile, [{ key: "Winner", value: "perhaps" }]), base);
});

const suggestions = [
  { kind: "total", label: "Goals", rule: "Goals scored in a game" },
  { kind: "total", label: "Assists", rule: "Assists in a game" },
  { kind: "text", label: "Club", rule: "Current club" },
];
const create = () => {
  const world = { life: profile, person: base };
  const original = readCharacter(world);
  return saveCharacter(world, original, { ...original, fields: [...original.fields, ...readFieldSuggestions({ fields: suggestions })] });
};
const proof = (target, quote, value, event = "event0") => ({ target, quote, value, event, outcome: "new result for the player" });
const page = { id: "p", round: 1, date: today, kind: "plan", title: "A match", text: "You join Bay. You score two goals with one assist. You win the cup in 2026." };
const game = { ask: async () => ({ changes: [
  proof("item2", "You score two goals", "2"), proof("item2", "two goals", "1"),
  proof("item3", "one assist", "1"), proof("item4", "You join Bay", "Bay"),
  proof("item0", "cup in 2026", "2026"), proof("item1", "win the cup", "Yes"),
] }) };

test("AI suggestions are editable drafts for ordinary fields and cannot set starting scores or replace preset values", () => {
  const request = buildFieldsRequest("Keep my scores");
  assert.deepEqual(request.tool.schema.properties.fields.items.properties.kind.enum, ["total", "number", "text"]);
  const shown = readFieldSuggestions({ fields: [...suggestions, { ...suggestions[0], label: " goals ", value: 99 }, { kind: "unknown", label: "Bad" }] });
  assert.deepEqual(shown.map(one => [one.key, one.value, one.additive]), [["Goals", "0", true], ["Assists", "0", true], ["Club", "", false]]);
  const world = create();
  const edit = readCharacter(world);
  const add = row => saveCharacter(world, edit, { ...edit, fields: [...edit.fields, row] });
  assert.throws(() => add({ ...shown[0], key: "GOALS" }));
  assert.throws(() => add({ ...shown[0], key: "Shots", value: 1.2 }));
  assert.throws(() => add({ ...shown[0], key: "__proto__" }));
  assert.deepEqual(sheetValues(base.sheet), { District: "0", Winner: "No" });
  assert.equal(profile.sheet.length, 5);
});

test("plan, scene and event narrators are asked for the individual result on the field", () => {
  const { person } = create();
  const context = { from: today, days: 1, profile };
  const queries = [
    buildPlansRequest({ ...person, plans: [{ id: "p", text: "Play a match" }] }, context),
    buildStoriesRequest(person, context),
    buildSceneRequest(person, page, "*I pass*", context),
    buildEndRequest(person, page, context),
    buildNextRequest(person, page, context),
  ];
  assert.equal(Object.keys(queries.at(-1).tool.schema.properties)[0], "opens");
  assert.equal(Object.keys(buildNextRequest(base, page).tool.schema.properties)[0], "settled");
  for (const request of queries) {
    assert.match(request.systemPrompt, /Goals \(count\), Assists \(count\)/);
    assert.match(request.systemPrompt, /personally achieved/);
  }
});

test("the same ordinary sheet holds preset fields, personal totals and AI-updated names across turns, saves and matches", async () => {
  const person = { ...create().person, diary: [page] };
  const changes = await trackPages(person, profile, [page], game);
  const after = normalizePerson(JSON.parse(JSON.stringify(recordTracking(person, profile, changes))));
  assert.deepEqual(sheetValues(after.sheet), { District: "0", Winner: "Yes", "Victory year": "2026", Goals: "2", Assists: "1", Club: "Bay" });
  assert.deepEqual(after.diary[0].tracking, [changes[0].updates]);
  const second = { ...page, id: "next", date: tomorrow, text: "You score another goal." };
  const later = await trackPages(after, profile, [second], { ask: async () => ({ changes: [proof("item2", "score another goal", "1")] }) });
  const next = withTrackedEvents(after, profile, later);
  assert.equal(sheetValues(next.sheet).Goals, "3");
  assert.equal(sheetValues(next.sheet).Assists, "1");
  assert.deepEqual(sheetValues(withTrackedEvents(person, profile, after.diary[0].tracking.map(updates => ({ updates }))).sheet), sheetValues(after.sheet));
});

test("no requests for manual fields, no claims, plans, old dialogue, invalid evidence or duplicates", async () => {
  const noCalls = { ask: () => assert.fail("unexpected AI request") };
  assert.deepEqual(await trackPages(base, null, [page], noCalls), []);
  const speech = { ...page, lines: [{ who: "Pat", says: "I scored two goals." }, { me: true, says: "I will score tomorrow" }] };
  assert.equal(eventText(speech), "");
  assert.equal(eventText({ lines: [{ me: true, says: "*I drink my coffee.* I had 10 yesterday! {give me another cup}" }] }), "I drink my coffee.");
  const { person } = create();
  assert.deepEqual(await trackPages(person, null, [speech], noCalls), []);
  const replay = { ...page, text: "You recall yesterday's two goals. Pat scores once. You did not score." };
  const ask = async () => ({ changes: [
    proof("item0", "two goals", "2"), proof("item0", "You score", "1"),
    proof("item0", "did not score", "1"), proof("item0", "Pat scores once", "-1"),
    { ...proof("item0", "Pat scores once", "1"), outcome: "someone else" },
    proof("item0", "Pat scores once", "2", "event2"), proof("item9", "Pat scores once", "1"),
  ] });
  assert.deepEqual(await trackPages(person, null, [replay], { ask }), []);
});

test("Cheats handles an existing game without definitions, validates numbers and protects story outcomes", () => {
  const world = { person: normalizePerson({ name: "Lee", health: 56, mood: 34 }) };
  const original = readCharacter(world);
  const own = saveCharacter(world, original, { ...original, fields: readFieldSuggestions({ fields: suggestions }) });
  const editor = readCharacter(own);
  const fields = editor.fields.map(row => row.key === "Goals" ? { ...row, value: "6" } : row);
  const edited = saveCharacter(own, editor, { ...editor, fields, health: "99", mood: "12" });
  assert.equal(edited.person.health, 99);
  assert.equal(edited.person.mood, 12);
  assert.equal(sheetValues(edited.person.sheet).Goals, "6");
  assert.throws(() => saveCharacter(edited, editor, editor));
  assert.throws(() => saveCharacter(own, editor, { ...editor, health: 101 }));
  const advanced = { ...world, life: { sheet: [{ key: "Assignment", unset: "Pending", of: ["A", "B"] }] } };
  const locked = readCharacter(advanced);
  assert.equal(locked.fields[0].locked, true);
  const change = saveCharacter(advanced, locked, { ...locked, fields: [{ key: "Assignment", value: "A" }] });
  assert.deepEqual(change.person.sheet, []);
});

test("taking back a response reverses increases and keeps later personal edits", async () => {
  const before = create();
  const recorded = recordTracking({ ...before.person, diary: [page] }, profile, await trackPages(before.person, profile, [page], game));
  const world = keepBack(before, { ...before, person: recorded }, { page: page.id, round: 1 });
  const restored = withTakenBack(world, { page: page.id }).person;
  assert.deepEqual(restored, before.person);
  const draft = readCharacter(world);
  const fields = draft.fields.filter(field => field.key !== "Club").map(field => field.key === "Assists" ? { ...field, value: "7" } : field);
  const edited = saveCharacter(world, draft, { ...draft, fields, gauges: { Energy: 17 } });
  const undone = withTakenBack(edited, { page: page.id }).person;
  assert.deepEqual(sheetValues(undone.sheet), { District: "0", Winner: "No", Goals: "0", Assists: "7" });
  assert.equal(undone.gauges.Energy, 17);
  assert.equal(undone.customFields.length, 2);
  assert.deepEqual(sheetValues(keepFieldEdits(before.person, edited.person).sheet), sheetValues(undone.sheet));
  assert.equal(sheetValues(recordTracking(undone, profile, await trackPages(undone, profile, [page], game)).sheet).Goals, "2");
});

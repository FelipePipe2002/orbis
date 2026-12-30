/*! Orbis — visible effort and recovery, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { recentChanges, withChanges } from "./lifeChanges.js";
import { normalizePerson, withDaysLived, withSceneBeat } from "./person.js";

const start = "2050-02-11", later = "2050-02-18", end = "2050-04-01";
const profile = { gauges: [
  { name: "Magic", what: "the strength to do magic now" },
  { name: "Rest", what: "how well they have slept" },
  { name: "Composure", what: "keeping a clear head under pressure" },
  { name: "Goals", what: "total scored throughout career" },
  { name: "Charms", what: "mastery of magic" },
] };
const initial = { name: "Uma", ready: true, diary: [], gauges: { Magic: 100, Rest: 98, Composure: 100, Goals: 33, Charms: 84 } };
const page = (text, date = start, extra) => ({ id: date, title: "An afternoon", date, text, ...extra });
const apply = (person, pages, options, gauges = person.gauges) => withChanges(person, {
  ...person, diary: [...person.diary, ...pages], gauges,
}, end, "", { profile, from: start, ...options });
const rescue = page("You drag a child out of the river. You cast a rescue spell repeatedly. You are shaken.");
const quiet = page("You sleep well.", later);
const holiday = page("You spend a quiet week in the mountains.", end);

test("the same pupil pays for a rescue and recovers on quiet days and holidays", () => {
  const tired = apply(initial, [rescue]);
  assert.deepEqual(tired.gauges, { ...initial.gauges, Magic: 92, Rest: 86, Composure: 94 });
  assert.deepEqual(tired.changes.map(one => one.reason), ["You cast a rescue spell repeatedly.", "You drag a child out of the river.", "You are shaken."]);
  const recovering = apply(tired, [quiet]);
  assert.deepEqual(recovering.gauges, { ...initial.gauges, Magic: 98, Rest: 92, Composure: 94 });
  const recovered = apply(recovering, [holiday]);
  assert.deepEqual(recovered.gauges, { ...initial.gauges, Rest: 100 });
  const jump = apply(initial, [rescue, quiet, holiday]);
  assert.deepEqual(jump.gauges, recovered.gauges);
  assert.equal(jump.changes.find(one => one.label === "Rest").date, end);
  assert.equal(apply(tired, []).changes, tired.changes);
});

test("practice uses a current reserve, never an unrelated counter or a permanent skill", () => {
  const practice = page("You practise spells. You cast a second charm. You speak the incantation.");
  const result = apply(initial, [practice, { ...practice, id: "summary" }]);
  assert.deepEqual(result.gauges, { ...initial.gauges, Magic: 97 });
  assert.deepEqual(apply(initial, [practice], { profile: undefined }).gauges, initial.gauges);
  const long = apply(initial, [practice, { ...practice, date: later, id: later }]);
  assert.equal(long.gauges.Magic, 94);
  const judged = apply(initial, [practice], { verdict: { Magic: "worse" } }, { ...initial.gauges, Magic: 94 });
  assert.equal(judged.gauges.Magic, 94, "do not charge again after an existing matching verdict");
  assert.equal(judged.changes[0].reason, "You practise spells.");
  const trained = apply(initial, [practice], { profile: { gauges: [{ name: "Magic", what: "permanent magical talent" }] } });
  assert.deepEqual(trained.gauges, initial.gauges);
});

test("another person's injury, speculation, hidden pages and requests do not count as the player's effort", () => {
  for (const text of ["The keeper is injured.", "You see the keeper lying injured.", "Another pupil is unconscious in the hospital wing.",
    "You are beside an injured child.", "You feel sorry for the wounded driver.", "You are there when the keeper breaks his arm."]) {
    const result = apply(initial, [page(text)], { verdict: { Rest: "worse" } }, { ...initial.gauges, Rest: 92 });
    assert.deepEqual(result.gauges, initial.gauges, text);
    assert.equal(result.changes, undefined);
  }
  const injury = apply(initial, [page("You are badly injured.")], { verdict: { Rest: "worse" } }, { ...initial.gauges, Rest: 92 });
  assert.equal(injury.gauges.Rest, 92);
  for (const item of [page("If you run laps, you might improve."), page("“You are exhausted,” a stranger says."),
    page("You cast a spell tomorrow."), page("You are not exhausted."), page("You cast a spell?", later),
    page("The bell rings. [private] You are shaken."), page("You cast a spell.", "2051-01-01"),
    { ...rescue, kind: "letter" }, { ...rescue, of: "o2" }, { ...rescue, private: true },
    { ...rescue, lines: [{ says: rescue.text, me: true }, { says: rescue.text, who: "Len" }, { says: rescue.text, private: true }] }]) {
    assert.deepEqual(apply(initial, [item]).gauges, initial.gauges, item.text);
  }
  assert.deepEqual(apply(initial, [rescue], { from: later }).gauges, initial.gauges);
});

test("the player's own witnessed fear or sleeplessness still matters in a crowd", () => {
  const result = apply(initial, [page("", start, { lines: [
    { says: "The others feel the same fear that grips your own chest, but they do not speak." },
    { says: "You find it impossible to sleep." },
  ] })]);
  assert.deepEqual(result.gauges, { ...initial.gauges, Rest: 86, Composure: 94 });
});

test("a visible reason for remaining at a boundary survives reload, while unrelated unchanged values stay quiet", () => {
  const result = normalizePerson(apply(initial, [holiday]));
  const magic = result.changes.find(one => one.label === "Magic");
  assert.equal(magic.before, 100);
  assert.equal(magic.after, 100);
  assert.match(magic.reason, /quiet week/u);
  assert.equal(magic.capped, true);
  const empty = apply({ ...initial, gauges: { ...initial.gauges, Magic: 0 } }, [page("You cast a spell.")]);
  assert.equal(empty.changes[0].capped, true);
  assert.equal(empty.changes[0].after, 0);
  assert.match(empty.changes[0].reason, /cast a spell/u);
  assert.deepEqual(recentChanges([{ ...magic, capped: false }, { ...magic, before: 14, after: 14 }, { ...magic, reason: "" }]), []);
});

test("other settings can use inverse measures of fatigue and stress or describe a reserve in their own words", () => {
  const person = { ...initial, gauges: { Fatigue: 12, Stress: 33, Power: 67 } };
  const options = { profile: { gauges: [{ name: "Fatigue" }, { name: "Stress" }, { name: "Power", what: "remaining energy" }] } };
  const effort = apply(person, [page("You run laps. You are under attack.")], options);
  assert.deepEqual(effort.gauges, { Fatigue: 16, Stress: 39, Power: 63 });
  const rest = apply(effort, [holiday], options);
  assert.deepEqual(rest.gauges, { Fatigue: 4, Stress: 33, Power: 75 });
});

test("the landing and stepped paths count only new visible narration", () => {
  const base = normalizePerson({ ...initial, diary: [page("You cast a spell.", start, { kind: "opening" })] });
  const reply = (person, says) => withSceneBeat(person, {
    entryId: start, said: "I cast another spell.", beat: { lines: [{ says }] },
  }, { date: start, profile });
  const waiting = reply(base, "The room is still.");
  assert.equal(waiting.gauges.Magic, 100);
  const moved = reply(waiting, "You cast a spell.");
  assert.equal(moved.gauges.Magic, 97);
  assert.equal(reply(moved, "The room is still.").gauges.Magic, 97);
  const advanced = withDaysLived(base, { between: [{ date: later, title: "The river", story: rescue.text }],
    after: { gauges: { Magic: "the same", Rest: "worse" } } }, { profile, from: start, to: end, round: 2 });
  assert.deepEqual(advanced.gauges, { ...initial.gauges, Magic: 92, Rest: 92, Composure: 94 });
});

test("a rescued person's distress does not cancel the effort or count as a second injury", () => {
  const tired = apply(initial, [page("You pull the boy from the river, and he is cold and not breathing.")]);
  assert.equal(tired.gauges.Rest, 86);
  const slept = apply(tired, [page("You close your eyes and sleep.", later)]);
  assert.equal(slept.gauges.Rest, 92);
  for (const line of ["You do not pull the boy from the river.", "If you pull the child from the river, she might live."]) {
    assert.deepEqual(apply(initial, [page(line)]).gauges, initial.gauges);
  }
});

test("pulling someone ashore is effort even when only the rescuer's arms are described", () => {
  const tired = apply(initial, [page("You drag him up onto the bank, and your arms shake.")]);
  assert.equal(tired.gauges.Rest, 86);
});

test("effects count physical distress after exertion and a completed night's sleep", () => {
  const tired = apply(initial, [page("You are soaked through and shaking.")]);
  assert.equal(tired.gauges.Rest, 86);
  const recovered = apply(tired, [page("It is Saturday and you have slept well.", later)]);
  assert.equal(recovered.gauges.Rest, 92);
  assert.equal(apply(recovered, [page("You go back to bed and sleep until noon.", end)]).gauges.Rest, 98);
});

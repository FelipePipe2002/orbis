/*! Open Historia — tests of taking back what has happened to a person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { alsoBack, cutDays, keepBack, undoOf, withTakenBack, withUndone } from "./lifeBack.js";

const world = {
  storyNow: { open: "sorting" }, kept: { rules: [{ what: "Who knows my name", now: "Gawain" }], news: [] },
  person: {
    name: "Michael", mood: 60, lore: [{ id: "l1", text: "His real name" }], sheet: [{ key: "House", value: "Not sorted yet" }],
    people: [{ name: "Hermione", feels: 50 }, { name: "Ron", feels: 50 }],
    diary: [{ id: "p1", title: "The train" }, { id: "hat", title: "The Sorting", could: ["I ask"], lines: [{ who: "", says: "It is dark." }] }],
  },
};
const said = (from, says, reply, more = {}) => {
  const lines = from.person.diary.find((one) => one.id === "hat").lines;
  return keepBack(from, { ...from, person: { ...from.person, ...more, diary: from.person.diary.map((one) => (one.id === "hat" ? { ...one, could: [], lines: [...lines, { who: "Michael", says, me: true }, { who: "The Hat", says: reply }], ...(more.over ? { over: true, turned: "Slytherin." } : {}) } : one)) } }, { page: "hat", line: lines.length, round: 1 });
};

test("only what has changed is kept, and is put back as it was", () => {
  const after = { ...world.person, mood: 70, extra: 1, people: [{ name: "Hermione", feels: 57 }, world.person.people[1], { name: "Draco", feels: 50 }] };
  const undo = undoOf(world.person, after);
  assert.deepEqual(Object.keys(undo).sort(), ["extra", "mood", "people"]);
  assert.deepEqual(undo.people.items, [{ name: "Hermione", feels: 50 }]);
  assert.deepEqual(withUndone(after, undo), world.person);
});

test("a line of the player's is taken back with everything after it", () => {
  const one = said(world, "Hi hat", "Good heavens!", { mood: 62 });
  const two = said(one, "Gryffindor, please", "SLYTHERIN!", { mood: 50, people: [{ name: "Hermione", feels: 42 }, world.person.people[1]], over: true });
  assert.equal(two.lifeBack.length, 2);
  const back = withTakenBack(two, { page: "hat", line: 3 });
  assert.equal(back.person.diary[1].lines.length, 3);
  assert.equal(back.person.diary[1].over, undefined);
  assert.equal(back.person.mood, 62);
  assert.equal(back.person.people[0].feels, 50);
  assert.equal(back.lifeBack.length, 1);
  const all = withTakenBack(two, { page: "hat", line: 1 });
  assert.deepEqual(all.person.diary, world.person.diary);
  assert.deepEqual([all.person.mood, all.lifeBack], [60, []]);
  assert.equal(withTakenBack(two, { page: "hat", line: 2 }), null, "not a line of the player's");
});

test("a page that was added goes with what had to be settled for it", () => {
  const settled = { ...world, storyNow: { open: "" }, person: { ...world.person, sheet: [{ key: "House", value: "Slytherin" }], diary: [...world.person.diary, { id: "m1", title: "The green table" }] } };
  const next = keepBack(world, settled, { page: "m1", round: 1 });
  const back = withTakenBack(next, { page: "m1" });
  assert.equal(back.storyNow.open, "sorting");
  assert.deepEqual(back.person, world.person);
});

test("who has understood a secret by it a moment later has not, once it is taken back", () => {
  const one = said(world, "I am a Pendragon", "Oh!");
  const learnt = alsoBack(one, { ...one, person: { ...one.person, lore: [{ id: "l1", text: "His real name", told: [{ who: "The Hat" }] }] } });
  assert.deepEqual(withTakenBack(learnt, { page: "hat", line: 1 }).person.lore, world.person.lore);
});

test("rules written since stay, and a record goes back to what it was", () => {
  const one = said(world, "My name is Pendragon", "Oh!");
  const noted = { ...one, kept: { rules: [{ what: "Who knows my name", now: "Gawain, the Hat" }], news: [] } };
  assert.equal(withTakenBack(noted, { page: "hat", line: 1 }).kept.rules[0].now, "Gawain");
  const more = { ...noted, kept: { rules: [...noted.kept.rules, { what: "No war" }], news: [] } };
  const restored = withTakenBack(more, { page: "hat", line: 1 }).kept;
  assert.equal(restored.rules.length, 2);
  assert.equal(restored.rules[0].now, "Gawain");
});

test("a scene from before this was kept is cut, and open again", () => {
  const old = { person: { ...world.person, diary: [{ id: "hat", over: true, turned: "Slytherin.", lines: [{ who: "", says: "Dark." }, { who: "Michael", says: "Hi", me: true }, { who: "The Hat", says: "SLYTHERIN!" }] }] } };
  const back = withTakenBack(old, { page: "hat", line: 1 });
  assert.deepEqual(back.person.diary, [{ id: "hat", lines: [{ who: "", says: "Dark." }] }]);
  assert.equal(withTakenBack(old, { page: "hat" }), null);
});

test("days end with the page that was chosen, and what came after it never was", () => {
  const pages = [{ id: "life-1-p1", date: "1992-09-02" }, { id: "story-owl", date: "1992-09-02" }, { id: "life-1-a1", date: "1992-09-04" }, { id: "life-1-p2", date: "1992-09-06" }];
  const days = {
    to: "1992-09-07", ids: { plans: ["life-1-p1", "life-1-p2"], acts: ["life-1-a1"], news: [], others: [""], days: "life-1-d" }, posts: [{ date: "1992-09-05" }], points: [{ id: "owl", date: "1992-09-02" }, { id: "far", date: "1992-09-01" }, { id: "late", date: "1992-09-06" }],
    lived: { plans: [{ id: "a", date: "1992-09-02" }, { id: "b", date: "1992-09-06" }], acts: [{ who: "Ron", date: "1992-09-04" }], news: [], others: [{ who: "Gawain", date: "1992-09-03" }], story: [{ point: { id: "owl", date: "1992-09-02" } }], days: { title: "x" }, after: { work: "new", mood: "better" } },
  };
  const cut = cutDays(days, pages, { upTo: "story-owl" });
  assert.equal(cut.date, "1992-09-02");
  assert.deepEqual(cut.days.lived.plans.map((one) => one.id), ["a"]);
  assert.deepEqual([cut.days.lived.acts.length, cut.days.lived.others.length, cut.days.lived.story.length, cut.days.lived.days, cut.days.posts.length], [0, 0, 1, null, 0]);
  assert.deepEqual(cut.days.lived.after, { health: undefined, mood: "better" });
  assert.deepEqual(cut.days.points.map((one) => one.id), ["owl", "far"]);
  assert.deepEqual(cut.days.ids.plans, ["life-1-p1"]);
  assert.equal(cutDays(days, pages, { upTo: "nothing" }), null);
});

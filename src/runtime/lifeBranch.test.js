/*! Orbis — changing course in the current diary, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { checkedDiaryPath, cutDays, diaryPath, keepBack, withTakenBack } from "./lifeBack.js";
import { canContinuePage, canStepIn, normalizePerson, withSceneBeat, withSceneClosed } from "./person.js";

const date = "2001-03-03";
const page = (id, kind = "next", round = 0) => ({ id, date, round, kind, title: id, text: "The post arrives.", could: ["I open the letter."] });
const start = {
  storyNow: { open: "post" }, lifeNews: [{ title: "Storm" }],
  person: normalizePerson({ name: "Jo", ready: true, diary: [page("bio", "start"), page("post", "opening")] }),
};
const add = (world, id) => {
  const last = world.person.diary.at(-1);
  const closed = withSceneClosed(world.person, last.id);
  const person = normalizePerson({ ...closed, diary: [...closed.diary, page(id, "next", last.round)] });
  return keepBack(world, { ...world, person, storyNow: { open: id }, lifeNews: [...world.lifeNews, { title: id }] }, { page: id, round: 1 });
};
const answer = (world, entryId) => {
  const person = withSceneBeat(world.person, { entryId, said: "Hello!", beat: { lines: [{ says: "A greeting comes back." }] } }, { date });
  const line = person.diary.find((entry) => entry.id === entryId).lines.findIndex((one) => one.me);
  return keepBack(world, { ...world, person }, { page: entryId, line, round: 1 });
};

test("an opening can be played again without a turn snapshot, preserving earlier replies and choices", () => {
  const first = add(start, "garden");
  const now = add(answer(first, "garden"), "rain");
  const saved = JSON.stringify(now);
  const opening = diaryPath(now, "post");
  assert.deepEqual(opening.replace, ["garden", "rain"]);
  assert.equal(opening.rewindTurn, false);
  assert.equal(canStepIn(opening.world.person, opening.page, date), true);
  assert.deepEqual(opening.page.could, start.person.diary[1].could);
  assert.deepEqual(opening.world.person, start.person);
  assert.deepEqual(opening.world.storyNow, start.storyNow);
  assert.deepEqual(opening.world.lifeNews, start.lifeNews);
  assert.equal(JSON.stringify(now), saved, "browsing or abandoning a change leaves the whole future in place");
  const earlier = checkedDiaryPath(now, "garden", ["rain"]);
  assert.deepEqual(earlier.world, answer(first, "garden"));
  assert.equal(canContinuePage(earlier.world.person, earlier.page), true);
  const newStory = add(earlier.world, "walk");
  assert.deepEqual(newStory.person.diary.map((one) => one.id), ["bio", "post", "garden", "walk"]);
  assert.deepEqual(withTakenBack(newStory, { page: "walk" }), earlier.world);
  const played = answer(opening.world, "post");
  assert.deepEqual(played.person.diary.map((one) => one.id), ["bio", "post"]);
  assert.ok(played.person.diary[1].lines.some((line) => line.me));
});

test("a stale choice or missing checkpoint can never replace unconfirmed events", () => {
  const now = add(add(start, "garden"), "rain");
  assert.throws(() => checkedDiaryPath(now, "post"), /changed/);
  assert.throws(() => checkedDiaryPath(now, "post", ["garden"]), /changed/);
  assert.throws(() => checkedDiaryPath(now, "garden", ["lost"]), /changed/);
  assert.equal(diaryPath(now, "missing"), null);
  assert.equal(diaryPath({ ...now, lifeBack: now.lifeBack.slice(1) }, "post"), null);
  assert.deepEqual(checkedDiaryPath(now, "rain").replace, []);
  const current = { ...now, person: { ...now.person, diary: [...now.person.diary, page("later", "plan", 1)] } };
  assert.equal(diaryPath(current, "post"), null);
});

test("an earlier turn event needs a replay even on the same day, while skill notes do not", () => {
  const diary = [page("one", "plan", 1), page("two", "plan", 1), page("three", "people", 1)];
  const now = add({ ...start, person: normalizePerson({ ...start.person, diary }) }, "extra");
  const reply = answer({ ...start, person: normalizePerson({ ...start.person, diary }) }, "three");
  const beforeReply = checkedDiaryPath(reply, "two", ["three"]);
  assert.equal(beforeReply.rewindTurn, true);
  assert.deepEqual(beforeReply.world.person.diary, normalizePerson({ ...start.person, diary }).diary);
  const path = checkedDiaryPath(now, "two", ["three", "extra"]);
  assert.equal(path.rewindTurn, true);
  const cut = cutDays({ ids: { plans: ["one", "two"], acts: ["three"] }, lived: { plans: [{ date }, { date }], acts: [{ date }] } },
    path.world.person.diary, { upTo: "two" });
  assert.deepEqual([...cut.kept], ["one", "two"]);
  assert.deepEqual(cut.days.lived.acts, []);
  assert.equal(cut.days.lived.plans.length, 2);
  const notes = { person: { diary: [...diary, page("skill", "skill", 1), page("raise", "raise", 1)] } };
  assert.equal(checkedDiaryPath(notes, "three").rewindTurn, false);
});

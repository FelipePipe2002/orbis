/*! Open Historia — tests of reading new days a page at a time © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { keepReading, newPages, readingAt } from "./lifeReading.js";

const storage = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }; };
const page = (round, index, title = `Page ${index}`) => ({ id: `life-${round}-p${index}`, round, kind: "plan", date: `1992-09-0${index}`, title });
const life = (...diary) => ({ name: "Michael Ashdown", chapters: [], diary: [{ id: "opening", round: 0, kind: "opening", date: "1992-09-01", title: "The platform" }, ...diary] });

test("the days that have just passed are read from their first page", () => {
  const person = life(page(1, 2), page(2, 3), page(2, 4), page(2, 5));
  const pages = newPages(person);
  assert.deepEqual(pages.map((one) => one.id), ["life-2-p3", "life-2-p4", "life-2-p5"]);
  assert.equal(readingAt(storage(), person, pages), 0);
  assert.equal(readingAt(undefined, person, pages), 0);
  assert.equal(readingAt({ getItem: () => "{broken" }, person, pages), 0);
});

test("the place is kept, and new days begin at their first page again", () => {
  const store = storage();
  const person = life(page(2, 3), page(2, 4), page(2, 5));
  keepReading(store, person, newPages(person)[2]);
  assert.equal(readingAt(store, person, newPages(person)), 2);
  assert.equal(readingAt(store, { ...person, name: "Somebody else" }, newPages(person)), 0);
  const next = life(...person.diary.slice(1), page(3, 6), page(3, 7));
  assert.equal(readingAt(store, next, newPages(next)), 0);
  const added = life(page(2, 3), { ...page(2, 3), id: "added" }, page(2, 4), page(2, 5));
  assert.equal(readingAt(store, added, newPages(added)), 3, "a page put in before it does not lose the place");
  const again = life(page(2, 3), page(2, 4), page(2, 5, "Another day"));
  assert.equal(readingAt(store, again, newPages(again)), 0, "a turn taken back and lived again");
});

test("a level more in something is no page of its own", () => {
  const skill = { id: "life-2-s1", round: 2, kind: "skill", date: "1992-09-06", title: "Charms", what: "beginner" };
  assert.deepEqual(newPages(life(page(2, 3), page(2, 4), skill)).map((one) => one.id), ["life-2-p3", "life-2-p4"]);
  assert.equal(newPages(life(skill)).length, 1);
});

test("before the first day has passed there is nothing to leaf through", () => {
  assert.deepEqual(newPages(life()), []);
  assert.deepEqual(newPages(null), []);
});

/*! Open Historia — keeping old friends outside the active cast © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { PEOPLE_MOST, normalizePerson, withDaysLived, withLost, withMet, withNamedAgain, withTalk } from "./person.js";
import { undoOf, withUndone } from "./lifeBack.js";
import { meetingsIn, withMeeting } from "./week.js";

const date = "2026-01-01";
const first = {
  name: "Alex Hill", is: "neighbour", feels: 50, met: "2025-03-04", since: "2025-04-10",
  talk: [{ me: false, date, text: "Remember that red kite?" }],
  memory: [{ date, text: "They fixed the red kite." }],
  lasting: [{ date, text: "A day on the hill." }], voice: { way: "quiet", calls: "Sam" },
};
const full = () => normalizePerson({ name: "Sam", people: [first,
  ...Array.from({ length: PEOPLE_MOST - 1 }, (_, i) => ({ name: `Friend ${i}`, feels: 90 })),
] });
const more = { name: "Mel Soto", is: "baker" };
const reload = (one) => normalizePerson(JSON.parse(JSON.stringify(one)));

test("a weekly partner stays in reach and a confirmed loss cancels their hours", () => {
  const current = withMeeting(full(), first.name, { meeting: "Arts", weekday: "Friday" });
  const next = withMet(current, more, { date });
  assert.equal(meetingsIn(next, date, 7, 1).length, 1);
  const gone = withLost(next, [first.name], { date });
  assert.equal(meetingsIn(gone, date, 7, 1).length, 0);
  assert.equal(gone.week, null);
});

test("the seventeenth contact displaces a complete record and a reunion restores it once", () => {
  const before = full();
  const next = reload(withMet(before, more, { date }));
  assert.equal(next.people.length, PEOPLE_MOST);
  assert.deepEqual(next.archive, [before.people[0]]);
  assert.deepEqual(withUndone(next, undoOf(before, next)), before);
  const met = reload(withMet(next, { name: "ALEX HILL", is: "a stranger" }, { date }));
  assert.deepEqual(met.people.at(-1), before.people[0]);
  assert.equal(met.archive.length, 1);
  assert.equal(new Set([...met.archive, ...met.people].map((one) => one.name)).size, PEOPLE_MOST + 1);
  assert.equal(withMet(met, first, { date }), met);
  const talked = withTalk(next, { who: first.name, said: "Hi.", reply: { says: "Hello." } }, { date });
  assert.deepEqual(talked.people.at(-1).talk.map((one) => one.text), ["Remember that red kite?", "Hi.", "Hello."]);
});

test("names in plans or pages bring back a friend, without guessing a shared first name", () => {
  const next = withMet(full(), more, { date });
  assert.equal(withNamedAgain(next, "Alexandra is here."), next);
  assert.equal(withNamedAgain(next, "I visit Alex.", { date }).people.at(-1).name, first.name);
  const two = normalizePerson({ ...next, archive: [first, { name: "Alex Black" }] });
  assert.equal(withNamedAgain(two, "I visit Alex.", { date }), two);
  assert.equal(withNamedAgain(two, "I visit Alex Hill.", { date }).people.at(-1).name, first.name);
  const nextDay = withDaysLived(next, { between: [{ title: "A walk", story: "Alex Hill waves to you.", date, nth: 1 }] }, { from: date, to: date });
  assert.equal(nextDay.people.at(-1).name, first.name);
  const gone = reload(withLost(next, [first.name], { date }));
  assert.equal(withNamedAgain(gone, "I call Alex Hill."), gone);
  assert.equal(gone.lost[0].name, first.name);
});

test("both paths for people met during a skip carry the archive through normalization", () => {
  const after = withDaysLived(full(), { after: { met: more }, met: [{ name: "Pat North" }] }, { from: date, to: "2026-01-10" });
  assert.equal(after.people.length, PEOPLE_MOST);
  assert.equal(after.archive.length, 2);
  assert.deepEqual(reload(after), after);
  assert.deepEqual(normalizePerson({ ...full(), people: [...full().people, more] }).archive.map((one) => one.name), [more.name]);
});

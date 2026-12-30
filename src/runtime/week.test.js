/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, withDaysLived } from "./person.js";
import { hourFor, namedMeeting, normalizeWeek, weekDue, weekKey, weekdayAt, withHoursTold, withWeek } from "./week.js";

const hour = (what, days, part, more = {}) => ({ what, where: "the yard", with: "", others: "", days, part, ...more });
const aldith = (more = {}) => normalizePerson({ name: "Aldith", ready: true, work: "Farmer", lives: "a cottage", town: "Ashdown", people: [{ name: "Godiva", is: "her neighbour", feels: 70 }], ...more });

test("legacy club titles lose an appended venue only with a matching public naming statement", () => {
  const title = "Drawing Circle at the station";
  const old = { hours: [hour(title, [5], "evening", { id: "m3", with: "Godiva", meeting: title })] };
  const invitation = { me: true, text: "Shall we meet by the station? Let's call it the Drawing Circle." };
  const recover = (...talk) => normalizeWeek(old, [{ name: "Godiva", talk }]).hours[0];
  assert.equal(recover().meeting, title);
  for (const extra of [{ private: true }, { me: false }, { declined: true }, { text: "Let's call it the Drawing Circle." }])
    assert.equal(recover({ ...invitation, ...extra }).meeting, title);
  assert.equal(recover({ me: true, text: "Let's call it “Drawing Circle at the station”." }, invitation).meeting, title);
  assert.deepEqual(recover(invitation), { ...recover(), meeting: "Drawing Circle", what: "Drawing Circle" });
  assert.equal(old.hours[0].meeting, title);
  assert.equal(namedMeeting("What do we call it, when and where do we meet?"), "");
  assert.equal(namedMeeting("Shall we call it a day?"), "");
  assert.equal(namedMeeting("Our club is called East Pier. Every Monday by the fountain?"), "East Pier");
  assert.equal(namedMeeting("Could we call our group ‘Río en el Puerto’ and meet on Tuesdays?"), "Río en el Puerto");
});

test("weekdays hold in any century", () => {
  assert.deepEqual(["2026-07-12", "2026-07-13", "1991-10-30", "1200-10-15"].map(weekdayAt), [0, 1, 3, 0]);
  assert.equal(weekdayAt(""), -1);
});

test("a week is thought up once, and again when the life is another or a month has passed", () => {
  assert.equal(weekDue(aldith(), { date: "1200-10-12" }), true);
  const person = normalizePerson(withWeek(aldith(), [hour("milking the cow", [0, 1, 2, 3, 4, 5, 6], "morning")], { date: "1200-10-12", stage: "harvest" }));
  assert.equal(person.week.key, weekKey(person, "harvest"));
  const due = (more, one = person) => weekDue(one, { date: "1200-10-20", stage: "harvest", ...more });
  assert.deepEqual([due(), due({ stage: "winter" }), due({ date: "1200-11-20" }), due({}, { ...person, work: "Miller" })], [false, true, true, true]);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(person))).week, person.week);
});

test("what stays from the week before remembers when it was told", () => {
  const lessons = ["Charms", "Potions", "Flying", "Herbology", "Astronomy"].map((name) => hour(`${name} with the others`, [3], "morning"));
  const { week } = withWeek(aldith({ week: { key: "x", since: "1200-09-01", hours: [{ ...lessons[0], last: "1200-10-01", note: "The Feather" }] } }), lessons, { date: "1200-10-12" });
  assert.deepEqual([week.hours[0].last, week.hours[0].note, week.hours[1].last], ["1200-10-01", "The Feather", ""]);
});

test("the hour that fits the day and its time comes, the longest untold first, and not with somebody who is away", () => {
  const person = withWeek(aldith(), [hour("milking the cow", [0, 1, 2, 3, 4, 5, 6], "morning"), hour("ale and talk", [0], "evening", { with: "Godiva" }), hour("mass", [0], "morning", { last: "1200-10-08" })], { date: "1200-10-12" });
  person.week.hours[0].last = "1200-10-01"; person.week.hours[2].last = "1200-10-08";
  assert.equal(hourFor(person, { date: "1200-10-15" }).what, "ale and talk");
  assert.equal(hourFor(person, { date: "1200-10-15", to: 1 }).what, "milking the cow");
  assert.equal(hourFor(person, { date: "1200-10-16", from: 3 }), null);
  assert.equal(hourFor({ ...person, people: [{ ...person.people[0], far: true }] }, { date: "1200-10-15", from: 3 }), null);
  const [milk] = person.week.hours;
  const told = withHoursTold(person, [{ week: milk.id, date: "1200-10-16", title: "The Pail" }, { date: "1200-10-17", title: "Else" }]);
  assert.deepEqual([told.week.hours[0].last, told.week.hours[0].note], ["1200-10-16", "The Pail"]);
  const lived = withDaysLived(normalizePerson(person), { between: [{ week: milk.id, date: "1200-10-16", title: "The Pail", story: "The cow stands on your foot.", nth: 0 }] }, { from: "1200-10-15", to: "1200-10-17", round: 2 });
  assert.equal(lived.week.hours[0].note, "The Pail");
});

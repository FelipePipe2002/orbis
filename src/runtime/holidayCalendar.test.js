/*! Orbis — holidays and school breaks, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { breakAt, holidayAt, holidayForPlan } from "./holidayCalendar.js";

const school = { country: "United Kingdom", stages: { day: "09-01" },
  scenes: [{ skip: ["12-19", "01-05"] }, { skip: ["12-19", "01-05"] }, {}] };
const winter = (text, from = "1992-12-17", days = 8) => holidayForPlan(school, text, from, days);
const exact = date => ({ from: date, to: date });

test("a holiday, its eve, a flexible visit before it and a school closure are different dates", () => {
  for (const text of ["On Christmas morning I deliver a card.", "On the morning of Christmas, I call home.",
    "I meet Jo on Christmas Day.", "On Christmas I take a walk."]) assert.deepEqual(winter(text), exact("1992-12-25"));
  for (const text of ["On Christmas Eve I bake.", "The day before Christmas I bake."]) assert.deepEqual(winter(text), exact("1992-12-24"));
  assert.deepEqual(winter("In the weeks before Christmas I draw."), { from: "1992-12-18", to: "1992-12-24" });
  assert.deepEqual(winter("Before Christmas break I draw."), exact("1992-12-18"));
  for (const text of ["Over the Christmas holidays I draw.", "During the break I draw.", "During Christmas break I draw."]) {
    assert.deepEqual(winter(text), { from: "1992-12-19", to: "1993-01-05" });
  }
  assert.deepEqual(winter("On the last day of Christmas break I draw."), exact("1993-01-05"));
  assert.deepEqual(winter("During the Christmas break I draw.", "1993-01-01"), { from: "1993-01-02", to: "1993-01-05" });
  assert.deepEqual(winter("On Christmas morning I leave.", "1992-12-25", 0.2), exact("1992-12-25"));
  assert.deepEqual(winter("On Christmas morning I leave.", "1992-12-26"), exact("1993-12-25"));
  assert.deepEqual(winter("On New Year's Day I leave."), exact("1993-01-01"));
});

test("country and locale select regional names and authored dates supersede the default", () => {
  assert.deepEqual(winter("On Boxing Day I shop."), exact("1992-12-26"));
  const life = { country: "United Kingdom", calendar: { locale: "en-US", holidays: [
    { name: "Christmas Day", aliases: ["Midwinter"], date: "01-07" },
    { name: "Día del Río", date: "2029-04-15" }, { name: "Día del Río", date: "2030-05-02" },
  ], breaks: [{ name: "Winter recess", aliases: ["School recess"], from: "12-30", to: "01-09" }] } };
  const plan = text => holidayForPlan(life, text, "2029-12-12", 60);
  assert.equal(plan("On Boxing Day I shop."), null);
  assert.deepEqual(plan("On Independence Day I visit."), exact("2030-07-04"));
  assert.deepEqual(plan("On Christmas morning I visit."), exact("2030-01-07"));
  assert.deepEqual(plan("On Midwinter Eve I visit."), exact("2030-01-06"));
  assert.deepEqual(plan("On Día del Río I row."), exact("2030-05-02"));
  assert.deepEqual(plan("During the school recess I visit."), { from: "2029-12-30", to: "2030-01-09" });
  assert.equal(holidayAt(life, "2029-12-25"), null);
  assert.equal(holidayAt(life, "2030-05-02").name, "Día del Río");
  assert.equal(breakAt(life, "2030-01-08").name, "Winter recess");
  assert.equal(breakAt(life, "2030-01-10"), null);
});

test("a dated closure does not recur, a single activity cannot close a school, private evidence stays private", () => {
  const life = { stages: {}, scenes: [{ skip: ["12-19", "01-05"] }, {}] };
  assert.equal(breakAt(life, "2025-12-23"), null);
  life.calendar = { holidays: [{ name: "A surprise", date: "12-23", private: true }], breaks: [
    { name: "Late closure", from: "2025-12-18", to: "2026-01-02" },
  ] };
  assert.equal(holidayAt(life, "2025-12-23"), null);
  assert.equal(breakAt(life, "2025-12-23").name, "Late closure");
  assert.equal(breakAt(life, "2026-12-23"), null);
  assert.equal(holidayForPlan(life, "On A surprise I travel.", "2025-12-17", 8), null);
  assert.equal(holidayForPlan(life, "During late closure I travel.", "2026-01-09", 8), null);
  assert.equal(holidayAt(life, "bad"), null);
});

test("incidental mentions, quotes and unrelated gatherings do not acquire a holiday date", () => {
  for (const text of [
    "I let my teacher know I can stay for Christmas.", "I take Mum a Christmas card.", "I ask if Jo is here on Christmas morning.",
    "I write ‘On Christmas morning I will be home.’", "I remember the snow on Christmas Day.", "On Christmas market duty I make tea.",
    "I visit the school in the morning.", "On my birthday I ask about Christmas.", "I attend the party before dinner.",
  ]) assert.equal(winter(text), null, text);
});

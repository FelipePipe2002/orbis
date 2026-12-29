/*! Orbis — new diary headings across writers and rounds, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { distinctDiaryTitles } from "./diaryTitles.js";
import { normalizePerson, withDaysLived } from "./person.js";
import { withWeek } from "./week.js";

const date = "2026-08-04";
const skip = { from: "2026-08-03", to: date, round: 2 };
const day = (title, text, more) => ({ kind: "days", date, title, text, ...more });
const titles = entries => entries.map(page => page.title);
const life = diary => normalizePerson({ name: "Jo", work: "Striker", ready: true, diary });

test("a duplicate from a separate batch gets a detail from its own event, in reading order", () => {
  const person = withWeek(life([]), [{ days: [2], what: "Runs drills", part: "morning" }], { date });
  const title = "The Goalkeeper Returns";
  const first = "The goalkeeper steps onto the field.";
  const second = "You place the ball near the flag, and the coach motions for the fullbacks to take their places.";
  const between = [
    { date, title, story: second, nth: 1, week: person.week.hours[0].id },
    { date, title, story: first, nth: 0 },
  ];
  const after = withDaysLived(person, { between }, skip);
  assert.deepEqual(titles(after.diary), [title, "You place the ball near the flag"]);
  assert.equal(after.week.hours[0].note, after.diary[1].title);
  assert.deepEqual(after.diary.map(p => [p.id, p.text]), [["life-2-b2", first], ["life-2-b1", second]]);
  assert.deepEqual(titles(between), [title, title]);
  assert.deepEqual(withDaysLived(person, { between }, skip).diary, after.diary);
});

test("old headings survive a reload unchanged and new fallback and goal pages respect them", () => {
  const prior = life([day("Café", "A table for two.", { dayKind: "goal", goalQuestion: "Where could you practise?" }), day("Café", "Chairs are stacked against the wall.")]);
  const after = withDaysLived(prior, {
    between: [{ date, title: "“CAFE\u0301!”", story: "You practise drawing the café awning.", dayKind: "goal" }],
    days: { date, title: "ＣＡＦÉ", story: "The shutters rattle in the wind." },
  }, skip);
  assert.deepEqual(titles(after.diary), ["Café", "Café", "You practise drawing the café awning", "The shutters rattle in the wind"]);
  assert.equal(after.diary[0].goalQuestion, "Where could you practise?");
  assert.equal(after.diary[2].dayKind, "goal");
  assert.equal(after.diary[2].goalQuestion, undefined);
  assert.deepEqual(after.diary.slice(0, 2), prior.diary);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(after))).diary, after.diary);
});

test("a continuation uses visible lines, never private notes, and leaves later unique titles available", () => {
  const diary = [day("雨后的公园", "一朵小花。"), day("Evening", "The gates close.", { hidden: true })];
  const next = day("雨后的公园！", "Unused narrative.", { kind: "next", lines: [
    { says: "The private message.", private: true }, { says: "{Instructions to the narrator}" },
    { says: "[Internal] Other plans." }, { says: "新的练习场地。" }, { says: "空地上只剩下两个人。" },
  ] });
  const pages = [next, day("新的练习场地", "又下雨了。"), day("Evening", "Spring sunshine.")];
  const result = distinctDiaryTitles(diary, pages);
  assert.deepEqual(titles(result), ["空地上只剩下两个人", "新的练习场地", "Evening"]);
  assert.deepEqual({ ...result[0], title: next.title }, next);
});

test("even identical stories stay distinct, with labels, private pages and the original text intact", () => {
  const repeated = day("A".repeat(124) + "🎻".repeat(12), "Encore.");
  const pages = [repeated, repeated, repeated, repeated];
  const result = distinctDiaryTitles([], pages);
  assert.equal(new Set(titles(result)).size, pages.length);
  assert.ok(result.every(p => p.text === "Encore." && p.title.isWellFormed()));
  assert.equal(new Set(titles(life(result).diary)).size, pages.length);
  const labels = ["vote", "raise", "skill"].map(kind => day("Kicking", "", { kind }));
  const privatePage = day("Kicking", "Never published.", { private: true });
  assert.deepEqual(distinctDiaryTitles([day("Kicking", "")], [...labels, privatePage]), [...labels, privatePage]);
});

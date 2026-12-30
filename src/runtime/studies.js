/*! Orbis — what a student can carry into a lesson, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { withCourseChoices } from "./courseChoices.js";
import { withLearning } from "./curriculum.js";

// New saves bring their own starting experience. Old saves can recover a
// signed choice or an exercise from the actual pages. Never scan ahead of
// the page being played, or feed a draft or a skill threshold back as proof.
export function studiedThrough(person, life, entries = person?.diary, date = "") {
  if (!person || !life?.subjects?.length) return person;
  const visible = date ? (entries || []).filter(page => isGameDate(page.date) && compareGameDates(page.date, date) <= 0) : entries;
  const enrolled = withCourseChoices(person, life, visible, date || undefined);
  return withLearning(enrolled, life, visible);
}

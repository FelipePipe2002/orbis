/*! Open Historia — old and current deadlines in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personDeadlines.test.js
import { factAbout, factLines } from "../../runtime/facts.js";
import { addGameDays, compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { hasTalkNote, wasThere } from "../../runtime/person.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { WEEKDAYS, weekdayAt } from "../../runtime/week.js";
import { dayName } from "./personRequest.js";

// The calendar belongs to the day somebody spoke. "By Friday" in a page
// written weeks ago cannot mean the Friday *after* the skip. Keep explicit
// dates and recurring arrangements intact. Other languages still have the
// source date and the dates recorded in the calendar.
const weekday = new RegExp("\\b(by|before|until) (" + WEEKDAYS.join("|") + ")\\b(?!,?\\s+\\d)", "i");
export const deadlineOf = (words, source) => {
  const start = weekdayAt(source);
  if (start < 0) return "";
  const match = weekday.exec(words);
  if (!match) return "";
  const end = WEEKDAYS.findIndex((day) => day.toLowerCase() === match[2].toLowerCase());
  // On the same weekday, the words alone cannot decide this week or next.
  return start === end ? "" : addGameDays(source, (end - start + 7) % 7);
};

// Earlier conversations are background. Feeding each old reply as the
// speaker's current chat history taught them to keep making the same
// objection. Preserve the transcript in the save, and date the earlier
// deadline from the actual words even on saves that predate saidOn.
export const previousTalk = (lines, one, player, date) => {
  const old = lines.filter((line) => line.date && line.date !== date && date);
  if (!old.length) return "";
  // Keep the speakers of an ordinary exchange. A cut-off reply, a
  // refusal or an expired objection belongs in dated background.
  if (old[0].me && !old.some((line) => {
    const due = deadlineOf(line.text, line.date);
    return line.declined || (due && compareGameDates(due, date) < 0);
  })) return "";
  return [...new Set(old.map((line) => line.date))].map((day) => {
    const spoken = old.filter((line) => line.date === day);
    const passed = [...new Set(spoken.map((line) => deadlineOf(line.text, day))
      .filter((due) => due && compareGameDates(due, date) < 0))];
    const hasNote = hasTalkNote(one, day);
    const history = spoken.filter((line) => !hasNote || !passed.includes(deadlineOf(line.text, day)))
      .map((line) => (line.me ? player : one.name) + ": " + line.text);
    return [
      "[Earlier conversation on " + dayName(day) + ". This exchange is over.]",
      ...history,
      ...passed.map((due) => "[The deadline they discussed was " + dayName(due) + ". It has passed. There is no new deadline unless one was set later. Unfinished work can still matter.]"),
    ].join("\n");
  }).join("\n\n");
};

// Mentioning someone or moving their property does not tell them of it.
// A witness who missed the correction can still use their earlier account.
// Never show both, or advertise that there was a correction elsewhere.
const accountsFor = (person, one) => {
  const heard = fact => {
    if (!visibleRecord(fact)) return false;
    if (fact.origin === undefined) return factAbout(person, fact, one.name);
    if (!fact.origin) return false;
    const { contact, page, date } = fact.origin;
    if (contact) return contact === one.name && one.talk?.some(line => line.me && line.date === date);
    const entries = person.diary?.filter(entry => entry.id === page && entry.date === date) ?? [];
    return entries.length === 1 && wasThere(entries[0], one.name, person);
  };
  return (person.facts ?? []).flatMap(fact => {
    if (!visibleRecord(fact)) return [];
    if (heard(fact)) return [fact];
    return heard(fact.previous) ? [fact.previous] : [];
  });
};

// A fact's 'since' can be the date a whole month was read. It tells us
// when the note was made, not necessarily when the promise was made.
// Never discard a debt just because its original due date has passed.
export const talkFacts = (person, one, date) => factLines({ ...person, facts: accountsFor(person, one) }, {
  render: (line, fact) => {
    if (!isGameDate(date)) return line;
    const due = deadlineOf(line, fact.saidOn);
    if (due) {
      const dated = line.replace(weekday, (_, by) => by + " " + dayName(due));
      return compareGameDates(due, date) < 0 ? "Past deadline (" + due + "), outcome unknown unless later reported. " + dated : dated;
    }
    const noted = fact.saidOn || fact.origin?.date || fact.since;
    return isGameDate(noted) && compareGameDates(noted, date) < 0
      ? "Recorded " + noted + ". " + line : line;
  },
});

// Only a deadline with this person belongs in their conversation. Do not
// reveal what others said in confidence, or what happens if nobody acts.
export const talkTiming = (person, one, date) => {
  if (one.animal || !isGameDate(date)) return "";
  const dated = (person.threads ?? []).filter((item) => visibleRecord(item) && item.who === one.name && isGameDate(item.due || item.pastDue));
  const before = dated.filter((item) => compareGameDates(item.due || item.pastDue, date) < 0);
  const current = dated.filter((item) => item.due && compareGameDates(item.due, date) >= 0);
  return [
    "Read earlier conversations and notes as of their dates. A past deadline may leave work unfinished but cannot block a new date by itself. A wish alone reserves no time. Respect what later events settled.",
    ...before.map((item) => "Deadline already passed on " + dayName(item.due || item.pastDue) + ". " + item.what),
    ...current.map((item) => "One deadline on " + dayName(item.due) + ". " + item.what),
    one.feels >= 55 ? "When making ordinary plans together, look for a way that works for both of you. If only one date clashes, suggest an exception or an alternative. Do not invent a conflict or turn a one-off deadline into a weekly one." : "",
  ].filter(Boolean).join("\n");
};

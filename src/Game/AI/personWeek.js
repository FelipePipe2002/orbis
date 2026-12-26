/*! Open Historia — thinking up the ordinary week of a person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personWeek.test.js
//
// "Fill in the gaps to make it more immersive … not just these ones": lessons, a shift, a meal, the game somebody always loses (a player,
// 2026-12-25). What an ordinary week is, is asked once for each life from who they are and where, and never written down here for one kind
// of life (runtime/week.js keeps it and says what comes when).
import { feelingWord } from "../../runtime/person.js";
import { meetingTold, WEEKDAYS as DAYS } from "../../runtime/week.js";
import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_WEEK_TASK = "personWeek";
const list = (value) => (Array.isArray(value) ? value : []);
const EVERY = Object.freeze([0, 1, 2, 3, 4, 5, 6]);
// The hours that are asked of, and what those who live there do then. (Left to say the days itself, the 35B put a pupil's lessons on seven
// Wednesdays, and then everything on every working day, and nothing on a Sunday.)
export const HOURS_ASKED = Object.freeze([
  [EVERY, "morning"], [EVERY, "evening"], [[1], "morning"], [[1], "afternoon"], [[2], "midday"], [[2], "evening"], [[3], "morning"], [[3], "afternoon"], [[4], "afternoon"], [[4], "evening"],
  [[5], "morning"], [[5], "evening"], [[6], "midday"], [[6], "evening"], [[0], "morning"], [[0], "afternoon"],
].map(([days, part]) => Object.freeze({ days, part, name: `${days.length > 1 ? "nearly every day" : DAYS[days[0]]}, ${part === "midday" ? "around midday" : part === "night" ? "at night" : `in the ${part}`}` })));
const ALONE = "nobody";

// `before`: the last pages, [{ date, title }]; `was`: the week as it was (runtime/week.js), of which the habits that hold go on.
export const buildWeekRequest = (person, { country = "", date = "", facts = "", rules = "", language = "", before = [], was = null } = {}) => {
  const near = person.people.filter((one) => !one.far && !one.away);
  return {
    tool: { name: "submit_week", description: `What ${person.name} does in these hours of an ordinary week.`, schema: record(Object.fromEntries(HOURS_ASKED.map((hour, index) => [`hour${index + 1}`, record({
      what: words(8, 170, `${hour.name}: what they do then in most weeks, as particular as it is there: not "a lesson" or "work", but which, and what one does in it. Begin with what is done, without "I" and without their name. An hour one could tell of: nobody sleeps, dresses or washes in it. No event, nothing that goes wrong, nothing that happens only once, and not the matter of one single day.`),
      where: words(3, 80, "Where, as people there call it."),
      with: pick([...near.map((one) => one.name), ALONE], "Whom of those they know it is mostly with. One who truly would be there."),
      others: words(0, 90, "Who else is always there and has no name yet, in a few words: a teacher, a regular, a neighbour. Empty if nobody."),
    })]))) },
    systemPrompt: [
      `You know how people live, everywhere and at all times. You say what an ordinary week of one person is made of: their duties by day and hour, their meals, their ways, what they do for pleasure, and small habits with this one and that one. It is the life of their time, place, age and means, and of nobody else's.`,
      worldLine({ country, date, facts, rules }),
      `[Who it is]\n${[`${person.name}${person.age ? `, ${person.age}` : ""}. ${text(person.about, 700)}`, person.work ? `Work: ${text(person.work, 160)}.` : "", person.lives ? `Lives: ${text(person.lives, 200)}.` : "", person.town ? `In ${person.town}.` : "", ...list(person.sheet).map((line) => `${line.key}: ${line.value}.`)].filter(Boolean).join(" ")}`,
      near.length ? `[Whom they know there]\n${near.map((one) => `- ${one.name}, ${one.is}: ${feelingWord(one.feels)}.${one.animal ? " An animal." : ""}`).join("\n")}` : "",
      list(before).length ? `[What the last weeks were about]\n${before.map((page) => `- ${page.title}`).join("\n")}` : "",
      ...list(was?.hours).filter((hour) => hour.meeting).map((hour) => `Already scheduled separately. Do not repeat or move: ${meetingTold(hour)}`),
      list(was?.hours).length ? `[An ordinary week until now. What still fits stays]\n${was.hours.filter((hour) => !hour.meeting).map((hour) => `- ${hour.what} (${hour.where})`).join("\n")}` : "",
      // (Of somebody in Rosario it was told half in Spanish.)
      inLanguage(language) || "Write every text in English, whatever is spoken there.",
    ].filter(Boolean).join("\n\n"),
    userMessage: `An ordinary week of ${person.name}. What do they do\n${HOURS_ASKED.map((hour, index) => `${index + 1}. ${hour.name}`).join("\n")}\n\nNo two are the same. Duties have their own days and hours, as they have there; days of rest are what they are to them. At least five are for pleasure or habits with people, each with somebody else.`,
  };
};
export const readWeek = (answer, person) => {
  const seen = new Set();
  return HOURS_ASKED.flatMap(({ days, part }, index) => {
    const one = answer?.[`hour${index + 1}`];
    const what = whole(one?.what ?? "", 170).replace(/[.\s]+$/, "");
    const key = what.toLowerCase();
    if (what.length < 8 || seen.has(key)) return [];
    seen.add(key);
    return [{ what, where: text(one.where, 80), with: person.people.some((other) => other.name === one.with) ? one.with : "", others: /^(?:nobody|none|empty)?$/i.test(text(one.others, 90)) ? "" : text(one.others, 90), days: [...days], part }];
  });
};

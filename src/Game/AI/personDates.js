/*! Open Historia — the date of a scene, plan or conversation. AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, diffGameDays, formatGameDate, formatGameDateReadable, isGameDate, parseGameDate, shiftGameYear } from "../../runtime/gameDates.js";
import { ageOn, isFar, stageTold, termAt } from "../../runtime/lifeWorld.js";
import { holidayForPlan } from "../../runtime/holidayCalendar.js";

// An unambiguous date at the start of an order outranks the referee's
// suggestion to postpone it. A date mentioned in a story or letter does not.
const months = "january february march april may june july august september october november december".split(" ");
export const explicitPlanDay = (text, from, days) => {
  const start = parseGameDate(from);
  const found = /^on\s+(?:(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)|([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?)(?:,?\s+(\d{4}))?(?=[,\s.]|$)/iu.exec(String(text).trim());
  if (!found || !start || /^,\s*my\b[^,]*\bbirthday\b/iu.test(String(text).trim().slice(found[0].length))) return "";
  const month = months.indexOf((found[2] || found[3]).toLowerCase()) + 1;
  const day = Number(found[1] || found[4]);
  if (!month || !day || day > 31) return "";
  const previous = days < 1 ? addGameDays(from, -1) : from;
  for (let offset = 0; offset <= (found[5] ? 0 : 1); offset++) {
    const year = found[5] ? Number(found[5]) : shiftGameYear(start.year, offset);
    const date = formatGameDate({ year, month, day });
    if (isGameDate(date) && parseGameDate(date).day === day && diffGameDays(previous, date) > 0) return date;
  }
  return "";
};

const ordinals = "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth".split(" ");
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const birthdayNumber = word => {
  if (/^\d{1,3}(?:st|nd|rd|th)$/u.test(word)) return parseInt(word, 10);
  const [first, last] = word.split(/[ -]/u);
  if (!last && ordinals.includes(first)) return ordinals.indexOf(first) + 1;
  const decade = tens.indexOf(first.replace(/ieth$/u, "y"));
  const unit = ordinals.indexOf(last) + 1;
  return decade >= 0 && (last ? unit > 0 && unit < 10 : first.endsWith("ieth")) ? (decade + 2) * 10 + unit : 0;
};

// Only a direct date for the player. A party for someone else, a reported
// conversation or a plan before or after the birthday keeps its own timing.
export const birthdayForPlan = (born, text, from, days) => {
  if (!born || !/\bbirthday\b/iu.test(text)) return "";
  const words = String(text ?? "").toLowerCase().replace(/“[^”]*”|"[^"]*"/gu, " ").replace(/\s+/gu, " ");
  const match = /\bon (?:(\d{1,2} [a-z]+|[a-z]+ \d{1,2}), )?my (?:([a-z0-9]+(?:[ -][a-z]+)?) )?birthday\b/u.exec(words);
  const birth = match && parseGameDate(born);
  if (!birth || /\b(?:before|after|since|until|about|whether|what|how|why|if|not|never)\b|n['’]t\b/u.test(words.slice(0, match.index))) return "";
  const previous = days < 1 ? addGameDays(from, -1) : from;
  const age = ageOn(born, previous);
  if (age == null) return "";
  const [, explicit, number] = match;
  const years = !number || number === "next" ? age + 1 : birthdayNumber(number);
  if (years <= age) return "";
  // Counting from the first of the month agrees with ageOn for a leap
  // birthday: March 1 in a year without February 29.
  const date = addGameDays(formatGameDate({ year: shiftGameYear(birth.year, years), month: birth.month, day: 1 }), birth.day - 1);
  if (explicit && !["D MMMM", "MMMM D"].some(pattern => formatGameDateReadable(date, pattern).toLowerCase() === explicit)) return "";
  return date;
};

// The referee, the appointment matcher and a possible visit to another
// character's scene all need the same boundaries before they join plans.
export function planDates(plan, person, life, from, days) {
  const day = plan.day || explicitPlanDay(plan.text, from, days) || birthdayForPlan(person.born, plan.text, from, days);
  return day ? { from: day, to: day } : holidayForPlan(life, plan.text, from, days);
}
export const fitsPlan = (window, date) => !window || isGameDate(date)
  && diffGameDays(window.from, date) >= 0 && diffGameDays(date, window.to) >= 0;

// Only dates and public details of the player. A future plot point, even
// one on the same day as a birthday, does not belong in this calendar.
export const personOnDate = (person, life, date, storyNow = null) => {
  const term = life?.stages ? termAt(life, person, date) : person.term;
  // Match withTermOf when projecting a page past the start or end of
  // term. A trip during the same term keeps its actual map point.
  const moved = life?.stages?.place && Boolean(term) !== Boolean(person.term);
  const placed = life?.stages?.place && person.entered && !person.company;
  const otherWeek = placed && person.week?.since && Boolean(termAt(life, person, person.week.since)) !== Boolean(term);
  return {
    ...person,
    age: ageOn(person.born, date) ?? person.age,
    ...(life?.stages ? { term } : {}),
    ...(moved ? { place: null } : {}),
    // The contact list may have been prepared for the end of a long turn.
    // Reconsider both directions and keep the other residence's hours out.
    ...(placed && person.people ? { people: person.people.map(one => ({ ...one, far: isFar(life, person, one, date, storyNow) })) } : {}),
    ...(otherWeek ? { week: { ...person.week, hours: person.week.hours.filter(hour => hour.meeting) } } : {}),
  };
};

const standing = (person, life, date, residence) => {
  const age = ageOn(person.born, date) ?? person.age;
  const term = residence && life?.stages?.place && termAt(life, person, date);
  return [
    age ? `${age} years old` : "",
    stageTold(life, person.entered, date),
    residence && life?.stages?.place && person.entered ? term?.town || term?.lives || "at home" : "",
  ].filter(Boolean).join(", ");
};

export const calendarChanges = (person, { life, from, to }) => {
  const days = diffGameDays(from, to);
  if (!(days > 0) || (!person.born && !person.entered)) return "";
  const changes = [];
  let last = standing(person, life, from, true);
  // Bound the work even on very long jumps. Single pages use their own date.
  for (let i = 1; i <= Math.min(days, 367); i += 1) {
    const date = i === 367 ? to : addGameDays(from, i);
    const now = standing(person, life, date, true);
    if (last !== now && now) changes.push(`From ${date} onward, ${person.name} is ${now}.`);
    last = now;
  }
  return changes.length ? `[Calendar changes override older notes and conversations]\n${changes.join("\n")}` : "";
};

export const todayForTalk = (person, one, { life, date }) => {
  if (!isGameDate(date)) return "";
  const now = standing(person, life, date, false);
  if (!now || (!stageTold(life, person.entered, date) && !one.talk?.some(line =>
    isGameDate(line.date) && standing(person, life, line.date, false) !== now))) return "";
  return `[Current record on ${date}. ${person.name} is ${now}. This replaces older ages and stages in notes and dialogue. Use it only when relevant. It gives no age for ${one.name}.]`;
};

/*! Open Historia — the date of a scene, plan or conversation. AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, diffGameDays, formatGameDate, formatGameDateReadable, isGameDate, parseGameDate, shiftGameYear } from "../../runtime/gameDates.js";
import { ageOn, stageTold, termAt } from "../../runtime/lifeWorld.js";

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

// Only dates and public details of the player. A future plot point, even
// one on the same day as a birthday, does not belong in this calendar.
export const personOnDate = (person, life, date) => {
  const term = life?.stages ? termAt(life, person, date) : person.term;
  // Match withTermOf when projecting a page past the start or end of
  // term. A trip during the same term keeps its actual map point.
  const moved = life?.stages?.place && Boolean(term) !== Boolean(person.term);
  return {
    ...person,
    age: ageOn(person.born, date) ?? person.age,
    ...(life?.stages ? { term } : {}),
    ...(moved ? { place: null } : {}),
  };
};

const standing = (person, life, date, residence) => {
  const { age, term } = personOnDate(person, life, date);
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

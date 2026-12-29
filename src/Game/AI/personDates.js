/*! Open Historia — the date of a scene, plan or conversation. AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, diffGameDays, isGameDate } from "../../runtime/gameDates.js";
import { ageOn, stageTold, termAt } from "../../runtime/lifeWorld.js";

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

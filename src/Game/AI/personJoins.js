/*! Open Historia — being there when the great moments come © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personJoins.test.js
//
// A scenario's story keeps its great moments for those it names. A girl who had fought a troll beside three of them, and had watched a
// trapdoor with them for months, had learned for an exam on the night they went down (played by hand, 2026-12-25). So where such a
// moment comes to somebody they have come to be close to, it is asked whether what they have done and set out to do leads them there.
// Then it is theirs to act in, too.
import { pageTold } from "../../runtime/person.js";
import { inLanguage, pick, record, text, words, worldLine } from "./personRequest.js";

export const PERSON_JOINS_TASK = "personJoins";
// (Whoever does not dislike them: the pages say how much they have had to do with each other.)
const CLOSE = 48;
const MOST = 4;
const PAGES = 9;
const NONE = "none";
const PLANNED = "yes: they have set out to be there, to go along, or keep watch for this";
const FETCHED = "yes: those it happens to would not go without them, after what they have been through together in this matter";
const NOT = "no: they know nothing of it, or have no part in it";

// The points of these days that somebody they are close to is in, and in which they could act.
export const joinable = (points, person) => {
  const close = new Map(person.people.filter((one) => !one.far && !one.animal && Math.max(one.feels, one.base ?? 0) >= CLOSE).map((one) => [one.name, person.diary.filter((entry) => entry.who === one.name || entry.lines?.some((line) => line.who === one.name)).length]));
  const weight = (point) => (point.great ? 100 : 0) + (point.who ?? []).reduce((all, name) => all + (close.get(name) ?? 0), 0);
  const all = points.filter((point) => point.near !== "mine" && !point.yearly && point.opens && (point.who ?? []).some((name) => close.has(name)));
  const chosen = new Set([...all].sort((one, other) => weight(other) - weight(one)).slice(0, MOST));
  return all.filter((point) => chosen.has(point));
};
export const buildJoinsRequest = (person, points, { country = "", date = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const pages = person.diary.filter((entry) => !["skill", "raise", "start", "heard"].includes(entry.kind)).slice(-40).filter((entry) => points.some((point) => point.who.some((who) => entry.who === who || pageTold(entry, 3000).includes(who.split(" ")[0])))).slice(-PAGES);
  const lines = [
    ...pages.map((entry) => `${entry.date} ${entry.plan ? `${name} set out to: ${text(entry.plan, 200)}. ` : `${text(entry.title, 90)}. `}${text(entry.turned || pageTold({ ...entry, title: "" }, 260).replace(/^\.\s*/, ""), entry.plan ? 140 : 220)}`),
    ...person.pursuits.map((one) => `Begun, and going on: ${text(one.text, 220)}`), ...person.plans.map((plan) => `Now ${name} sets out to: ${text(plan.text, 300)}`),
  ];
  return {
    tool: { name: "submit_there", description: "Who is there.", schema: record(Object.fromEntries(points.map((_, index) => [`moment${index + 1}`, record({
      // (Asked at once what leads there, it was "Nothing" of a girl who had set out to go along if anybody went.)
      line: pick([NONE, ...lines.map((__, at) => `${at + 1}`)], "The number of the line that speaks of this very place or this very matter. The last such line."),
      says: words(0, 200, `What that line says ${name} does or will do about it. Empty if there is none.`),
      there: pick([NOT, PLANNED, FETCHED], `Whether ${name} is with them when it comes.`),
    })]))) },
    systemPrompt: [`You know a life-simulation game in which great things happen to some, and others have a part in them or not. A player is ${name}. Whoever keeps watch over a place is there when something happens in it, and whoever has said that they go along goes along.`, worldLine({ country, date, rules }), inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: `[What ${name} has done with them, and sets out to do]\n${lines.map((line, at) => `${at + 1}. ${line}`).join("\n") || "Nothing"}\n\n[What comes to them in these days]\n${points.map((point, index) => `moment${index + 1}. "${text(point.title, 80)}", ${text(point.where, 80)}. It comes to ${point.who.join(", ")}. ${text(point.seen, 260)}`).join("\n")}\n\nFor each of these moments: which line speaks of that place or matter, what does it say, and is ${name} there with them?`,
  };
};
// The ids of those they are in.
export const readJoins = (answer, points) => points.filter((_, index) => [PLANNED, FETCHED].includes(answer?.[`moment${index + 1}`]?.there)).map((point) => point.id);

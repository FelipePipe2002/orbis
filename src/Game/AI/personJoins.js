/*! Open Historia — being there when the great moments come © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personJoins.test.js
//
// A scenario's story keeps its great moments for those it names. A girl who had fought a troll beside three of them, and had watched a
// trapdoor with them for months, had learned for an exam on the night they went down (played by hand, 2026-12-25). So where such a
// moment comes to somebody they have come to be close to, it is asked whether what they have done and set out to do leads them there.
// Then it is theirs to act in, too.
import { feelingWord, pageTold } from "../../runtime/person.js";
import { castOf, isAlive, isFar, isLost } from "../../runtime/lifeWorld.js";
import { visibleSetup } from "../../runtime/storyAudience.js";
import { fitsPlan, personOnDate, planDates } from "./personDates.js";
import { inLanguage, pick, record, text, words, worldLine } from "./personRequest.js";
import { sceneLocation } from "./personSetting.js";

export const PERSON_JOINS_TASK = "personJoins";
// (Whoever does not dislike them: the pages say how much they have had to do with each other.)
const CLOSE = 48;
const MOST = 4;
const PAGES = 9;
const NONE = "none";
const PLANNED = "yes: they have set out to be there, to go along, or keep watch for this";
// How likely it is that they come for the player, and what the dice make of it. (Yes or no, it was no eight times of eight.)
const LIKELY = Object.freeze({ "of course: they would look for them first": 1, "they might well: they like them, and it matters": 0.65, "hardly: only if they stood right beside them": 0.15, "no: it would not cross their minds": 0 });
const NOT = "no: they have not set out for anything of the kind";
const APART = "apart, private or no chance to be there in time";
const WITH = "together or within reach in person before it starts, with access to the scene";
const VISIT = "a specific plan to go to this place on this occasion, with access";

const folded = (value) => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const mentions = (line, place) => folded(place) && ` ${folded(line)} `.includes(` ${folded(place)} `);
const intentions = (person) => [...(person.pursuits ?? []), ...(person.plans ?? [])];
const pagesFor = (person, points) => person.diary.filter((entry) => !["skill", "raise", "start", "heard"].includes(entry.kind)).slice(-40).filter((entry) => points.some((point) => point.who.some((who) => entry.who === who || pageTold(entry, 3000).includes(who.split(" ")[0])))).slice(-PAGES);

// A turn can start in term and run through the holidays. A close friend in June
// cannot fetch you from your own home for a surprise in theirs in July.
const reachOf = (point, friends, person, { life, storyNow, from }) => {
  if (!friends.length) return null;
  const date = point.date || from;
  const then = personOnDate({ ...person, people: friends }, life, date, storyNow);
  const present = then.people.filter((one) => !point.elsewhere?.includes(one.name)
    && isAlive(castOf(life, one.name), date, storyNow) && !isLost(life, person, one, date, storyNow)
    && (!person.company || !isFar(life, person, one, date, storyNow)));
  if (!present.length) return null;
  const places = (point.where ?? "").split(/[,，;；]/).filter(folded);
  const town = then.place?.name || then.term?.town || then.town;
  const travelling = then.term?.town && then.place?.name && !mentions(town, then.term.town) && !mentions(then.term.town, town);
  // A recognised address is private even when the friends live in the same town.
  const homes = point.who.map((name) => castOf(life, name)?.play).filter(Boolean);
  const addresses = places.filter((place) => homes.some((home) => folded(place) !== folded(home.town) && mentions(home.lives, place)));
  const otherTown = homes.some((home) => mentions(point.where, home.town) && !mentions(town, home.town));
  const privateHome = addresses.length && !addresses.some((place) => mentions(then.term?.lives || then.lives, place));
  const atAddress = addresses.some((place) => mentions(then.place?.name, place));
  const apart = !atAddress && (travelling || otherTown || privateHome);
  const nearby = apart ? [] : present.filter((one) => !one.far && !one.away && one.at !== "elsewhere").map((one) => one.name);
  // Only an active intention naming the destination can bridge a separation.
  // An old diary entry about the same person or a letter is not a journey.
  const destinations = privateHome ? addresses : places;
  const visits = intentions(person).flatMap((plan, index) => {
    return fitsPlan(planDates(plan, person, life, from, 0), date) && destinations.some((place) => mentions(plan.text, place)) ? [index] : [];
  });
  return nearby.length || visits.length ? { town: sceneLocation(then), nearby, visits } : null;
};

// The points of these days that somebody they are close to is in, and in which they could act.
export const joinable = (points, person, context = {}) => {
  const close = person.people.filter((one) => !one.animal && Math.max(one.feels, one.base ?? 0) >= CLOSE);
  const scores = new Map(close.map((one) => [one.name, person.diary.filter((entry) => entry.who === one.name || entry.lines?.some((line) => line.who === one.name)).length]));
  const weight = (point) => (point.great ? 100 : 0) + (point.who ?? []).reduce((all, name) => all + (scores.get(name) ?? 0), 0);
  const all = points.flatMap((point) => {
    if (point.near === "mine" || point.yearly || !point.opens || point.but?.includes(person.name)) return [];
    // A scheduled route for the player may explicitly exclude everybody
    // taking another route. A shared station or close friendship does not
    // put them on both journeys at the same time.
    if (point.who?.length && points.some(other => ["near", "mine"].includes(other.near) && other.date === point.date
      && (!other.part || !point.part || other.part === point.part)
      && point.who.every(name => other.but?.includes(name)))) return [];
    const reach = reachOf(point, close.filter((one) => point.who?.includes(one.name)), person, context);
    return reach ? [{ ...point, reach }] : [];
  });
  const chosen = new Set([...all].sort((one, other) => weight(other) - weight(one)).slice(0, MOST));
  const selected = all.filter((point) => chosen.has(point));
  const pages = pagesFor(person, selected).length;
  return selected.map(({ reach, ...point }) => ({ ...point, reach: { ...reach, lines: pages + intentions(person).length, visits: reach.visits.map((at) => String(pages + at + 1)) } }));
};
export const buildJoinsRequest = (person, points, { life, country = "", date = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const pages = pagesFor(person, points);
  const moments = points.map((point, index) => {
    const { where, seen } = visibleSetup(life, point);
    const reach = point.reach ? `${name}: ${point.reach.town || "location unspecified"}. Possibly within reach: ${point.reach.nearby.join(", ") || "nobody"}. ` : "";
    return `moment${index + 1}. ${point.date || date}. ${reach}${text(where, 80)}. It comes to ${point.who.join(", ")}. ${text(seen, 260)}`;
  });
  const lines = [
    ...pages.map((entry) => `${entry.date} ${entry.plan ? `${name} set out to: ${text(entry.plan, 200)}. ` : `${text(entry.title, 90)}. `}${text(entry.turned || pageTold({ ...entry, title: "" }, 260).replace(/^\.\s*/, ""), entry.plan ? 140 : 220)}`),
    ...person.pursuits.map((one) => `Begun, and going on: ${text(one.text, 220)}`), ...person.plans.map((plan) => `${plan.day || "Now"} ${name} sets out to: ${text(plan.text, 300)}`),
  ];
  return {
    tool: { name: "submit_there", description: "Who is there.", schema: record(Object.fromEntries(points.map(({ reach }, index) => [`moment${index + 1}`, record({
      access: pick([APART, ...(!reach || reach.nearby.length ? [WITH] : []), ...(reach?.visits.length ? [VISIT] : [])], `Can ${name} actually be there on this date, before this starts? If uncertain choose apart.`),
      // (Asked at once what leads there, it was "Nothing" of a girl who had set out to go along if anybody went.)
      line: pick([NONE, ...(reach && !reach.nearby.length ? reach.visits : lines.map((__, at) => `${at + 1}`))], "A line establishing this very visit, watch or undertaking on this occasion. None for past help or friendship."),
      says: words(0, 200, `What that line says ${name} does or will do about it. Empty if there is none.`),
      // (Asked only what the player had done, it was no five times of five, of a boy whose best friend was the one in danger: 2026-12-26.)
      there: pick([NOT, PLANNED], `Whether ${name} is with them when it comes, by what ${name} has set out to do.`),
      // (Asked only what the player had done, nobody ever thought of a boy whose best friend was the one in danger: 2026-12-26.)
      they: words(8, 200, `Now the others: which of those it comes to is ${name} a friend of, what would that one, or those who go to help that one, think of doing about ${name}, and why.`),
      would: pick(Object.keys(LIKELY), `Whether someone nearby would fetch ${name} in person before the opening. No if private, unexpected, absent or out of reach.`),
    })]))) },
    systemPrompt: [`You know a life-simulation game. Judge each moment separately on its own date. First establish physical access. A shared town, school or friendship does not put ${name} inside somebody else's home or a private meeting. Never invent a trip, invitation or advance warning. A letter or call cannot bring someone there. Only a specific arrangement to be there then can bridge distance. A watch or offer to go along counts for that same undertaking. Friends can fetch ${name} only if within reach and they know to do so before the opening; never use hidden facts as their knowledge.`, worldLine({ person, country, date, rules }), inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: `[How they are with ${name}]\n${person.people.filter((one) => points.some((point) => point.who.includes(one.name))).map((one) => `- ${one.name}: ${feelingWord(one.feels)}.${one.memory?.length ? ` ${one.memory.slice(-2).map((entry) => text(entry.text, 120)).join(" ")}` : ""}`).join("\n") || "Hardly at all"}\n\n[What ${name} has done with them, and sets out to do]\n${lines.map((line, at) => `${at + 1}. ${line}`).join("\n") || "Nothing"}\n\n[What comes to them in these days]\n${moments.join("\n")}\n\nFor each of these moments: which line speaks of that place or matter, what does it say, and is ${name} there with them?`,
  };
};
// The ids of those they are in.
// (Of these, those who are fetched: they are asked along, and do not only happen to be there.)
const withinReach = (moment, reach) => reach ? reach.nearby.length && moment?.access === WITH : !moment?.access || moment.access === WITH;
const setOut = (moment, reach) => {
  if (moment?.there !== PLANNED) return false;
  if (!reach) return withinReach(moment, reach);
  if (!text(moment.says) || !Number.isInteger(Number(moment.line)) || Number(moment.line) < 1 || Number(moment.line) > reach.lines) return false;
  return moment.access === VISIT ? reach.visits.includes(moment.line) : withinReach(moment, reach);
};
export const readFetched = (answer, points, roll = () => 0.5) => points.filter((point, index) => {
  const moment = answer?.[`moment${index + 1}`];
  return moment?.there === NOT && withinReach(moment, point.reach) && roll(point.id) < (LIKELY[moment.would] ?? 0);
}).map((point) => point.id);
export const readJoins = (answer, points, roll) => {
  const fetched = readFetched(answer, points, roll);
  return points.filter((point, index) => setOut(answer?.[`moment${index + 1}`], point.reach) || fetched.includes(point.id)).map((point) => point.id);
};

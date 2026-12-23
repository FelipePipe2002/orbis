/*! Open Historia — one person's days, as a small model is asked for them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personRequest.test.js
//
// Asked in one go for a week of Carlos Gomez, electrician, the 9B had a nuclear
// plant hire him the day he applied, and had him accept. Asked first what each
// plan depends on, how long such a thing takes and what others answer, and only
// then for the story of it, the application was "under way, an interview next
// week" (2026-12-23). So a period is three small questions: judge the plans,
// see which of the news reaches this person at all, tell it. What the player's
// person says, feels or decides beyond their plans is never asked for.
//
// Who they are and what the answers do to them: runtime/person.js. Import-free
// but for that and the calendar.

import { CALLED_UP, FEELS, HOME_COSTS, MOVE_WORDS, NEW_PAY, PAY, SAVINGS, TOUCHES, WENT, canPay, describePerson, planFor, sumNamed } from "../../runtime/person.js";
import { addGameDays, diffGameDays, formatGameDateReadable } from "../../runtime/gameDates.js";

const ALONE = "they can do it alone";
const namedSum = (name) => ({ [`${name} pays the money`]: "pays", [`${name} is given the money`]: "receives", "no money changes hands yet": "neither" });

export const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 400).toLowerCase();
export const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
export const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
export const pick = (values, description) => ({ type: "string", enum: [...values], ...(description ? { description } : {}) });
export const inLanguage = (language) => (language && fold(language) !== "english" ? `Write every text in ${text(language, 40)}.` : "");

export const PERSON_BORN_TASK = "personBorn";
export const PERSON_PLANS_TASK = "personPlans";
export const PERSON_NEWS_TASK = "personNews";
export const PERSON_STORIES_TASK = "personStories";

const NOBODY = "nobody they know";
const SOMEBODY_NEW = "somebody not named above";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// (13 July 2026 was a Monday.)
export const weekdayOf = (date) => { const days = diffGameDays("2026-07-13", date); return days === null || days === undefined ? "" : WEEKDAYS[((days % 7) + 7) % 7]; };
export const dayName = (date) => [weekdayOf(date), formatGameDateReadable(date, "D MMMM") || date].filter(Boolean).join(" ");

// The days of a period as the model picks them: by name while they are few.
const FEW_DAYS = 14;
const daysOf = (from, days) => {
  const count = Math.max(1, Math.round(days));
  if (days < 1) return { schema: pick([dayName(from)]), told: `Today is ${dayName(from)}.`, dateOf: () => from };
  const names = new Map(Array.from({ length: Math.min(count, FEW_DAYS) }, (_, index) => addGameDays(from, index + 1)).map((date) => [dayName(date), date]));
  if (count <= FEW_DAYS) return { schema: pick(names.keys()), told: `The days: ${[...names.keys()].join(", ")}.`, dateOf: (name) => names.get(name) ?? addGameDays(from, count) };
  return {
    schema: { type: "integer", minimum: 1, maximum: count, description: `The day of the period, 1 to ${count}.` },
    told: `The ${count} days from ${dayName(addGameDays(from, 1))}, which is day 1, to ${dayName(addGameDays(from, count))}.`,
    dateOf: (day) => addGameDays(from, Math.max(1, Math.min(count, Number(day) || count))),
  };
};

export const worldLine = ({ country = "", date = "", facts = "", rules = "" }) => [
  `It is ${[weekdayOf(date), formatGameDateReadable(date, "D MMMM YYYY") || date].filter(Boolean).join(", ")}${country ? `, in ${text(country, 80)}` : ""}.`, text(facts, 400), text(rules, 500) ? `This world: ${text(rules, 500)}` : "",
].filter(Boolean).join(" ");

// ---- Somebody is born -------------------------------------------------------------------------

export const buildBornRequest = (person, { country = "", date = "", facts = "", rules = "", language = "", people = 5 } = {}) => ({
  tool: {
    name: "submit_person", description: "Who this person is.",
    schema: record({
      age: { type: "integer", minimum: 1, maximum: 100, description: "Their age, as written if it is." },
      work: words(8, 130, "What they do all day and for whom, in one line."),
      town: words(2, 60, person.town ? "The town they live in, as written." : `The town they live in, a real one of ${text(country, 80) || "their country"}: the one they are said to live or work in.`),
      lives: words(10, 150, "Their home in that town, and with whom."),
      pay: pick(Object.keys(PAY), "Their pay beside that of other people in the country."),
      home_costs: pick(Object.keys(HOME_COSTS), "What the roof over their head costs."),
      savings: pick(Object.keys(SAVINGS), "What they have put by."),
      people: { type: "array", minItems: people, maxItems: people, description: "The people in their life: at home, at work, a friend, somebody difficult. Everybody they are said to know comes first.", items: record({
        name: words(3, 50, "First name and surname, as people there are called."), is: words(3, 60, "Who they are to this person: \"his wife\", \"her foreman\"."),
        wants: words(10, 150, "What they want of this person now. Everyone wants something else."),
        feels: pick(["loves or trusts them", "likes them", "is neutral to them", "is cold to them", "cannot stand them"]),
      }) },
      trouble: words(20, 320, "In one short sentence: one thing in this life that cannot stay as it is."),
    }),
  },
  systemPrompt: [
    "You set up the life of one ordinary person in a life-simulation game, whom a player will live as.", worldLine({ country, date, facts, rules }),
    "Everything fits the time and the place, and what the player wrote stands above everything else. Nobody famous. No sums of money: the game works them out.", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: [`Name: ${person.name}`, person.town ? `Lives in: ${person.town}` : "", `In the player's words: ${person.about || "nothing more was written; an ordinary life."}`].filter(Boolean).join("\n"),
});

// (Asked for "Carlos Gomez", a small model put a "Carlos" among those he knows.)
const isThem = (name, person) => { const own = fold(person.name).split(" "); return fold(name).split(" ").every((word) => own.includes(word)); };
const opening = (value) => value.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
const FEELING = Object.freeze({ "loves or trusts them": 85, "likes them": 66, "is neutral to them": 50, "is cold to them": 28, "cannot stand them": 10 });
export const readBorn = (answer, person) => {
  const people = list(answer?.people).filter((one) => text(one?.name) && !isThem(one.name, person))
    .map((one) => ({ name: text(one.name, 60), is: text(one.is, 80), wants: text(one.wants, 200), feels: FEELING[one.feels] ?? 50 }));
  if (!text(answer?.work) || !people.length) return null;
  return {
    age: Number(answer.age) || 0, work: opening(text(answer.work, 160)), town: person.town || text(answer.town, 80), lives: opening(text(answer.lives, 200)), trouble: opening(text(answer.trouble, 340)), people,
    purse: { pay: answer.pay, home: answer.home_costs, savings: answer.savings },
  };
};

// ---- What comes of what they set out to do --------------------------------------------------------

export const buildPlansRequest = (person, { country = "", from = "", days = 1, facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const when = daysOf(from, days);
  const known = person.people.map((one) => one.name);
  const sizes = canPay(person.money);
  return {
    tool: {
      name: "submit_plans", description: "What comes of each plan, and what is changed after it.",
      schema: record({
        ...Object.fromEntries(person.plans.map((plan, index) => [`plan${index + 1}`, record({
          alone: pick([ALONE, "others must agree"], "Alone: leaving a job, buying what they can pay for, going somewhere, saying something. Nobody can forbid it. Asking, borrowing, being hired and changing somebody's mind need others."),
          depends: words(3, 100, "Who or what it depends on besides them."),
          reach: pick(["easy for them", "hard for them", "out of their reach"]),
          takes: pick(["done these days", "some weeks", "some months", "years"], "How long such a thing takes from beginning to end."),
          comes: words(20, 380, `Of this plan alone, in one or two short sentences: ${plan.day ? `how it goes on ${dayName(plan.day)} itself, with those who are there.` : "what others answer or do about it, and how far it is by the last day."} Never what ${name} feels, answers or decides.`),
          others: pick(["agree", "refuse", "have not answered yet", "nobody was asked"], "What those it depends on said to it."),
          went: pick(Object.keys(WENT), "What they can do alone is done. What is out of their reach is impossible or turned down. What takes longer than these days is under way."),
          day: plan.day ? pick([dayName(plan.day)]) : when.schema,
          who: pick([NOBODY, ...known, SOMEBODY_NEW], "Whom it was mostly done with."),
          feels: pick(Object.keys(FEELS), `How that person feels about ${name} after it.`),
          wants: words(0, 150, "What that person wants of them now, if it is something new. Else empty."),
          ...(sumNamed(plan.text, person.money.unit) ? { sum: pick(Object.keys(namedSum(name)), `What becomes of the sum the plan names by the last day. Who buys, lends or gives, pays.`) } : {
            paid: pick(sizes, `What ${name} really paid for it by the last day. Asking, looking, applying and leaving a job cost nothing.`),
            earned: pick(["nothing", "pocket money", "some days of pay", "some weeks of pay", "some months of pay"], `What it brought ${name} by the last day, beside the usual pay.`),
          }),
        }, `Only about: ${text(plan.text, 200)}`)])),
        after: record({
          work: pick(["the same work", "new work", "no work any more"], "Their work on the last day. New work once somebody has given it to them for certain, or once they have begun to work on their own."),
          work_now: words(0, 130, "The new work, in one line. Else empty."),
          pay: pick(Object.keys(NEW_PAY), "Their usual pay from now on. The same, unless new work or their employer has changed it for certain."),
          home: pick(["the same home", "moved"]), home_now: words(0, 150, "The new home. Else empty."),
          health: pick(MOVE_WORDS), mood: pick(MOVE_WORDS),
          met: words(0, 60, `The first name and surname of somebody not named above, if ${name} will meet them again. Else empty.`), met_is: words(0, 60, "Who that is to them. Else empty."),
        }, `${name} on the last day, by what these plans did.`),
      }),
    },
    systemPrompt: [
      `You are the referee of a life-simulation game. A player is ${name} and says what ${name} sets out to do; you judge what comes of it.`, worldLine({ country, date: from, facts, rules }), describePerson(person),
      `What ${name} can do alone happens when they set out to do it, wise or not: leaving a job, spending money they have, going somewhere, telling somebody something. Then say what it leads to. What needs others depends on them: what is easy succeeds, what is hard may fail, and what is out of an ordinary person's reach does not happen. People have reasons of their own, and say no as often as yes. Things take the time they take: an application is not an interview, and an interview is not a contract. Nobody knows what was not done or said before them.`,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `${when.told} ${name} sets out to:\n${person.plans.map((plan, index) => `${index + 1}. ${planFor(plan, person.money)}`).join("\n")}`,
  };
};

export const readPlans = (answer, person, { from = "", days = 1 } = {}) => {
  const when = daysOf(from, days);
  const known = new Map(person.people.map((one) => [one.name, one.name]));
  const raw = answer?.after ?? {};
  const met = text(raw.met, 60).includes(" ") || text(raw.met_is) ? text(raw.met, 60) : "";
  const plans = person.plans.map((plan, index) => {
    const one = answer?.[`plan${index + 1}`];
    if (!text(one?.comes)) return null;
    // (What takes months is not finished in a week, whatever else was said of it.)
    const early = one.went === "done" && ((one.takes === "some weeks" && days < 7) || (one.takes === "some months" && days < 28) || (one.takes === "years" && days < 300));
    const went = (one.reach === "out of their reach" && one.went === "done") || (one.others === "refuse" && one.went !== "impossible") ? "turned down" : early ? "under way" : one.went in WENT ? one.went : "under way";
    const who = known.get(one.who) ?? (one.who === SOMEBODY_NEW ? met : "");
    return {
      id: plan.id, text: plan.text, date: plan.day || when.dateOf(one.day), comes: text(one.comes, 400), went, who, feels: who ? one.feels : "the same", wants: who ? text(one.wants, 200) : "", paid: one.paid ?? "nothing",
      earned: went === "done" || went === "under way" ? one.earned ?? "nothing" : "nothing", ...(namedSum(person.name)[one.sum] ? { named: namedSum(person.name)[one.sum] } : {}), takes: one.takes,
    };
  });
  if (plans.some((plan) => !plan)) return null;
  const work = raw.work === "new work" && text(raw.work_now) ? "new" : raw.work === "no work any more" ? "lost" : "same";
  return {
    plans,
    after: {
      work, workNow: work === "lost" ? text(raw.work_now, 160) || "Without work" : text(raw.work_now, 160), pay: raw.pay === "the same" ? "" : raw.pay, home: raw.home === "moved" && text(raw.home_now) ? "moved" : "same", homeNow: text(raw.home_now, 200),
      health: raw.health, mood: raw.mood, ...(met ? { met: { name: met, is: text(raw.met_is, 80) || "somebody they met" } } : {}),
    },
  };
};

// ---- Which of the news reaches them ----------------------------------------------------------------

const WAYS = Object.freeze({ no: "not at all", work: "through their own work", town: "through the town they live in", people: "through somebody they know" });
const NEWS_ASKED = 9;

// The news worth asking about: the latest, their own country's first.
export const newsFor = (events, { country = "", since = "", most = NEWS_ASKED } = {}) => {
  const near = fold(country);
  const fresh = list(events).filter((event) => text(event?.title) && (!since || (diffGameDays(since, event.date) ?? 0) >= 0));
  const own = fresh.filter((event) => near && fold(`${event.title} ${event.description}`).includes(near)).slice(-5);
  const rest = fresh.filter((event) => !own.includes(event)).slice(-(most - own.length));
  return fresh.filter((event) => own.includes(event) || rest.includes(event));
};

export const buildNewsRequest = (person, news, { country = "", date = "" } = {}) => ({
  tool: { name: "submit_news", description: "How each piece of news reaches this person.", schema: record(Object.fromEntries(news.map((_, index) => [`news${index + 1}`, pick(Object.values(WAYS))]))) },
  systemPrompt: ["A life-simulation game follows one ordinary person while the world goes on.", worldLine({ country, date }), describePerson(person, { diary: 0 })].join("\n\n"),
  userMessage: `[The news]\n${news.map((event, index) => `${index + 1}. ${text(event.title, 160)}: ${text(event.description, 160)}`).join("\n")}\n\nFor each, how it would reach ${person.name} if they never read a paper. Most news reaches nobody.`,
});

// Those that do, the nearest first.
export const readNews = (answer, news, { days = 1 } = {}) => {
  const order = [WAYS.work, WAYS.people, WAYS.town];
  return news.map((event, index) => ({ event, way: answer?.[`news${index + 1}`] })).filter(({ way }) => order.includes(way))
    .sort((one, other) => order.indexOf(one.way) - order.indexOf(other.way)).slice(0, days < 10 ? 1 : 2);
};

// ---- The telling -------------------------------------------------------------------------------------

export const buildStoriesRequest = (person, { plans = [], acts = [], news = [], atWar = false, season = "", country = "", from = "", days = 1, facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const oneOf = (who) => person.people.find((other) => other.name === who);
  const title = words(8, 90, "A headline from this life, not from a newspaper.");
  const ask = (who, must) => words(must ? 10 : 0, 200, `The question ${who || "somebody"} puts to ${name}, only the words they say, to \"you\"${must ? "" : "; empty when there is none"}.`);
  const told = [];
  const properties = {};
  for (const [index, plan] of plans.entries()) {
    properties[`plan${index + 1}`] = record({ title, story: words(140, 1000, "Three to five sentences: what was done, what others said and did, one true detail of the place, how it stands."), ask: ask(plan.who, false) });
    told.push(`[plan${index + 1}] ${dayName(plan.date)}. ${name} set out to: ${plan.text}\nIt is ${plan.went}. ${plan.comes}`);
  }
  for (const [index, act] of acts.entries()) {
    const one = oneOf(act.who);
    properties[`act${index + 1}`] = record({ title, story: words(120, 900, `Three or four sentences: what ${act.who} does or says to ${name}, and why now.`), ask: ask(act.who, true), wants: words(10, 150, `What ${act.who} wants of ${name} from now on.`), feels: pick(Object.keys(FEELS), `How ${act.who} feels about ${name} after it.`) });
    told.push(`[act${index + 1}] ${dayName(act.date)}. ${act.who}, ${one?.is ?? ""}, ${act.because ? `is let down by ${name}. ${act.because}` : `does something of their own accord that concerns ${name}.`} They want: ${one?.wants || "something of their own"}`);
  }
  for (const [index, piece] of news.entries()) {
    properties[`news${index + 1}`] = record({
      does: pick([...Object.keys(TOUCHES), ...(atWar && person.age >= 17 && person.age <= 50 ? [CALLED_UP] : [])], `What it does to ${name} within these days, for one with this work in this town. Most news is nothing but talk; money comes only from somebody who has a reason to pay ${name}.`),
      title, story: words(120, 800, `Three sentences: how ${name} notices it on an ordinary day, ${piece.way}, and how it does just that.`), mood: pick(MOVE_WORDS) });
    told.push(`[news${index + 1}] ${dayName(piece.date)}. In the news: ${text(piece.event.title, 160)}. ${text(piece.event.description, 260)} It reaches ${name} ${piece.way}.`);
  }
  return {
    tool: { name: "submit_stories", description: "The days as they were.", schema: record(properties) },
    systemPrompt: [
      `You write the diary of a life-simulation game in the third person: plainly, with small true details, and with what people say in their own words. A player is ${name}.`, worldLine({ country, date: from, facts, rules }), describePerson(person, { diary: 0, asks: false }),
      `Of ${name} tell only what they set out to do. Never what ${name} feels, thinks, answers, accepts, refuses or resolves: that is the player's. Others say and do what the facts give them. Stop where ${name} would have to choose. No sums of money. Each story stands on its own, and nobody knows of a plan they had no part in.`, inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `The days, ${dayName(from)} to ${dayName(addGameDays(from, Math.max(0, Math.round(days))) || from)}${season ? ` (${text(season, 60)} So is the weather in every story.)` : ""}:\n\n${told.join("\n\n")}`,
  };
};

// What somebody asks, without "Ana asks:" before it and the marks around it;
// nothing where it is no question, which nobody waits for an answer to.
const spoken = (value) => (!/[?\uFF1F\u061F\u037E]/.test(value ?? "") ? "" : text(value, 260).replace(/^[^:?"“']{2,50}\b(?:asks|says|wonders)\s*:\s*/i, "").replace(/^["“”'‘]+|["“”'’]+$/g, "").trim());

// The plans, acts and news with their stories; a plan without one keeps the
// referee's own words, the others are left out.
export const readStories = (answer, { plans = [], acts = [], news = [] } = {}) => ({
  plans: plans.map((plan, index) => { const one = answer?.[`plan${index + 1}`]; return { ...plan, title: text(one?.title, 140), story: text(one?.story, 900), ask: spoken(one?.ask) }; }),
  acts: acts.map((act, index) => { const one = answer?.[`act${index + 1}`]; return { ...act, title: text(one?.title, 140), story: text(one?.story, 900), ask: spoken(one?.ask), wants: text(one?.wants, 200), feels: one?.feels }; }).filter((act) => act.title && act.story),
  news: news.map((piece, index) => { const one = answer?.[`news${index + 1}`]; return { date: piece.date, title: text(one?.title, 140), story: text(one?.story, 900), does: one?.does, mood: one?.mood }; }).filter((piece) => piece.title && piece.story),
});

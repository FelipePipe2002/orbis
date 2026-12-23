/*! Open Historia — somebody the player lives as © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/person.test.js
//
// "i wanted in the future be able to create a player experience, like be able to
// play a character" (a player, 2026-12-23). A game can be lived as one person:
// `game.country` is then the country they live in, not one they govern, and
// world.person is who they are, what they set out to do, the people they know
// and what has happened to them (docs/playing-a-person.md).
//
// A small model asked for a wage gave one that was years out of date, and
// miscopied a sum it was shown. So it only ever picks words ("about the average
// wage", "days of pay"), and everything about money is worked out here. The
// diary is kept here too, apart from the timeline: what somebody's employer
// said to them is no business of the newspaper's or of the history of the world.
//
// world.person: { name, about, town, ready, age, work, lives, trouble, health,
//   mood, money: { unit, inHand, pay, costs, log }, people, plans, asks, agreed,
//   diary, worldSince, newsSince } — plain data, no React and no AI. Each of the
//   people keeps what was said between them (`talk`); what the two agreed on is
//   in `agreed`, and comes to pass on its day (AI/personTalk.js).

import { almanacFigure } from "./almanac.js";
import { addGameDays, compareGameDates, diffGameDays, parseGameDate } from "./gameDates.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 400).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const mark = (value, fallback) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Math.max(0, Math.min(100, Math.round(Number(value)))) : fallback);
const sum = (value) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);

export const PEOPLE_MOST = 12;
export const PLANS_MOST = 4;
const DIARY_MOST = 150;
const LOG_MOST = 40;
const MEMORY_MOST = 6;
const ASKS_MOST = 5;
const TALK_MOST = 24;
const AGREED_MOST = 6;
// An agreement without a day is spoken of no more after this many.
const AGREED_DAYS = 30;

// How each plan went, as the diary keeps it.
export const WENT = Object.freeze({ done: "done", "under way": "going", "turned down": "refused", impossible: "impossible" });
// "raise": their pay followed prices; "vote": an election, `what` being the party they voted for ("" where they did not).
export const DIARY_KINDS = Object.freeze(["plan", "people", "news", "money", "start", "raise", "vote"]);

// ---- The record ----------------------------------------------------------------------------

const normalizeKnown = (raw) => {
  const name = clean(raw?.name, 60);
  if (!name) return null;
  return {
    name, is: clean(raw.is, 80), wants: clean(raw.wants, 200), feels: mark(raw.feels, 50), since: clean(raw.since, 20), met: clean(raw.met, 20),
    memory: list(raw.memory).map((entry) => ({ date: clean(entry?.date, 20), text: clean(entry?.text, 200) })).filter((entry) => entry.text).slice(-MEMORY_MOST),
    talk: list(raw.talk).map((line) => ({ me: line?.me === true, text: clean(line?.text, 600), date: clean(line?.date, 20) })).filter((line) => line.text).slice(-TALK_MOST),
    // How far today's words have moved them already: talk alone wins nobody over in an afternoon.
    ...(clean(raw.swayed?.date, 20) && sum(raw.swayed?.by) ? { swayed: { date: clean(raw.swayed.date, 20), by: sum(raw.swayed.by) } } : {}),
  };
};
const normalizeEntry = (raw) => {
  const title = clean(raw?.title, 140);
  if (!title) return null;
  return {
    id: clean(raw.id, 80), date: clean(raw.date, 20), round: Math.max(0, sum(raw.round)), kind: DIARY_KINDS.includes(raw.kind) ? raw.kind : "plan", title, text: clean(raw.text, 900),
    ...(clean(raw.plan, 300) ? { plan: clean(raw.plan, 300) } : {}), ...(Object.values(WENT).includes(raw.went) ? { went: raw.went } : {}),
    ...(clean(raw.who, 60) ? { who: clean(raw.who, 60) } : {}), ...(sum(raw.feels) ? { feels: sum(raw.feels) } : {}), ...(sum(raw.money) ? { money: sum(raw.money) } : {}),
    ...(clean(raw.what, 80) ? { what: clean(raw.what, 80) } : {}),
  };
};
const normalizeMoney = (raw) => ({
  unit: clean(raw?.unit, 20) || "$", inHand: sum(raw?.inHand), pay: Math.max(0, sum(raw?.pay)), costs: Math.max(0, sum(raw?.costs)), usual: Math.max(1, sum(raw?.usual) || 800),
  log: list(raw?.log).map((entry) => ({ date: clean(entry?.date, 20), amount: sum(entry?.amount), about: clean(entry?.about, 140) })).filter((entry) => entry.amount && entry.about).slice(-LOG_MOST),
});

export const normalizePerson = (raw) => {
  const name = clean(raw?.name, 60);
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !name) return null;
  const names = new Set();
  return {
    name, about: clean(raw.about, 1200), town: clean(raw.town, 80), ready: raw.ready === true,
    // How far north they live, for the season (null: not known).
    latitude: raw.latitude === null || raw.latitude === undefined || raw.latitude === "" || !Number.isFinite(Number(raw.latitude)) ? null : Math.max(-90, Math.min(90, Number(raw.latitude))),
    // The pay a player typed for themselves, in their own money: 0 where the game works it out.
    typedPay: Math.max(0, sum(raw.typedPay)),
    age: Math.max(0, Math.min(1000, sum(raw.age))), work: clean(raw.work, 160), lives: clean(raw.lives, 200), trouble: clean(raw.trouble, 340),
    health: mark(raw.health, 80), mood: mark(raw.mood, 60), money: normalizeMoney(raw.money),
    people: list(raw.people).map(normalizeKnown).filter((one) => one && !names.has(fold(one.name)) && names.add(fold(one.name))).slice(0, PEOPLE_MOST),
    plans: list(raw.plans).map((plan) => ({ id: clean(plan?.id, 60), text: clean(plan?.text, 300) })).filter((plan) => plan.id && plan.text).slice(0, PLANS_MOST),
    asks: list(raw.asks).map((ask) => ({ who: clean(ask?.who, 60), text: clean(ask?.text, 240), date: clean(ask?.date, 20) })).filter((ask) => ask.who && ask.text).slice(-ASKS_MOST),
    agreed: list(raw.agreed).map((one) => ({ id: clean(one?.id, 60), who: clean(one?.who, 60), text: clean(one?.text, 240), date: clean(one?.date, 20), day: clean(one?.day, 20), broken: one?.broken === true })).filter((one) => one.id && one.who && one.text).slice(-AGREED_MOST),
    diary: list(raw.diary).map(normalizeEntry).filter(Boolean).slice(-DIARY_MOST),
    // Whom they mean to vote for in the election of that day.
    vote: clean(raw.vote?.date, 20) ? { date: clean(raw.vote.date, 20), party: clean(raw.vote.party, 80) } : null,
    worldSince: clean(raw.worldSince, 20), newsSince: clean(raw.newsSince, 20),
  };
};

// Whether the game is one person's life. (Read before a world is normalised, too.)
export const livesAsPerson = (world) => Boolean(clean(world?.person?.name));

// The world of a game begun as somebody: what was typed about them, to be
// filled in when the game is opened. The scenario is not touched.
export const worldWithPerson = (world, { name, about = "", town = "", pay = 0, unit = "" } = {}, { date = "" } = {}) => ({
  ...(world ?? {}),
  person: normalizePerson({ name, about, town, typedPay: pay, money: { unit }, worldSince: date, newsSince: date }),
});

// ---- Money ---------------------------------------------------------------------------------

export const PAY = Object.freeze({
  "far below the average wage": 0.4, "below the average wage": 0.7, "about the average wage": 1, "above the average wage": 1.5, "far above the average wage": 3, "no pay of their own": 0,
});
export const HOME_COSTS = Object.freeze({ "nothing: it is theirs, or somebody else pays": 0, "a quarter of the pay": 0.25, "a third of the pay": 0.33, "half of the pay": 0.45 });
export const SAVINGS = Object.freeze({ "in debt": -2, "next to nothing": 0.2, "some weeks of pay": 0.8, "some months of pay": 4, "years of pay": 30 });
// What somebody spends or earns by a plan, in days of their pay.
export const SIZES = Object.freeze({ nothing: 0, "pocket money": 0.3, "some days of pay": 3, "some weeks of pay": 11, "some months of pay": 66 });
export const NEW_PAY = Object.freeze({ "the same": 1, "much less": 0.6, "a little less": 0.85, "a little more": 1.15, "much more": 1.6 });
// Food, clothes, the bus: what is left of a wage after it was never saved.
const LIVING = 0.45;
// Of a country's product a head, about what an average wage brings home.
const WAGE_SHARE = 0.7;
const HEAD = 12000;
const DAYS_PAID = 22;

const round2 = (value) => { const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1)) - 1); return Math.round(value / size) * size; };

// What an average wage brings home in a month, in dollars, by the country's figures.
export const usualPay = (world, country, date = "") => {
  const sheet = Number(world?.countryStats?.[country]?.economy?.gdpPerCapita);
  const gdp = Number(almanacFigure(world, country, "gdp", date));
  const people = Number(almanacFigure(world, country, "population", date));
  const head = sheet > 0 ? sheet : gdp > 0 && people > 0 ? gdp / people : HEAD;
  return Math.max(1, round2((head * WAGE_SHARE) / 12));
};

// The purse somebody begins with, by the words picked for them. A pay the
// player typed themselves stands, in their own currency.
export const purseOf = ({ pay = "", home = "", savings = "" } = {}, { typed = 0, unit = "", usual = 800 } = {}) => {
  const share = PAY[pay] ?? 1;
  const amount = typed > 0 ? Math.round(typed) : round2(usual * share);
  const average = typed > 0 ? round2(typed / (share || 1)) : usual;
  const base = amount || average * 0.15;
  return normalizeMoney({
    unit: unit || "$", usual: average, pay: amount, costs: amount ? round2(amount * (LIVING + (HOME_COSTS[home] ?? 0.33))) : 0, inHand: round2(base * (SAVINGS[savings] ?? 0.8)), log: [],
  });
};

const dayOf = (money) => (money.pay || money.usual * 0.15) / DAYS_PAID;
export const sizeOf = (money, size) => round2(dayOf(money) * (SIZES[size] ?? 0));
// The sizes somebody can pay for: what they cannot is not offered to the model at all.
export const canPay = (money) => Object.keys(SIZES).filter((size) => sizeOf(money, size) <= Math.max(0, money.inHand));

// A sum the player named in a plan, in the person's own money: "lend Lucho 300,000 pesos".
export const sumNamed = (text, unit) => {
  const mine = clean(unit, 20).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const figure = "(\\d{1,3}(?:[.,\\u00a0 ]\\d{3})+|\\d+)(?![\\d%])";
  const found = new RegExp(`(?:${mine}|[$€£¥])\\s?${figure}`, "iu").exec(text) ?? new RegExp(`${figure}\\s?(?:${mine}|dollars?|pesos?|euros?|pounds?)(?![\\p{L}])`, "iu").exec(text);
  return found ? Number(found[1].replace(/\D/g, "")) || 0 : 0;
};

export const moneyText = (amount, unit) => {
  const value = Math.abs(Math.round(amount)).toLocaleString("en-US");
  const sign = amount < 0 ? "-" : "";
  return /^[\p{L}]/u.test(unit) ? `${sign}${value} ${unit}` : `${sign}${unit}${value}`;
};

const moved = (money, amount, about, date) => (Math.round(amount)
  ? { ...money, inHand: money.inHand + Math.round(amount), log: [...money.log, { date, amount: Math.round(amount), about }].slice(-LOG_MOST) } : money);

// Pay and what living costs, on the first of every month that begins in the days
// that pass. `inflation`, a year in per cent: living follows prices every month,
// pay only once a quarter, so that in between it buys less.
const round3 = (value) => { const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1)) - 2); return Math.round(value / size) * size; };
export const paidThrough = (money, from, to, { inflation = 0 } = {}) => {
  let next = money;
  const yearly = 1 + Math.max(-20, Math.min(2000, Number(inflation) || 0)) / 100;
  const days = Math.max(0, diffGameDays(from, to) ?? 0);
  for (let day = 1; day <= days; day += 1) {
    const date = addGameDays(from, day);
    const { day: first, month } = parseGameDate(date) ?? {};
    if (first !== 1) continue;
    if (yearly !== 1) next = { ...next, costs: next.costs && Math.round(next.costs * yearly ** (1 / 12)), ...(month % 3 === 1 && next.pay ? { pay: round3(next.pay * yearly ** 0.25), usual: round3(next.usual * yearly ** 0.25) } : {}) };
    next = moved(next, next.pay, "Pay", date);
    next = moved(next, -next.costs, "Home, food and bills", date);
  }
  return next;
};

// ---- What the AI is told of them -------------------------------------------------------------

const FEELINGS = [[15, "cannot stand them"], [35, "is cold to them"], [55, "is neutral to them"], [75, "likes them"], [101, "loves or trusts them"]];
export const feelingWord = (feels) => FEELINGS.find(([most]) => feels < most)[1];
const HEALTH = [[20, "gravely ill"], [45, "ill"], [70, "not quite well"], [101, "well"]];
export const healthWord = (value) => HEALTH.find(([most]) => value < most)[1];
const MOODS = [[20, "in despair"], [40, "low"], [60, "so-so"], [80, "in good spirits"], [101, "happy"]];
export const moodWord = (value) => MOODS.find(([most]) => value < most)[1];
export const moneyWord = (money) => {
  const months = money.inHand / Math.max(1, money.pay || money.usual * 0.15);
  return months < 0 ? "in debt" : months < 0.3 ? "next to nothing put by" : months < 1.5 ? "some weeks of pay put by" : months < 12 ? "some months of pay put by" : "years of pay put by";
};

// No sums: a small model copies them wrong.
export const describePerson = (person, { diary = 5, asks = true } = {}) => [
  `[${person.name}]`,
  [person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.lives ? `Home: ${person.lives}` : "", person.town ? `Town: ${person.town}.` : ""].filter(Boolean).join(" "),
  person.about ? `In the player's words: ${clean(person.about, 500)}` : "",
  `Now ${healthWord(person.health)} and ${moodWord(person.mood)}; ${moneyWord(person.money)}.${person.trouble ? ` What weighs on them: ${person.trouble}` : ""}`,
  person.people.length ? `\n[The people ${person.name} knows]\n${person.people.map((one) => `- ${one.name}, ${one.is}: ${feelingWord(one.feels)}. Wants: ${one.wants || "nothing in particular"}${one.memory.length ? ` Remembers: ${one.memory.slice(-2).map((entry) => entry.text).join(" / ")}` : ""}`).join("\n")}` : "",
  asks && person.asks.length ? `\n[Waiting for an answer]\n${person.asks.map((ask) => `- ${ask.who}: ${ask.text}`).join("\n")}` : "",
  person.agreed.length ? `\n[Agreed between them]\n${person.agreed.map((one) => `- With ${one.who}${one.day ? `, for ${one.day}` : ""}: ${one.text}`).join("\n")}` : "",
  diary && person.diary.length ? `\n[Lately]\n${person.diary.filter((entry) => entry.kind !== "money").slice(-diary).map((entry) => `- ${entry.date} ${entry.title}`).join("\n")}` : "",
].filter(Boolean).join("\n");

// A plan as the referee reads it: where it names a sum, whether they have it.
export const planFor = (plan, money) => { const named = sumNamed(plan.text, money.unit); return named ? `${plan.text} (${named <= money.inHand ? "they have the money for it" : "they do not have that much"})` : plan.text; };

// ---- Who acts of their own accord ---------------------------------------------------------------

const hash = (value) => { let state = 2166136261; for (const letter of String(value)) state = Math.imul(state ^ letter.charCodeAt(0), 16777619); state = Math.imul(state ^ (state >>> 15), 2246822507); return ((state ^ (state >>> 13)) >>> 0) / 4294967296; };

// Who of their people does something in the period, and on which of its days:
// the longer they were silent and the stronger they feel, the likelier.
export const whoActs = (person, { days = 1, round = 0, date = "", busy = [] } = {}) => {
  const wanted = days < 1 ? 0 : days < 3 ? (hash(`${round}:any`) < 0.4 * days ? 1 : 0) : days < 14 ? 1 : days < 45 ? 2 : 3;
  const taken = new Set(busy.map(fold));
  return person.people.filter((one) => !taken.has(fold(one.name)))
    .map((one) => {
      const silent = one.since && date ? Math.max(0, Math.min(60, diffGameDays(one.since, date) ?? 30)) : 30;
      return { one, weight: hash(`${round}:${one.name}`) + silent / 60 + Math.abs(one.feels - 50) / 100 };
    })
    .sort((a, b) => b.weight - a.weight).slice(0, wanted)
    .map(({ one }, index) => ({ who: one.name, day: 1 + Math.floor(((index + hash(`${round}:${one.name}:day`)) / Math.max(1, wanted)) * Math.max(1, Math.floor(days))) }));
};

// ---- What a period leaves behind -----------------------------------------------------------------

const MOVES = Object.freeze({ "the same": 0, "much better": 14, better: 6, worse: -6, "much worse": -15 });
export const MOVE_WORDS = Object.freeze(Object.keys(MOVES));
export const FEELS = Object.freeze({ "the same": 0, closer: 7, colder: -8 });

const heard = (people, name, { date = "", feels = 0, text = "", wants = "", says = "" }) => people.map((one) => (fold(one.name) !== fold(name) ? one : {
  ...one, feels: mark(one.feels + feels, one.feels), since: date || one.since, ...(clean(wants) ? { wants: clean(wants, 200) } : {}),
  memory: text ? [...one.memory, { date, text: clean(text, 200) }].slice(-MEMORY_MOST) : one.memory,
  talk: clean(says) ? [...one.talk, { me: false, text: clean(says, 600), date }].slice(-TALK_MOST) : one.talk,
}));

// What a piece of news does to a life it reaches: once, in days of pay; or from
// then on, to what living costs or to what they earn.
export const TOUCHES = Object.freeze({
  "nothing but talk": {}, "it costs them something once": { once: -3 }, "somebody pays them something for it, once": { once: 3 }, "work stops for some days, unpaid": { once: -5 },
  "living gets dearer for them": { costs: 1.04 }, "living gets cheaper for them": { costs: 0.96 }, "their pay is cut": { pay: 0.92 }, "their pay goes up": { pay: 1.06 },
});
export const CALLED_UP = "the army calls them up";

// The person after the days that passed. `lived`: { plans: [{ id, text, date,
// went, who, feels, wants, paid, earned, named, title, story, comes, ask }], acts: [{
// who, date, title, story, ask, wants, feels }], news: [{ date, title, story, does, mood }],
// after: { work, workNow, pay, home, homeNow, costs, health, mood, met } }
// (AI/personRequest.js). Money first: what falls due, then what each plan took.
// `inflation` of the country, for pay and costs in its own money.
export const withDaysLived = (person, lived, { from = "", to = "", round = 0, inflation = 0, country = "" } = {}) => {
  let money = paidThrough(person.money, from, to, { inflation });
  let { people } = person;
  const after = lived?.after ?? {};
  const entries = money.pay !== person.money.pay ? [{ id: `life-${round}-raise`, date: money.log.at(-1)?.date || to, round, kind: "raise", title: "Pay", money: money.pay - person.money.pay }] : [];
  let work = after.work && after.work !== "same" && clean(after.workNow) ? after.workNow : person.work;
  let moodBy = MOVES[after.mood] ?? 0;
  const asks = [...person.asks];
  const asked = (who, text, date) => { if (!clean(text) || !who) return; const at = asks.findIndex((ask) => fold(ask.who) === fold(who)); if (at >= 0) asks.splice(at, 1); asks.push({ who, text, date }); };
  if (after.met?.name && people.length < PEOPLE_MOST && !people.some((one) => fold(one.name) === fold(after.met.name)) && fold(after.met.name) !== fold(person.name)) {
    people = [...people, normalizeKnown({ ...after.met, feels: 50, since: to, met: to })];
  }
  for (const [index, plan] of list(lived?.plans).entries()) {
    // (A sum the plan names is asked about by itself: it is paid, received, or neither.)
    const named = plan.named ? sumNamed(plan.text, money.unit) : 0;
    const none = plan.went === "impossible" || plan.named === "neither" || (named > 0 && plan.went !== "done") || (plan.named === "pays" && named > money.inHand);
    const spent = none || plan.named === "receives" ? 0 : Math.min(Math.max(0, money.inHand), named || sizeOf(money, plan.paid));
    const change = Math.round((none || plan.named === "pays" ? 0 : named || sizeOf(money, plan.earned)) - spent);
    money = moved(money, change, plan.title || plan.text, plan.date);
    const feels = FEELS[plan.feels] ?? 0;
    // (Whoever was waiting for an answer has had one, once something was done with them.)
    if (plan.who) {
      const at = asks.findIndex((ask) => fold(ask.who) === fold(plan.who));
      if (at >= 0) asks.splice(at, 1);
      people = heard(people, plan.who, { date: plan.date, feels, text: plan.comes, wants: plan.wants, says: plan.ask });
      asked(plan.who, plan.ask, plan.date);
    }
    entries.push({ id: `life-${round}-p${index + 1}`, date: plan.date, round, kind: "plan", plan: plan.text, went: WENT[plan.went] ?? "going", title: plan.title || plan.text, text: plan.story || plan.comes, who: plan.who, feels, money: change });
  }
  for (const [index, act] of list(lived?.acts).entries()) {
    const feels = FEELS[act.feels] ?? 0;
    people = heard(people, act.who, { date: act.date, feels, text: act.title, wants: act.wants, says: act.ask });
    asked(act.who, act.ask, act.date);
    entries.push({ id: `life-${round}-a${index + 1}`, date: act.date, round, kind: "people", title: act.title, text: act.story, who: act.who, feels });
  }
  for (const [index, piece] of list(lived?.news).entries()) {
    const does = TOUCHES[piece.does] ?? {};
    const once = does.once ? round2(dayOf(money) * does.once) : 0;
    if (once) money = moved(money, once < 0 ? -Math.min(Math.max(0, money.inHand), -once) : once, piece.title, piece.date);
    const before = money;
    if (does.costs) money = { ...money, costs: Math.round(money.costs * does.costs) };
    if (does.pay && money.pay) money = { ...money, pay: round3(money.pay * does.pay) };
    if (piece.does === CALLED_UP) { work = `Soldier in the army of ${clean(country, 60) || "their country"}`; money = { ...money, pay: round3((money.pay || money.usual) * 0.8) }; }
    moodBy += (MOVES[piece.mood] ?? 0) / 2;
    entries.push({ id: `life-${round}-n${index + 1}`, date: piece.date, round, kind: "news", title: piece.title, text: piece.story, ...(once ? { money: once } : {}), ...(before !== money || once ? { what: piece.does } : {}) });
  }
  if (after.work === "lost") money = { ...money, pay: 0 };
  else if (after.pay && money.pay) money = { ...money, pay: round2(money.pay * (NEW_PAY[after.pay] ?? 1)) };
  else if (after.work === "new" && !money.pay) money = { ...money, pay: round2(money.usual * (NEW_PAY[after.pay] ?? 1)) };
  if (after.home === "moved" && after.costs) money = { ...money, costs: round2(money.costs * (NEW_PAY[after.costs] ?? 1)) };
  const calm = Math.min(1, Math.max(0, diffGameDays(from, to) ?? 0) / 30);
  const drift = (value, usual) => value + (usual - value) * calm * 0.4;
  return normalizePerson({
    ...person, money, people, asks,
    work,
    ...(after.home === "moved" && clean(after.homeNow) ? { lives: after.homeNow } : {}),
    ...(clean(after.town) ? { town: after.town } : {}), ...(clean(after.trouble) ? { trouble: after.trouble } : {}),
    health: mark(drift(person.health, 80) + (MOVES[after.health] ?? 0), person.health), mood: mark(drift(person.mood, 60) + moodBy, person.mood),
    plans: person.plans.filter((plan) => !list(lived?.plans).some((done) => done.id === plan.id)),
    agreed: person.agreed.filter((one) => (one.day ? compareGameDates(one.day, to) > 0 : (diffGameDays(one.date, to) ?? 0) <= AGREED_DAYS)),
    diary: [...person.diary, ...entries.sort((a, b) => compareGameDates(a.date, b.date))],
    ...(lived?.newsRead ? { newsSince: to } : {}),
  });
};

// Whether the rest of the world is due a turn of its own: a week after its last.
export const WORLD_EVERY = 7;
export const worldDue = (person, to) => { const days = diffGameDays(person?.worldSince, to); return days === null || days === undefined || days >= WORLD_EVERY; };

// What the scenario planned for the days since the world's last turn, while only
// this life went on: it happens the day after `from`, when the world moves again.
export const overlooked = (events, person, from) => (!person?.worldSince || !(diffGameDays(person.worldSince, from) > 0) ? events : list(events).map((event) => (
  compareGameDates(event?.date, person.worldSince) > 0 && compareGameDates(event.date, from) <= 0 ? { ...event, date: addGameDays(from, 1) } : event)));

// ---- An election -----------------------------------------------------------------------------------

export const BALLOT_DAYS = 60;
// The election they can vote in: the country's next, once it is near.
export const ballotOf = (world, country, date) => {
  const home = world?.home;
  const day = fold(home?.country) === fold(country) ? clean(home?.election?.date, 20) : "";
  const ahead = day ? diffGameDays(date, day) : null;
  return ahead !== null && ahead !== undefined && ahead > 0 && ahead <= BALLOT_DAYS ? day : "";
};
// Their one vote, once the country has voted (`vote`: homePolitics.js countElection's). It is counted
// among millions, so it is remembered and does not decide.
export const withBallot = (person, vote, { from = "", to = "", round = 0 } = {}) => {
  if (!person || !vote?.winner || !(compareGameDates(vote.date, from) >= 0 && compareGameDates(vote.date, to) <= 0) || person.diary.some((entry) => entry.kind === "vote" && entry.date === vote.date)) return person;
  return normalizePerson({ ...person, vote: null, diary: [...person.diary, { id: `life-${round}-vote`, date: vote.date, round, kind: "vote", title: vote.winner, what: person.vote?.party ?? "", ...(vote.kept ? { went: "done" } : {}) }] });
};

// ---- Talking ---------------------------------------------------------------------------------------
//
// A talk takes no time. What was said is kept with whoever it was said to, how
// they took it counts a little, and what the two agreed on is kept: on its day
// it is one of the plans, or, where the player let it drop, somebody waited in
// vain, and how they take that is told by the AI (livePersonDays).

const SWAY = Object.freeze({ "the same": 0, closer: 3, colder: -5 });
const SWAY_MOST = [-12, 6];

export const agreedDue = (person, to) => person.agreed.filter((one) => one.day && compareGameDates(one.day, to) <= 0);
// (`day`: it is that day's and no other's. Left open, the 9B told of a call the day
// before to say the dance was on, and the dance was never danced, 2026-12-23.)
export const agreedPlan = (one, day = one.day) => ({ id: one.id, day: one.day, text: `Be there on ${day}, as agreed with ${one.who}: ${one.text}` });

// `reply`: { says, feels, remembers, agreed: { text, day }, money: "gives" | "gets" } — whether
// the player's person hands over the sum named in the talk, or is given it.
export const withTalk = (person, { who, said, reply, sum: named = 0, id = "" }, { date = "" } = {}) => {
  let { money } = person;
  const other = person.people.find((one) => fold(one.name) === fold(who));
  if (!other || !clean(reply?.says)) return person;
  const swayed = other.swayed?.date === date ? other.swayed.by : 0;
  const by = Math.max(SWAY_MOST[0], Math.min(SWAY_MOST[1], swayed + (SWAY[reply.feels] ?? 0)));
  const paid = reply.money === "gives" && named > 0 && named <= money.inHand ? -named : reply.money === "gets" ? named : 0;
  if (paid) money = moved(money, paid, other.name, date);
  // (One memory of a day's talk, however long it went on.)
  const memory = clean(reply.remembers) ? [...other.memory.filter((entry) => !(entry.date === date && entry.text.startsWith(TALKED))), { date, text: `${TALKED}${clean(reply.remembers, 180)}` }].slice(-MEMORY_MOST) : other.memory;
  const agreed = clean(reply.agreed?.text) ? [...person.agreed.filter((one) => !(fold(one.who) === fold(who) && one.day === (reply.agreed.day || ""))), { id: id || `agreed-${date}-${person.agreed.length}`, who: other.name, text: reply.agreed.text, date, day: reply.agreed.day || "" }] : person.agreed;
  return normalizePerson({
    ...person, money, agreed, asks: person.asks.filter((ask) => fold(ask.who) !== fold(who)),
    people: person.people.map((one) => (one !== other ? one : {
      ...one, since: date || one.since, feels: one.feels + by - swayed, swayed: { date, by }, memory, talk: [...one.talk, { me: true, text: said, date }, { me: false, text: reply.says, date }],
    })),
  });
};
const TALKED = "They talked: ";

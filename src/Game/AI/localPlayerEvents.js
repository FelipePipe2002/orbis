/*! Open Historia — what the player's orders brought, as a small model tells it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localPlayerEvents.test.js
//
// A small model asked for a whole period's events follows the story that is
// told loudest and forgets the rest. A player ordered the public accounts put
// in order and a plan against inflation; the month brought neither. It told a
// pact's drafting commission for the third time, put the order's id on that,
// and one event in nine was about the player's country (2026-12-23).
//
// So whether an event answers an order is read from its words, not from the id
// on it (`withoutFalseAnswers`), and the orders nothing tells of are a question
// of their own: one event for each, which cannot be left out. Where the
// player's country is still short of its share (playerFocus.js), the same
// question asks what came of what it did before.
import { isCovertOrder } from "../../runtime/courts.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
// "Signed on day 25": the number the date was asked for by, not something a story says.
const withoutDays = (value) => value.replace(/[ ,]*\b(?:on|by) day \d{1,3}\b(?: of the period)?/gi, "").replace(/^[\s,;:]+/, "").replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
const fold = (value) => text(value, 1e6).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export const LOCAL_PLAYER_EVENTS_TASK = "localPlayerEvents";
// As many orders as one request answers; more are asked for in further ones.
export const ORDERS_EACH = 6;
const MOST_ORDERS = 18;
const REFUSED = "blocked or refused";
const DONE = "carried out";
const MOST_AT_HOME = 4;

// A service's reports go only to its government. Even when the player
// gives a public order in the same turn the two writers share no brief.
const confidential = order => {
  const value = order?.text || order?.rawInput || order?.title;
  return !publicRecord(order) || isCovertOrder(order) || Boolean(value && !publicText(value));
};
export const playerEventBatches = (orders, home = 0) => {
  const groups = [[], []];
  for (const order of orders) groups[confidential(order) ? 0 : 1].push(order);
  const batches = groups.flatMap(group => Array.from({ length: Math.ceil(group.length / ORDERS_EACH) },
    (_, index) => group.slice(index * ORDERS_EACH, (index + 1) * ORDERS_EACH)));
  // Home stories share the last public request, never a classified one.
  if (!groups[1].length && home) batches.push([]);
  return batches;
};

// ---- Which orders the events answer ---------------------------------------------------

// Words any order and any event may have.
const COMMON = new Set("about after against align allow also among argue around based because become been before being between bring build chang comin conti count creat curre devel effec ensur estab first focus from future further gover great group have impro inclu incre initi intro known large launc major makin membe minis more nation natio need order other over people plan polic presi progr propo provi relat seaso secur shoul since some start state stren stron suppo syste than that their them then there these they this those throu time toward under until upon using well were what when where which while will with within without work would".split(" ").map((word) => word.slice(0, 5)));
const wordsOf = (value) => new Set(fold(value).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 4).map((word) => word.slice(0, 5)).filter((word) => !COMMON.has(word)));
const orderText = (order) => `${text(order?.title, 300)} ${text(order?.text || order?.rawInput, 1200)}`;

// Whether an event tells of an order: it has the order's own words, more of
// them the more the order says. `leaveOut`: names every event has.
export const tellsOfOrder = (event, order, { leaveOut = [] } = {}) => {
  const names = wordsOf(leaveOut.join(" "));
  const wanted = [...wordsOf(orderText(order))].filter((word) => !names.has(word));
  if (!wanted.length) return true;
  const told = wordsOf(`${event?.title} ${event?.description}`);
  return wanted.filter((word) => told.has(word)).length >= Math.min(wanted.length, 4, Math.max(2, Math.ceil(wanted.length * 0.3)));
};

// Whether an event's headline is an order's own story, whatever ids it has: two
// of the order's words in the headline itself.
export const headlinesOrder = (event, order, { leaveOut = [] } = {}) => {
  const names = wordsOf(leaveOut.join(" "));
  const said = wordsOf(event?.title);
  return [...wordsOf(orderText(order))].filter((word) => !names.has(word) && said.has(word)).length >= 2;
};

// The events without the ids of orders they do not tell of. An id of no order
// here stays as it is: another check's business.
export const withoutFalseAnswers = (events, orders, options = {}) => {
  const byId = new Map(list(orders).map((order) => [order.id, order]));
  const taken = [];
  const kept = list(events).map((event) => {
    const ids = list(event?.impacts?.actionIds);
    const right = ids.filter((id) => !byId.has(id) || tellsOfOrder(event, byId.get(id), options));
    if (right.length === ids.length) return event;
    taken.push(`${text(event.title, 110)}: ${ids.filter((id) => !right.includes(id)).map((id) => text(byId.get(id).title, 80)).join("; ")}`);
    return { ...event, impacts: { ...event.impacts, actionIds: right } };
  });
  return { events: kept, taken };
};

export const ordersUnanswered = (events, orders) => {
  const answered = new Set(list(events).flatMap((event) => list(event?.impacts?.actionIds)));
  return list(orders).filter((order) => !answered.has(order.id)).slice(0, MOST_ORDERS);
};

// The simulation can give the very same order two accounts: first the
// general event, then a separately worded report for the player. Neither
// the position of an event in a list nor a figure from another order is
// evidence for a change. Compare the numbers as written, without doing
// arithmetic on an order or interpreting dates as opening times.
const CLOCK = /(?<![\w:])(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*[ap]\.?m\.?)?|(?:0?[1-9]|1[0-2])\s*[ap]\.?m\.?)(?!\w)/gi;
// Compare times of day, including equivalent 12- and 24-hour spellings.
const times = value => (value.match(CLOCK) ?? []).flatMap(time => {
  const [h, m = "0"] = time.match(/\d+/g);
  const period = time.match(/[ap]/i)?.[0].toLowerCase();
  if (period && (+h < 1 || +h > 12)) return [];
  const hour = period ? Number(h) % 12 + (period === "p" ? 12 : 0) : Number(h);
  return [hour * 60 + Number(m)];
});
const needsHours = value => times(value).length > 0 || /\b(?:timetables?|(?:opening|closing|operating|service|business|actual|exact) hours|(?:departure|arrival|opening|closing|clock) times?)\b/i.test(value);
const hoursGiven = (order, said) => {
  if (!needsHours(order)) return true;
  const shown = times(said);
  return shown.length > 0 && times(order).every(time => shown.includes(time));
};
const amounts = value => value.match(/[+−-]?\p{N}+(?:[.:,]\p{N}+)*%?/gu) ?? [];
const hasAll = (values, expected) => expected.every(value => values.includes(value));
// A sum spent and the size of the workforce can both concern one order.
// Prefer the general account only with a shared unit, a figure from the
// order itself, or a clock time in an actual schedule.
const conflictingResult = (asked, first, second) => {
  const earlier = amounts(first), later = amounts(second);
  if (!earlier.length || !hoursGiven(asked, first)) return false;
  if (!hasAll(earlier, amounts(asked).filter(value => later.includes(value)))) return false;
  if (needsHours(asked) && times(first).join("|") !== times(second).join("|")) return true;
  if (hasAll(later, earlier)) return false;
  const units = value => [...fold(value).matchAll(/\p{N}\s+(\p{L}{3,})/gu)].map(match => match[1]);
  return amounts(asked).some(value => earlier.includes(value)) || units(first).some(unit => units(second).includes(unit));
};

// Save a quantified ruling as the normal event digest, too. That is what
// a later turn sees when this period leaves the full history. Where the
// prose changes it or leaves it out, the ruling itself is the account.
const orderAccount = (order, entry, title, description) => {
  const asked = publicText(order.text || order.rawInput || order.title);
  let result = withoutDays(text(publicText(entry.in_force), 200));
  if (entry.outcome === DONE && needsHours(asked)) {
    if (!hoursGiven(asked, result)) {
      if (times(result).length || !hoursGiven(asked, description)) return null;
      // Some answers put the times in the story only.
      result = description;
    }
  }
  const stated = amounts(result);
  if (!stated.length) return { title, description };
  const digest = result.length <= 140 ? { digest: result } : {};
  if (!hasAll(stated, amounts(title)) || !hasAll(times(result), times(title))) title = text(result, 110);
  if (amounts(description).join("|") !== stated.join("|") || times(description).join("|") !== times(result).join("|")) {
    const prose = description.split(/(?<=[.!?])\s+/).filter(sentence => !amounts(sentence).length);
    description = [result.replace(/([^.!?])$/, "$1."), ...prose].join(" ");
  }
  return { title, description, ...digest };
};

// A public order's own report normally wins. If it contradicts an earlier
// account of this same order, keep the first account's figures and words
// together. Keep the order report's native effects and date. Never rescue
// guesses about other orders, private reports or a result that was refused.
export const reconcilePlayerEvents = (general, reports, { orders = [], outcomes = {}, leaveOut = [], pastOf = () => [], noteOf = () => "" } = {}) => {
  const matched = new Map();
  const answered = new Set(reports.flatMap(own => list(own.impacts?.actionIds)));
  const others = general.filter(event => {
    const ids = list(event?.impacts?.actionIds);
    const answers = orders.filter(order => answered.has(order.id)
      && (ids.includes(order.id) || headlinesOrder(event, order, { leaveOut })));
    if (!answers.length) return true;
    if (answers.length === 1 && (!ids.length || (ids.length === 1 && ids[0] === answers[0].id))) {
      const id = answers[0].id;
      matched.set(id, matched.has(id) ? null : event);
    }
    return false;
  });
  const beside = reports.map(report => {
    const ids = list(report.impacts?.actionIds);
    const id = ids[0], first = matched.get(id);
    if (ids.length !== 1 || !first || !publicRecord(first) || !publicRecord(report) || (outcomes[id] && outcomes[id] !== "done")) return report;
    const order = orders.find(entry => entry.id === id);
    if (confidential(order) || !tellsOfOrder(first, order, { leaveOut })) return report;
    const title = text(publicText(first.title), 110), description = withoutDays(text(publicText(first.description), 1000));
    const asked = publicText(order.text || order.rawInput || order.title);
    if (!title || !description || !conflictingResult(asked, description, report.description)) return report;
    if (!publicationCheck([order], pastOf, noteOf)([title, description])) return report;
    const { digest, ...rest } = report;
    return { ...rest, title, description, ...(description.length <= 140 ? { digest: description } : {}) };
  });
  return { others, beside };
};

// Results already point to their published event. Put the most recent
// relevant one first even if the vector reader missed it or timed out.
// Keep the original line until publicationCheck has seen any withheld text.
export const pastForOrder = (order, nearest, { actions = [], events = [], player = "" } = {}) => {
  const answered = new Set(list(actions).filter(action => action?.status === "resolved" && action.result?.eventId
    && (!action.ownerCode || action.ownerCode === player) && !confidential(action)).map(action => action.result.eventId));
  if (!answered.size) return nearest;
  const result = list(events).findLast(event => answered.has(event?.id) && publicRecord(event) && amounts(publicText(event.description)).length
    && tellsOfOrder({ title: publicText(event.title), description: publicText(event.description) }, order, { leaveOut: [player] }));
  if (!result) return nearest;
  const line = text(result.date, 20) + ", " + text(result.title, 200) + ". " + text(result.description, 2000);
  return [...new Set([line, ...nearest])].slice(0, 2);
};

// ---- What else to tell of the player's country ------------------------------------------

// How many more, for the country to have its share of `total` events.
export const homeEventsWanted = ({ total = 0, share = 40, have = 0 } = {}) =>
  Math.max(0, Math.min(MOST_AT_HOME, Math.ceil((total * share) / 100) - have));

// What an event at home may follow from: what the player did in the last few
// turns, the newest first, and what the country has under way.
export const homeSources = ({ actions = [], projects = [], institutions = [], round = 0, rounds = 3, most = 10 } = {}) => {
  const seen = new Set();
  const once = (label) => { const key = fold(label); if (!key || seen.has(key)) return false; seen.add(key); return true; };
  const orders = list(actions).filter((action) => action?.status === "resolved" && !confidential(action) && action.kind !== "chat" && Number(action.resolvedRound) > Number(round) - rounds)
    .sort((one, other) => Number(other.resolvedRound) - Number(one.resolvedRound)).map((action) => text(publicText(action.title), 100)).filter(once).slice(0, most - 2);
  return [
    ...orders,
    ...list(projects).map((name) => text(publicText(name), 100)).filter(once).slice(0, 2),
    // A pact is told of enough as it is: only where little else was done.
    ...(orders.length < 3 ? list(institutions) : []).map((name) => text(publicText(name), 100)).filter(once).slice(0, 2),
  ].slice(0, most);
};

const SIDES = Object.freeze({
  "it works: who is better off": "Economy", "it goes wrong: a delay, a cost, a fault": "Economy", "people take to the streets or strike": "Politics",
  "a vote, a court or a resignation": "Politics", "another country reacts": "Diplomacy", "a company invests or closes": "Economy",
});
// As the model says it, and as the order keeps it (runtime/orderResults.js).
const HOW_IT_WENT = Object.freeze({ [DONE]: "done", "carried out in part": "part", "begun: its first measures are in force": "begun", [REFUSED]: "refused" });
const OUTCOMES = Object.keys(HOW_IT_WENT);
// How long a thing takes, asked before how it went: a highway of 300 kilometres
// was open to traffic five days after it was ordered (2026-12-23). The answer is
// the model's own; an outcome that contradicts it gives way (outcomesOf).
const TAKES = Object.freeze({ "done as soon as it is ordered": 0, "some weeks": 25, "several months": 120, "a year or longer": 365 });

// ---- What an order does on the map -------------------------------------------------------
//
// Two things only an order's own event can carry: a formation moved or raised
// (impacts.unitOps), and an agent sent abroad or called home (impacts.spyOps).
// Asked where the order's words are about them; a language whose words are not
// known is asked every time.
const FORCES = /\b(?:brigades?|regiments?|battalions?|divisions?|squadrons?|fleets?|flotillas?|troops|army|navy|warships?|frigates?|submarines?|aircraft|fighters?|garrisons?|units?|patrol\w*|station(?:ed|ing)?|redeploy\w*|marines?|infantry|tanks?|exercises?)\b/i;
const AGENTS = /\b(?:sp(?:y|ies)|agents?|infiltrat\w*|espionage|undercover|intelligence officer|mole)\b/i;
const NEW_UNIT = "a new one";
const UNIT_KINDS = ["infantry", "armor", "artillery", "naval", "air", "garrison"];
const about = (words, order, language) => (Boolean(language) && fold(language) !== "english") || words.test(orderText(order));
const forcesSchema = (units) => record({
  does: { type: "string", enum: ["nothing", "moves", "raised"], description: "Whether this order moves a formation of the country's, or raises a new one that is ready within the period. nothing for one that is still being built or called up." },
  unit: { type: "string", enum: [NEW_UNIT, ...units] },
  name: { type: "string", maxLength: 60, description: "A new one's name, as armies there name theirs." }, kind: { type: "string", enum: UNIT_KINDS },
  made_of: { type: "string", maxLength: 80, description: "What a new one is made of: \"3 infantry battalions, 1 artillery battery\"." },
  city: { type: "string", maxLength: 60, description: "The city it goes to or is raised in." },
});
const agentSchema = () => record({ does: { type: "string", enum: ["nothing", "goes there", "comes home"] }, country: { type: "string", maxLength: 60, description: "The country it is about, by its full name." } });
const mapOps = (entry, { player, units }) => {
  const { forces, agent } = entry ?? {};
  const city = text(forces?.city, 60);
  const at = city ? { at: `city: ${city}` } : null;
  const unitOps = !at ? [] : forces.does === "moves" && units.includes(forces.unit) ? [{ op: "move", unitId: forces.unit, ...at }]
    : forces.does === "raised" && text(forces.name) ? [{ op: "spawn", unit: { name: text(forces.name, 60), type: UNIT_KINDS.includes(forces.kind) ? forces.kind : "infantry", ownerCode: player, strength: 100, composition: text(forces.made_of, 80) || `1 ${forces.kind} formation`, ...at } }] : [];
  const target = text(agent?.country, 60);
  const spyOps = target && fold(target) !== fold(player) && agent.does !== "nothing" ? [{ op: agent.does === "comes home" ? "recall" : "deploy", target }] : [];
  return { ...(unitOps.length ? { unitOps } : {}), ...(spyOps.length ? { spyOps } : {}) };
};

// ---- The question -------------------------------------------------------------------------

const eventFields = (days, headline) => ({
  day: { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)), description: "The day of the period it happens on, 1 for the first." },
  title: { type: "string", minLength: 10, maxLength: 110, description: headline },
  description: { type: "string", minLength: 160, maxLength: 1000, description: "The story under it, four or five sentences: which body did what, with a figure, a place or a name of a law; who gained and who lost by it; how it stands at the end. No dates and no numbers of days: the date is shown beside it." },
});
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });

// `unfinished`: ids of orders the game knows not to be fulfilled yet. `pastOf(order)`: [text], the earlier events it has to do with
// (told to publish the evidence of a hidden tariff, whoever wrote of it did not know which, 2026-12-24).
export const buildLocalPlayerEventsRequest = ({ orders = [], home = 0, sources = [], told = [], player = "", state = "", war = "", isOwnToGive = () => false, unfinished = [], noteOf = () => "", pastOf = () => [], units = [], days = 30, from = "", to = "", language = "", rules = "" } = {}) => {
  const country = text(player, 80) || "the player's country";
  const restricted = orders.length > 0 && orders.every(confidential);
  const words = restricted ? text : (value, max) => text(publicText(value), max);
  sources = sources.map(source => publicText(source)).filter(Boolean);
  const asked = !restricted && sources.length ? home : 0;
  let hasHistory = false;
  const briefs = orders.map(order => {
    if (!restricted && confidential(order)) return "Handled in a separate report.";
    const note = words(noteOf(order), 600);
    const past = list(pastOf(order)).map(entry => publicText(entry)).filter(Boolean);
    if (past.length) hasHistory = true;
    const quotes = past.map(line => `\n   Before it, and known: ${text(line, 700)}`).join("");
    return words(order.text || order.rawInput || order.title, 1200) + (note ? ` (${note})` : "") + quotes;
  });
  const properties = {
    ...Object.fromEntries(orders.map((order, index) => [`order${index + 1}`, record({
      takes: { type: "string", enum: Object.keys(TAKES), description: "How long such a thing takes in the real world, from the order to the last stone." },
      // What it can do itself nobody blocks: a player who ordered a war was told that their parliament had voted it down.
      outcome: { type: "string", enum: OUTCOMES.filter((how) => (how !== REFUSED || !isOwnToGive(order)) && (how !== DONE || !unfinished.includes(order.id))), description: "How it went, as such a thing really would. What takes longer than the period is begun, never carried out." },
      // Named first, so that the story has something to tell of.
      in_force: { type: "string", minLength: 15, maxLength: 200, description: "What exists or is in force when the period ends that was not there before: the measure, the law, the sum. Of a thing that takes longer than the period, how far it is by then and when it should be ready. Not a draft, a proposal or a review. Refused: what stands in its way." },
      ...eventFields(days, "The headline: what was done about this very order, in words of the order."),
      ...(about(FORCES, order, language) ? { forces: forcesSchema(units) } : {}),
      ...(about(AGENTS, order, language) ? { agent: agentSchema() } : {}),
    }, `The outcome of order ${index + 1}.`)])),
    ...Object.fromEntries(Array.from({ length: asked }, (_, index) => [`home${index + 1}`, record({
      follows: { type: "string", enum: [...sources], description: "Which earlier decision or matter it follows from. Each time another." },
      side: { type: "string", enum: Object.keys(SIDES), description: "What it shows of it. Each time another." },
      ...eventFields(days, `The headline: what happened now, and to whom. Not the decision itself, which is old news.`),
    })])),
  };
  return {
    tool: { name: "submit_player_events", description: `What happened in ${country}.`, schema: record(properties) },
    systemPrompt: [
      `You write what happens in ${country}, the country a player governs in an alternate-history strategy game.`,
      restricted ? "Write a private report to this government. No other government knows what its service learned."
        : "Every field is public, including the headline and what is in force. Use the published figures and facts. Omit confidential material entirely, even in a denial or aside.",
      orders.length ? "Give the final quantities in digits in in_force. Apply corrections once. The headline and story must agree with that result. For a timetable give the actual clock times in HH:MM in both the result and the story, keeping all hours specified by the player." : "",
      orders.length ? "The player gave the orders below. Each gets its own event: what the government did about it in this period, and what came of it. An order with several parts: what became of each. A plan that was ordered is drawn up and in force by the end of the period: say its two or three measures. Most orders are carried out; what is costly or needs others' consent meets resistance, and one that needs years only begins. Nothing is left waiting for a vote or a review: it has been held, and went one way or the other." : "",
      asked ? "The events called home follow from what the player decided before: the decision is made, and now it has effects on somebody." : "",
      "Every event changes something. Not a debate, a visit, a statement, a review, or \"markets react\". Real places and institutions; people only by their office (\"the economy minister\"), with no name but those given below. The figures below are for you: write what they mean, never an index.",
      orders.length ? "What a government can do itself is carried out when it orders it: to declare a war, to call up reservists, to move an army over a border. No parliament, court or ministry stops it. How the fighting goes is not its to say: tell only what the account of the war below says of it, and where there is none, that the troops have set out, with no town taken and no battle won or lost." : "",
      war ? `[The war in this period, as it was fought]\n${words(war, 3500)}` : "",
      state ? `[${country} now]\n${words(state, 1200)}` : "",
      `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
      words(rules, 600) ? `This world: ${words(rules, 600)}` : "",
      language && fold(language) !== "english" ? `Write in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      briefs.length ? `[Orders]\n${briefs.map((brief, index) => `order${index + 1}. ${brief}`).join("\n")}` : "",
      hasHistory ? "What was before is over and is not told again: the event goes on from it, with its public names, places and figures, where the order is about them." : "",
      told.length ? `[Written already for this period: do not tell these again]\n${told.slice(0, 16).map((title) => `- ${text(publicText(title), 110)}`).join("\n")}` : "",
      `Write ${[orders.length ? `the outcome of ${orders.length === 1 ? "the order" : `each of the ${orders.length} orders`}` : "", asked ? `${asked} event${asked === 1 ? "" : "s"} at home` : ""].filter(Boolean).join(", and ")}.`,
    ].filter(Boolean).join("\n\n"),
  };
};

// { [order id]: how it went }, for those the answer tells of.
export const outcomesOf = (answer, orders, { days = Infinity, events } = {}) => Object.fromEntries(list(orders).flatMap((order, index) => {
  // A rejected report is no outcome. Its order stays open for another attempt.
  if (events && !events.some(event => list(event.impacts?.actionIds).includes(order.id))) return [];
  const said = answer?.[`order${index + 1}`];
  const how = HOW_IT_WENT[said?.outcome];
  return how ? [[order.id, how === "done" && TAKES[said.takes] > days ? "begun" : how]] : [];
}));

// A second check before publishing. A draft may repeat an identifier
// without its label. A name or figure also in the public record is usable.
const publicationCheck = (orders, pastOf, noteOf) => {
  const words = line => fold(line).match(/[\p{L}\p{N}]+/gu) ?? [];
  const withheld = new Set();
  const released = new Set();
  // Only distinctive values. Ordinary prose in a private note ("with",
  // "only", "open") must not cancel an otherwise sound public notice.
  const protect = note => {
    const terms = note.match(/[\p{L}\p{N}]+/gu) ?? [];
    for (const term of terms) {
      if (terms.length === 1 || /\p{N}/u.test(term) || (term.length > 1 && /\p{Lu}/u.test(term))) withheld.add(fold(term));
    }
  };
  for (const order of orders.filter(order => !confidential(order))) {
    for (const source of [order.text || order.rawInput || order.title, noteOf(order), ...list(pastOf(order))]) {
      for (const word of words(publicText(source, protect))) released.add(word);
    }
  }
  for (const word of released) withheld.delete(word);
  return fields => !withheld.size || fields.every(field => !words(field).some(word => withheld.has(word)));
};

// The answer as events of the skip. `dateOf(day)`: the date of that day of the
// period; `toldBefore(title)`: whether it is a story already told, which only
// matters where no order is owed the event.
export const readLocalPlayerEvents = (answer, { orders = [], player = "", units = [], dateOf, pastOf = () => [], noteOf = () => "", toldBefore = () => false } = {}) => {
  const publicOnly = publicationCheck(orders, pastOf, noteOf);
  const seen = new Set();
  const eventOf = (entry, extra, order) => {
    const restricted = order && confidential(order);
    const title = text(restricted ? entry?.title : publicText(entry?.title), 110);
    const description = withoutDays(text(restricted ? entry?.description : publicText(entry?.description), 1000));
    if (restricted && !player) return [];
    if (!restricted && !publicOnly([title, description, entry?.in_force])) return [];
    if (!title || !description) return [];
    const account = order && !restricted ? orderAccount(order, entry, title, description) : { title, description };
    if (!account || seen.has(fold(account.title))) return [];
    seen.add(fold(account.title));
    return [{ date: dateOf(Number(entry.day) || 1), ...account, importance: "minor", kind: "world", places: [`country: ${text(player, 60)}`], impacts: {}, playerRelated: true, ...(restricted ? { audience: [player] } : {}), ...extra }];
  };
  const answered = orders.flatMap((order, index) => {
    const entry = answer?.[`order${index + 1}`];
    const impacts = { actionIds: [order.id], ...mapOps(entry, { player: text(player, 60), units }) };
    return eventOf(entry, { impacts }, order);
  });
  const followed = new Set();
  const atHome = Object.keys(answer ?? {}).filter((key) => /^home\d+$/.test(key)).flatMap((key) => {
    const entry = answer[key];
    if (toldBefore(text(entry?.title, 110)) || followed.has(`${entry?.follows} ${entry?.side}`)) return [];
    followed.add(`${entry?.follows} ${entry?.side}`);
    return eventOf(entry, SIDES[entry?.side] ? { tags: [SIDES[entry.side]] } : {});
  });
  return [...answered, ...atHome];
};

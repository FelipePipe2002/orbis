/*! Open Historia — who took over a country in the events of a turn, as a small model is asked © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/leaders.test.js
//
// Asked among the figures, the parties and the elections of a turn whether an event
// changed who governs, Qwen3.5 9B marked "Andy Burnham Assumes Office as UK Prime
// Minister" as changing nothing (localHomeAffairs.js). On its own, with the names of
// those who govern before it, the question is a short one: who is out, who is in.
// Then, of whoever is in: what they want, and what they think of the player.

import { FEELS } from "../../runtime/courts.js";
import { HOW, samePerson } from "../../runtime/leaders.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e5).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const strict = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
export const LEADERS_TASK = "leaders";
export const CHANGES_MOST = 4;

//   events      those of the turn
//   countries   [{ name, leader, government }]: those they name, the ones who govern them
export const buildLeadersRequest = (events, countries, { date = "" } = {}) => ({
  tool: {
    name: "submit_changes", description: "Who took over a country.",
    schema: strict({
      changes: {
        type: "array", maxItems: CHANGES_MOST, description: "One entry for each country that somebody else governs since one of these events, or has now been chosen to govern from a later day. Empty when there is none, as in most weeks.",
        items: strict({
          event: { type: "integer", minimum: 1, maximum: events.length, description: "The number of the event that says so." },
          country: { type: "string", enum: countries.map(({ name }) => text(name, 80)) },
          out: words(1, 80, "Who governed it until then: the name in the list."),
          in: words(3, 80, "Who governs it from now on: the full name, as the event writes it."),
          how: { type: "string", enum: Object.values(HOW) },
          from: words(10, 10, "The day they take office, as YYYY-MM-DD: the day of the event, unless it names a later one."),
        }),
      },
    }),
  },
  systemPrompt: [
    "You keep the list of who governs each country of the world. You are given the news of a time, and say where the one in the list has been replaced by somebody else.",
    "Only what is settled counts: the new one has taken office, been sworn in, seized power, been handed it, or won the election that gives it. Not an election still to come or being campaigned for, a candidate, a call to resign, a threat, a visit, or a new minister, party leader, general or governor. Not one who is only confirmed in office or elected again. Nor a head of state who only represents, where another in the list governs.",
    `Who governs, before these events:\n${countries.map((one) => `- ${text(one.name, 80)}: ${text(one.leader, 80) || "not known"}${text(one.government) ? ` (${text(one.government, 60)})` : ""}`).join("\n")}`,
    date ? `The day is ${text(date, 20)}.` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: events.map((event, index) => `${index + 1}. ${text(event.date, 20)} ${text(event.title, 160)}\n${text(event.description, 320)}`).join("\n"),
});

// [{ country, name, was, how, event, from }], those the news bears out: somebody it names, who did not govern before.
const NOBODY = /^(?:tbd|unknown|unnamed|none|n\/a|not known|a |an |the |new )|[[\]<>]/i;
export const readLeaders = (answer, events, countries) => {
  const seen = new Set();
  return list(answer?.changes).flatMap((change) => {
    const event = events[Number(change?.event) - 1];
    const country = countries.find(({ name }) => text(name, 80) === text(change?.country, 80));
    const name = text(change?.in, 80);
    if (!event || !country || !name || NOBODY.test(name) || seen.has(country.name) || samePerson(name, country.leader)) return [];
    const said = fold(`${event.title} ${event.description}`);
    if (!said.includes(fold(name).split(/\s+/).at(-1))) return [];
    seen.add(country.name);
    const day = /^-?\d{4}-\d{2}-\d{2}$/.test(text(change.from)) ? text(change.from) : "";
    return [{ country: country.name, name, was: text(country.leader, 80), how: Object.keys(HOW).find((key) => HOW[key] === change.how) ?? "", event, from: day > text(event.date, 20) ? day : text(event.date, 20) }];
  });
};

// ---- and who they are -------------------------------------------------------------

//   changes   readLeaders', each with { wants, sees, relation, parties: [name] } of the country before
export const buildNewLeadersRequest = (changes, { player = "", language = "", rules = "" } = {}) => {
  const you = text(player, 60);
  return {
    tool: {
      name: "submit_leaders", description: "What each new leader is about.",
      schema: strict(Object.fromEntries(changes.map((change, index) => [`leader${index + 1}`, strict({
        ...(list(change.parties).length ? { party: { type: "string", enum: [...change.parties.map((party) => text(party, 80)), "none of these"], description: "The party that governs under this leader." } } : {}),
        ...(["coup", "installed", "acting"].includes(change.how) ? { form: words(4, 60, "What the government is called from now on, in a few words, such as Military junta.") } : {}),
        wants: words(20, 180, `What this leader wants most in the next years for the country, by what the country is and where it lies: from its neighbours, its rivals, its allies or its own people. ${you} is not named here.`),
        fears: words(15, 180, `What this leader fears most, for the country or for the office. ${you} is not named here either.`),
        sees: words(25, 220, `How this leader speaks of ${you} among friends, in one sentence that names ${you}: what they make of its government and what they expect of it.`),
        feels: { type: "string", enum: Object.keys(FEELS), description: `Towards ${you}, beside the one before.` },
      }, `${text(change.name, 80)} of ${text(change.country, 80)}`)]))),
    },
    systemPrompt: [
      "You are the new leaders of countries in an alternate-history strategy game. Each has a mind of their own: they look after their country and their office, and do some things otherwise than the one before, without turning everything round.",
      `Their aims come from their own country and its part of the world. Only the last two answers are about ${you}, which the player governs: for most of them one country among many, often far away. Say what they make of it by what is written here.`,
      text(rules, 400) ? `This world: ${text(rules, 400)}` : "", language && fold(language) !== "english" ? `Write in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: changes.map((change, index) => [
      `[leader${index + 1}] ${text(change.name, 80)} ${HOW[change.how] ?? "governs"} in ${text(change.country, 80)}${change.was ? `, in the place of ${text(change.was, 80)}` : ""}.`,
      `${text(change.event?.title, 160)}\n${text(change.event?.description, 600)}`,
      change.wants ? `The one before wanted: ${text(change.wants, 180)}` : "", change.sees ? `And of ${you}: ${text(change.sees, 200)}` : "",
      list(change.memory).length ? `The country's record with ${you} remains true. Decide what still matters to the new leader and explain the change in outlook in 'sees'.` : "",
      ...list(change.memory).slice(-3).map((entry) => `- ${text(entry.date, 20)} ${text(entry.text, 160)}`),
      ...list(change.dealings).map((entry) => `With ${text(entry.other, 80)} (${text(entry.date, 20)}): ${text(entry.text, 150)}`),
      Number.isFinite(change.relation) ? `Relations of the two countries: ${change.relation} on a scale from -100 to 100.` : "",
    ].filter(Boolean).join("\n")).join("\n\n"),
  };
};
// The changes with what withNewLeader takes, and each country's mind as courts.js withCourtsTurn takes it.
export const readNewLeaders = (answer, changes) => changes.map((change, index) => {
  const said = answer?.[`leader${index + 1}`];
  const party = list(change.parties).find((name) => text(name, 80) === text(said?.party, 80));
  const mind = said && text(said.wants).length > 10 ? { name: change.country, wants: text(said.wants, 200), fears: text(said.fears, 200), sees: text(said.sees, 240), remembers: "", feels: Object.hasOwn(FEELS, said.feels) ? said.feels : "the same" } : null;
  return { ...change, ...(party ? { party } : {}), ...(text(said?.form) ? { form: text(said.form, 60) } : {}), mind };
});

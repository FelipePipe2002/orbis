/*! Open Historia — news from elsewhere, in place of the stories a small model told again © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localFreshEvents.test.js
//
// A small model comes back to the same few themes: of a month's twelve to
// fourteen events one to six are ones it has told before, whatever it is shown
// of them, and leaving them out (localConsequences.js withoutRetold) leaves a
// thin month. So as many are asked for again, on their own. It is not told what
// to avoid, which it would copy: it is given countries that have not been in
// the news, and a different kind of event for each. Import-free, so it is tested.

const text = (value, max = 200) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e6).toLowerCase();

export const LOCAL_FRESH_EVENTS_TASK = "localFreshEvents";
const MOST = 4;
const COUNTRIES_OFFERED = 14;
// Of the countries by size, how many are looked through for some to offer: a
// month's news is not San Marino's.
const COUNTRIES_CONSIDERED = 80;
const KINDS = Object.freeze({
  "election or change of leader": "Politics", "strike or protest": "Politics", "scandal or court ruling": "Politics", "economic turn": "Economy",
  "deal or project": "Economy", "natural disaster": "Disaster", "border or armed incident": "Military", "dispute between two countries": "Diplomacy", "discovery or culture": "Culture",
});

// How many events make a full period of this length.
export const eventsWanted = (days) => Math.min(11, Math.ceil((Number(days) || 0) / 3) + 1);

// How many to ask for: what the period is short of once the player's own events
// are written (localPlayerEvents.js). They used to be as many as were left out,
// before those: a month brought six from countries the player had never dealt
// with and one from their own (2026-12-23).
export const freshEventsWanted = ({ kept = 0, days = 30 } = {}) => Math.max(0, Math.min(MOST, eventsWanted(days) - kept));

// The countries to offer, the ones the recent events do not name, a different
// dozen each round. `bySize`: every country on the map, the largest first.
export const countriesUnseen = (bySize, events, { player = "", round = 0 } = {}) => {
  const told = ` ${fold(list(events).map((event) => `${event?.title} ${event?.description}`).join(" ")).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  // "Brazilian" is Brazil's: a name is known by its beginning.
  const named = (country) => { const name = fold(country).replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return told.includes(` ${name.includes(" ") ? name : name.slice(0, Math.max(4, name.length - 2))}`); };
  const unseen = list(bySize).slice(0, COUNTRIES_CONSIDERED).filter((country) => fold(country) !== fold(player) && !named(country));
  const start = unseen.length ? (Number(round) * COUNTRIES_OFFERED) % unseen.length : 0;
  return [...unseen.slice(start), ...unseen.slice(0, start)].slice(0, COUNTRIES_OFFERED);
};

export const buildLocalFreshEventsRequest = (count, { countries = [], days = 30, from = "", to = "", language = "", rules = "" } = {}) => ({
  tool: {
    name: "submit_news",
    description: "Events of the period, from countries that have not been in the news.",
    schema: {
      type: "object",
      properties: {
        events: {
          type: "array", minItems: count, maxItems: count, description: "Each in another country, each of another kind.",
          items: {
            type: "object",
            properties: {
              country: { type: "string", enum: [...countries], description: "Where it happens." },
              kind: { type: "string", enum: Object.keys(KINDS) },
              day: { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)), description: "The day of the period it happens on, 1 for the first." },
              title: { type: "string", minLength: 10, maxLength: 110, description: "The headline: the country's name, who, and did what." },
              description: { type: "string", minLength: 120, maxLength: 900, description: "The story under it, three to five sentences: who, where, how, and what came of it." },
            },
            required: ["country", "kind", "day", "title", "description"], additionalProperties: false,
          },
        },
      },
      required: ["events"], additionalProperties: false,
    },
  },
  systemPrompt: [
    "You write the news of an alternate-history strategy game's world. The period's main stories are written already; these are what else happened, in countries nobody has heard of lately.",
    "Each event is something that happened and changed something there: somebody won or fell, a vote passed or failed, work stopped, a river flooded a named town, a court ruled, a ship was seized. Not a visit, a speech, a summit, a plan or a warning.",
    "Real places, and people only by their office unless you are certain of the name on that date. Nothing in it decides anything for another country.",
    `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
    text(rules, 600) ? `This world: ${text(rules, 600)}` : "",
    language && fold(language) !== "english" ? `Write in ${text(language, 40)}. Country names stay as they are in the list.` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: `Write ${count} event${count === 1 ? "" : "s"}.`,
});

// The answer as events of the skip. `dateOf(day)`: the date of that day of the
// period; `toldBefore(title)`: whether it is a story already told.
export const readLocalFreshEvents = (answer, { dateOf, toldBefore = () => false } = {}) => {
  const seen = new Set();
  return list(answer?.events).flatMap((entry) => {
    const country = text(entry?.country, 60);
    const headline = text(entry?.title, 110);
    // "Heavy snowfall isolates northern towns": of which country, a headline says.
    const title = headline && country && !fold(headline).includes(fold(country).slice(0, Math.max(4, fold(country).length - 2))) ? `${country}: ${headline}` : headline;
    if (!country || !title || !text(entry?.description) || seen.has(fold(country)) || toldBefore(title)) return [];
    seen.add(fold(country));
    return [{
      date: dateOf(Number(entry.day) || 1), title, description: text(entry.description, 900), importance: "minor", kind: "world",
      ...(KINDS[entry.kind] ? { tags: [KINDS[entry.kind]] } : {}), places: [`country: ${country}`], impacts: {},
    }];
  });
};

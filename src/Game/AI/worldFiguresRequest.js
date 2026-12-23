/*! Open Historia — what the events of a time did to the countries of the world, as a model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/worldFigures.test.js
//
// For two hundred countries at once (runtime/worldFigures.js): first, in one
// question, which few of the events changed the figures of anybody; most did not,
// and a small model asked of each in turn found something in every one. Then, of each that did, whom it hurt or helped, and in what. Asked all
// together, a small model gave the whole West inflation for an election campaign and
// Taiwan no more of its own blockade than Italy. How hard is said in words, which
// the game knows the worth of: points were a different scale each time.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);
const strict = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
export const WORLD_FIGURES_TASK = "worldFigures";
export const FELT_MOST = 3;

const REACH = Object.freeze(["the countries in it", "their neighbours and partners too", "the whole world"]);
const told = (event, most) => `${text(event.title, 160)}${text(event.description ?? event.summary) ? `\n${text(event.description ?? event.summary, most)}` : ""}`;
const setting = ({ date = "", from = "", rules = "" }) => [
  date ? `The time is ${from ? `${text(from, 20)} to ` : ""}${text(date, 20)}, in an alternate-history strategy game.` : "", text(rules, 400) ? `This world: ${text(rules, 400)}` : "",
];

//   events   those to judge; going, what went on before and goes on still: [{ title }]
export const buildJudgingRequest = (events, { going = [], ...when } = {}) => ({
  tool: {
    name: "submit_judgement", description: "Whose figures each event changed.",
    schema: strict({
      felt: {
        type: "array", maxItems: Math.min(FELT_MOST, events.length), description: `The events, ${FELT_MOST} at most, that changed whole countries' figures at a stroke, the greatest first. Empty when there is none, as in most weeks.`,
        items: strict({
          number: { type: "integer", minimum: 1, maximum: Math.max(1, events.length), description: "The number of the event." },
          changed: { type: "string", minLength: 10, maxLength: 140, description: "What is other in shops, factories, ports or streets than the day before." },
          whose: { type: "string", enum: REACH, description: "How far that is felt." },
        }),
      },
    }),
  },
  systemPrompt: [
    "You keep the statistics of the world. You are given the news of a time, and pick out what changed the figures of whole countries at a stroke: their economy, prices, jobs or order at home.",
    "Such are: a war that begins or ends, a blockade, a port or strait that closes or opens, a strike that stops a country, a crash, sanctions or a tariff in force, a revolution, a great disaster, a flood or dearth of oil or grain. Such are not: visits, plans, proposals, speeches, campaigns, elections still to come, a new head of government, warnings, talks, votes put off, clashes in which nothing closes, and whatever only goes on as before.",
    going.length ? `This went on before and is in the figures already; news that it goes on is not to be picked:\n${going.map((one) => `- ${text(one.title, 120)}`).join("\n")}` : "",
    ...setting(when),
  ].filter(Boolean).join("\n\n"),
  userMessage: events.map((event, index) => `${index + 1}. ${text(event.date, 20)} ${told(event, 360)}`).join("\n"),
});
// The events that were felt, each once.
export const readJudging = (answer, events) => list(answer?.felt)
  .map((one) => ({ event: events[Number(one?.number) - 1], reach: Math.max(0, REACH.indexOf(text(one?.whose))) + 1 }))
  .filter(({ event }, index, all) => event && all.findIndex((other) => other.event === event) === index).slice(0, FELT_MOST);

const FELT = Object.freeze(["hurt badly", "hurt", "hurt a little", "helped a little", "helped", "helped a lot"]);
const POINTS = Object.freeze({ economy: ["growth", 4, 1, 0.2], prices: ["inflation", -8, -2, -0.4], jobs: ["unemployment", -2.5, -0.6, -0.1], order: ["stability", 12, 4, 1] });
// (How the world thinks of who did it.)
const STANDING = Object.freeze({ "much worse": -12, worse: -5, "no change": 0, better: 5 });
// The hardest an event can be felt, 3 to 1, by how near a country is to it.
const HARDEST = Object.freeze({ centre: 3, doers: 2, near: 2, others: 2, rest: 1 });
const GROUPS = Object.freeze({
  centre: "The countries it happens in or is done to, and no others.", doers: "The countries that did it, if any did.",
  near: "Those it reaches next: who depends on them, trades most with them or lives beside them.", others: "Others whom it moves the other way than those: whom it helps where it hurts them, or hurts where it helps them.",
});

//   event   the one asked about; world, whether all the rest of the world feels it too
export const buildEffectsRequest = (event, { institutions = [], wide = false, ...when } = {}) => {
  const group = (who, key = "") => strict({
    ...(key !== "rest" ? { whom: { type: "array", maxItems: key === "centre" || key === "doers" ? 3 : 8, items: { type: "string", maxLength: 60 }, description: `${who} By name; or a continent, an alliance or a union. Empty if there are none.` } } : {}),
    how: { type: "string", maxLength: 170, description: `${key === "rest" ? `${who} ` : ""}One sentence for the player: what it does to them, and by which way.` },
    felt: { type: "string", enum: FELT, description: "How it leaves them, all told. Badly or a lot: only where it is the greatest thing of their year." },
    in: { type: "array", maxItems: 4, items: { type: "string", enum: Object.keys(POINTS) }, description: "What of theirs it touches." },
    ...(key === "doers" ? { standing: { type: "string", enum: Object.keys(STANDING), description: "What the rest of the world thinks of them for it." } } : {}),
  });
  return {
    tool: {
      name: "submit_effects", description: "Whom the event hurt or helped.",
      schema: strict({ ...Object.fromEntries(Object.entries(GROUPS).map(([key, who]) => [key, group(who, key)])), ...(wide ? { rest: group("The rest of the world.", "rest") } : {}) }),
    },
    systemPrompt: [
      "You keep the statistics of the world. You are given one event, and say which countries it hurt or helped, how much, and in what: their economy, prices, jobs or order at home.",
      "Think of who sells and who buys, who is cut off and who is spared: dear oil helps who sells it and hurts who buys it, and cheap oil the other way round. It is felt less the farther away. A country is in one group only.",
      institutions.length ? `Alliances and unions you can name: ${institutions.slice(0, 24).map((name) => text(name, 60)).join(", ")}.` : "", ...setting(when),
    ].filter(Boolean).join("\n\n"),
    userMessage: `${text(event.date, 20)} ${told(event, 700)}`,
  };
};

// What withReview (runtime/worldFigures.js) takes.
export const readEffects = (answer, event) => [...Object.keys(GROUPS), "rest"].flatMap((key) => {
  const said = answer?.[key];
  const whom = key === "rest" ? (said ? ["everyone"] : []) : list(said?.whom).map((name) => text(name, 80)).filter(Boolean);
  const felt = FELT.indexOf(text(said?.felt));
  const touched = [...new Set(list(said?.in))].filter((one) => POINTS[one]);
  const standing = key === "doers" ? STANDING[text(said?.standing)] ?? 0 : 0;
  if (!whom.length || felt < 0 || (!touched.length && !standing)) return [];
  const [sign, hard] = felt < 3 ? [-1, 3 - felt] : [1, felt - 2];
  const step = 4 - Math.min(hard, HARDEST[key]);
  return [{ event: event.id, of: event.id, what: text(said.how, 240) || text(event.title, 160), whom, ...Object.fromEntries(touched.map((one) => [POINTS[one][0], sign * POINTS[one][step]])), ...(standing ? { reputation: standing } : {}) }];
});

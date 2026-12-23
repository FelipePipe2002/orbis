/*! Open Historia — the world's long stories take their next step, asked of a small model © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localChapters.test.js
//
// A small model asked for a month of news writes a month of small news. Two
// months of a test game brought twenty-one events, two of them major, and the
// long stories it kept were a trade delegation's visit and a president's
// (2026-12-23). A story moved only if the skip happened to tell of it, so the
// wars and quarrels a scenario begins with stood still and then ran out.
//
// So the game picks here which stories take a step in a period, the longest untold
// first, and hands the model a way each might go, so that not every one inches
// forward: a setback, something worse, something nobody expected, an end. It is a
// suggestion. The model says which way it went (`went`), and that is what counts.
// The step is asked for in parts, since asked for one story a small model tells the
// state of things a second time. Where fewer than a handful of matters are
// open in the world, one of the steps is the beginning of a new one, between
// countries the game picks: two at odds, or one long out of the news.
// Import-free but for the days, so it is tested and holds in any world.

import { gameDateDayNumber } from "../../runtime/gameDates.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e4).toLowerCase();
const same = (one, other) => fold(one) === fold(other);
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
// What ran into its length limit ends with its last whole sentence.
const whole = (value, max) => {
  const said = text(value, max);
  if (said.length < max - 3 || /[.!?…"”'’)]$/.test(said)) return said;
  const end = Math.max(said.lastIndexOf(". "), said.lastIndexOf("! "), said.lastIndexOf("? "));
  return end > max / 3 ? said.slice(0, end + 1) : said;
};
const sentence = (value) => (value && !/[.!?…"”'’)]$/.test(value) ? `${value}.` : value);
// Dice that fall the same way when a turn is asked again.
const draw = (key) => {
  let hash = 2166136261;
  for (const letter of String(key)) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
};

export const LOCAL_CHAPTERS_TASK = "localChapters";

// How many stories take a step in a period this long.
export const chaptersWanted = (days) => (days < 5 ? 0 : days < 12 ? 1 : days < 25 ? 2 : Math.min(4, Math.round(days / 10)));

// With fewer matters than this open between other countries, one more begins.
export const MATTERS_LEAST = 4;

// What the model says a step did to its story, as localStorylines.js MOVES has it.
const WENT = Object.freeze({ "it moves on": "advances", "it calms down": "eases", "it gets worse": "escalates", "it is settled for good": "ends" });

// The ways suggested: `ask` is what such an event has to say.
const WAYS = Object.freeze({
  step: { ask: "Who gets a step further with what they want, by which act, and where." },
  setback: { ask: "What was under way or agreed and breaks down, through whom, and where." },
  worse: { ask: "Which side goes a step further than before, with what act, where, and whom it hits." },
  turn: { ask: "What happens that nobody expected and that changes the whole matter: a death, a defection, a leak, an accident, a stranger stepping in. Who, where, how." },
  end: { ask: "How the matter is settled: who gets what, who gives way, and where it is sealed." },
  begins: { ask: "The act that begins it: who does what, where, and to whom." },
  // A war's own.
  attack: { ask: "Which side strikes or advances, with what, at which named place, and what it costs both." },
  counter: { ask: "How the side that was pressed hits back, with what, at which named place, and what it destroys." },
  deadlock: { ask: "Which named place is fought over without a decision, what is hit far behind the lines, and what the month costs in lives." },
  contact: { ask: "Which contact between the two sides takes place, through whom and where, and what small thing comes of it: prisoners, a corridor, a day without fire. It ends no war." },
});
const wayOf = (story, { round, due, age }) => {
  const roll = draw(`${round}:${story.id}:way`);
  if (fold(story.kind) === "war") return roll < 0.35 ? "attack" : roll < 0.6 ? "counter" : roll < 0.85 ? "deadlock" : "contact";
  if (due || (age > 150 && roll > 0.93)) return "end";
  // The more is at stake, the likelier it gets worse.
  const worse = Math.min(0.4, 0.15 + (Number(story.pressure) || 40) / 400);
  return roll < worse ? "worse" : roll < worse + 0.17 ? "turn" : roll < worse + 0.4 ? "setback" : "step";
};

// What a new matter can be about, by whether it is between two countries or inside one.
const MATTERS = Object.freeze({
  two: [
    ["security", "a border, an island or a stretch of sea both claim"], ["diplomacy", "a river, a pipeline or a mineral both depend on"],
    ["economy", "tariffs, a seized cargo or a closed market"], ["security", "armed men one shelters and the other hunts"], ["diplomacy", "a people of the one that lives in the other"],
  ],
  one: [
    ["politics", "a government that is losing its hold"], ["economy", "a debt or a currency it can no longer carry"], ["security", "a province or an armed movement that wants out"],
    ["politics", "a reform half the country will not have"], ["society", "a scandal that reaches the top"],
  ],
});

const isActive = (story) => fold(story?.status || "active") === "active";
const has = (names, name) => list(names).some((other) => same(other, name));
const daysFrom = (from, to) => { const [one, other] = [gameDateDayNumber(from), gameDateDayNumber(to)]; return one === null || other === null ? null : other - one; };

// The institution whose table a story comes to: one that some of its countries
// sit in, with a few seats and something to say about it.
const councilOf = (world, story, round) => {
  const found = list(Object.values(world?.institutions?.byId ?? {})).filter((institution) => fold(institution?.status || "active") === "active").map((institution) => {
    const seats = list(institution.members).filter((member) => fold(member?.status || "member") === "member").map((member) => member.polity);
    const inside = list(story.participants).filter((name) => has(seats, name)).length;
    return { name: text(institution.shortName, 40) || text(institution.name, 80), seats, inside };
  }).filter(({ seats, inside }) => inside > 0 && seats.length >= 3);
  if (!found.length || draw(`${round}:${story.id}:council`) > 0.55) return null;
  return found.sort((one, other) => other.inside - one.inside || draw(`${round}:${story.id}:${other.name}`) - draw(`${round}:${story.id}:${one.name}`))[0];
};

// Which stories take a step, and which way: [{ story, way, council }], a new
// matter among them as { story: { id: "", kind, about, participants }, way: "begins" }.
//   countries   those on the map, the largest first
//   unseen      those the news has not named lately, the largest first
export const planChapters = (world, { player = "", round = 0, from = "", to = "", days = 30, most = chaptersWanted(days), countries = [], unseen = [] } = {}) => {
  if (most < 1) return [];
  const running = list(world?.storylines).filter((story) => isActive(story) && text(story?.id) && text(story?.title) && !fold(story.id).startsWith("storyline-puppet-"));
  const mine = (story) => has(story.participants, player);
  // (A war the player fights is told as it is fought: localWar.js.)
  // (Nor is what only its own country is in the game's to decide: that is by orders.)
  const open = running.filter((story) => !(mine(story) && (fold(story.kind) === "war" || list(story.participants).length === 1)));
  const weighed = open.map((story) => {
    const quiet = Math.max(0, daysFrom(story.lastVisibleEventDate || story.startedDate, to) ?? days);
    const due = Boolean(story.endsBy) && (daysFrom(story.endsBy, to) ?? -1) >= 0;
    return { story, due, age: daysFrom(story.startedDate, to) ?? 0, weight: Math.min(150, quiet) / 30 + (Number(story.pressure) || 40) / 30 + (due ? 4 : 0) + draw(`${round}:${story.id}:when`) * 2 };
  }).sort((one, other) => other.weight - one.weight);
  const elsewhere = open.filter((story) => !mine(story)).length;
  const begin = elsewhere < MATTERS_LEAST && countries.length > 1 ? 1 : 0;
  const chosen = [];
  let own = 0;
  for (const entry of weighed) {
    if (chosen.length >= most - begin) break;
    // One at most is the player's: most of the world is not about them.
    if (mine(entry.story)) { if (own >= 1) continue; own += 1; }
    chosen.push({ story: entry.story, way: wayOf(entry.story, { round, ...entry }), council: councilOf(world, entry.story, round) });
  }
  if (begin) {
    const busy = open.flatMap((story) => list(story.participants));
    const onMap = (name) => has(countries, name);
    const rivals = list(world?.relations).filter((relation) => Number(relation?.score) <= -25 && ![relation.a, relation.b].some((name) => same(name, player) || !onMap(name) || has(busy, name)));
    const pool = list(unseen).filter((name) => !same(name, player) && !has(busy, name)).slice(0, 24);
    const two = rivals.length && draw(`${round}:matter`) < 0.6;
    const participants = two ? (({ a, b }) => [a, b])(rivals[Math.floor(draw(`${round}:rivals`) * rivals.length)]) : pool.length ? [pool[Math.floor(draw(`${round}:pool`) * pool.length)]] : [];
    if (participants.length) {
      const matters = MATTERS[two ? "two" : "one"];
      const [kind, about] = matters[Math.floor(draw(`${round}:about`) * matters.length)];
      const story = { id: "", kind, about, participants, title: "", state: "", pressure: 55, startedDate: from };
      chosen.push({ story, way: "begins", council: councilOf(world, { ...story, id: `new-${round}` }, round) });
    }
  }
  return chosen;
};

const TERMS = [[-60, "enemies"], [-25, "at odds"], [15, "cool"], [45, "on decent terms"], [101, "close"]];
const standing = (world, participants) => {
  const lines = [];
  participants.slice(0, 4).forEach((one, index) => participants.slice(index + 1, 4).forEach((other) => {
    const relation = list(world?.relations).find((entry) => has([entry?.a, entry?.b], one) && has([entry?.a, entry?.b], other));
    if (relation) lines.push(`${one} and ${other} are ${TERMS.find(([most]) => Number(relation.score) < most)?.[1] ?? "close"}`);
  }));
  const bound = list(world?.agreements).filter((agreement) => fold(agreement?.status || "active") === "active" && list(agreement.parties).filter((party) => has(participants, party)).length >= Math.min(2, participants.length)).slice(0, 2);
  return [lines.length ? `${lines.join("; ")}.` : "", bound.length ? `In force: ${bound.map((agreement) => text(agreement.title, 90)).join("; ")}.` : ""].filter(Boolean).join(" ");
};

export const buildLocalChaptersRequest = (chapters, { world = {}, player = "", days = 30, from = "", to = "", language = "", rules = "", told = [] } = {}) => ({
  tool: {
    name: "submit_chapters", description: "The next step of each story, as it happens in the period.",
    schema: record(Object.fromEntries(chapters.map(({ story, way, council }, index) => {
      const others = list(story.participants).filter((name) => !same(name, player));
      return [`story${index + 1}`, record({
        day: { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)), description: "The day of the period it happens on." },
        deed: words(90, 380, `${way === "begins" ? "" : "Perhaps: "}${WAYS[way].ask}${way === "begins" ? "" : " Another turn if the matter calls for one."} It is done, not prepared or announced. Two sentences, with a named place and a number.`),
        answer: words(50, 260, others.length > 1 ? "What the other side does about it within days. One sentence." : "What those it hits, or a neighbour, do about it within days. One sentence."),
        ...(council ? { council: words(50, 240, `What ${council.name} does about it: a decision its members can take at one sitting, and which member is against it. One sentence.`) } : {}),
        now: words(50, 260, "How the matter stands after that: what is different and what is still open. One sentence that can be read alone."),
        ...(way === "begins" ? {} : { went: { type: "string", enum: Object.keys(WENT).filter((went) => fold(story.kind) !== "war" || WENT[went] !== "ends"), description: "What that does to the matter." } }),
        ...(way === "end" ? {} : { question: words(12, 160, "What is undecided, in at most 15 words, as \"Will ...?\" or \"Who ...?\".") }),
        ...(way === "begins" ? { name: words(6, 70, "A short name for the whole matter, which later events will use. Not this event's headline.") } : {}),
        title: words(14, 110, "The headline: who did what, by name."),
      }, way === "begins" ? `A new matter in ${list(story.participants).join(" and ")}` : text(story.title, 120))];
    }))),
  },
  systemPrompt: [
    "You write the great matters of an alternate-history strategy game's world: wars, crises, rivalries, negotiations between countries and inside them. Each takes one step in the period: tell it so that it could only happen in this matter and between these countries.",
    "A step is as large as a government would take in a few weeks, with what it stands to lose in mind: rivals of many years press, probe, punish and bargain, and great powers above all keep out of open war with each other.",
    "What happens has consequences: somebody loses land, office, money or lives, a law passes, a road closes, a treaty breaks. Not a visit, a speech, a call for calm or a warning.",
    player ? `The player governs ${text(player, 80)}. Never tell what ${text(player, 80)} decides, says or does; only what others do.` : "",
    "Real places. People by their office, unless the story names them.",
    `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
    text(rules, 600) ? `This world: ${text(rules, 600)}` : "",
    language && fold(language) !== "english" ? `Write in ${text(language, 40)}. Country names stay as they are given.` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: [
    ...chapters.map(({ story, way }, index) => [
      way === "begins"
        ? `[story${index + 1}: a new matter] ${list(story.participants).join(" and ")}: ${story.about}.`
        : `[story${index + 1}: ${text(story.title, 120)}] Between ${list(story.participants).slice(0, 8).join(", ")}${story.startedDate ? `, since ${text(story.startedDate, 20)}` : ""}.\nSo far: ${text(story.state, 420)}`,
      standing(world, list(story.participants)),
    ].filter(Boolean).join("\n")),
    told.length ? `Told already, and not to be told again:\n${told.slice(-10).map((title) => `- ${text(title, 120)}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n"),
});

const slug = (value) => fold(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 50);

// { events, chapters }: the steps as events of the period, and what each did to
// its story, which is kept without asking about it again
// (localStorylines.js chapterUpdates): { title, story, move, now, question }.
export const readLocalChapters = (answer, planned, { dateOf = () => "", toldBefore = () => false, player = "", round = 0 } = {}) => {
  const events = [];
  const chapters = [];
  planned.forEach(({ story, way, council }, index) => {
    const said = answer?.[`story${index + 1}`];
    const title = text(said?.title, 110);
    const deed = sentence(whole(said?.deed, 380));
    const name = text(said?.name, 70);
    if (!title || deed.length < 40 || toldBefore(title) || events.some((event) => same(event.title, title)) || (way === "begins" && !name)) return;
    const now = sentence(whole(said?.now, 260));
    const move = way === "begins" ? "begins" : WENT[said.went] ?? "advances";
    const major = ["begins", "escalates", "ends"].includes(move);
    const date = dateOf(Number(said.day) || 1);
    const war = fold(story.kind) === "war";
    events.push({
      date, title, description: [deed, sentence(whole(said?.answer, 260)), council ? sentence(whole(said?.council, 240)) : "", now].filter(Boolean).join(" "),
      importance: major ? "major" : "minor", kind: war ? "military" : "world",
      tags: [war ? "Military" : { economy: "Economy", security: "Military", politics: "Politics", society: "Society" }[fold(story.kind)] ?? "Diplomacy"],
      places: list(story.participants).filter((participant) => !same(participant, player)).slice(0, 3).map((participant) => `country: ${text(participant, 60)}`), impacts: {},
    });
    chapters.push({
      title, move, now, question: text(said?.question, 200), war,
      story: way === "begins" ? { ...story, id: `${slug(name) || "matter"}-${round}`, title: name, status: "active", momentum: 50, startedDate: date } : story,
    });
  });
  return { events, chapters };
};

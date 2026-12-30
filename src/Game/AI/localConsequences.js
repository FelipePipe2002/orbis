/*! Open Historia — what a small model's events changed, asked on its own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localConsequences.test.js
//
// A time skip asks for the story and its consequences in one answer: fourteen
// lists of operations inside every event, and the treaties and relations packed
// into coded lines beside them. A small model on the player's own machine writes
// the story and forgets the rest. Qwen3.5 9B signed a defence treaty, a trade
// agreement and a mining framework in four months and recorded none of them.
//
// So a skip answered by a local model is followed by one short question about
// the events it has just written: what was signed, whose relations moved, what
// was built. The answer is plain lists, and
// the code here writes them where the skip's answer keeps them. It only adds: what the
// skip recorded itself stands, and when the question fails the skip is as it was.
//
// A hosted model is never asked: it records its own, and the request is the
// player's to spend (requestBudget.js). Import-free, so it is tested.

import { leanLocalSchema } from "./localSkipPrompt.js";

const text = (value, max = 300) => String(value ?? "").replace(/[~\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value).toLowerCase();

export const LOCAL_CONSEQUENCES_TASK = "localConsequences";

const AGREEMENT_KINDS = ["trade_economic", "mutual_defense", "alliance", "non_aggression", "military_cooperation", "military_access", "friendship_consultation", "other"];
const RELATION_STEPS = Object.freeze({ much_better: 25, better: 10, worse: -10, much_worse: -25 });
// The least two countries think of each other that have signed such a thing together.
const PARTNERS_LEAST = Object.freeze({ mutual_defense: 45, alliance: 45, trade_economic: 25, friendship_consultation: 30, other: 20 });
const BUILDING_STATUSES = ["planned", "under_construction", "active"];
const BUILDING_KINDS = ["naval base", "military base", "air base", "port", "airport", "factory", "power plant", "research centre", "space centre", "mine", "railway", "canal", "embassy", "monument"];
// What makes the event that tells of it major. The model was asked to pick the
// weightiest events and named the first three every time.
const MAJOR_AGREEMENTS = new Set(["mutual_defense", "alliance"]);

// As many events as a skip of this length can need. Left open, a small model
// sometimes writes the same few stories round and round until its output limit
// cuts the answer off (one skip in four, two minutes each).
export const localEventLimit = (days) => Math.min(16, Math.max(5, Math.ceil((Number(days) || 0) / 3) + 4));

// The same for everything else in the answer. A grammar without a limit lets a
// model that has begun to repeat itself go on until its output is cut off, and
// an answer cut off is lost whole; with one, the list or the text is closed and
// the answer goes on. Generous: what a good answer needs is well inside them.
//
// What is prose gets the long limit. The history above all: the events it
// stands for are never shown to the model again (historyConsolidation.js), so a
// history closed in the middle of a sentence is a campaign that forgets.
const LIST_LIMIT = 6;
const TEXT_LIMIT = 500;
const STORY_LIMIT = 1600;
const isProse = (key) => ["description", "summary", "body", "document"].includes(key) || key.endsWith("Updates");
export const withLimits = (schema, key = "", prose = false) => {
  if (Array.isArray(schema)) return schema.map((entry) => withLimits(entry, "", prose));
  if (!schema || typeof schema !== "object") return schema;
  const out = Object.fromEntries(Object.entries(schema).map(([name, value]) => [name,
    name === "properties"
      ? Object.fromEntries(Object.entries(value).map(([field, entry]) => [field, withLimits(entry, field, prose || field === "history")]))
      : ["items", "anyOf", "oneOf"].includes(name) ? withLimits(value, "", prose) : value]));
  if (out.type === "array") out.maxItems = Math.min(out.maxItems ?? LIST_LIMIT, 16);
  if (out.type === "string" && !out.enum) out.maxLength = Math.min(out.maxLength ?? Infinity, prose || isProse(key) ? STORY_LIMIT : TEXT_LIMIT);
  return out;
};

const withoutKey = (record, key) => Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

// And each event says where it happens, which it otherwise leaves out.
// `most`: how many events it is to write, where that is known.
export const forLocalModel = (sent, days, { most = 0 } = {}) => {
  // With only what it is still asked for (localSkipPrompt.js).
  const tool = sent?.schema?.properties?.events ? { ...sent, schema: leanLocalSchema(sent.schema) } : sent;
  const events = tool?.schema?.properties?.events;
  if (!events?.items?.properties?.places) return tool;
  const { items } = events;
  // The storylines are a question of their own (localStorylines.js).
  // And so are the player's projects (localProjects.js), and what the events changed at home (localHomeAffairs.js); politicalClaims checks that against the text.
  // What people post and how they vote on a poll is another (localRostra.js).
  const { storylineUpdates: _storylines, politicalClaims: _claims, socialPosts: _posts, pollResults: _polls,
    // And so are its wars (localWar.js).
    warUpdates: _wars, frontOrders: _orders, peaceTreaties: _treaties, ...properties } = tool.schema.properties;
  const { impacts } = items.properties;
  return {
    ...tool,
    schema: withLimits({
      ...tool.schema,
      properties: {
        ...properties,
        events: {
          ...events,
          maxItems: most || localEventLimit(days),
          items: {
            ...items,
            properties: {
              ...items.properties,
              places: { ...items.properties.places, minItems: 1 },
              ...(impacts?.properties ? { impacts: { ...impacts, properties: withoutKey(withoutKey(impacts.properties, "politicalActorOps"), "projectOps") } } : {}),
            },
            required: [...new Set([...(items.required ?? []), "places"])],
          },
        },
      },
    }),
  };
};

// A social post written as an event at the end of the list: it belongs in
// socialPosts. Only at the end, so no other event's number changes.
export const dropTrailingPosts = (events) => {
  const kept = list(events).slice();
  while (kept.length > 1 && /^social (?:media|post)\b/i.test(text(kept.at(-1)?.title))) kept.pop();
  return kept;
};

export const buildLocalConsequencesRequest = (events, { player = "", agreements = [] } = {}) => {
  const count = events.length;
  const number = { type: "integer", description: "The event's number.", minimum: 1, maximum: count };
  const country = (description) => ({ type: "string", description, minLength: 2 });
  const active = list(agreements).filter((entry) => !["ended", "expired"].includes(fold(entry?.status)));
  const hasTrade = active.slice(-20).some((entry) => entry?.type === "trade_economic");
  return {
    tool: {
      name: "submit_consequences",
      description: "What these events changed.",
      schema: {
        type: "object",
        properties: {
          agreements: {
            // At least one, with an answer that means nothing ("talks",
            // "unchanged"): free to say none, the model said none to
            // everything on two periods in three.
            type: "array", minItems: 1, maxItems: 8, description: "Treaties, pacts and deals between two or more countries that the events tell of, each with how far it has come.",
            items: {
              type: "object",
              properties: {
                event: number,
                stage: { type: "string", enum: ["talks", "announced", "signed", ...(hasTrade ? ["suspended", "terminated"] : [])], description: "talks: discussed, proposed, a visit or a meeting. announced: promised or being drafted. signed: signed, ratified, concluded or in force." },
                kind: { type: "string", enum: AGREEMENT_KINDS, description: "trade_economic: trade, energy, water, mining, transport. mutual_defense: any defence pact or treaty. alliance: an alliance." },
                parties: { type: "array", minItems: 2, maxItems: 8, items: country("A country that signed.") },
                title: { type: "string", minLength: 3 },
                terms: { type: "string", description: "What each side does, in one sentence.", minLength: 3 },
              },
              required: ["event", "stage", "kind", "parties", "title", "terms"], additionalProperties: false,
            },
          },
          relations: {
            type: "array", minItems: 1, maxItems: 8, description: "Pairs of countries the events bring together or set against each other, and which way it moved them.",
            items: {
              type: "object",
              properties: {
                event: number, countryA: country("One country."), countryB: country("The other."),
                change: { type: "string", enum: [...Object.keys(RELATION_STEPS), "unchanged"], description: "much_better or much_worse only for a treaty, a rupture or a clash." },
                why: { type: "string", minLength: 3 },
              },
              required: ["event", "countryA", "countryB", "change", "why"], additionalProperties: false,
            },
          },
          buildings: {
            type: "array", maxItems: 5, description: "Fixed places an event says were founded, begun, built or opened: a base, port, airfield, plant, laboratory. Not ships, vehicles, repairs, exercises or programmes, and nothing that was refused.",
            items: {
              type: "object",
              properties: {
                event: number, name: { type: "string", minLength: 3 },
                kind: { type: "string", enum: BUILDING_KINDS },
                city: { type: "string", description: "The city it stands in or beside.", minLength: 2 },
                country: country("Its owner."),
                status: { type: "string", enum: BUILDING_STATUSES },
              },
              required: ["event", "name", "kind", "city", "country", "status"], additionalProperties: false,
            },
          },
        },
        required: ["agreements", "relations", "buildings"], additionalProperties: false,
      },
    },
    systemPrompt: [
      "You keep the records of an alternate-history strategy game. You are given the events of one period, numbered. Record what they changed.",
      "Go through the events one by one, and record every treaty or deal, every change between two countries and every construction their own text tells of. Add nothing the text does not say. Write countries by their full names.",
      `The player governs ${text(player, 80) || "one of these countries"}.`,
      hasTrade ? "For a recorded trade deal explicitly suspended or terminated in the event, copy its title and all parties exactly. Put the exact sentence announcing that action in terms. Ignore threats, requests, denials and ordinary expiry." : "",
      active.length
        ? `Already on record, so not to be recorded again:\n${active.slice(-20).map((entry) => `- ${text(entry.title || entry.type, 90)} (${list(entry.parties).map((party) => text(party, 40)).join(", ")})`).join("\n")}`
        : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: events.map((event, index) => `${index + 1}. ${text(event?.date, 20)} ${text(event?.title, 200)}\n${text(event?.description, 900)}`).join("\n\n"),
  };
};

// A person the model left for later: "New Governor Name", "TBD", "[Name]".
const PLACEHOLDER_PERSON = /"name"\s*:\s*"(?:\[[^"]*|<[^"]*|(?:the )?new [^"]*name|[^"]*\b(?:tbd|to be (?:announced|determined|named))\b[^"]*|unknown|placeholder|n\/a)"/i;
const realPeople = (ops) => list(ops).filter((op) => !PLACEHOLDER_PERSON.test(String(op?.argsJson ?? "")));

// A thing that moves, or no thing at all, whatever kind of place it was called.
const NO_PLACE = /^(?!.*\b(?:yard|shipyard|base|port|harbou?r|dock|plant|factory|works|academy|school|cent(?:re|er)|station|museum|depot|airfield|airport)\b).*\b(?:frigates?|warships?|submarines?|destroyers?|corvettes?|cruisers?|vessels?|ships?|fleet|squadron|brigade|battalion|tanks?|aircraft|jets?|helicopters?|programmes?|programs?|plan|exercises?)\b/i;

const slug = (value) => fold(value).normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const pairKey = (countries) => countries.map(fold).sort().join("|");

// Whether a coded line the skip wrote itself says anything ("none" does not).
const ownLines = (value, fields) => String(value ?? "").split(/\r?\n/).map((line) => line.trim()).filter((line) => line.split("~").length >= fields);
const numbersIn = (lines, field) => new Set(lines.flatMap((line) => (line.split("~")[field] ?? "").split(",")).map(Number).filter(Boolean));

// The skip's payload with what the second answer adds. A new object: the
// payload handed in is not touched. { payload, added } counts what was added.
// `countries` are the names on the map: a party that is none of them
// ("international partners") signs nothing. Empty, every name is taken.
export const mergeLocalConsequences = (payload, answer, { relations = [], agreements = [], markers = [], countries = [], blocs = [], refused = [], allowBuilding } = {}) => {
  // `refused`: the events of orders that came to nothing, by title: nothing is
  // built or signed by them (a base Congress had voted down stood on the map).
  const cameToNothing = (event) => list(refused).some((title) => fold(title) === fold(event?.title));
  // `blocs`: [{ name, countries, defence }], the institutions there are. Joining one,
  // or ratifying its charter, is the institution's own record and no treaty
  // besides: a parliament's vote for a regional bloc was written down as a
  // military alliance, which binds its parties to fight.
  const isTheBlocs = (parties, words, kind) => list(blocs).some((bloc) => text(bloc.name) && parties.every((party) => list(bloc.countries).some((member) => fold(member) === fold(party)))
    && (fold(words.title).includes(fold(bloc.name)) || (MAJOR_AGREEMENTS.has(kind) && !bloc.defence && fold(`${words.terms} ${words.event}`).includes(fold(bloc.name)))));
  const onMap = new Map(list(countries).map((name) => [fold(name), text(name, 60)]));
  const countryOf = (name) => (onMap.size ? onMap.get(fold(name)) ?? "" : text(name, 60));
  const events = list(payload?.events).map((event) => {
    const impacts = { ...(event?.impacts ?? {}) };
    if (impacts.politicalActorOps) impacts.politicalActorOps = realPeople(impacts.politicalActorOps);
    return { ...event, impacts };
  });
  const at = (entry) => events[Number(entry?.event) - 1];
  const added = { agreements: 0, relations: 0, buildings: 0, major: 0 };

  const makeMajor = (event) => {
    if (fold(event.importance) === "major") return;
    event.importance = "major";
    added.major += 1;
  };

  const signed = ownLines(payload?.agreementUpdates, 6);
  const signedAt = numbersIn(signed, 4);
  const known = new Set(list(agreements).filter((entry) => !["ended", "expired"].includes(fold(entry?.status)))
    .map((entry) => `${fold(entry?.type)}:${pairKey(list(entry?.parties))}`));
  for (const entry of list(answer?.agreements)) {
    const event = at(entry);
    const parties = [...new Set(list(entry?.parties).map(countryOf).filter(Boolean))];
    const kind = AGREEMENT_KINDS.includes(entry?.kind) ? entry.kind : "other";
    const key = `${kind}:${pairKey(parties)}`;
    if (kind === "trade_economic" && ["suspended", "terminated"].includes(entry.stage)) {
      if (!event || cameToNothing(event) || signedAt.has(Number(entry.event))) continue;
      const matches = list(agreements).filter((deal) => deal?.id && deal.type === kind
        && (deal.status === "active" || (entry.stage === "terminated" && deal.status === "suspended"))
        && pairKey(list(deal.parties)) === pairKey(parties) && fold(deal.title) === fold(entry.title));
      const deal = matches[0];
      const report = text(`${event.title} ${event.description}`, 1200).toLowerCase();
      const evidence = text(entry.terms, 400).toLowerCase();
      if (matches.length !== 1 || !text(deal.title) || !report.includes(fold(deal.title))
        || evidence.length < 12 || !report.includes(evidence)
        || signed.some((line) => line.split("~")[0] === deal.id)) continue;
      signed.push([deal.id, entry.stage === "terminated" ? "end" : "suspend", kind,
        deal.parties.join(","), Number(entry.event), text(deal.title, 120), ""].join("~"));
      signedAt.add(Number(entry.event));
      added.agreements += 1;
      continue;
    }
    if (!event || entry.stage !== "signed" || parties.length < 2 || signedAt.has(Number(entry.event)) || known.has(key)
      || isTheBlocs(parties, { title: entry.title, terms: entry.terms, event: `${event.title} ${event.description}` }, kind)) continue;
    known.add(key);
    // The parties are part of a comma-separated field.
    signed.push([`${slug(entry.title)}-${text(event.date, 4)}`, "start", kind, parties.map((party) => party.replaceAll(",", " ")).join(","), Number(entry.event), text(entry.title, 120), text(entry.terms, 400)].join("~"));
    added.agreements += 1;
    if (MAJOR_AGREEMENTS.has(kind)) makeMajor(event);
  }

  const moved = ownLines(payload?.relationUpdates, 5);
  const movedPairs = new Set(moved.map((line) => pairKey(line.split("~").slice(0, 2))));
  const scoreOf = new Map(list(relations).map((entry) => [pairKey([entry?.a ?? entry?.polityA, entry?.b ?? entry?.polityB]), Number(entry?.score) || 0]));
  for (const entry of list(answer?.relations)) {
    const pair = [countryOf(entry?.countryA), countryOf(entry?.countryB)];
    const key = pairKey(pair);
    const step = RELATION_STEPS[entry?.change];
    if (!at(entry) || !step || !pair[0] || !pair[1] || fold(pair[0]) === fold(pair[1]) || movedPairs.has(key)) continue;
    movedPairs.add(key);
    const score = Math.max(-100, Math.min(100, (scoreOf.get(key) ?? 0) + step));
    moved.push([pair[0], pair[1], score, "", Number(entry.event), text(entry.why, 240)].join("~"));
    added.relations += 1;
    if (Math.abs(step) >= 25) makeMajor(at(entry));
  }

  // One recorded so before is ended, by the event of this period that tells of
  // the institution: it was never signed.
  for (const agreement of list(agreements)) {
    if (!MAJOR_AGREEMENTS.has(fold(agreement?.type)) || fold(agreement?.status || "active") !== "active" || !/ratif/i.test(text(agreement.title))) continue;
    const bloc = list(blocs).find((entry) => !entry.defence && list(agreement.parties).every((party) => list(entry.countries).some((member) => fold(member) === fold(party))));
    const number = bloc ? events.findIndex((event) => fold(`${event.title} ${event.description}`).includes(fold(bloc.name))) + 1 : 0;
    if (!number || signed.some((line) => line.split("~")[0] === agreement.id)) continue;
    signed.push([agreement.id, "end", fold(agreement.type), list(agreement.parties).join(","), number, text(agreement.title, 120), `It is part of ${text(bloc.name, 80)}.`].join("~"));
    added.agreements += 1;
  }

  // Those who have just signed something together are on better terms for it,
  // every two of them: a pact of four was three countries friendly with the
  // player and strangers to each other. Only up, and only where no event moved
  // the two apart. (Members of one institution: runtime/institutionBenefits.js.)
  const warm = (names, least, number, why) => names.forEach((one, index) => names.slice(index + 1).forEach((other) => {
    const pair = [countryOf(one), countryOf(other)];
    const key = pairKey(pair);
    const score = scoreOf.get(key) ?? 0;
    if (!pair[0] || !pair[1] || fold(pair[0]) === fold(pair[1]) || movedPairs.has(key) || score < 0 || score >= least) return;
    movedPairs.add(key);
    moved.push([pair[0], pair[1], least, "", number, text(why, 240)].join("~"));
    added.relations += 1;
  }));
  for (const line of signed) {
    const [, op, kind, parties, numbers, title] = line.split("~");
    const number = Number(String(numbers).split(",")[0]);
    if (fold(op) === "start" && events[number - 1]) warm(String(parties).split(",").map((party) => text(party, 60)), PARTNERS_LEAST[kind] ?? PARTNERS_LEAST.other, number, `Both signed ${title}.`);
  }

  // One of a kind to a city: a base under construction for three months is told
  // of three times, under three names.
  const siteKey = (kind, city) => `${fold(kind)}@${fold(city)}`;
  const sites = list(markers).map((marker) => ({ kind: fold(marker?.kind).replaceAll("_", " "), where: fold([marker?.name, marker?.at, marker?.city, marker?.note].map((part) => text(part)).join(" ")) }));
  const standing = (kind, city) => sites.some((site) => site.kind === fold(kind) && site.where.includes(fold(city)));
  const begun = new Set();
  for (const entry of list(answer?.buildings)) {
    const event = at(entry);
    if (!event || !countryOf(entry?.country) || !text(entry?.name) || !text(entry?.city)) continue;
    if (allowBuilding && !allowBuilding(event, entry)) continue;
    if (cameToNothing(event) || NO_PLACE.test(text(entry.name))) continue;
    if (list(event.impacts.markerOps).length || standing(entry.kind, entry.city) || begun.has(siteKey(entry.kind, entry.city))) continue;
    begun.add(siteKey(entry.kind, entry.city));
    event.impacts.markerOps = [{
      op: "build", name: text(entry.name, 100), kind: fold(entry.kind).slice(0, 40), ownerCode: countryOf(entry.country),
      at: `city: ${text(entry.city, 60)}`, status: BUILDING_STATUSES.includes(entry.status) ? entry.status : "under_construction",
    }];
    added.buildings += 1;
  }

  return { payload: { ...payload, events, agreementUpdates: signed.join("\n"), relationUpdates: moved.join("\n") }, added };
};

// ---- The same story twice ----------------------------------------------------
//
// A small model takes the recent events in its prompt for a model answer and
// writes them out again: "Uruguayan Economy Shows Resilience Amid Regional
// Turmoil" in January and in February, a climate summit in Paris five times. Of
// a player's first 31 events 6 were copies, of a test campaign's 54, 17.

const COMMON_WORDS = new Set("a an the of in on to for and with at by from as its his her their over after amid between into new under during against near is are".split(" "));
const stem = (word) => word.replace(/ies$/, "y").replace(/(?:es|ed|ing|s)$/, "");
const titleWords = (title) => new Set(text(title).toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter((word) => word && !COMMON_WORDS.has(word)).map(stem));

// Two headlines for one story: most of the words of both.
export const sameStory = (one, other) => {
  const a = titleWords(one);
  const b = titleWords(other);
  const shared = [...a].filter((word) => b.has(word)).length;
  return shared >= 3 && shared / (a.size + b.size - shared) >= 0.65;
};

// The skip's events without those already told, before it or in it. One that is
// the only answer to an order of the player's stays: they are owed its outcome
// (only then, since the model puts order ids on events that have nothing to do
// with them). A period
// is never emptied: below `least`, the first copies stay. `sameTale(event, other)`:
// whether they tell one story by what they mean (retoldEvents.js).
export const withoutRetold = (events, prior, { least = 3, sameTale = () => false } = {}) => {
  const fresh = [];
  const copies = [];
  for (const event of list(events)) {
    const copy = [...list(prior), ...fresh].some((other) => sameStory(other?.title, event?.title) || sameTale(event, other));
    (copy ? copies : fresh).push(event);
  }
  const answered = new Set(fresh.flatMap((event) => list(event?.impacts?.actionIds)));
  const owed = copies.filter((event) => {
    const orders = list(event?.impacts?.actionIds).filter((id) => !answered.has(id));
    orders.forEach((id) => answered.add(id));
    return orders.length > 0;
  });
  const kept = new Set([...fresh, ...owed]);
  for (const event of copies) if (kept.size < least) kept.add(event);
  return { events: list(events).filter((event) => kept.has(event)), retold: list(events).filter((event) => !kept.has(event)).map((event) => text(event?.title, 120)) };
};

// What a local model is told beside the skip's own message. The old headlines are
// not listed for it: shown the list, one answer in three went down it copying.
export const localSkipNote = (player = "") => [
  "[New events only]",
  "The events already in the history above are over. None of them happens again, under the same headline or another.",
  "Before writing each event, ask what happened in it that had NOT happened by the start of this period. If a story in the event history goes on, write only its next step, one that changes something: a deal is broken or takes effect, a strike ends or spreads, a government falls, someone resigns, dies or is arrested, fighting starts or stops. A visit, a statement, a debate, \"markets react\" or \"tensions remain\" is not an event.",
  `At most two of them are about ${text(player, 80) || "the player's country"}: what others do to it, or what happens there without its government. None is about an order its government gave, which is told elsewhere. The rest take the stories under way a step further, and what other governments, armies and peoples do.`,
  "Write the JSON on one line, with no line breaks or spaces between its fields.",
  "Name a head of state or government only when you are certain who held the office on that date; otherwise write the office (\"the president of Paraguay\").",
].join("\n");

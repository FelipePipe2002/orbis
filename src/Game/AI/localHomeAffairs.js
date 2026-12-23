/*! Open Historia — what events changed inside a country, as a small model says it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localHomeAffairs.test.js
//
// What an event changes in a country's politics is one of eighteen operations
// (runtime/politicalActorOps.js), its arguments JSON inside a string; what it
// changes in its economy is the new figure. In 312 events of test campaigns
// Qwen3.5 9B used three of the operations, and appointed the head of a central
// bank, an office nobody can hold here. In a player's campaign of public works,
// tax refunds and research grants the economy stood where it had on the first
// day: "we did changes in the economy and investments and still economy is the
// same, politics too" (2026-12-23).
//
// So a skip answered by a local model is followed by a question about the home
// affairs of its events. It is asked of every figure, and of every event: shown
// the same figures and asked for a list of what moved, the model put down
// nothing. It says which way a figure went and how far, and by which event; what
// the figure is now, and the operations, are worked out here. Import-free, so it
// is tested: the countries as they stand are handed in.

const text = (value, max = 200) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value).toLowerCase();
const within = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

export const LOCAL_HOME_AFFAIRS_TASK = "localHomeAffairs";

// ---- The economy ------------------------------------------------------------------

// The figures of a country's sheet (runtime/countryStats.js): where each is
// kept, what a little and a lot of change come to, and its limits. `share`: of
// a figure already far from nothing a little is a share of it, so that three
// points off an inflation of 200% is not a lot.
const FIGURES = Object.freeze({
  "economic growth": { at: ["economy", "gdpGrowth"], little: 0.3, lot: 1, low: -25, high: 25 },
  inflation: { at: ["economy", "inflation"], little: 0.5, lot: 2, share: 0.06, low: -10, high: 1000 },
  unemployment: { at: ["economy", "unemployment"], little: 0.3, lot: 1.2, low: 0, high: 80 },
  "public debt": { at: ["economy", "publicDebt"], little: 0.8, lot: 4, low: 0, high: 400 },
  "budget balance": { at: ["economy", "budgetBalance"], little: 0.3, lot: 1.2, low: -40, high: 40 },
  stability: { at: ["stability"], little: 2, lot: 6, low: 0, high: 100, whole: true },
  "food autonomy": { at: ["indices", "foodAutonomy"], little: 1, lot: 4, low: 0, high: 100, whole: true },
  "energy autonomy": { at: ["indices", "energyAutonomy"], little: 1, lot: 4, low: 0, high: 100, whole: true },
  "economic independence": { at: ["indices", "economicIndependence"], little: 1, lot: 4, low: 0, high: 100, whole: true },
  "internal security": { at: ["indices", "internalSecurity"], little: 1, lot: 5, low: 0, high: 100, whole: true },
  "international reputation": { at: ["indices", "internationalReputation"], little: 1, lot: 5, low: 0, high: 100, whole: true },
  // How it makes war (runtime/militaryStats.js), 0-100 against the rest of the
  // world. Written as the change, not the figure.
  army: { at: ["military", "land"], little: 1, lot: 4, low: 0, high: 100, whole: true, change: true },
  navy: { at: ["military", "sea"], little: 1, lot: 4, low: 0, high: 100, whole: true, change: true },
  "air force": { at: ["military", "air"], little: 1, lot: 4, low: 0, high: 100, whole: true, change: true },
  "troop quality": { at: ["military", "quality"], little: 1, lot: 4, low: 0, high: 100, whole: true, change: true },
  "military technology": { at: ["military", "technology"], little: 1, lot: 3, low: 0, high: 100, whole: true, change: true },
});
// Asked of the countries beside the player's: what a period's news moves.
const FEW_FIGURES = ["economic growth", "inflation", "budget balance", "stability"];
const UNCHANGED = "unchanged";
const MOVES = Object.freeze({ "up a lot": 1, "up a little": 1, "down a little": -1, "down a lot": -1 });
// What a figure's going up does to how people see their government: most of all
// what they feel themselves.
const FELT = Object.freeze({ "economic growth": 0.4, inflation: -0.4, unemployment: -0.4, stability: 0.4, "public debt": -0.15, "budget balance": 0.15, "internal security": 0.2, "international reputation": 0.15 });
const FELT_MOST = 1.5;
const valueAt = (sheet, path) => path.reduce((value, key) => value?.[key], sheet);

export const FIGURE_NAMES = Object.freeze(Object.keys(FIGURES));

// How far a move takes a figure: what a little or a lot is for it.
const stepOf = (figure, now, move) => {
  const share = figure.share ? Math.abs(now) * figure.share * (move.endsWith("lot") ? 3.5 : 1) : 0;
  return MOVES[move] * Math.max(move.endsWith("lot") ? figure.lot : figure.little, share);
};

// Writes on an event that it moved a figure of a country, from where the sheet
// has it. False where that changes nothing.
export const moveFigure = (event, country, sheet, name, move) => {
  const figure = FIGURES[name];
  if (!figure || !MOVES[move] || !finite(valueAt(sheet, figure.at))) return false;
  const start = Number(valueAt(sheet, figure.at));
  const moved = within(start + stepOf(figure, start, move), figure.low, figure.high);
  const value = figure.whole ? Math.round(moved) : Math.round(moved * 10) / 10;
  if (value === start) return false;
  event.impacts = { ...(event.impacts ?? {}) };
  const changes = list(event.impacts.polityChanges);
  let change = changes.find((other) => other?.operation === "update" && fold(other.code) === fold(country));
  event.impacts.polityChanges = change ? changes : [...changes, change = { operation: "update", code: country }];
  if (figure.change) {
    change.military = { ...change.military, [figure.at[1]]: value - start };
    return true;
  }
  const [group, field] = figure.at.length > 1 ? figure.at : ["", figure.at[0]];
  // Written as the contract has them: the economy's figures as text.
  change.stats = { ...change.stats, ...(group ? { [group]: { ...change.stats?.[group], [field]: group === "economy" ? String(value) : value } } : { [field]: value }) };
  return true;
};

// A country's figures in one line.
export const describeFigures = (name, sheet) => {
  const known = Object.entries(FIGURES).filter(([, figure]) => finite(valueAt(sheet, figure.at)));
  return known.length ? `- ${text(name, 60)}: ${known.map(([figure, { at }]) => `${figure} ${Math.round(Number(valueAt(sheet, at)) * 10) / 10}`).join(", ")}` : "";
};

// ---- Politics -----------------------------------------------------------------------

const OFFICES = Object.freeze({ "head of state": "headOfState", "head of government": "headOfGovernment" });
const SUPPORT = Object.freeze({ "gains a little": 1.5, "gains a lot": 5, "loses a little": -1.5, "loses a lot": -5 });
// Somebody left for later: "New Governor Name", "TBD", "[Name]". A party may well be the New Majority.
const NOBODY = /^(?:tbd|unknown|unnamed|placeholder|n\/a|to be )|\bname$|[[\]<>]/i;
const NO_PERSON = /^(?:the |a )?new (?:\S+ )*(?:name|president|minister|leader|governor|chancellor|king|queen|head|chief)\b/i;
const isPerson = (name) => Boolean(name) && !NOBODY.test(name) && !NO_PERSON.test(name);
const slug = (value) => fold(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const word = (description, max = 80) => ({ type: "string", minLength: 2, maxLength: max, description });
const wordsOf = (description, maxItems, max = 80) => ({ type: "array", minItems: 1, maxItems, items: { type: "string", minLength: 2, maxLength: max }, description });

const politicsSchema = (number, ideologies) => {
  const kind = (change, description, fields, optional = []) => ({
    type: "object", description,
    properties: { change: { type: "string", enum: [change] }, event: number, country: word("Its full name.", 60), ...fields },
    required: ["change", "event", "country", ...Object.keys(fields).filter((key) => !optional.includes(key))], additionalProperties: false,
  });
  return {
    type: "array", maxItems: 6, description: "One record for each event that is not marked nothing.",
    items: { anyOf: [
      kind("new_leader", "A president, monarch or prime minister takes office: elected, sworn in, succeeding, by a coup. No other office.", { office: { type: "string", enum: Object.keys(OFFICES) }, person: word("Who holds it from now on, by name.") }),
      kind("new_government", "A government is formed or falls, or the form of the state changes.", {
        form: word("What it is, such as \"Coalition government\" or \"Military junta\".", 120),
        parties: wordsOf("The parties that govern, the leading one first.", 5),
        next_election: { type: "string", maxLength: 40, description: "When the next national election is due, if the event says so." },
      }, ["parties", "next_election"]),
      kind("election_result", "Votes were counted: each party's share.", {
        parties: { type: "array", minItems: 1, maxItems: 8, items: { type: "object", properties: { party: word("The party."), percent: { type: "integer", minimum: 0, maximum: 100 } }, required: ["party", "percent"], additionalProperties: false } },
      }),
      kind("new_party", "A party is founded, or splits off.", { party: word("Its name."), ideology: ideologies.length ? { type: "string", enum: [...ideologies] } : word("What it stands for."), leader: word("Who leads it.") }, ["leader"]),
      kind("party_ends", "A party is dissolved or merged away.", { party: word("Its name.") }),
    ] },
  };
};

// ---- The question ---------------------------------------------------------------------

// `countries`: [{ name, sheet, parties: [{ name, support, governs }] }], those
// with figures or parties on record, the player's first.
export const buildLocalHomeAffairsRequest = (events, { player = "", countries = [], ideologies = [] } = {}) => {
  const number = { type: "integer", minimum: 1, maximum: events.length, description: "The event's number." };
  const cause = { type: "integer", minimum: 0, maximum: events.length, description: "The event that did it most; 0 for unchanged." };
  const moved = (moves, description) => ({ type: "object", ...(description ? { description } : {}), properties: { goes: { type: "string", enum: [UNCHANGED, ...moves] }, event: cause }, required: ["goes", "event"], additionalProperties: false });
  const every = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });

  const withFigures = countries.map((country) => ({
    ...country,
    line: describeFigures(country.name, country.sheet),
    asked: Object.keys(FIGURES).filter((figure) => finite(valueAt(country.sheet, FIGURES[figure].at)) && (fold(country.name) === fold(player) || FEW_FIGURES.includes(figure))),
  })).filter((country) => country.asked.length);
  const governed = countries.filter((country) => list(country.parties).some((party) => party.governs && finite(party.support)));
  const parties = countries.filter((country) => list(country.parties).length)
    .map((country) => `- ${text(country.name, 60)}: ${list(country.parties).slice(0, 12).map((party) => `${text(party.name, 60)}${finite(party.support) ? ` ${Math.round(Number(party.support))}%` : ""}${party.governs ? " (governs)" : ""}`).join(", ")}`);
  const properties = {
    ...(withFigures.length ? { figures: every(Object.fromEntries(withFigures.map((country) => [country.name, every(Object.fromEntries(country.asked.map((figure) => [figure, moved(Object.keys(MOVES))])))])), "Of each figure, where the events of this period took it. Money spent weighs on the budget balance and the public debt; what it builds or eases shows in growth, unemployment, autonomy or stability. Ships, troops, aircraft or training ordered or paid for raise the force they go to. Most periods move three to six figures of a country that had news, by a little.") } : {}),
    ...(governed.length ? { government_support: every(Object.fromEntries(governed.map((country) => [country.name, moved(Object.keys(SUPPORT))])), "Whether what happened won the governing parties voters or cost them some.") } : {}),
    events: every(Object.fromEntries(events.map((_, index) => [`event${index + 1}`, { type: "string", enum: ["nothing", "new leader", "new government", "election", "party founded or ended"] }])), "Of each event, what it changed in who governs a country. Visits, treaties, laws and debates change nothing here."),
    politics: politicsSchema(number, ideologies),
  };
  return {
    tool: { name: "submit_home_affairs", description: "What the events changed inside the countries.", schema: every(properties) },
    systemPrompt: [
      "You keep the books of an alternate-history strategy game: how countries fare and who governs them. You are given the events of one period, numbered.",
      "Judge by what was done, not by what was hoped for: works begun cost money before they pay, a reform announced has yet to work, and a crisis hurts at once. A measure in force against something moves it the way it was meant to, by a little, unless the text says that it failed.",
      `The player governs ${text(player, 80) || "one of these countries"}.`,
      withFigures.length ? `The figures as they stand. For inflation, unemployment and public debt, up is worse; a budget balance below 0 is a deficit, and up brings it nearer to a surplus.\n${withFigures.map((entry) => entry.line).join("\n")}` : "",
      parties.length ? `The parties:\n${parties.join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: events.map((event, index) => `${index + 1}. ${text(event?.date, 20)} ${text(event?.title, 200)}\n${text(event?.description, 700)}`).join("\n\n"),
  };
};

// ---- Reading the answer ------------------------------------------------------------------

// Shares of one electorate, however they were guessed.
const supportOperations = (shares) => {
  const total = shares.reduce((sum, share) => sum + share.percent, 0);
  return shares.map((share) => ({ op: "set-party-support", args: { partyId: share.id, percent: Math.floor(share.percent * (total > 100 ? 1000 / total : 10) + 1e-6) / 10 } }));
};

// The governing parties win or lose so many points between them, each by its
// size, and the others lose or win them.
export const governmentSupport = (actor, step) => {
  const known = list(actor?.parties).filter((party) => finite(party.support?.percent)).map((party) => ({ id: party.id, percent: Number(party.support.percent) }));
  const governing = new Set([...list(actor?.government?.rulingPartyIds), ...list(actor?.government?.coalitionPartyIds)]);
  // A record that adds up to more than there is, is put right first.
  const all = known.reduce((sum, party) => sum + party.percent, 0);
  const fair = all > 100 ? 100 / all : 1;
  const shares = known.map((party) => ({ ...party, percent: party.percent * fair, governs: governing.has(party.id) }));
  const sumOf = (governs) => shares.filter((party) => party.governs === governs).reduce((sum, party) => sum + party.percent, 0);
  const [mine, others] = [sumOf(true), sumOf(false)];
  if (!step || !mine) return [];
  const won = within(step, -mine, step > 0 && others > 0 ? others : Math.max(0, 100 - mine));
  return supportOperations(shares.map((party) => ({ id: party.id, percent: party.governs ? party.percent * (1 + won / mine) : others > 0 ? party.percent * (1 - won / others) : 0 })));
};

// Whether an event tells of what a record says it changed: the new leader by
// name, a party by name, a government that falls or is formed. A border war
// was once read as a military junta taking the player's government.
const GOVERNMENT_CHANGES = /\b(?:coup|junta|overthr\w+|topple\w*|oust\w*|resign\w*|elect(?:ed|ion|ions)|coalition|cabinet|dissolv\w+|impeach\w*|sworn in|inaugurat\w+|new government|government (?:falls|fell|collaps\w+)|provisional|republic|monarchy|abdicat\w+)\b/i;
const toldBy = (entry, event) => {
  const full = `${event?.title ?? ""} ${event?.description ?? ""}`.toLowerCase();
  const names = (value) => { const words = text(value, 80).toLowerCase().split(/\s+/).filter((word) => word.length > 3); return words.length > 0 && words.some((word) => full.includes(word)); };
  if (entry.change === "new_leader") return full.includes(text(entry.person, 80).toLowerCase().split(/\s+/).at(-1) || "\u0000");
  if (entry.change === "new_government") return GOVERNMENT_CHANGES.test(full) || list(entry.parties).some(names);
  if (entry.change === "new_party" || entry.change === "party_ends") return names(entry.party);
  return true;
};

// One record of politics as operations of the Political World: [{ op, args }],
// none when it says nothing it can hold. `actor`: the country's politics now.
const operationsOf = (entry, { actor }) => {
  const parties = list(actor?.parties);
  const partyOf = (token) => parties.find((party) => [party?.name, party?.shortName, party?.nameNative, party?.id].some((known) => known && fold(known) === fold(token)));
  switch (entry?.change) {
    case "new_leader": {
      const person = text(entry.person, 80);
      return OFFICES[entry.office] && isPerson(person) ? [{ op: "replace-leader", args: { office: OFFICES[entry.office], leader: { name: person } } }] : [];
    }
    case "new_government": {
      const patch = { ...(text(entry.form, 120) ? { form: text(entry.form, 120) } : {}), ...(text(entry.next_election, 40) ? { nextElection: text(entry.next_election, 40) } : {}) };
      const wanted = [...new Set(list(entry.parties).map((party) => text(party, 80)).filter((party) => slug(party) && !NOBODY.test(party)))];
      // A country whose parties are on record is governed by one of them; one
      // with none yet is given those that take office.
      const governing = parties.length ? wanted.map((party) => partyOf(party)?.id).filter(Boolean) : wanted.map(slug);
      return [
        ...(parties.length ? [] : wanted.map((party) => ({ op: "create-party", args: { party: { id: slug(party), name: party } } }))),
        ...(Object.keys(patch).length ? [{ op: "set-government", args: { patch } }] : []),
        ...(governing.length ? [{ op: "form-coalition", args: { rulingPartyIds: governing.slice(0, 1), coalitionPartyIds: governing.slice(1) } }] : []),
      ];
    }
    case "election_result":
      return supportOperations(list(entry.parties).map((share) => ({ id: partyOf(share?.party)?.id, percent: Number(share?.percent) })).filter((share) => share.id && Number.isFinite(share.percent)));
    case "new_party": {
      const party = text(entry.party, 80);
      if (!slug(party) || NOBODY.test(party) || partyOf(party)) return [];
      const leader = text(entry.leader, 80);
      return [{ op: "create-party", args: { party: { id: slug(party), name: party, ideology: text(entry.ideology, 80), role: "opposition", ...(isPerson(leader) ? { leader: { name: leader } } : {}) } } }];
    }
    case "party_ends":
      return partyOf(entry.party) ? [{ op: "dissolve-party", args: { partyId: partyOf(entry.party).id } }] : [];
    default:
      return [];
  }
};

// The skip's payload with what its events changed at home, and what was added.
// `sheetOf(country)`, `actorOf(country)`: the country's figures and its politics
// now; `countryOf(name)`: its name on the map, or "" for none. `actorAfter(country,
// operation)` gives its politics once an operation is applied, so that the next
// one starts from there.
export const mergeLocalHomeAffairs = (payload, answer, { sheetOf = () => null, actorOf = () => null, actorAfter = null, countryOf = (name) => text(name, 60) } = {}) => {
  const events = list(payload?.events).map((event) => ({ ...event, impacts: { ...(event?.impacts ?? {}) } }));
  const added = { figures: 0, politics: 0 };
  // By country, what its figures' moves are worth to its government, and the event that moved the first.
  const felt = new Map();
  for (const [named, moves] of Object.entries(answer?.figures ?? {})) {
    const country = countryOf(named);
    const sheet = country ? sheetOf(country) : null;
    for (const [asked, move] of sheet ? Object.entries(moves ?? {}) : []) {
      const event = events[Number(move?.event) - 1];
      const figure = FIGURES[asked];
      if (!event || !figure || !MOVES[move.goes] || !finite(valueAt(sheet, figure.at))) continue;
      if (!moveFigure(event, country, sheet, asked, move.goes)) continue;
      added.figures += 1;
      const mood = felt.get(country) ?? { event, step: 0 };
      felt.set(country, { ...mood, step: mood.step + (FELT[asked] ?? 0) * MOVES[move.goes] * (move.goes.endsWith("lot") ? 2.5 : 1) });
    }
  }

  const actors = new Map();
  const carry = (event, country, operations) => {
    for (const { op, args } of operations) {
      event.impacts.politicalActorOps = [...list(event.impacts.politicalActorOps), { op, polityKey: country, argsJson: JSON.stringify(args) }];
      if (actorAfter) actors.set(country, actorAfter(country, { op, polityKey: country, ...args }) ?? actors.get(country));
      if (op === "replace-leader" || op === "set-government") event.importance = "major";
      added.politics += 1;
    }
  };
  const seen = new Set();
  // What an event did to who governs may be on it already, counted by the game (localHome.js).
  const settled = new Set(events.filter((event) => list(event.impacts.politicalActorOps).length));
  for (const entry of list(answer?.politics)) {
    const event = events[Number(entry?.event) - 1];
    const country = countryOf(entry?.country);
    if (!event || settled.has(event) || !country || !toldBy(entry, event) || (answer?.events?.[`event${Number(entry.event)}`] ?? "nothing") === "nothing") continue;
    const said = JSON.stringify([entry.change, fold(country), entry.party ?? entry.person ?? entry.form ?? ""]);
    if (seen.has(said)) continue;
    seen.add(said);
    carry(event, country, operationsOf(entry, { actor: actors.get(country) ?? actorOf(country) }));
  }
  // After an election the votes are the ones that were counted.
  const counted = new Set(list(answer?.politics).filter((entry) => entry?.change === "election_result").map((entry) => fold(entry.country)));
  for (const event of settled) for (const { op, polityKey } of event.impacts.politicalActorOps) if (op === "set-party-support") counted.add(fold(polityKey));
  for (const [named, move] of Object.entries(answer?.government_support ?? {})) {
    const event = events[Number(move?.event) - 1];
    const country = countryOf(named);
    if (!country || counted.has(fold(named))) continue;
    // Said to be unchanged, it goes a little way with how the country fares.
    const mood = felt.get(country);
    if (event && SUPPORT[move.goes]) carry(event, country, governmentSupport(actors.get(country) ?? actorOf(country), SUPPORT[move.goes]));
    else if (mood && Math.abs(mood.step) >= 0.2) carry(mood.event, country, governmentSupport(actors.get(country) ?? actorOf(country), within(mood.step, -FELT_MOST, FELT_MOST)));
  }
  return { payload: { ...payload, events }, added };
};

/*! Open Historia — what came of the player's orders © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/orderResults.test.js
//
// An order leaves the queue when a time skip answers it (AI/playerFocus.js
// settleOrders), and then it was gone: the Actions panel said "No actions
// submitted yet", and the player had to find what became of it among the events.
// So the turn writes on each order it answered what came of it: the event that
// tells of it, how it went where the simulator said so, and what that event
// changed for the player's country. The Results tab (GameUI/orderResults.jsx)
// lists them by turn. Plain data, no React and no AI, so node can test it.

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 1e4).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const number = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Math.round(Number(value) * 10) / 10);

export const ORDER_OUTCOMES = Object.freeze(["done", "part", "begun", "refused"]);

// The figures of a sheet a change can name: where each is kept, and which way is
// good for the country. `points`: written with a % after it.
export const SHEET_FIGURES = Object.freeze({
  growth: { label: "Economic growth", at: ["economy", "gdpGrowth"], good: 1, points: true },
  inflation: { label: "Inflation", at: ["economy", "inflation"], good: -1, points: true },
  unemployment: { label: "Unemployment", at: ["economy", "unemployment"], good: -1, points: true },
  debt: { label: "Public debt", at: ["economy", "publicDebt"], good: -1, points: true },
  balance: { label: "Budget balance", at: ["economy", "budgetBalance"], good: 1, points: true },
  stability: { label: "Stability", at: ["stability"], good: 1 },
  food: { label: "Food autonomy", at: ["indices", "foodAutonomy"], good: 1 },
  energy: { label: "Energy autonomy", at: ["indices", "energyAutonomy"], good: 1 },
  independence: { label: "Economic independence", at: ["indices", "economicIndependence"], good: 1 },
  security: { label: "Internal security", at: ["indices", "internalSecurity"], good: 1 },
  reputation: { label: "International reputation", at: ["indices", "internationalReputation"], good: 1 },
  army: { label: "Army", at: ["military", "land"], good: 1 },
  navy: { label: "Navy", at: ["military", "sea"], good: 1 },
  airForce: { label: "Air force", at: ["military", "air"], good: 1 },
  quality: { label: "Troop quality", at: ["military", "quality"], good: 1 },
  technology: { label: "Military technology", at: ["military", "technology"], good: 1 },
});
const CHANGE_KINDS = new Set(["figure", "relation", "agreement", "project", "structure", "support"]);
const MOST_CHANGES = 8;
const valueAt = (holder, path) => path.reduce((value, key) => value?.[key], holder);

// One change as it is kept: { kind, what, from?, to? }.
export const normalizeChange = (raw) => {
  const kind = clean(raw?.kind, 20);
  const what = clean(raw?.what, 120);
  if (!CHANGE_KINDS.has(kind) || !what || (kind === "figure" && !SHEET_FIGURES[what])) return null;
  const from = number(raw.from);
  const to = number(raw.to);
  return { kind, what, ...(from === null ? {} : { from }), ...(to === null ? {} : { to }) };
};

export const normalizeOrderResult = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const eventId = clean(raw.eventId, 120);
  const title = clean(raw.title, 200);
  if (!eventId && !title) return null;
  const outcome = ORDER_OUTCOMES.includes(raw.outcome) ? raw.outcome : "";
  const changes = list(raw.changes).map(normalizeChange).filter(Boolean).slice(0, MOST_CHANGES);
  return { eventId, title, date: clean(raw.date, 20), ...(outcome ? { outcome } : {}), ...(changes.length ? { changes } : {}) };
};

const answersOf = (event) => {
  const cited = list(event?.impacts?.actionIds).map((id) => clean(id, 200)).filter(Boolean);
  return cited.length ? cited : [event?.agency?.authority === "player-order" ? clean(event.agency.authorityRef, 200) : ""].filter(Boolean);
};

// What an event changed for a country, between the world before the turn and after it.
export const changesByEvent = (event, { before = {}, after = {}, country = "" } = {}) => {
  const id = clean(event?.id, 200);
  const mine = fold(country);
  const changes = [];
  const sheet = before?.countryStats?.[country];
  const update = list(event?.impacts?.polityChanges).filter((change) => fold(change?.code) === mine);
  for (const [what, figure] of Object.entries(SHEET_FIGURES)) {
    const from = number(valueAt(sheet, figure.at));
    for (const change of update) {
      const told = number(valueAt(change?.stats, figure.at));
      const step = figure.at[0] === "military" ? number(change?.military?.[figure.at[1]]) : null;
      const to = told ?? (step !== null && from !== null ? from + step : null);
      if (to !== null && to !== from) changes.push({ kind: "figure", what, from, to });
    }
  }
  const named = (entry) => Boolean(id) && list(entry?.sourceEventIds ?? entry?.eventIds).includes(id);
  const had = (key, entry) => list(before?.[key]).some((other) => other?.id === entry.id);
  for (const relation of list(after?.relations).filter(named)) {
    const other = fold(relation.a) === mine ? relation.b : fold(relation.b) === mine ? relation.a : "";
    const from = number(list(before?.relations).find((entry) => entry?.id === relation.id)?.score) ?? 0;
    if (other && from !== number(relation.score)) changes.push({ kind: "relation", what: other, from, to: relation.score });
  }
  for (const agreement of list(after?.agreements).filter(named)) {
    if (!had("agreements", agreement) && list(agreement.parties).some((party) => fold(party) === mine)) changes.push({ kind: "agreement", what: agreement.title });
  }
  for (const project of list(after?.projects).filter((entry) => named(entry) && !had("projects", entry))) changes.push({ kind: "project", what: project.name });
  for (const marker of list(after?.markers).filter((entry) => named(entry) && !had("markers", entry))) changes.push({ kind: "structure", what: marker.name });
  return changes.map(normalizeChange).filter(Boolean).slice(0, MOST_CHANGES);
};

// The orders with what came of those this turn answered written on them.
// `outcomes`: { [order id]: one of ORDER_OUTCOMES }, where the simulator said.
export const withOrderResults = (actions, events, { round = 0, before, after, country = "", outcomes = {} } = {}) => {
  const byOrder = new Map();
  // (Told by two events, it is the one written for it: AI/localPlayerEvents.js marks those the player's.)
  for (const event of list(events)) for (const id of answersOf(event)) if (!byOrder.has(id) || (event.playerRelated === true && byOrder.get(id).playerRelated !== true)) byOrder.set(id, event);
  return list(actions).map((action) => {
    const event = action?.status === "resolved" && action.resolvedRound === round && !action.result ? byOrder.get(clean(action.id, 200)) : null;
    if (!event) return action;
    const result = normalizeOrderResult({
      eventId: event.id, title: event.title, date: event.date, outcome: outcomes?.[action.id],
      changes: changesByEvent(event, { before, after, country: clean(action.ownerCode) || country }),
    });
    return result ? { ...action, result } : action;
  });
};

// The answered orders by turn, the newest first: [{ round, date, orders:
// [{ id, title, text, result }] }]. An order answered before results were kept
// is given its event where the words of the two agree (`tells`); `hidden`: ids
// of events the player has not been shown yet, whose orders wait with them.
export const orderHistory = (actions, events, { hidden = new Set(), tells = () => true, most = 60 } = {}) => {
  const byOrder = new Map();
  for (const event of list(events)) for (const id of answersOf(event)) byOrder.set(id, [...(byOrder.get(id) ?? []), event]);
  const turns = new Map();
  const answered = list(actions).filter((action) => action?.status === "resolved" && action.kind !== "chat" && !action.unitRevert && Number.isInteger(action.resolvedRound)).slice(-most);
  for (const action of answered) {
    let result = normalizeOrderResult(action.result);
    if (!result) {
      const event = list(byOrder.get(clean(action.id, 200))).find((entry) => tells(entry, action));
      result = event ? normalizeOrderResult({ eventId: event.id, title: event.title, date: event.date }) : null;
    }
    if (result && hidden.has(result.eventId)) continue;
    const turn = turns.get(action.resolvedRound) ?? { round: action.resolvedRound, date: "", orders: [] };
    turn.orders.push({ id: action.id, title: clean(action.title, 400), text: clean(action.text, 1200), result });
    if (result?.date && result.date > turn.date) turn.date = result.date;
    turns.set(action.resolvedRound, turn);
  }
  return [...turns.values()].sort((one, other) => other.round - one.round);
};

/*! Open Historia — a decision the game puts to the player © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/decisions.test.js
//
// Every other turn or so something that happened at home comes back to the
// player as a question: the strikers want the wage freeze gone; give in,
// negotiate or hold firm? Each answer has a gain and a price, said before it is
// chosen (AI/localDecision.js asks for them). Choosing does two things. The gain
// and the price are paid at once, by what a little and a lot come to for each
// figure here; and the choice is queued as an order, so the next time skip tells
// what came of it. A decision nobody took costs the government some stability.
//
// world.decision holds the one that is open, world.decisions the last that were
// settled, for the Results tab. Plain data, no React and no AI.
//
// One a force at home presses for (runtime/homePolitics.js) names it (`force`),
// and each answer says how far it meets what was asked (`meets`).
import { MEETS, UNANSWERED, withForceAnswered } from "./homePolitics.js";
import { SHEET_FIGURES, normalizeChange } from "./orderResults.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 1e4).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const whole = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0);

// At least this many turns from one decision to the next.
export const DECISION_COOLDOWN = 2;
export const IGNORED_COST = 2;
const KEPT = 12;

// What a small and a large move come to for each figure. `share`: of a figure
// far from nothing a move is a share of it, as in localHomeAffairs.js.
const STEPS = Object.freeze({
  growth: [0.3, 0.8], inflation: [0.5, 1.5], unemployment: [0.3, 0.8], debt: [0.8, 2.5], balance: [0.3, 0.8], stability: [2, 5],
  food: [1, 3], energy: [1, 3], independence: [1, 3], security: [1, 4], reputation: [1, 4], army: [1, 3], navy: [1, 3], airForce: [1, 3], quality: [1, 3], technology: [1, 2],
});
const SHARE = Object.freeze({ inflation: 0.05 });
const SUPPORT_STEPS = [1.5, 4];
const RELATION_STEPS = [5, 12];
// What an option can touch beside the figures of the sheet.
export const SUPPORT = "support";
export const DECISION_FIGURES = Object.freeze([...Object.keys(STEPS), SUPPORT]);

const effect = (raw) => {
  const what = clean(raw?.what, 40);
  return DECISION_FIGURES.includes(what) ? { what, large: raw.large === true } : null;
};
const normalizeOption = (raw, index) => {
  const label = clean(raw?.label, 80);
  const gain = effect(raw?.gain);
  const cost = effect(raw?.cost);
  if (!label || !gain || !cost || gain.what === cost.what) return null;
  const country = clean(raw?.abroad?.country, 80);
  return { id: `option-${index + 1}`, label, text: clean(raw.text, 400), gain, cost, ...(country ? { abroad: { country, better: raw.abroad.better === true } } : {}), ...(raw?.meets in MEETS ? { meets: raw.meets } : {}) };
};

// The open decision, or null for one that is not whole.
export const normalizeDecision = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const title = clean(raw.title, 160);
  const options = list(raw.options).map(normalizeOption).filter(Boolean).slice(0, 4);
  if (!title || options.length < 2) return null;
  return { id: clean(raw.id, 80) || `decision-${whole(raw.round)}`, round: whole(raw.round), date: clean(raw.date, 20), eventId: clean(raw.eventId, 120), title, text: clean(raw.text, 700), options, ...(clean(raw.force, 140) ? { force: clean(raw.force, 140), forceName: clean(raw.forceName, 80) } : {}) };
};

// Those settled: what was chosen ("" for nothing) and what it changed at once.
export const normalizeDecisions = (raw) => list(raw).map((entry) => {
  const title = clean(entry?.title, 160);
  return title ? {
    id: clean(entry.id, 80), round: whole(entry.round), date: clean(entry.date, 20), title, chosen: clean(entry.chosen, 80),
    ...(clean(entry.orderId, 200) ? { orderId: clean(entry.orderId, 200) } : {}),
    changes: list(entry.changes).map(normalizeChange).filter(Boolean).slice(0, 6),
  } : null;
}).filter(Boolean).slice(-KEPT);

// Whether a turn that lands on `round` may bring one.
export const decisionDue = (world, round) => {
  const last = Math.max(whole(world?.decision?.round), ...list(world?.decisions).map((entry) => whole(entry?.round)), 0);
  return !last || whole(round) - last >= DECISION_COOLDOWN;
};

const at = (holder, path) => path.reduce((value, key) => value?.[key], holder);
const withFigure = (sheet, what, move) => {
  const figure = SHEET_FIGURES[what];
  const now = at(sheet, figure.at);
  if (now === null || now === undefined || now === "" || !Number.isFinite(Number(now))) return null;
  const [small, large] = STEPS[what];
  const step = Math.max(move.large ? large : small, Math.abs(Number(now)) * (SHARE[what] ?? 0) * (move.large ? 2 : 1));
  const range = figure.points ? [-100, 1000] : [0, 100];
  const raw = Math.max(range[0], Math.min(range[1], Number(now) + move.way * figure.good * step));
  const to = figure.points ? Math.round(raw * 10) / 10 : Math.round(raw);
  const [group, field] = figure.at;
  const next = field ? { ...sheet, [group]: { ...sheet[group], [field]: to } } : { ...sheet, [group]: to };
  return { sheet: next, change: { kind: "figure", what, from: Math.round(Number(now) * 10) / 10, to } };
};

// The moves of an option, for the screen: what gets better and what worse.
export const movesOf = (option) => [{ ...option.gain, way: 1 }, { ...option.cost, way: -1 }];

// { world, order, record }: the world once `optionId` is chosen, the order that
// carries it into the next time skip, and what is kept of it. Null where there
// is no such decision. `moveSupport(world, points)`: the world with the
// governing parties that many points up or down, or null where it has none.
export const chooseOption = (world, optionId, { country = "", date = "", round = 0, orderId = "", now = "", moveSupport = () => null } = {}) => {
  const decision = normalizeDecision(world?.decision);
  const option = decision?.options.find((entry) => entry.id === optionId);
  if (!option) return null;
  let next = { ...world };
  const changes = [];
  for (const move of movesOf(option)) {
    if (move.what === SUPPORT) {
      const points = move.way * SUPPORT_STEPS[move.large ? 1 : 0];
      const moved = moveSupport(next, points);
      if (moved) { next = moved; changes.push({ kind: "support", what: country, to: points }); }
      continue;
    }
    const read = next.countryStats?.[country] ? withFigure(next.countryStats[country], move.what, move) : null;
    if (!read) continue;
    next = { ...next, countryStats: { ...next.countryStats, [country]: read.sheet } };
    changes.push(read.change);
  }
  if (option.abroad) {
    const other = option.abroad.country;
    const pair = (relation) => [relation?.a, relation?.b].map(fold).sort().join("|") === [country, other].map(fold).sort().join("|");
    const known = list(next.relations).find(pair);
    const from = Number(known?.score) || 0;
    const to = Math.max(-100, Math.min(100, from + (option.abroad.better ? 1 : -1) * RELATION_STEPS[option.gain.large || option.cost.large ? 1 : 0]));
    const { status: _status, ...kept } = known ?? { id: `relation-${fold(country)}-${fold(other)}`.replace(/\s+/g, "-"), a: country, b: other, sourceEventIds: [], createdRound: round };
    next = { ...next, relations: [...list(next.relations).filter((relation) => !pair(relation)), { ...kept, score: to, summary: clean(`${decision.title}: ${option.label}`, 300), lastUpdatedDate: date, updatedRound: round }] };
    changes.push({ kind: "relation", what: other, from, to });
  }
  if (decision.force && option.meets) next = withForceAnswered(next, decision.force, MEETS[option.meets]);
  const record = { id: decision.id, round: decision.round, date: clean(date, 20) || decision.date, title: decision.title, chosen: option.label, orderId, changes };
  const text = clean(`${decision.title}. ${decision.text} The government's decision: ${option.label}. ${option.text}`, 1400);
  return {
    world: { ...next, decision: null, decisions: normalizeDecisions([...list(world.decisions), record]) },
    order: { id: orderId, kind: "action", source: "decision", status: "planned", title: clean(`${option.label}: ${decision.title}`, 200), text, rawInput: text, createdAt: now, invitees: [], participants: [], chatStarter: "", suggestionTopic: "" },
    record,
  };
};

// The world with an open decision let lie: a government that does not decide loses some stability.
export const leaveUndecided = (world, { country = "", date = "" } = {}) => {
  const decision = normalizeDecision(world?.decision);
  if (!decision) return world?.decision ? { ...world, decision: null } : world;
  const sheet = world.countryStats?.[country];
  const now = Number(sheet?.stability);
  const costs = sheet && Number.isFinite(now);
  const to = Math.max(0, Math.round(now) - IGNORED_COST);
  return {
    ...(decision.force ? withForceAnswered(world, decision.force, UNANSWERED) : world), decision: null,
    ...(costs ? { countryStats: { ...world.countryStats, [country]: { ...sheet, stability: to } } } : {}),
    decisions: normalizeDecisions([...list(world.decisions), { id: decision.id, round: decision.round, date: clean(date, 20) || decision.date, title: decision.title, chosen: "", changes: costs ? [{ kind: "figure", what: "stability", from: now, to }] : [] }]),
  };
};

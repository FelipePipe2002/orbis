/*! Orbis — conditions on government orders. AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { uiString } from "./translator.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { projectSites } from "./projectSites.js";

const list = value => Array.isArray(value) ? value : [];
const clean = (v, n = 200) => typeof v === "string" ? v.trim().slice(0, n) : "";
const day = value => isGameDate(clean(value)) ? clean(value) : "";
const kinds = ["plan", "work", "payment", "both", "postponed", "rejected", "breach", "paid", "diversion"];

// The selector in Actions records a decision the player has actually made.
// This is deliberately not a field in any model's response schema.
export const normalizeAuthorization = value => {
  if (!kinds.includes(value?.kind) || !day(value.date)) return null;
  const { kind, date } = value;
  if (kind === "plan") return { kind, date };
  const orderId = clean(value.orderId);
  if (!orderId) return null;
  const result = { kind, date, orderId };
  if (["breach", "diversion"].includes(kind)) {
    result.actor = clean(value.actor);
    if (!result.actor) return null;
  }
  if (result.actor || kind === "paid") {
    result.evidence = clean(value.evidence, 500);
    if (!result.evidence || (kind !== "breach" && (!/\p{N}/u.test(result.evidence) || !/\p{L}/u.test(result.evidence)))) return null;
  }
  return result;
};

// An event carries a dated finding for replay and advice, never a grant.
export const normalizeMandateRecord = value => {
  const orderId = clean(value?.orderId);
  if (!orderId) return null;
  const record = { orderId, work: value.work === true, payment: value.payment === true, stage: clean(value.stage, 30) };
  if (value.unverified === true) record.unverified = true;
  for (const key of ["decision", "breach", "receipt"]) if (clean(value[key])) record[key] = clean(value[key]);
  return record;
};

const wordsOf = order => order.text || order.rawInput || order.title || "";
// Compatibility with earlier free-form orders. Text may add a hold, never
// lift one. Explicit planning and decision records need no language matching.
const hold = /\b(?:no|neither|never|do not|don't|without|prohibit|forbid|withhold|defer|sin|sem|sans|nenhum|aucun|kein)\b[^.!?\n]{0,65}\b(?:construct\w*|build\w*|work|payments?|pay|spend\w*|funds?|disburs\w*|obras?|pagos?|pagamentos?|travaux|paiements?|bau|zahlungen)\b|\b(?:planning|feasibility|design|estimates?|survey|proposal)(?: meeting)? only\b|\b(?:requires?|subject to|pending|until|awaiting|before)\b[^.!?\n]{0,40}\b(?:vote|approval|authori[sz]ation|consent)\b/iu;
const orderAuth = a => a.source === "manual" && a.kind !== "chat" ? normalizeAuthorization(a.authorization) : null;
const tokens = text => new Set(String(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(t =>
  !/^(?:the|and|for|its|any|are|will|only|that|project|public|order|work|works|planned|authority|design|proposal|government|construction|payments?|until|approval|vote|with|from|this|not|before|after|separate|build|planning|estimates?|commission|budget|cost|audit|survey|hearing|new|city|local|has|been|about|into|authorize|authorise|report|open|please|their|minister|ministry|council|what|whether|needed|started|actually|original|paid|next|that|how|doing|most|has|have|when|now|decision|affordable|choose|publish|timetable|provisional|will|can|should|until|vote|hold|meeting|design|ask|city)$/.test(t)));
const overlaps = (one, other) => {
  let count = 0;
  for (const word of one) if (other.has(word) && ++count >= 2) return true;
  return false;
};
const ordersIn = (actions, world) => {
  const byId = new Map();
  for (const turn of [...list(world?.simulationHistory)].reverse()) for (const a of list(turn.plannedActions)) if (a?.id) byId.set(a.id, a);
  for (const a of list(actions)) if (a?.id) byId.set(a.id, a);
  return [...byId.values()];
};
export const planningOrders = actions => {
  const plans = [];
  for (const a of list(actions)) {
    if (!a?.id || a.kind === "chat") continue;
    const auth = orderAuth(a);
    if (auth) {
      if (auth.kind === "plan") plans.push(a);
      continue;
    }
    if (!hold.test(wordsOf(a))) continue;
    const terms = tokens(wordsOf(a));
    const followUp = /\b(?:audit|report|hearing)\b/i.test(wordsOf(a));
    if (!plans.some(p => p.ownerCode === a.ownerCode && (overlaps(tokens(wordsOf(p)), terms) ||
        followUp && [...tokens(wordsOf(p))].some(term => terms.has(term))))) plans.push(a);
  }
  return plans;
};
const refs = e => [...list(e?.impacts?.actionIds), e?.agency?.authorityRef].filter(Boolean);
const content = e => [e?.title, e?.description, e?.digest].filter(Boolean).join(" ");
const survey = /\b(?:surveys?|studies|feasibility|tenders?|site inspections?|sondages?|estudios?|levantamentos?)\b/i;
const contract = /\b(?:contract|tender|bid|contrato|marché)\b/i;
const paymentClaim = /\b(?:paid|disbursed|spent|debited|has transferred|were transferred|pagado|pagou|pagos|versé|payé|gezahlt)\b/i;
const workClaim = /\b(?:construction|building|work)\s+(?:(?:has|had|is|was|already|now|have)\s+)*(?:begun|began|started|underway|under way|resumed|completed|in progress)|\b(?:started|began|resumed|stalled|ongoing) construction\b/i;
const stageOf = text => /\b(?:audit|inspection)\b/i.test(text) ? "audit" : contract.test(text) ? "contract" : "planning";
const decisionDate = a => orderAuth(a)?.date || day(a.result?.date);

// Two independent rights. A vote to pay is not proof of a transfer. A
// documented violation applies only to its own event, never the next one.
const finding = (plan, event, decisions) => {
  const state = { orderId: plan.id, work: false, payment: false, stage: stageOf(content(event)) };
  for (const a of decisions) {
    const auth = orderAuth(a);
    if (auth?.orderId !== plan.id || a.id === plan.id || plan.status !== "resolved" || a.overdue ||
        (a.ownerCode && plan.ownerCode && a.ownerCode !== plan.ownerCode) ||
        !day(event.date) || !decisionDate(plan) || compareGameDates(auth.date, event.date) > 0 || compareGameDates(auth.date, decisionDate(plan)) < 0 ||
        ["refused", "rejected", "postponed", "failed"].includes(a.result?.outcome)) continue;
    const linked = a.result?.eventId ? event.id === a.result.eventId : refs(event).includes(a.id);
    if (auth.kind === "breach" || auth.kind === "diversion") {
      if (linked) {
        state.breach = a.id;
        if (auth.kind === "diversion") state.receipt = a.id;
      }
    } else if (auth.kind === "paid") {
      if (state.payment) state.receipt = a.id;
    } else {
      state.decision = a.id;
      if (["postponed", "rejected"].includes(auth.kind)) state.work = state.payment = false;
      if (["work", "both"].includes(auth.kind)) state.work = true;
      if (["payment", "both"].includes(auth.kind)) state.payment = true;
    }
  }
  return state;
};

export const mandateBrief = ({ actions, world, events = [], date, player } = {}) => {
  const orders = ordersIn(actions, world).filter(a => publicRecord(a) && (!a.ownerCode || !player || a.ownerCode === player));
  const plans = planningOrders(orders);
  const asOf = date || list(events).at(-1)?.date || "9999-12-31";
  const { brief } = projectSites({ orders, plans, world: world || {}, priorEvents: [], events: [], player, date: asOf });
  if (!plans.length && !brief) return "";
  const lines = plans.slice(-10).map(plan => {
    const state = finding(plan, { date: asOf }, orders);
    const decisions = orders.filter(a => {
      const auth = orderAuth(a);
      return auth?.orderId === plan.id && compareGameDates(auth.date, asOf) <= 0 && (state.decision === a.id || state.receipt === a.id ||
        events.some(e => publicRecord(e) && e.mandate?.breach === a.id));
    }).map(a => {
      const auth = orderAuth(a);
      return [auth.date, auth.kind, auth.actor, publicText(auth.evidence)].filter(Boolean).join(" ");
    });
    return [publicText(wordsOf(plan)).slice(0, 650), "Work " + (state.work ? "authorized" : "on hold"),
      "payments " + (state.payment ? "authorized" : "on hold"), state.receipt ? "see receipt" : "no confirmed payment", ...decisions].join(" | ");
  });
  return ["Government decisions " + (player || "") + ". Apply only to the named proposals. Estimates, hearings, survey tenders, allegations and press reports cannot start construction, prove spending or grant consent. A breach is not approval.", ...lines,
    ...(brief ? ["Keep the recorded sites below. A hearing, estimate, audit or proposal elsewhere never relocates a project.", brief] : [])].join("\n");
};

const safeFinances = (changes, player, allow) => list(changes).map(change => {
  if (allow || (player && change.code && change.code !== player) || !change.stats) return change;
  const stats = { ...change.stats };
  if (stats.economy) {
    stats.economy = { ...stats.economy };
    delete stats.economy.publicDebt;
    delete stats.economy.budgetBalance;
  }
  delete stats.publicDebt;
  delete stats.budgetBalance;
  return { ...change, stats };
});

const stripRelease = raw => {
  const op = { ...raw };
  delete op.workRelease;
  delete op.workBreach;
  delete op.mandateId;
  for (const field of ["project", "patch"]) if (raw[field] && typeof raw[field] === "object") {
    op[field] = { ...raw[field] };
    delete op[field].mandateId;
    delete op[field].workRelease;
    delete op[field].workBreach;
  }
  return op;
};

// Keep the source's claim available to investigate, and separate it from
// recorded facts. Rechecking an already marked event must not add a second label.
const checkedReport = (event, record, receipt) => {
  const text = content(event).replace(/\b(?:nothing|never|not|no|will|would|might|could|must|whether) (?:\w+ ){0,5}(?:paid|disbursed|spent|begun|started|completed)\b/gi, "");
  const amount = receipt?.evidence.split(" · ")[0];
  const matches = amount && text.toLowerCase().includes(amount.toLowerCase());
  const unsupported = !matches && paymentClaim.test(text) ||
    !record.work && (!record.breach || record.receipt === record.breach) && workClaim.test(text);
  const warning = uiString("Unverified report.");
  if (!unsupported && !event.description?.startsWith(warning)) return event;
  record.unverified = true;
  if (event.description?.startsWith(warning)) return event;
  const note = [warning, !record.receipt && uiString("No payment is recorded."), !record.work && !record.breach && uiString("Work has not been authorized.")].filter(Boolean).join(" ");
  return { ...event, title: uiString("Unverified report · {{title}}", { title: event.title }), description: note + "\n" + (event.description || ""),
    ...(event.digest ? { digest: note } : {}) };
};

// Rebuild links from the saved orders and their own event/project history.
// Text and story matches can extend restrictions to an unlabelled follow-up.
// They never release a *different* project, even on the same board pass.
export const checkMandates = ({ actions, world = {}, events = [], priorEvents = [], player, date, outcomes = {}, gazetteer, sitesOnly = false } = {}) => {
  const orders = ordersIn(actions, world).filter(a => !a.ownerCode || !player || a.ownerCode === player);
  const plans = planningOrders(orders);
  const agreements = orders.filter(a => orderAuth(a) && !["refused", "failed", "rejected", "postponed"].includes(outcomes?.[a.id])).sort((a, b) => compareGameDates(decisionDate(a), decisionDate(b)));
  const byId = new Map(plans.map(p => [p.id, p]));
  const orderPlans = new Map(byId);
  const eventPlans = new Map();
  const stories = new Map();
  const vocabulary = plans.map(p => [p, tokens(wordsOf(p))]);
  const named = (text, followUp = false) => {
    if (!text || !plans.length) return;
    const words = tokens(text);
    const matches = vocabulary.filter(([, terms]) => overlaps(terms, words));
    if (matches.length) return matches[0][0];
    if (followUp) {
      const candidates = vocabulary.filter(([, terms]) => [...terms].some(term => words.has(term)));
      if (candidates.length === 1) return candidates[0][0];
    }
  };
  for (const a of orders) {
    const p = byId.get(orderAuth(a)?.orderId) || byId.get(a.id) || named(wordsOf(a), hold.test(wordsOf(a)));
    if (!p) continue;
    orderPlans.set(a.id, p);
    if (a.result?.eventId && !eventPlans.has(a.result.eventId)) eventPlans.set(a.result.eventId, p);
  }
  const linked = e => refs(e).length ? refs(e).map(id => orderPlans.get(id)).find(Boolean) : eventPlans.get(e?.id);
  const learn = (e, plan) => {
    if (!plan) return;
    if (e.id) eventPlans.set(e.id, plan);
    for (const id of list(e.storylineIds)) if (id && !stories.has(id)) stories.set(id, plan);
  };
  if (plans.length) for (const e of list(priorEvents)) learn(e, byId.get(e.mandate?.orderId) || linked(e));
  for (const e of events) learn(e, linked(e));
  const existingPlan = item => byId.get(item?.mandateId) ||
    [...list(item?.sourceEventIds), ...list(item?.eventIds)].map(id => eventPlans.get(id)).find(Boolean) || named(item?.name);
  const match = (op, pool) => {
    const id = op.projectId || op.markerId || op.project?.id || op.marker?.id || op.id;
    const name = clean(op.project?.name || op.marker?.name || op.name || op.project).toLowerCase();
    return list(pool).find(item => item.id && item.id === id) ||
      list(pool).find(item => name && item.name?.toLowerCase() === name);
  };
  const forEvent = e => {
    if (!plans.length) return;
    const imp = e?.impacts;
    const plan = linked(e) || list(e?.storylineIds).map(id => stories.get(id)).find(Boolean) || named(content(e));
    if (plan) return plan;
    for (const [ops, pool] of [[imp?.markerOps, world.markers], [imp?.projectOps, world.projects]]) {
      for (const op of list(ops)) {
        if (!op) continue;
        const p = existingPlan(match(op, pool)) || named(op.marker?.name || op.project?.name || op.name);
        if (p) return p;
      }
    }
  };
  const other = obj => player && obj?.ownerCode && obj.ownerCode !== player;
  const sites = projectSites({ orders, plans, world, events, priorEvents, player, date, outcomes, gazetteer, planOf: forEvent });
  if (sitesOnly) return sites;
  const stateOf = (plan, e) => finding(plan, e, agreements);
  const workBreach = s => s.breach && s.breach !== s.receipt;
  const projects = (ops, event = {}, pool = world.projects) => {
    const source = forEvent(event);
    return sites.projects(ops, event).flatMap(raw => {
      if (!raw || typeof raw !== "object") return [];
      const op = stripRelease(raw);
      if (!plans.length) return op;
      const item = op.project && typeof op.project === "object" ? op.project : op;
      const existing = match(op, pool);
      if (other(existing || item)) return op;
      const explicit = existingPlan(existing);
      const plan = explicit || named(item.name) || source;
      if (!plan) return op;
      const state = stateOf(plan, event.date ? event : { ...event, date });
      const create = ["create", "add", "start", "launch", "open"].includes(clean(op.op || op.action).toLowerCase());
      // A separate hearing, design review or audit may itself progress.
      // Do not turn its completion into a construction or spending reward.
      const task = existing || item;
      if (!task.mandateId && /\b(?:hearing|audit|design review|feasibility study|estimates review)\b/i.test(task.name) &&
          !/\b(?:construction|building|build|pay|spend)\b/i.test(task.name + " " + (task.summary || ""))) {
        const body = op.patch || item;
        delete body.onComplete;
        return op;
      }
      if (state.work || workBreach(state)) {
        const release = state.work ? { workRelease: plan.id } : { workBreach: plan.id };
        if (create && workBreach(state)) item.mandateId = plan.id;
        const body = op.patch || item;
        if (body.onComplete?.polityChanges) body.onComplete = { ...body.onComplete,
          polityChanges: safeFinances(body.onComplete.polityChanges, player, false) };
        return { ...op, ...release };
      }
      if (!create) {
        if (["cancel", "abandon", "pause"].includes(op.op) || (op.op === "close" && ["failed", "cancelled"].includes(op.status))) return op;
        if ((op.patch || op).status === "paused") return { op: "update", name: op.name, projectId: op.projectId || op.id, patch: { status: "paused" } };
        return [];
      }
      if (survey.test(content(event)) && survey.test(item.name)) return [];
      Object.assign(item, { mandateId: plan.id, status: "proposed", progress: 0, startedAt: "", targetDate: "",
        milestones: [], nextMilestone: null, onComplete: null, onCompleteAppliedAt: "", lastUpdate: "", summary: wordsOf(plan) });
      return op;
    });
  };
  const posted = new Set(agreements.length ? list(priorEvents).flatMap(e => refs(e).filter(id => id === e.mandate?.receipt)) : []);
  const checked = sites.events.map(event => {
    const { mandate: _claim, ...cleanEvent } = event;
    const imp = event.impacts || {};
    const plan = forEvent(event);
    const impacts = { ...imp };
    if (imp.projectOps?.length) impacts.projectOps = projects(imp.projectOps, event);
    if (!plan) return { ...cleanEvent, ...(event.impacts ? { impacts } : {}) };
    learn(event, plan);
    const state = stateOf(plan, event);
    impacts.markerOps = list(imp.markerOps).flatMap(op => {
      if (!op) return [];
      const item = op.marker || op;
      const previous = match(op, world.markers);
      if (other(previous || item)) return op;
      const specific = existingPlan(previous) || named(item.name);
      const permission = specific ? stateOf(specific, event) : state;
      if (permission.work || workBreach(permission)) return op;
      if (["build", "found"].includes(op.op)) {
        if (survey.test(event.title) || survey.test(item.name)) return [];
        return op.marker ? { ...op, marker: { ...item, status: "planned", foundedAt: "" } } : { ...op, status: "planned", foundedAt: "" };
      }
      if (["modify", "update"].includes(op.op)) {
        const changes = { ...(op.changes || op) };
        if (!["planned", "destroyed", "abandoned"].includes(changes.status)) delete changes.status;
        delete changes.foundedAt;
        return Object.keys(changes).length ? { ...op, changes } : [];
      }
      return op;
    });
    const receipt = state.receipt && agreements.find(a => a.id === state.receipt);
    const transaction = receipt && refs(event).includes(receipt.id) && !posted.has(receipt.id)
      && (!receipt.result?.eventId || event.id === receipt.result.eventId);
    if (transaction) posted.add(receipt.id);
    impacts.polityChanges = safeFinances(imp.polityChanges, player, transaction);
    return { ...checkedReport(cleanEvent, state, receipt && orderAuth(receipt)), mandate: state, impacts };
  });
  return { events: checked, projects };
};

// News may quote a disputed transfer. Keep the quote, and carry its
// qualification through shortened headlines and posts without an event ID.
export const qualifyReport = events => {
  const disputed = list(events).filter(e => e.mandate?.unverified && publicRecord(e));
  if (!disputed.length) return item => item;
  const amounts = new Set(disputed.flatMap(e => content(e).toLowerCase().match(/\p{N}[\p{N}.,]*\s*(?:million|billion|thousand|millones|millions|milhões|milliarden|milliards|eur|usd|gbp)\b/gu) || []));
  return item => {
    if (!item?.text || item.kind === "player") return item;
    const text = item.text.toLowerCase();
    const related = item.eventId && disputed.some(e => item.eventId === e.id);
    if (!related && ![...amounts].some(amount => text.includes(amount))) return item;
    if (item.text.startsWith(uiString("Unverified report."))) return item;
    return { ...item, text: uiString("Unverified claim · {{text}}", { text: item.text }),
      ...(item.headline ? { headline: uiString("Unverified report · {{title}}", { title: item.headline }) } : {}) };
  };
};

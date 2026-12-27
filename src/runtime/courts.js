/*! Open Historia — what other governments want, remember and hide © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/courts.test.js
//
// The world reacted to the player and wanted nothing of its own, and nothing
// went on that the player was not shown: an agent's report was made up on the
// spot, for the country it came from was hiding nothing. So the governments that
// matter to the player are kept a mind each: what they want and fear, how they
// see the player's country, what they will not forget of it, and what they are
// at in secret. world.courts holds them, by country.
//
// Each time skip a few of them act (AI/localCourts.js asks them): one writes,
// one does something in the open, one begins something nobody is told of. A
// secret runs for months. An agent in the country may find it, a rumour may get
// out, the player may order it looked into, and otherwise its outcome is a
// surprise. What the player may see of a mind is `courtForPlayer`: never a plan
// that has not come out. Plain data, no React and no AI, so node can test it.
import { gameDateDayNumber } from "./gameDates.js";
import { AGENT_FINDS, draw } from "./spycraft.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const fold = (value) => clean(value, 1e4).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const whole = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0);
const same = (one, other) => Boolean(fold(one)) && fold(one) === fold(other);

const MEMORY_MOST = 6;
const PLANS_KEPT = 4;
const COURTS_MOST = 40;
export const SECRETS_MOST = 5;
// How a government goes about something nobody is to know (AI/localCourts.js), and the words the player reads of it.
export const PLAN_KINDS = Object.freeze({
  arming: "Building up its army in secret", treaty: "Negotiating a secret treaty", meddling: "Backing the opponents of another government",
  weapons: "Sending weapons in secret", pressure: "Preparing economic pressure", claim: "Preparing to claim land",
});
export const FOUND_BY = Object.freeze({ agent: "Your agent found out", rumour: "A rumour", inquiry: "Your inquiry found out", outcome: "It came out" });

const normalizePlan = (raw) => {
  const text = clean(raw?.text, 260);
  const kind = Object.hasOwn(PLAN_KINDS, clean(raw?.kind)) ? clean(raw.kind) : "";
  if (!text || !kind) return null;
  return {
    id: clean(raw.id, 120), kind, text, against: clean(raw.against, 80), date: clean(raw.date, 20), endsBy: clean(raw.endsBy, 20),
    ...(raw.status === "done" && clean(raw.outcome?.title) ? { outcome: {
      title: clean(raw.outcome.title, 160), date: clean(raw.outcome.date, 20), eventId: clean(raw.outcome.eventId, 160),
    } } : {}),
    ...(Object.hasOwn(FOUND_BY, raw.known) && clean(raw.lastUse?.eventId) ? { lastUse: {
      eventId: clean(raw.lastUse.eventId, 160), orderId: clean(raw.lastUse.orderId, 160), by: clean(raw.lastUse.by, 80),
      title: clean(raw.lastUse.title, 160), date: clean(raw.lastUse.date, 20),
    } } : {}),
    status: raw.status === "done" ? "done" : "running", ...(Object.hasOwn(FOUND_BY, clean(raw.known)) ? { known: clean(raw.known), knownDate: clean(raw.knownDate, 20) } : {}),
  };
};
export const normalizeCourt = (raw, name = "") => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const country = clean(raw.name, 80) || clean(name, 80);
  if (!country) return null;
  const plans = list(raw.plans).map(normalizePlan).filter(Boolean);
  const stance = raw.stance && clean(raw.stance.warId) ? { warId: clean(raw.stance.warId, 160), what: clean(raw.stance.what, 60), date: clean(raw.stance.date, 20) } : null;
  return {
    name: country, wants: clean(raw.wants, 200), fears: clean(raw.fears, 200), sees: clean(raw.sees, 240),
    memory: list(raw.memory).map((entry) => ({ date: clean(entry?.date, 20), text: clean(entry?.text, 200) })).filter((entry) => entry.text).slice(-MEMORY_MOST),
    // Those that run are never dropped for old ones.
    plans: [...plans.filter((plan) => plan.status === "done").slice(-PLANS_KEPT), ...plans.filter((plan) => plan.status === "running")].slice(-PLANS_KEPT - 1),
    ...(stance ? { stance } : {}), round: whole(raw.round), letterRound: whole(raw.letterRound),
  };
};
export const normalizeCourts = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})
  .map(([name, court]) => normalizeCourt(court, name)).filter(Boolean).slice(-COURTS_MOST).map((court) => [court.name, court]));

export const courtOf = (world, country) => Object.values(world?.courts ?? {}).find((court) => same(court?.name, country)) ?? null;
export const runningPlans = (world) => Object.values(world?.courts ?? {}).flatMap((court) => list(court?.plans).filter((plan) => plan.status === "running").map((plan) => ({ country: court.name, plan })));

// What the player's side may see of a government's mind: its plans only once
// they are out. Null where nothing is known of it yet.
export const courtForPlayer = (world, country) => {
  const court = courtOf(world, country);
  if (!court) return null;
  const { plans, stance, ...rest } = court;
  return { ...rest, ...(stance ? { stance: stance.what } : {}), secrets: list(plans).filter((plan) => Object.hasOwn(FOUND_BY, plan?.known)).map((plan) => ({ ...plan, found: FOUND_BY[plan.known], title: PLAN_KINDS[plan.kind] })) };
};

export const knownPlans = (world) => Object.keys(world?.courts ?? {})
  .flatMap((name) => {
    const mind = courtForPlayer(world, name);
    return mind ? mind.secrets.map((secret) => ({ country: mind.name, secret })) : [];
  })
  .sort((a, b) => (gameDateDayNumber(b.secret.knownDate) ?? -Infinity) - (gameDateDayNumber(a.secret.knownDate) ?? -Infinity)
    || a.country.localeCompare(b.country));

// Quoting a known report in an order ties it to the event that answered the
// order. Neither mentioning a country nor learning a new secret proves use.
const quoted = (value) => fold(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const withCitedPlans = (world, before, { player, actions, events, outcomes } = {}) => {
  const orders = list(actions).filter((row) => row?.id && row.status === "planned" && row.kind !== "chat"
    && outcomes?.[row.id] !== "refused" && (!row.ownerCode || same(row.ownerCode, player)));
  if (!orders.length) return world;
  const courts = { ...world.courts };
  let changed = false;
  for (const { country, secret } of knownPlans(before)) {
    const words = quoted(secret.text);
    if (!secret.id || words.length < 12 || !Object.hasOwn(courts, country)) continue;
    const order = orders.find((row) => ` ${quoted(row.text)} `.includes(` ${words} `));
    const event = order && list(events).find((row) => row.id && list(row.impacts?.actionIds).includes(order.id));
    if (!event) continue;
    const current = courts[country];
    const lastUse = { eventId: event.id, orderId: order.id, by: player, title: event.title, date: event.date };
    courts[country] = { ...current, plans: current.plans.map((plan) => plan.id === secret.id ? { ...plan, lastUse } : plan) };
    changed = true;
  }
  return changed ? { ...world, courts } : world;
};

// A government can remember another country's dealings with it even after
// their shared event has left the recent news. Only use the public record.
export const dealingsWithOthers = (world, country, player) => list(world?.relations)
  .flatMap((row) => {
    const other = same(row?.a, country) ? row.b : same(row?.b, country) ? row.a : "";
    if (!other || same(other, player) || same(other, country)
        || !list(row.sourceEventIds).some((id) => clean(id)) || !clean(row.summary)) return [];
    return [{ other: clean(other, 80), date: clean(row.lastUpdatedDate, 20), text: clean(row.summary, 150) }];
  })
  .sort((a, b) => (gameDateDayNumber(b.date) ?? -Infinity) - (gameDateDayNumber(a.date) ?? -Infinity))
  .slice(0, 3);

// An answer can fail, or a draft outcome can be removed from the timeline.
// A due plan stays due until the player can actually read how it ended.
export const publishedCourtTurn = (turn, events) => ({
  ...turn,
  finished: list(turn?.finished).flatMap((entry) => {
    const event = list(events).find((row) => same(row?.title, entry.title) && row?.date === entry.date);
    return event ? [{ ...entry, eventId: event.id }] : [];
  }),
});

// ---- Who acts, and how, this turn ------------------------------------------------------

const relationWith = (world, one, other) => Number(list(world?.relations).find((relation) => [relation?.a, relation?.b].some((name) => same(name, one)) && [relation?.a, relation?.b].some((name) => same(name, other)))?.score) || 0;
const activeWars = (world) => list(world?.wars).filter((war) => ["", "active"].includes(fold(war?.status)));
const sideIn = (war, name) => (list(war?.sideA).some((member) => same(member, name)) ? 1 : list(war?.sideB).some((member) => same(member, name)) ? 2 : 0);
const mentions = (text, country) => {
  const words = ` ${fold(text).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const name = fold(country).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return Boolean(name) && words.includes(` ${name.includes(" ") ? name : name.slice(0, Math.max(4, name.length - 2))}`);
};
const orderText = (order) => `${order?.title ?? ""} ${order?.text ?? ""}`;
const INQUIRY = /\b(?:investigat\w*|find out|look into|inquir\w*|spy on|uncover|discover what|intelligence on|keep watch|what .{0,40}\b(?:plan(?:s|ning)?|hiding|up to|doing))\b/i;

// An order nobody abroad knows of: about spies, or to look into another
// country. A government that was shown the player's orders remembered one to
// plant a spy in its capital, the day it was given (2026-12-23).
export const isCovertOrder = (order) => INQUIRY.test(orderText(order)) || /\b(?:sp(?:y|ies)|agents?|infiltrat\w*|espionage|undercover|covert\w*|secret\w*|sabotage|assassinat\w*|bribe\w*)\b/i.test(orderText(order));

export const playersWar = (world, player) => activeWars(world).find((war) => sideIn(war, player)) ?? null;
const hasAgent = (world, player, country) => list(world?.spies).some((spy) => same(spy?.owner, player) && same(spy?.target, country) && fold(spy?.status) === "active");

const TABLE_MOST = 15;
const RUMOUR = 0.07;

// A public hint may precede a discovery. Only a category leaves the court,
// never the text, target, source or date. Crossing a fixed day makes repeated
// short skips no more fruitful than a long one. No extra saved roll is needed.
export const pressRumour = (world, { from, to, player } = {}) => {
  const start = gameDateDayNumber(from);
  const end = gameDateDayNumber(to);
  if (start === null || end === null || end <= start || !player) return null;
  for (const { country, plan } of runningPlans(world)) {
    if (!country || same(country, player) || !plan.id || plan.known || !Object.hasOwn(PLAN_KINDS, plan.kind)) continue;
    const begun = gameDateDayNumber(plan.date);
    const due = gameDateDayNumber(plan.endsBy);
    if (begun === null || due === null || due <= end || draw(`${plan.id}:${plan.date}:press`) >= 0.25) continue;
    const day = begun + 7 + Math.floor(22 * draw(`${plan.id}:${plan.date}:publication`));
    if (start < day && day <= end) return { country, activity: PLAN_KINDS[plan.kind] };
  }
  return null;
};
const INQUIRY_FINDS = { withAgent: 0.8, without: 0.45 };

// { guests, finished, found, inquiries }:
//   guests     [{ name, move, first, war? }] the governments asked this turn; `move`
//              "letter" | "open" | "secret" | "stance" | "none"
//   finished   [{ country, plan }] secrets whose time is up by `to`: they come out by what they brought
//   found      [{ country, plan, by }] secrets that come out this turn before that
//   inquiries  { [order id]: found text or "" } for the player's orders to look into a country
// The dice are keyed by the round, so a turn asked again falls the same way.
// `letters`: false where nobody is there to read one (the player is one person: runtime/person.js).
export const planCourts = (world, { player = "", round = 0, to = "", days = 30, orders = [], events = [], onMap = null, most = 4, letters = true } = {}) => {
  const running = runningPlans(world);
  const end = gameDateDayNumber(to);
  const finished = running.filter(({ plan }) => { const due = gameDateDayNumber(plan.endsBy); return due !== null && end !== null && due <= end; }).slice(0, 2);
  const share = Math.min(1.5, Math.max(0, Number(days) || 0) / 30);
  const inquiries = {};
  const found = [];
  const discover = (entry, by) => { if (!found.some((other) => other.plan.id === entry.plan.id)) found.push({ ...entry, by }); };
  const hidden = running.filter((entry) => !entry.plan.known && !finished.some((other) => other.plan.id === entry.plan.id));
  for (const order of orders.filter((entry) => INQUIRY.test(orderText(entry)))) {
    const about = hidden.filter((entry) => mentions(orderText(order), entry.country));
    const luck = about.filter((entry) => draw(`${round}:${entry.plan.id}:inquiry`) < (hasAgent(world, player, entry.country) ? INQUIRY_FINDS.withAgent : INQUIRY_FINDS.without));
    luck.forEach((entry) => discover(entry, "inquiry"));
    inquiries[order.id] = luck.map((entry) => `${entry.country}: ${entry.plan.text}`).join(" ");
  }
  for (const entry of hidden) {
    const roll = draw(`${round}:${entry.plan.id}:found`);
    if (hasAgent(world, player, entry.country) && roll < AGENT_FINDS * share) discover(entry, "agent");
    else if (roll > 1 - RUMOUR * share) discover(entry, "rumour");
  }

  const war = playersWar(world, player);
  // (Of a hall of thirty or two hundred, to sit in it together is no acquaintance.)
  const fellows = Object.values(world?.institutions?.byId ?? {}).filter((institution) => list(institution?.members).length <= TABLE_MOST && list(institution?.members).some((member) => same(member?.polity, player))).flatMap((institution) => list(institution.members).map((member) => member?.polity));
  const names = [...new Set([
    ...list(world?.relations).flatMap((relation) => (same(relation?.a, player) ? [relation.b] : same(relation?.b, player) ? [relation.a] : [])),
    ...fellows, ...list(world?.spies).filter((spy) => same(spy?.owner, player)).map((spy) => spy.target), ...Object.keys(world?.courts ?? {}),
  ].map((name) => clean(name, 80)).filter((name) => name && !same(name, player) && (!onMap || onMap.has(fold(name)))))];
  const said = orders.filter((order) => !isCovertOrder(order)).map(orderText).join(" ");
  const news = events.map((event) => `${event?.title} ${event?.description}`).join(" ");
  const weigh = (name) => {
    const court = courtOf(world, name);
    return (mentions(said, name) ? 5 : 0) + (mentions(news, name) ? 2 : 0) + (hasAgent(world, player, name) ? 1 : 0) + Math.abs(relationWith(world, player, name)) / 25
      + Math.min(4, Math.max(0, round - (court?.round || round - 4)) * 1.2) + (war && !sideIn(war, name) && court?.stance?.warId !== war.id ? 3 : 0) + draw(`${round}:${name}:court`);
  };
  const guests = names.map((name) => ({ name, weight: weigh(name) })).sort((one, other) => other.weight - one.weight).slice(0, most).map(({ name }) => ({ name, first: !courtOf(world, name)?.wants }));
  const enemy = (name) => Boolean(war && sideIn(war, name) && sideIn(war, name) !== sideIn(war, player));
  let written = 0;
  let open = 0;
  let secret = 0;
  guests.forEach((guest, index) => {
    const court = courtOf(world, guest.name);
    if (war && !sideIn(war, guest.name) && court?.stance?.warId !== war.id) { Object.assign(guest, { move: "stance", war }); return; }
    const turn = (index + whole(round)) % 3;
    const canWrite = letters && !enemy(guest.name) && !written && round - (court?.letterRound || -9) >= 3;
    const canHide = !list(court?.plans).some((plan) => plan.status === "running") && running.length - finished.length + secret < SECRETS_MOST && secret < 2;
    if (canWrite && (turn === 0 || index === guests.length - 1)) { guest.move = "letter"; written += 1; }
    else if (canHide && turn !== 2) { guest.move = "secret"; secret += 1; }
    else if (!open) { guest.move = "open"; open += 1; }
    else if (canHide) { guest.move = "secret"; secret += 1; }
    else guest.move = "none";
  });
  return { guests, finished, found, inquiries };
};

// The world with what this turn did to those minds. `minds`: [{ name, wants?,
// fears?, sees, remembers, feels, plan?, stance?, wrote }] as they were read.
export const FEELS = Object.freeze({ warmer: 4, "the same": 0, colder: -5 });
export const withCourtsTurn = (world, { minds = [], finished = [], found = [] } = {}, { player = "", round = 0, date = "", idFor = (a, b) => `relation-${fold(a)}-${fold(b)}`.replace(/\s+/g, "-") } = {}) => {
  if (!minds.length && !finished.length && !found.length) return world;
  const courts = { ...normalizeCourts(world?.courts) };
  const mark = (country, id, change) => {
    const key = Object.keys(courts).find((name) => same(name, country));
    if (key) courts[key] = { ...courts[key], plans: courts[key].plans.map((plan) => (plan.id === id ? { ...plan, ...change } : plan)) };
  };
  for (const { country, plan, by } of found) mark(country, plan.id, { known: by, knownDate: date });
  for (const { country, plan, title, date: day, eventId } of finished) mark(country, plan.id, {
    status: "done", ...(plan.known ? {} : { known: "outcome", knownDate: day || date }),
    ...(title ? { outcome: { title, date: day || date, eventId } } : {}),
  });
  let relations = list(world?.relations);
  for (const mind of minds) {
    const key = Object.keys(courts).find((name) => same(name, mind.name)) ?? mind.name;
    const court = courts[key] ?? { name: mind.name, memory: [], plans: [] };
    courts[key] = normalizeCourt({
      ...court, wants: mind.wants || court.wants, fears: mind.fears || court.fears, sees: mind.sees || court.sees,
      memory: mind.remembers && !court.memory.some((entry) => same(entry.text, mind.remembers)) ? [...court.memory, { date, text: mind.remembers }] : court.memory,
      plans: mind.plan ? [...court.plans, { ...mind.plan, id: mind.plan.id || `secret-${fold(mind.name).replace(/\s+/g, "-")}-${round}`, date, status: "running" }] : court.plans,
      ...(mind.stance ? { stance: { ...mind.stance, date } } : {}), round, letterRound: mind.wrote ? round : court.letterRound,
    });
    const step = FEELS[mind.feels] ?? 0;
    if (!step) continue;
    const pair = (relation) => [relation?.a, relation?.b].some((name) => same(name, mind.name)) && [relation?.a, relation?.b].some((name) => same(name, player));
    const known = relations.find(pair);
    const { status: _status, ...kept } = known ?? { id: idFor(player, mind.name), a: player, b: mind.name, score: 0, sourceEventIds: [], createdRound: round };
    relations = [...relations.filter((relation) => !pair(relation)), { ...kept, score: Math.max(-100, Math.min(100, (Number(kept.score) || 0) + step)), summary: mind.remembers || kept.summary || mind.sees, lastUpdatedDate: date, updatedRound: round }];
  }
  return { ...world, courts: normalizeCourts(courts), relations };
};

/*! Open Historia — what belonging to an institution brings, by its type © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/institutionBenefits.test.js
//
// An institution's type was a word: only a security alliance and a defence pact
// did anything (alliances.js), and a regional bloc or an economic union gave its
// members a council and nothing else ("check also institutions and the types and
// what they do, for example a regional block", a player, 2026-12-23). And what
// a council passed, an agreement or a common project, was carried out by nobody.
//
// Here is what each type brings, as rules the game keeps and no model is asked
// about:
//   growth      points of growth a year on top of a member's own, the more the
//               larger the other members' economies are beside its own;
//   terms       how well two members come to think of each other in time, if
//               nothing stands between them;
//   defence     whether members are bound to defend each other, which is
//               alliances.js's DEFENSIVE_INSTITUTION_KINDS.
// A member of several has the best of each, not the sum. And the consequences a
// council's passed proposal may have: applyInstitutionConsequence.
//
// Pure. What it needs of the rest of the game is handed in.

import { compareGameDates, parseGameDate } from "./gameDates.js";

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const fold = (value) => clean(value).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const within = (value, low, high) => Math.max(low, Math.min(high, value));

export const INSTITUTION_BENEFITS = Object.freeze({
  economic_union: { growth: 0.8, terms: 50, defence: false },
  political_union: { growth: 0.5, terms: 60, defence: false },
  regional_bloc: { growth: 0.4, terms: 45, defence: false },
  security_alliance: { growth: 0, terms: 55, defence: true },
  defense_pact: { growth: 0, terms: 45, defence: true },
  consultative_group: { growth: 0, terms: 30, defence: false },
  international_organization: { growth: 0, terms: 15, defence: false },
  other: { growth: 0, terms: 20, defence: false },
});
export const benefitsOf = (institution) => INSTITUTION_BENEFITS[fold(institution?.kind).replace(/[\s-]+/g, "_")] ?? INSTITUTION_BENEFITS.other;

// Points of relation two members gain in thirty days.
const WARMING_PER_MONTH = 3;
// Two that are at odds this far do not grow closer by sitting at one table.
const AT_ODDS = -30;
// An institution larger than this is a hall, not a circle: its members' relations are their own.
const CIRCLE_MOST = 30;

const activeInstitutions = (world) => Object.values(world?.institutions?.byId ?? {}).filter((institution) => fold(institution?.status || "active") === "active");
export const fullMembers = (institution) => list(institution?.members).filter((member) => fold(member?.status || "member") === "member").map((member) => clean(member?.polity)).filter(Boolean);

const gdpOf = (world, name) => { const gdp = Number(world?.countryStats?.[name]?.economy?.gdp); return gdp > 0 ? gdp : 0; };

const atWarTogether = (world, one, other) => list(world?.wars).some((war) => {
  if (fold(war?.status || "active") === "ended") return false;
  const sideOf = (name) => (list(war.sideA).some((member) => fold(member) === fold(name)) ? 1 : list(war.sideB).some((member) => fold(member) === fold(name)) ? 2 : 0);
  return sideOf(one) > 0 && sideOf(other) > 0 && sideOf(one) !== sideOf(other);
});

// Whether a country's seat is one the campaign gave it. A scenario may begin with
// institutions there are already (a union of twenty-seven, an alliance of
// thirty-two): what those bring is in their members' figures and in how they
// think of each other when it begins, and is not given a second time. `since`:
// the day the campaign began; without it, every seat counts.
const joinedSince = (institution, country, since) => {
  if (!parseGameDate(since)) return true;
  const seat = list(institution?.members).find((member) => fold(member?.polity) === fold(country));
  const day = [seat?.sinceDate, institution?.foundedDate].map(clean).find((date) => parseGameDate(date));
  return Boolean(day) && compareGameDates(day, since) >= 0;
};

// What one institution adds to one member's growth, in points a year. Half of
// the most where the economies are not known. To one that sat there before the
// campaign, only those who came since bring any.
export const growthFrom = (world, institution, country, { since = "" } = {}) => {
  const { growth } = benefitsOf(institution);
  // (Nobody gains by a member they are at war with.)
  const members = fullMembers(institution).filter((member) => !atWarTogether(world, member, country))
    .filter((member, _index, all) => fold(member) === fold(country) || (all.some((name) => fold(name) === fold(country)) && (joinedSince(institution, country, since) || joinedSince(institution, member, since))));
  if (!growth || members.length < 2 || !members.some((member) => fold(member) === fold(country))) return 0;
  const own = gdpOf(world, members.find((member) => fold(member) === fold(country)));
  const others = members.filter((member) => fold(member) !== fold(country)).reduce((sum, member) => sum + gdpOf(world, member), 0);
  const share = own && others ? others / (own + others) : 0.5;
  return Math.round(growth * share * 100) / 100;
};

// The same from all it belongs to: the best, not the sum.
export const membershipGrowth = (world, country, options) => activeInstitutions(world).reduce((best, institution) => Math.max(best, growthFrom(world, institution, country, options)), 0);

// The world with fellow members on better terms for the `days` that passed. Two
// whose relation this turn's events moved down (against `before`, the world the turn
// began in) are left to it, as are two at war or at odds.
//   idFor(a, b)   a relation's id
export const warmFellowMembers = (world, { days = 0, date = "", round = 0, before = null, since = "", idFor = (a, b) => `relation-${fold(a)}-${fold(b)}`.replace(/\s+/g, "-") } = {}) => {
  if (!(days > 0)) return world;
  const pairKey = (a, b) => [fold(a), fold(b)].sort().join("|");
  const byPair = (value) => new Map(list(value?.relations).map((relation) => [pairKey(relation.a, relation.b), relation]));
  const relations = byPair(world);
  const earlier = before ? byPair(before) : new Map();
  const best = new Map();
  for (const institution of activeInstitutions(world)) {
    const members = fullMembers(institution);
    if (members.length < 2 || members.length > CIRCLE_MOST) continue;
    const { terms } = benefitsOf(institution);
    members.forEach((a, index) => members.slice(index + 1).forEach((b) => {
      if (!joinedSince(institution, a, since) && !joinedSince(institution, b, since)) return;
      const key = pairKey(a, b);
      if ((best.get(key)?.terms ?? -1) < terms) best.set(key, { a, b, terms, name: clean(institution.name) });
    }));
  }
  let moved = false;
  for (const [key, { a, b, terms, name }] of best) {
    const relation = relations.get(key);
    const score = Number(relation?.score) || 0;
    const was = Number(earlier.get(key)?.score);
    if (score >= terms || score <= AT_ODDS || (Number.isFinite(was) && score < was) || atWarTogether(world, a, b)) continue;
    // At least a point, however short the skip was a fraction of it is kept by none.
    const next = Math.min(terms, Math.round(score + Math.max(days >= 7 ? 1 : 0, (days / 30) * WARMING_PER_MONTH)));
    if (next <= score) continue;
    const { status: _status, ...kept } = relation ?? { id: idFor(a, b), a, b, sourceEventIds: [], createdRound: round };
    relations.set(key, { ...kept, score: next, summary: clean(relation?.summary) || `Fellow members of ${name}.`, lastUpdatedDate: date, updatedRound: round });
    moved = true;
  }
  return moved ? { ...world, relations: [...relations.values()] } : world;
};

// ---- What a council decides ------------------------------------------------------------

// What a proposal may do once it is passed, beside stating the members' position.
export const PROPOSAL_EFFECTS = Object.freeze(["statement", "trade", "defence", "project", "sanctions"]);

// The consequences of a proposal with such an effect, as the governance keeps them
// (institutions.js normalizeInstitutionProposalConsequence).
export const consequencesOf = (effect, { institution = null, title = "", summary = "", target = "", targetDate = "" } = {}) => {
  const parties = fullMembers(institution);
  const name = clean(title) || "Council decision";
  switch (effect) {
    case "trade": return [{ kind: "agreement", payload: { op: "start", type: "trade-economic", parties, title: name, terms: clean(summary) || name } }];
    case "defence": return [{ kind: "agreement", payload: { op: "start", type: "mutual-defense", parties, title: name, terms: clean(summary) || "Each comes to the defence of the others." } }];
    case "project": return [{ kind: "shared-project", payload: { op: "create", name, summary: clean(summary), targetDate, tags: [clean(institution?.name)].filter(Boolean) } }];
    case "sanctions": return clean(target) ? [{ kind: "sanctions-authorization", payload: { target: clean(target), direct: true } }] : [];
    default: return [];
  }
};

const SANCTIONS_RELATION = -20;
const SANCTIONS_GROWTH_MOST = 1.5;

// Carries out one consequence of a passed proposal: { world }, or null where it is
// not one of these, which leaves it to whoever else carries it out.
//   openProject(world, project)            the world with the project on the player's board
//   patchStats(world, country, patch)      the world with a change to a country's sheet
export const applyInstitutionConsequence = ({ world, consequence, institution, proposal, date = "", playerCountry = "", openProject = null, patchStats = null } = {}) => {
  const payload = consequence?.payload ?? {};
  const members = fullMembers(institution);
  const id = `council-${clean(institution?.id)}-${clean(proposal?.id)}`.slice(0, 150);
  if (consequence?.kind === "agreement") {
    const parties = list(payload.parties).map(clean).filter(Boolean);
    if (parties.length < 2 || list(world?.agreements).some((agreement) => agreement.id === id)) return parties.length < 2 ? { world, error: "An agreement needs two parties or more." } : { world };
    return { world: { ...world, agreements: [...list(world?.agreements), {
      id, title: clean(payload.title) || clean(proposal?.title), type: clean(payload.type).replace(/-/g, "_") || "other", status: "active", parties, startedDate: date, lastUpdatedDate: date,
      terms: clean(payload.terms), sourceEventIds: [],
    }] } };
  }
  if (consequence?.kind === "shared-project") {
    if (typeof openProject !== "function") return null;
    // The board is the player's: a project of an institution they are not in is not on it.
    if (!members.some((member) => fold(member) === fold(playerCountry))) return { world };
    return { world: openProject(world, { name: clean(payload.name) || clean(proposal?.title), summary: clean(payload.summary), targetDate: clean(payload.targetDate), tags: list(payload.tags), startedAt: date }) };
  }
  if (consequence?.kind === "sanctions-authorization" && payload.direct === true) {
    const target = clean(payload.target);
    if (!target || members.some((member) => fold(member) === fold(target))) return { world, error: "Sanctions need a country that is no member." };
    const relations = list(world?.relations).slice();
    for (const member of members) {
      const at = relations.findIndex((relation) => [relation.a, relation.b].map(fold).sort().join("|") === [fold(member), fold(target)].sort().join("|"));
      const { status: _status, ...relation } = at >= 0 ? relations[at] : { id: `relation-${id}-${fold(member)}`.replace(/\s+/g, "-"), a: member, b: target, score: 0, sourceEventIds: [] };
      const next = { ...relation, score: within((Number(relation.score) || 0) + SANCTIONS_RELATION, -100, 100), summary: `Sanctions of ${clean(institution?.name)}.`, lastUpdatedDate: date };
      if (at >= 0) relations[at] = next; else relations.push(next);
    }
    // Felt by how large the economies are that close to it.
    const own = gdpOf(world, target);
    const others = members.reduce((sum, member) => sum + gdpOf(world, member), 0);
    const growth = Number(world?.countryStats?.[target]?.economy?.gdpGrowth);
    const hit = own && others ? SANCTIONS_GROWTH_MOST * (others / (own + others)) : 0;
    const next = { ...world, relations };
    return { world: hit && Number.isFinite(growth) && patchStats ? patchStats(next, target, { economy: { gdpGrowth: Math.round((growth - hit) * 10) / 10 } }) : next };
  }
  return null;
};

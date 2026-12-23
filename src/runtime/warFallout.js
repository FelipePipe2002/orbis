/*! Open Historia — what a war does to how its sides stand with each other © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/warFallout.test.js
//
// A war is entered in its ledger, and the relations and the treaties of those
// who fight are ledgers of their own, which only the story moved: a country
// invaded was still on fair terms with the invader and its trade agreement
// stood. From the day two countries are at war they are enemies, and what they
// had signed with each other is over. Plain data, so node can test it.

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const fold = (value) => clean(value).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);

export const AT_WAR_RELATION = -80;
// What outlives the war it is about.
const KEPT = new Set(["peace_settlement", "neutrality"]);
const active = (entry) => fold(entry?.status || "active") === "active";
const pairKey = (one, other) => [fold(one), fold(other)].sort().join("|");

// { "a|b": { a, b, title } } for every two countries on opposite sides of a war under way.
export const pairsAtWar = (wars) => new Map(list(wars).filter(active).flatMap((war) =>
  list(war.sideA).flatMap((a) => list(war.sideB).map((b) => [pairKey(a, b), { a: clean(a), b: clean(b), title: clean(war.title) }]))));

// The world with those who went to war since `before` as enemies.
export const withWarFallout = (world, { before = {}, date = "", round = 0, idFor = (a, b) => `relation-${fold(a)}-${fold(b)}`.replace(/\s+/g, "-") } = {}) => {
  const already = pairsAtWar(before?.wars);
  const fresh = [...pairsAtWar(world?.wars)].filter(([key, { a, b }]) => !already.has(key) && a && b);
  if (!fresh.length) return world;
  const relations = new Map(list(world?.relations).map((relation) => [pairKey(relation.a, relation.b), relation]));
  for (const [key, { a, b, title }] of fresh) {
    const known = relations.get(key);
    if (Number(known?.score) <= AT_WAR_RELATION) continue;
    const { status: _status, ...kept } = known ?? { id: idFor(a, b), a, b, sourceEventIds: [], createdRound: round };
    relations.set(key, { ...kept, score: AT_WAR_RELATION, summary: title || "At war.", lastUpdatedDate: date, updatedRound: round });
  }
  const enemies = new Set(fresh.map(([key]) => key));
  const agreements = list(world?.agreements).map((agreement) => {
    const parties = list(agreement.parties);
    const split = parties.some((one, index) => parties.slice(index + 1).some((other) => enemies.has(pairKey(one, other))));
    if (!active(agreement) || KEPT.has(fold(agreement.type)) || !split) return agreement;
    return { ...agreement, status: "ended", endedDate: date, lastUpdatedDate: date, updatedRound: round };
  });
  return { ...world, relations: [...relations.values()], agreements };
};

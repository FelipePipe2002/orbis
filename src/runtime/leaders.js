/*! Open Historia — who governs a country, and who did before © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/leaders.test.js
//
// Andy Burnham took office on 20 July 2026, the event said so, and the United
// Kingdom went on under Keir Starmer: its political record was not changed, and most
// countries of a scenario have none to change, only a leader's name among the figures
// they begin with ("i like the leaders change", a player, 2026-12-23).
//
// So a country's leader is written wherever the game reads one: its Political World
// record (politicalActors.js), its sheet (countryStats.js), its line of the almanac.
// world.leaders keeps since when, how, and who came before:
// { [country]: { name, since, how, before: [{ name, until }], next? } }; `next`, one who
// was chosen and takes office on a later day. AI/leadersRequest.js finds out who took
// over in the events of a turn.

import { almanacEntry } from "./almanac.js";
import { mergeCountryStatPatch } from "./countryStats.js";
import { applyPoliticalActorOperation } from "./politicalActorOps.js";
import { resolvePoliticalParty } from "./politicalActors.js";
import { leaderOf } from "./socialFeed.js";

const clean = (value, max = 120) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const fold = (value) => clean(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const COUNTRIES_MOST = 300;
const BEFORE_MOST = 6;

// How somebody comes to govern, as the model is asked and the player reads it.
export const HOW = Object.freeze({
  election: "won the election", resignation: "took over after a resignation", death: "succeeded after a death", party: "was chosen by the governing party or parliament", coup: "seized power", installed: "was installed by another power", acting: "governs for the time being",
});
export const normalizeLeaders = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}).flatMap(([country, entry]) => {
  const name = clean(entry?.name);
  const next = clean(entry?.next?.name) && clean(entry?.next?.from, 20) ? { name: clean(entry.next.name), from: clean(entry.next.from, 20), how: Object.hasOwn(HOW, entry.next.how) ? entry.next.how : "" } : null;
  if (!clean(country) || (!name && !next)) return [];
  return [[clean(country), {
    name, since: clean(entry.since, 20), how: Object.hasOwn(HOW, entry.how) ? entry.how : "",
    before: list(entry.before).map((one) => ({ name: clean(one?.name), until: clean(one?.until, 20) })).filter((one) => one.name).slice(-BEFORE_MOST), ...(next ? { next } : {}),
  }]];
}).slice(-COUNTRIES_MOST));

// The same person, by whichever part of the name is told: "Starmer", "Sir Keir Starmer".
export const samePerson = (one, other) => {
  const [a, b] = [one, other].map((name) => fold(name).replace(/[^\p{L}\p{N}\s-]/gu, "").split(/\s+/).filter(Boolean));
  if (!a.length || !b.length) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.at(-1) === long.at(-1) ? short.length === 1 || short.some((part, index) => index < short.length - 1 && long.includes(part)) : short.join(" ") === long.join(" ");
};

// Who governs a country: { name, since?, how?, before? }, or null where nobody is named.
export const governs = (world, country) => {
  const name = clean(leaderOf(world, country)?.name);
  if (!name) return null;
  const kept = Object.entries(world?.leaders ?? {}).find(([key]) => fold(key) === fold(country))?.[1];
  return kept && samePerson(kept.name, name) ? { ...kept, name } : { name, ...(kept?.next ? { next: kept.next } : {}) };
};
// The world with somebody chosen to govern a country from a later day, and those whose day has come by `date`.
export const withNextLeader = (world, { country, name, how, from }) => {
  const known = Object.keys(world?.leaders ?? {}).find((one) => fold(one) === fold(country)) ?? country;
  return { ...world, leaders: normalizeLeaders({ ...world?.leaders, [known]: { ...world?.leaders?.[known], next: { name, from, how } } }) };
};
export const leadersDue = (world, date) => Object.entries(world?.leaders ?? {}).flatMap(([country, { next } = {}]) => (next && date && next.from <= date
  ? [{ country, name: next.name, how: next.how, from: next.from, was: clean(leaderOf(world, country)?.name) }] : []));

// The world once somebody else governs a country.
//   change   { country, name, how, was?, party?, form? }: `party`, the governing one from now on, where it is on record;
//            `form`, what the state calls itself from now on, where that changed
export const withNewLeader = (world, change, { date = "" } = {}) => {
  const country = clean(change?.country);
  const name = clean(change?.name);
  const was = governs(world, country);
  if (!country || !name) return world;
  const key = (store) => Object.keys(store ?? {}).find((one) => fold(one) === fold(country));
  const form = clean(change.form);
  const next = { ...world };

  const actorKey = key(world?.politicalActors?.byPolity);
  if (actorKey) {
    next.politicalActors = structuredClone(world.politicalActors);
    const { government = {} } = next.politicalActors.byPolity[actorKey];
    const nameOf = (holder) => clean(typeof holder === "object" ? holder?.name : holder);
    // The office of whoever it was that governed; one person may have held both.
    const held = ["headOfState", "headOfGovernment"].filter((office) => nameOf(government[office]) && was && samePerson(nameOf(government[office]), was.name));
    const offices = held.length ? held : [nameOf(government.headOfGovernment) ? "headOfGovernment" : "headOfState"];
    for (const office of offices) applyPoliticalActorOperation(next, { op: "replace-leader", polityKey: actorKey, office, leader: { name } });
    if (form) applyPoliticalActorOperation(next, { op: "set-government", polityKey: actorKey, patch: { form } });
    const party = change.party ? resolvePoliticalParty(next.politicalActors.byPolity[actorKey], change.party) : null;
    if (party && !list(next.politicalActors.byPolity[actorKey].government?.rulingPartyIds).includes(party.id)) {
      applyPoliticalActorOperation(next, { op: "form-coalition", polityKey: actorKey, rulingPartyIds: [party.id], coalitionPartyIds: [] });
    }
  }
  const sheetKey = key(world?.countryStats);
  if (sheetKey && (clean(world.countryStats[sheetKey]?.leader) || world.countryStats[sheetKey]?.economy)) {
    next.countryStats = { ...world.countryStats, [sheetKey]: mergeCountryStatPatch(world.countryStats[sheetKey], { leader: name, ...(form ? { government: form } : {}) }) };
  }
  const line = Object.keys(world?.almanac ?? {}).find((one) => fold(one) === fold(country));
  if (line) next.almanac = { ...world.almanac, [line]: { ...world.almanac[line], leader: name, ...(form ? { government: form } : {}) } };
  const known = key(world?.leaders) ?? sheetKey ?? line ?? country;
  const before = list(world?.leaders?.[known]?.before);
  const gone = was && !samePerson(was.name, name) ? was.name : clean(change.was);
  next.leaders = normalizeLeaders({
    ...Object.fromEntries(Object.entries(world?.leaders ?? {}).filter(([one]) => one !== known)),
    [known]: { name, since: date, how: change.how, before: gone && !samePerson(gone, name) && !samePerson(before.at(-1)?.name, gone) ? [...before, { name: gone, until: date }] : before },
  });
  return next;
};

// A leader's assessment may arrive after the next turn has already replaced
// them. Apply their outlook only once, alongside their actual inauguration.
export const seatNewLeaders = (world, changes, date) => {
  let next = world;
  const minds = [];
  for (const change of changes) {
    const current = governs(next, change.country);
    const incoming = samePerson(current?.name, change.name);
    if (incoming && (!change.recorded || current?.since === (change.from || date))) continue;
    if (current?.name && change.was && !samePerson(current.name, change.was) && !incoming) continue;
    next = withNewLeader(next, change, { date: change.from || date });
    if (change.mind && samePerson(governs(next, change.country)?.name, change.name)) minds.push(change.mind);
  }
  return { world: next, minds };
};

// The leaders changed by the events' own operations (a hosted model writes them, a small one now and then), where
// another place still names the one before: the same is written there too. [{ country, name }]
export const leadersToldByOperations = (world, events) => list(events).flatMap((event) => list(event?.impacts?.politicalActorOps).filter((entry) => entry?.op === "replace-leader").flatMap((entry) => {
  const country = clean(entry.polityKey);
  const now = governs(world, country)?.name;
  const elsewhere = [almanacEntry(world?.almanac, country)?.leader, Object.entries(world?.countryStats ?? {}).find(([name]) => fold(name) === fold(country))?.[1]?.leader].map((name) => clean(name)).filter(Boolean);
  return now && elsewhere.some((name) => !samePerson(name, now)) ? [{ country, name: now, event: event.id, date: event.date, was: elsewhere.find((name) => !samePerson(name, now)) }] : [];
}));

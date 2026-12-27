/*! Open Historia — the forces at home a government lives with, and the elections it can lose © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/homePolitics.test.js
//
// Support for the player's government rose and fell, and nothing came of it: no
// partner left, nobody took to the streets for longer than an event, and an
// election day passed like any other. Here a country has forces, each with
// something it wants and a patience of 0 to 100:
//   a partner      each party that governs beside the leading one
//   the opposition the largest party that does not govern
//   the streets    everybody who lives with what the government does
//   the army       which obeys, as long as it does
// world.home keeps them, with the day of the next election. Each turn the
// model says how each of them took what was done and what it wants
// (AI/localHome.js); what runs out of patience acts, and which act that is, who
// has the votes and who wins an election is settled here, by the parties'
// support and seats, so that a story never contradicts the count.
//
// Nothing here knows a form of state. A country without parties on record has no
// partner and no count of votes; one whose next election is not known has none.
//
// Plain data, no React and no AI.

import { compareGameDates, parseGameDate } from "./gameDates.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const fold = (value) => clean(value, 1e4).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const whole = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0);
const within = (value, low, high) => Math.max(low, Math.min(high, value));
const number = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const tenth = (value) => Math.round(value * 10) / 10;
// Dice that fall the same way when a turn is asked again.
const draw = (key) => {
  let hash = 2166136261;
  for (const letter of String(key)) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
};

// What each begins with, and what it comes back to where nothing happens.
const PATIENCE = Object.freeze({ partner: 65, opposition: 45, street: 60, army: 75 });
export const FORCE_KINDS = Object.freeze(Object.keys(PATIENCE));
const NAMES = Object.freeze({ opposition: "The opposition", street: "The streets", army: "The army" });
const FORCES_MOST = 8;
// How a force took a period, and what that does to its patience.
export const FEELINGS = Object.freeze({ "far better": 14, better: 7, "the same": 0, worse: -9, "far worse": -18 });
// How far a decision goes to meet a force that pressed for it (decisions.js).
export const MEETS = Object.freeze({ all: 30, part: 12, nothing: -22 });
export const UNANSWERED = -15;
export const ELECTS = Object.freeze({ government: "government", legislature: "legislature" });

const normalizeForce = (raw) => {
  const kind = FORCE_KINDS.includes(raw?.kind) ? raw.kind : "";
  const name = clean(raw?.name, 80);
  if (!kind || !name) return null;
  const partyId = clean(raw.partyId, 120);
  return {
    id: kind === "partner" ? `partner:${partyId}` : kind, kind, name, ...(partyId ? { partyId } : {}),
    patience: Math.round(within(number(raw.patience) ?? PATIENCE[kind], 0, 100)), wants: clean(raw.wants, 220), because: clean(raw.because, 260),
    ...(raw.warned === true ? { warned: true } : {}),
  };
};
const normalizeElection = (raw) => (parseGameDate(clean(raw?.date, 20)) ? { date: clean(raw.date, 20), elects: raw.elects === ELECTS.legislature ? ELECTS.legislature : ELECTS.government, ...(raw.early === true ? { early: true } : {}) } : null);
const normalizeResult = (raw) => {
  const shares = list(raw?.shares).map((share) => ({ party: clean(share?.party, 80), percent: number(share?.percent) ?? 0, ...(number(share?.seats) === null ? {} : { seats: whole(share.seats) }), ...(share?.governed === true ? { governed: true } : {}) })).filter((share) => share.party).slice(0, 12);
  const pledge = clean(raw?.pledge?.name, 70) && clean(raw?.pledge?.text, 260) ? {
    name: clean(raw.pledge.name, 70), text: clean(raw.pledge.text, 260),
    ...(parseGameDate(clean(raw.pledge.due, 20)) ? { due: clean(raw.pledge.due, 20) } : {}),
  } : null;
  return shares.length ? { date: clean(raw.date, 20), kept: raw.kept === true, winner: clean(raw.winner, 80), shares, ...(pledge ? { pledge } : {}) } : null;
};

// world.home, or null for a world that has none yet.
export const normalizeHome = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const country = clean(raw.country, 120);
  if (!country) return null;
  const seen = new Set();
  const forces = list(raw.forces).map(normalizeForce).filter((force) => force && !seen.has(force.id) && seen.add(force.id)).slice(0, FORCES_MOST);
  const election = normalizeElection(raw.election);
  // (`noElections`: a country known to hold none.)
  return { country, forces, election, lastElection: normalizeResult(raw.lastElection), round: whole(raw.round), ...(raw.noElections === true && !election ? { noElections: true } : {}) };
};

// ---- Who there is ------------------------------------------------------------------------

const actorOf = (world, country) => Object.entries(world?.politicalActors?.byPolity ?? {}).find(([name]) => fold(name) === fold(country))?.[1] ?? null;
// The parties as they stand: [{ id, name, leader, percent, seats, rules, governs }], those with a share of the voters.
export const partiesOf = (world, country) => {
  const actor = actorOf(world, country);
  const ruling = new Set(list(actor?.government?.rulingPartyIds));
  const beside = new Set(list(actor?.government?.coalitionPartyIds));
  return list(actor?.parties).map((party) => ({
    id: clean(party?.id, 120), name: clean(party?.name, 80), leader: clean(party?.leader?.name ?? party?.leader, 80), percent: number(party?.support?.percent), seats: number(party?.seats),
    rules: ruling.has(party?.id), governs: ruling.has(party?.id) || beside.has(party?.id),
  })).filter((party) => party.id && party.name && party.percent !== null);
};
const sum = (parties, field) => parties.reduce((total, party) => total + (party[field] ?? 0), 0);

// The government's share of the voters and of the seats, 0 to 100; null where it is not known.
export const governmentStanding = (world, country) => {
  const parties = partiesOf(world, country);
  const governing = parties.filter((party) => party.governs);
  if (!governing.length) return { voters: null, seats: null };
  const all = Math.max(100, sum(parties, "percent"));
  const seated = sum(parties, "seats");
  return { voters: tenth((sum(governing, "percent") / all) * 100), seats: seated > 0 ? tenth((sum(governing, "seats") / seated) * 100) : null };
};

// The forces of a country now: those on record, less partners who no longer
// govern, with those who came since.
export const forcesOf = (world, country) => {
  const home = normalizeHome(world?.home);
  const known = new Map((home && fold(home.country) === fold(country) ? home.forces : []).map((force) => [force.id, force]));
  const parties = partiesOf(world, country);
  const first = [...parties].sort((one, other) => Number(other.rules) - Number(one.rules) || other.percent - one.percent).find((party) => party.governs);
  const rival = parties.filter((party) => !party.governs).sort((one, other) => other.percent - one.percent)[0];
  const wanted = [
    ...parties.filter((party) => party.governs && party.id !== first?.id).map((party) => ({ kind: "partner", name: party.name, partyId: party.id })),
    { kind: "opposition", name: rival?.name || NAMES.opposition, ...(rival ? { partyId: rival.id } : {}) },
    { kind: "street", name: NAMES.street }, { kind: "army", name: NAMES.army },
  ].map(normalizeForce);
  return wanted.map((force) => {
    const before = known.get(force.id);
    // (Another party leads the opposition now: it wants something of its own.)
    return before && (before.partyId ?? "") === (force.partyId ?? "") ? { ...before, name: force.name } : force;
  }).slice(0, FORCES_MOST);
};

// ---- Who acts, and how ----------------------------------------------------------------------

// What a force does when it has had enough.
export const ACTS = Object.freeze({
  march: "march", strike: "strike", ultimatum: "ultimatum", leaves: "leaves", challenge: "challenge", falls: "falls", warning: "warning", coup: "coup", putsch: "putsch",
});
const ACTS_MOST = 2;
const FIRST = ["coup", "putsch", "falls", "leaves", "challenge", "ultimatum", "strike", "warning", "march"];
const EARLY_ELECTION_DAYS = 60;

// { forces, acts, vote }: the forces, those that act this period as
// [{ id, act }], and an election that falls in it, counted (countElection).
export const planHome = (world, { player = "", round = 0, from = "", to = "", days = 30 } = {}) => {
  const forces = forcesOf(world, player);
  const home = normalizeHome(world?.home);
  const known = home && fold(home.country) === fold(player) ? home : null;
  const share = Math.min(1.5, Math.max(0, Number(days) || 0) / 30);
  const { voters, seats } = governmentStanding(world, player);
  const stability = number(world?.countryStats?.[player]?.stability) ?? 60;
  const street = forces.find((force) => force.kind === "street")?.patience ?? 60;
  const day = known?.election?.date;
  const due = day && compareGameDates(day, to) <= 0;
  const vote = due ? countElection(world, { player, elects: known.election.elects, street, round, date: from && compareGameDates(day, from) < 0 ? from : day }) : null;
  const acts = [];
  for (const { id, kind, patience, warned } of known ? forces : []) {
    const roll = draw(`${round}:${id}:act`);
    if (kind === "street" && roll < ((60 - patience) / 60) * share) acts.push({ id, act: patience < 25 ? ACTS.strike : ACTS.march });
    if (kind === "partner" && !vote) {
      if (warned && patience < 25) acts.push({ id, act: ACTS.leaves });
      else if (!warned && patience < 40 && roll < 0.85 * share) acts.push({ id, act: ACTS.ultimatum });
    }
    // (Bold as the government is weak: in the house, among the voters, in the streets.)
    if (kind === "opposition" && !vote && voters !== null && (seats ?? voters) < 50) {
      const weak = (50 - (seats ?? voters)) / 50 + Math.max(0, 45 - street) / 45;
      if (street < 45 && roll < weak * 0.45 * share) acts.push({ id, act: draw(`${round}:${id}:count`) < weak * 0.5 ? ACTS.falls : ACTS.challenge });
    }
    if (kind === "army" && patience < 30 && stability < 40) {
      if (!warned) acts.push({ id, act: ACTS.warning });
      else if (roll < 0.6 * share) acts.push({ id, act: draw(`${round}:${id}:count`) < 0.2 + (40 - stability) / 60 ? ACTS.coup : ACTS.putsch });
    }
  }
  return { forces, acts: acts.sort((one, other) => FIRST.indexOf(one.act) - FIRST.indexOf(other.act)).slice(0, ACTS_MOST), vote };
};

// ---- An election ---------------------------------------------------------------------------

const seatsBy = (shares, seats) => {
  // By the largest remainders, so that every seat is somebody's.
  const all = shares.reduce((total, share) => total + share.percent, 0) || 1;
  const exact = shares.map((share) => (share.percent / all) * seats);
  const given = exact.map(Math.floor);
  let left = seats - given.reduce((total, one) => total + one, 0);
  for (const index of exact.map((_, at) => at).sort((one, other) => (exact[other] - given[other]) - (exact[one] - given[one]))) { if (left <= 0) break; given[index] += 1; left -= 1; }
  return given;
};

// The votes as they fall: each party by its support, a few points by the day, and
// the government's by how the streets are with it. Null where there are no parties
// to vote for. { date, elects, kept, winner, winnerId, shares, partners }: `partners`
// are those the winner can govern with, where it has no majority of its own.
export const countElection = (world, { player = "", elects = ELECTS.government, street = 60, round = 0, date = "" } = {}) => {
  const parties = partiesOf(world, player);
  if (parties.length < 2) return null;
  const mood = within((street - 50) / 10, -4, 3);
  const raw = parties.map((party) => ({ ...party, votes: Math.max(0.2, party.percent * (1 + (party.governs ? mood / 30 : 0)) + (draw(`${round}:${party.id}:vote`) - 0.5) * Math.min(5, party.percent * 0.3)) }));
  const all = raw.reduce((total, party) => total + party.votes, 0);
  const seats = whole(actorOf(world, player)?.government?.legislatureSeats) || sum(parties, "seats");
  const shares = raw.map((party) => ({ id: party.id, party: party.name, leader: party.leader, percent: tenth((party.votes / all) * 100), governed: party.governs, rules: party.rules })).sort((one, other) => other.percent - one.percent);
  if (seats > 0) seatsBy(shares, seats).forEach((count, index) => { shares[index].seats = count; });
  const governed = shares.filter((share) => share.governed);
  const rival = shares.find((share) => !share.governed);
  const kept = elects === ELECTS.legislature ? governed.length > 0 : governed.length > 0 && (!rival || sum(governed, "percent") > rival.percent);
  const winner = kept ? governed.find((share) => share.rules) ?? governed[0] : rival ?? shares[0];
  const short = !kept && elects !== ELECTS.legislature && winner.percent < 50;
  return { date, elects, kept, winner: winner.party, winnerId: winner.id, leader: winner.leader, shares, partners: short ? shares.filter((share) => share.id !== winner.id && !share.rules).slice(0, 5).map((share) => share.party) : [] };
};

export const describeVote = (vote, most = 5) => vote.shares.slice(0, most).map((share) => `${share.party} ${share.percent}%${share.seats === undefined ? "" : ` (${share.seats} seats)`}`).join(", ");

const officeOf = (world, country) => (clean(actorOf(world, country)?.government?.headOfGovernment) ? "headOfGovernment" : "headOfState");

// What an act or an election does to who governs, as operations of the
// Political World (politicalActorOps.js): [{ op, args }]. `partners`: names of
// those the winner takes in; `head`: who leads the new government.
export const operationsOfVote = (world, vote, { player = "", partners = [], head = "", next = "" } = {}) => {
  const taken = vote.shares.filter((share) => share.id !== vote.winnerId && partners.some((name) => fold(name) === fold(share.party)) && vote.partners.includes(share.party));
  const person = clean(head, 80) || vote.leader;
  return [
    ...vote.shares.flatMap((share) => [{ op: "set-party-support", args: { partyId: share.id, percent: share.percent } }, ...(share.seats === undefined ? [] : [{ op: "update-party", args: { partyId: share.id, patch: { seats: share.seats } } }])]),
    ...(vote.kept ? [] : [{ op: "form-coalition", args: { rulingPartyIds: [vote.winnerId], coalitionPartyIds: taken.map((share) => share.id) } }, ...(person ? [{ op: "replace-leader", args: { office: officeOf(world, player), leader: { name: person } } }] : [])]),
    ...(next ? [{ op: "set-government", args: { patch: { nextElection: next } } }] : []),
  ];
};
export const operationsOfAct = (world, { act, force }, { player = "", head = "", next = "" } = {}) => {
  if (act === ACTS.leaves && force.partyId) return [{ op: "leave-coalition", args: { partyId: force.partyId } }];
  if (act === ACTS.falls && next) return [{ op: "set-government", args: { patch: { nextElection: next } } }];
  if (act === ACTS.coup) return [{ op: "set-government", args: { patch: { form: "Military government", nextElection: "Suspended" } } }, ...(clean(head) ? [{ op: "replace-leader", args: { office: officeOf(world, player), leader: { name: clean(head, 80) } } }] : [])];
  return [];
};

// ---- What a period leaves behind ----------------------------------------------------------------

// The world with the forces as the period left them. `turn`:
//   acts      [{ id, act }] that were told, so what they do to a force counts
//   said      { [force id]: { feels, wants, because } }
//   election  { date, elects } the day of the next one, where it became known or was set; "none" where none is held
//   vote      the election that was held
export const withHomeTurn = (world, { acts = [], said = {}, election = null, vote = null } = {}, { player = "", round = 0, date = "", days = 30, addDays = () => "" } = {}) => {
  const home = normalizeHome(world?.home);
  const known = home && fold(home.country) === fold(player) ? home : { country: player, forces: [], election: null, lastElection: null, round };
  const fell = acts.some(({ act }) => act === ACTS.falls);
  const coup = acts.some(({ act }) => act === ACTS.coup);
  // A government that is new has its first months given to it.
  const anew = coup || (vote && !vote.kept);
  const forces = forcesOf(anew ? { ...world, home: null } : world, player).map((force) => {
    const answer = said[force.id] ?? {};
    const did = acts.find(({ id }) => id === force.id)?.act;
    const rest = (PATIENCE[force.kind] - force.patience) * Math.min(0.2, (Number(days) || 0) / 30 * 0.06);
    // (Who has marched or struck has said it, for a while.)
    const vented = did === ACTS.strike ? 14 : did === ACTS.march ? 7 : 0;
    const spent = did === ACTS.challenge ? 15 : did === ACTS.putsch ? 45 : 0;
    // (And a government the voters have confirmed is given some time.)
    const mandate = vote?.kept && vote.elects !== ELECTS.legislature && force.kind !== "opposition" ? 12 : 0;
    const patience = force.patience + (anew ? (force.kind === "opposition" ? 0 : 8) : (FEELINGS[answer.feels] ?? 0) + rest + vented + spent + mandate);
    const warned = did === ACTS.ultimatum || did === ACTS.warning || (force.warned && patience < 50 && did !== ACTS.putsch);
    const { warned: _warned, ...kept } = force;
    return { ...kept, patience, wants: clean(answer.wants) || force.wants, because: clean(answer.because) || force.because, ...(warned ? { warned: true } : {}) };
  });
  const early = fell ? { date: addDays(date, EARLY_ELECTION_DAYS), elects: ELECTS.government, early: true } : null;
  const ahead = normalizeElection(early ?? (coup ? null : election ?? (vote ? null : known.election)));
  const noElections = coup || (!ahead && (election === "none" || known.noElections));
  return { ...world, home: normalizeHome({ country: player, forces, noElections, election: ahead && compareGameDates(ahead.date, date) > 0 ? ahead : null, lastElection: vote ? { ...vote, date: vote.date } : known.lastElection, round }) };
};
export const earlyElectionDay = (date, addDays) => addDays(date, EARLY_ELECTION_DAYS);

// The world once a decision met a force, or was let lie.
export const withForceAnswered = (world, id, by) => {
  const home = normalizeHome(world?.home);
  if (!home?.forces.some((force) => force.id === id)) return world;
  return { ...world, home: { ...home, forces: home.forces.map((force) => (force.id === id ? normalizeForce({ ...force, patience: force.patience + by, warned: by > 0 ? force.patience + by < 40 : force.warned }) : force)) } };
};

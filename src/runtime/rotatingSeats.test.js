/*! Orbis — scheduled changes in fictional institutions, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { institutionChannelParticipants, normalizeInstitutions } from "./institutions.js";
import {
  createInstitutionProposal, institutionEligibleVoters, openInstitutionProposalVoting, transitionInstitutionProposal,
} from "./institutionalGovernance.js";
import { advanceRotatingSeats, normalizeRotatingSeats } from "./rotatingSeats.js";

const date = "2002-01-01";
const seat = { institutionId: "council", kind: "seat", date, from: "Oak", to: "Elm" };
const chair = { ...seat, kind: "chair", from: "Ash", to: "Beech" };
const council = world => world.institutions.byId.council;
const run = (world, fromDate = "2001-12-31", toDate = date) => advanceRotatingSeats({ world, fromDate, toDate });
const worldOf = (...rows) => {
  const world = {
    ownerCodes: ["Ash", "Beech", "Cedar", "Oak", "Elm", "Ivy", "Yew", "Fir", "Pine"],
    rotatingSeats: rows,
  };
  world.institutions = normalizeInstitutions({ byId: {
    council: {
      id: "council", name: "River Council",
      charter: { votingRule: { type: "simple-majority", vetoPolities: ["Yew"] } },
      members: [
        { polity: "Ash", role: "leader", sinceDate: "1998-04-01" },
        { polity: "Beech", sinceDate: "2000-07-27" },
        { polity: "Cedar", role: "leading-member" }, { polity: "Oak" }, { polity: "Yew" },
        { polity: "Ivy", status: "observer" }, { polity: "Fir", status: "suspended" },
      ],
    },
    union: { id: "union", name: "River Union", members: [{ polity: "Oak" }] },
  } }, world);
  return world;
};

test("only fully authored, valid handovers count, even across the era boundary", () => {
  const earlier = { ...seat, date: "-0001-12-31" };
  const later = { ...seat, date: "0001-01-01", from: "Elm", to: "Pine" };
  const rows = [later, null, earlier, { ...earlier, date: "1-12-31 BC" }, { ...seat, date: "2001-02-29" },
    { ...seat, kind: "election" }, { ...seat, institutionId: "" }, { ...seat, to: "" }, { ...seat, from: seat.to }];
  assert.deepEqual(normalizeRotatingSeats(rows), [earlier, later]);
  assert.deepEqual(normalizeRotatingSeats({}), []);
  assert.deepEqual(run(worldOf(...rows), "-0001-12-30", later.date).applied.map(x => x.to), ["Elm", "Pine"]);
});

test("old worlds, empty skips, and dates outside the interval have no effects", () => {
  const world = worldOf(seat);
  for (const [from, to] of [[date, date], [date, "2002-02-10"], ["bad", date], ["2001-05-01", "2001-12-31"]]) {
    assert.equal(run(world, from, to).world, world);
  }
  delete world.rotatingSeats;
  assert.deepEqual(run(world), { world, applied: [], skipped: [] });
});

test("a seat moves on its actual date, changing voters and the live channel without rewriting an open vote", () => {
  const id = { institutionId: "council", proposalId: "bridge" };
  let { world } = createInstitutionProposal({
    world: worldOf(seat), institutionId: id.institutionId, date: "2001-11-01",
    proposal: { id: id.proposalId, title: "Bridge works", type: "program", createdBy: "Ash" },
  });
  for (const status of ["debate", "formalized"]) {
    world = transitionInstitutionProposal({ world, ...id, status, date: "2001-11-02" }).world;
  }
  world = openInstitutionProposalVoting({ world, ...id, date: "2001-12-28" }).world;
  const before = structuredClone(world);
  const changed = run(world, "2001-12-28", "2002-03-01");
  assert.deepEqual(changed.applied, [{ ...seat, name: "River Council" }]);
  assert.deepEqual(world, before);
  assert.equal(changed.world.institutions.byId.union, world.institutions.byId.union);
  const next = council(changed.world);
  const voters = institutionEligibleVoters(next, next.charter.votingRule);
  assert(voters.includes("Elm") && !voters.includes("Oak"));
  const channel = institutionChannelParticipants(changed.world, id.institutionId).map(x => x.polityKey);
  assert(channel.includes("Elm") && !channel.includes("Oak"));
  assert.equal(next.members.find(m => m.polity === "Elm").sinceDate, date);
  assert.deepEqual(next.proposals, council(world).proposals);
  assert(next.proposals.bridge.voting.eligibleVoters.includes("Oak"));
  assert.deepEqual(next.membershipHistory.map(x => [x.polity, x.action, x.date]), [["Oak", "left", date], ["Elm", "joined", date]]);
  assert.deepEqual(next.charter, council(world).charter);
  assert.deepEqual(run(changed.world).applied, []);
  assert.deepEqual(run(before).world, changed.world);
});

test("rotating a chair preserves membership dates, other leaders and all voting seats", () => {
  const world = worldOf(chair);
  const next = council(run(world).world);
  const old = council(world);
  assert.deepEqual(next.members.map(x => [x.polity, x.sinceDate, x.status]), old.members.map(x => [x.polity, x.sinceDate, x.status]));
  assert.deepEqual(next.leaders.sort(), ["Beech", "Cedar"]);
  assert.equal(next.members.find(m => m.polity === "Beech").role, "leader");
  assert.equal(next.members.find(m => m.polity === "Ash").role, "member");
  assert.equal(next.members.find(m => m.polity === "Cedar").role, "leading-member");
  assert.deepEqual(next.membershipHistory.map(x => [x.polity, x.action, x.role]), [
    ["Ash", "role-changed", "member"], ["Beech", "role-changed", "leader"],
  ]);
});

test("a long skip is equivalent to split skips after saving and reloading", () => {
  const second = { ...seat, date: "2002-05-03", from: "Elm", to: "Pine" };
  const world = worldOf(second, seat, chair, seat);
  const first = run(world);
  const reloaded = JSON.parse(JSON.stringify(first.world));
  reloaded.institutions = normalizeInstitutions(reloaded.institutions, reloaded);
  const split = run(reloaded, date, second.date);
  const full = run(world, "2001-12-31", second.date);
  assert.deepEqual(full.applied.map(row => row.date), [date, date, second.date]);
  assert.deepEqual(full.world, split.world);
  assert.deepEqual(run(full.world, "2001-12-31", second.date).applied, []);
});

test("a disputed seat or conflicting chair assignment is left alone regardless of row order", () => {
  const rows = [seat, { ...seat, to: "Pine" }, chair, { ...chair, from: "Cedar", to: "Yew" }];
  for (const order of [rows, rows.toReversed()]) {
    const world = worldOf(...order);
    const r = run(world);
    assert.equal(r.world, world);
    assert.deepEqual(r.skipped.map(x => x.reason), rows.map(() => "conflict"));
  }
});

test("no silent elections, admissions, veto transfers or reversals of other decisions", () => {
  const cases = [
    [{ ...seat, institutionId: "missing" }], [{ ...seat, from: "Yew" }], [{ ...seat, from: "Cedar" }],
    [{ ...seat, to: "Unknown" }], [{ ...seat, to: "Beech" }], [{ ...seat, to: "Fir" }],
    [{ ...seat, from: "Ivy" }], [{ ...chair, from: "Oak" }], [{ ...chair, to: "Ivy" }], [{ ...chair, to: "Fir" }],
    [seat, (w, c) => { c.status = "dissolved"; }],
    [seat, w => { w.polityOverrides = { Elm: { status: "inactive" } }; }],
    [seat, (w, c) => { c.members.find(m => m.polity === "Oak").lastUpdatedDate = "2002-01-20"; }],
    [seat, (w, c) => { c.lifecycleCases = { l: { id: "l", kind: "withdrawal", status: "pending", polity: "Oak" } }; }],
    [seat, (w, c) => { c.charter.proposalRules = { budget: { vetoPolities: ["Oak"] } }; }],
    [chair, (w, c) => { c.charter.votingRule.vetoRoles = ["leader"]; }],
  ];
  for (const [row, change] of cases) {
    const world = worldOf(row);
    change?.(world, council(world));
    const copy = structuredClone(world);
    const r = run(world);
    assert.equal(r.skipped.length, 1, JSON.stringify(row));
    assert.equal(r.applied.length, 0);
    assert.deepEqual(r.world, copy);
  }
});

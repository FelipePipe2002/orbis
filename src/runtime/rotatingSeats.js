/*! Orbis — scheduled council seats and chairmanships, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, normalizeGameDate } from "./gameDates.js";
import {
  applyInstitutionMembershipResolution, institutionPendingLifecycleCases, normalizeInstitutionRecord,
} from "./institutions.js";
import { collectActiveScenarioPolityKeys } from "./scenarioPolities.js";

// The author supplies an actual handover, including the incoming member.
// Never infer an election from a note, someone's accession date or their rank.
const clean = value => typeof value === "string" ? value.trim() : "";
export const normalizeRotatingSeats = rows => {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).flatMap(row => {
    const date = normalizeGameDate(clean(row?.date));
    const institutionId = clean(row?.institutionId), kind = clean(row?.kind);
    const from = clean(row?.from), to = clean(row?.to);
    if (!date || !institutionId || !["seat", "chair"].includes(kind) || !from || !to || from === to) return [];
    const key = JSON.stringify([date, institutionId, kind, from, to]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ institutionId, date, kind, from, to }];
  }).sort((a, b) => compareGameDates(a.date, b.date));
};

// A later change of government, withdrawal or suspension can make an authored
// appointment impossible. Do not undo it, promote an observer, or transfer a veto.
const blocked = (institution, { kind, from, to, date }, active) => {
  if (!institution || institution.status !== "active") return "inactive-institution";
  if (!active.has(to)) return "inactive-successor";
  const outgoing = institution.members.find(m => m.polity === from);
  const incoming = institution.members.find(m => m.polity === to);
  if (outgoing?.status !== "member") return "missing-holder";
  if ([outgoing, incoming].some(m => m?.lastUpdatedDate && compareGameDates(m.lastUpdatedDate, date) > 0)) return "later-change";
  if (institutionPendingLifecycleCases(institution).some(c => c.polity === from || c.polity === to)) return "pending-decision";
  const charter = institution.charter;
  const rules = [charter.votingRule, charter.lifecycle.approvalRule, ...Object.values(charter.proposalRules)];
  if (kind === "seat") {
    if (incoming) return "already-present";
    if (outgoing.role !== "member" || rules.some(rule => rule.vetoPolities.includes(from) || rule.vetoPolities.includes(to))) return "protected-seat";
  } else {
    if (outgoing.role !== "leader" || incoming?.status !== "member" || incoming.role !== "member") return "ineligible-chair";
    if (rules.some(rule => rule.vetoRoles.includes("leader"))) return "protected-seat";
  }
  return "";
};

// Both changes use the existing membership ledger and history. Work on just
// this institution, never clone a game's map or replace unrelated institutions.
const transfer = (world, institution, row) => {
  const { institutionId, date, from, to, kind } = row;
  const chair = kind === "chair";
  const current = { polityOverrides: world.polityOverrides, institutions: { byId: { [institutionId]: institution } } };
  const first = applyInstitutionMembershipResolution({
    world: current, institutionId, date, op: chair ? "role" : "leave", polity: from, role: "member",
  });
  if (first.error) return null;
  const last = applyInstitutionMembershipResolution({
    world: first.world, institutionId, date, op: chair ? "role" : "join", polity: to, role: chair ? "leader" : "member",
  });
  return last.error ? null : last.institution;
};

// The same day can replace several seats. A contradictory pair has no
// winner, and order in the scenario file must not decide who gets the seat.
const slots = row => [row.from, row.to, ...(row.kind === "chair" ? [null] : [])]
  .map(holder => JSON.stringify([row.institutionId, row.date, holder]));

// Apply the dates in (fromDate, toDate]. A rewind restores the earlier
// membership with the rest of the world and the same dates run again.
export function advanceRotatingSeats({ world = {}, fromDate, toDate } = {}) {
  const result = { world, applied: [], skipped: [] };
  if (!world.rotatingSeats?.length || !normalizeGameDate(fromDate) || !normalizeGameDate(toDate)) return result;
  const due = normalizeRotatingSeats(world.rotatingSeats).filter(row =>
    compareGameDates(row.date, fromDate) > 0 && compareGameDates(row.date, toDate) <= 0);
  if (!due.length) return result;
  const active = new Set(collectActiveScenarioPolityKeys(world));
  const counts = new Map();
  for (const row of due) for (const key of slots(row)) counts.set(key, (counts.get(key) || 0) + 1);
  const byId = { ...world.institutions?.byId };
  for (const row of due) {
    const id = row.institutionId;
    const known = Object.hasOwn(byId, id) ? normalizeInstitutionRecord(byId[id], id, world) : null;
    const reason = slots(row).some(key => counts.get(key) > 1) ? "conflict" : blocked(known, row, active);
    const next = reason ? null : transfer(world, known, row);
    if (!next) {
      result.skipped.push({ ...row, reason: reason || "invalid-transfer" });
      continue;
    }
    byId[id] = next;
    result.applied.push({ ...row, name: next.name });
  }
  if (result.applied.length) result.world = { ...world, institutions: { ...world.institutions, byId } };
  return result;
}

// A whole election belongs on one page. Show only transfers that took effect.
export function seatEvents(applied, { chair, members }) {
  const changes = new Map();
  for (const { institutionId, name, date, kind, from, to } of applied) {
    const id = `rotation-${institutionId}-${kind}-${date}`;
    if (!changes.has(id)) changes.set(id, {
      id, date, title: `${name} · ${kind === "chair" ? chair : members}`,
      kind: "world", importance: "minor", tags: ["Diplomacy"], description: "", impacts: {},
    });
    const event = changes.get(id);
    event.description += `${event.description ? "\n" : ""}${from} → ${to}`;
  }
  return [...changes.values()];
}

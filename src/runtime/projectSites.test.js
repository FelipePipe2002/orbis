/*! Orbis — a proposal, a hearing and a physical site can be in different places, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalConsequencesRequest, mergeLocalConsequences } from "../Game/AI/localConsequences.js";
import { checkMandates, mandateBrief } from "./mandates.js";
import { applyEventImpactsToWorld, normalizeActions, normalizeEvents, normalizeWorldState } from "./gameState.js";

const player = "Republic";
const date = "2030-04-01";
const order = {
  id: "first", source: "manual", status: "resolved",
  text: "Open Project Heron, a proposal for a ferry landing in Porto with two ramps. No construction or payment pending a vote.",
  result: { date: "2030-01-01", outcome: "begun", eventId: "origin" },
};
const audit = { id: "audit", source: "manual", status: "planned", text: "Audit the ferry proposal. Do not authorize any work." };
const project = { id: "landing", name: "Project Heron", ownerCode: player, summary: "A ferry landing in Porto with two ramps.",
  eventIds: ["origin"], linkedMarkerIds: ["site"], status: "proposed", mandateId: order.id };
const marker = { id: "site", name: "Project Heron Ferry Landing Site", kind: "port", lng: 1, lat: 3, ownerCode: player, status: "planned", sourceEventIds: ["origin"] };
const world = { projects: [project], markers: [marker] };
const priorEvents = [{ id: "origin", date: order.result.date, impacts: { actionIds: ["first"] }, storylineIds: ["coast"] }];
const context = { actions: [order, audit], world, date, priorEvents, player };
const hearing = { id: "meeting", date: "2030-03-16", title: "Public hearing on the proposal",
  description: "The committee met in Lisbon for a hearing on the Porto ferry landing. It chose two ramps.", places: ["city: Lisbon"], storylineIds: ["coast"] };
const report = { id: "review", date: "2030-03-21", title: "Project Heron audit",
  description: "The auditors confirm no work has begun at the Viana do Castelo terminal site.", digest: "The site in Viana do Castelo awaits a vote.",
  places: ["city: Viana do Castelo, country: Republic", "country: Republic"], impacts: { actionIds: ["audit"] } };
const other = { id: "other", date: "2030-03-26", title: "Port authority requests an extension", description: "The engineers request more time." };
const wrong = { event: 3, city: "Viana do Castelo", name: "Viana do Castelo Ferry Landing Site", country: player, status: "planned", kind: "port" };
const gazetteer = {
  find: name => name === "Porto" ? { kind: "city", point: [1, 3] } : name === "Viana do Castelo" ? { kind: "city", point: [7, 4] } : null,
  regionAt: ([x]) => ({ id: x === 1 ? "south" : "north" }),
};

test("a conflicting audit is reconciled before local consequences, even if the building is later attributed to another report", () => {
  const events = [hearing, report, other];
  const sites = checkMandates({ ...context, events, sitesOnly: true });
  assert.deepEqual(sites.events[0], hearing);
  assert.match(sites.events[1].description, /Porto terminal site/);
  assert.match(sites.events[1].digest, /site in Porto/);
  assert.deepEqual(sites.events[1].places, ["country: Republic"]);
  const prompt = buildLocalConsequencesRequest(sites.events, { player });
  assert.match(prompt.userMessage, /Porto terminal site/);
  assert.doesNotMatch(prompt.userMessage, /Viana/);
  const { payload, added } = mergeLocalConsequences({ events: sites.events }, { buildings: [wrong] }, { countries: [player], allowBuilding: sites.allowBuilding });
  assert.equal(added.buildings, 0);
  assert.equal(payload.events.flatMap(one => one.impacts.markerOps || []).length, 0);
  assert.equal(sites.allowBuilding(other, { ...wrong, kind: "hospital", name: "Viana District Hospital" }), true);
  assert.match(report.description, /Viana/, "the original draft was never mutated");
});

test("normalized reports, map, project and advice agree after applying and reloading a turn", () => {
  const markerOps = [{ op: "build", marker: { ...marker, id: "wrong", name: wrong.name, lng: 7, lat: 4 } }];
  const events = normalizeEvents([hearing, report, { ...other, storylineIds: ["coast"], impacts: { markerOps } }]);
  const checked = checkMandates({ ...context, actions: normalizeActions(context.actions), gazetteer, events });
  const next = applyEventImpactsToWorld({ world: normalizeWorldState(world), events: checked.events, checkedProjectOps: true, round: 4 }).world;
  const saved = normalizeWorldState(JSON.parse(JSON.stringify(next)));
  assert.deepEqual(saved.markers.map(item => [item.id, item.lng, item.lat, item.status]), [["site", 1, 3, "planned"]]);
  assert.deepEqual(saved.projects.map(item => [item.id, item.summary, item.progress]), [["landing", project.summary, 0]]);
  const advice = mandateBrief({ ...context, events: checked.events, world: saved });
  assert.match(advice, /Project Heron.*site: Porto/u);
  assert.doesNotMatch(JSON.stringify([checked.events, advice]), /Viana do Castelo/);
  assert.deepEqual(checkMandates({ ...context, events: checked.events, gazetteer }).events, checked.events);
});

test("coordinates and project updates cannot bypass the site check by using a neutral name", () => {
  const authorized = { id: "vote", text: "Approve work on Project Heron.", authorization: { orderId: "first", date: "2030-02-01", kind: "work" }, source: "manual" };
  const patch = { summary: "Build a ferry landing in Viana do Castelo.", focus: { lng: 7, lat: 4 }, progress: 15 };
  const update = { op: "update", projectId: "landing", patch };
  const event = { ...other, impacts: { projectOps: [update], markerOps: [
    { op: "update", markerId: "site", changes: { lng: 7, lat: 4 } },
    { op: "build", name: "Landing", regionId: "north" },
    { op: "build", name: "Landing", regionId: "south" },
    { op: "build", name: "Other landing", ownerCode: "Other", regionId: "north" },
  ] } };
  const verified = checkMandates({ ...context, actions: [order, authorized], gazetteer, events: [event] });
  const checked = verified.events[0].impacts;
  assert.deepEqual(checked.markerOps.map(item => item.regionId), ["south", "north"]);
  assert.equal(checked.projectOps[0].patch.focus, undefined);
  assert.equal(checked.projectOps[0].patch.summary, "Build a ferry landing in Porto.");
  assert.deepEqual(verified.projects([update]), checked.projectOps);
  assert.equal(patch.focus.lng, 7);
});

test("a dated vote to relocate works only for its own project, owner and period", () => {
  const vote = { id: "vote", source: "manual", text: "Approve relocation of Project Heron from Porto to Viana do Castelo.",
    authorization: { orderId: "first", date: "2030-03-20", kind: "work" } };
  const check = (decision, day = report.date) => checkMandates({ ...context, actions: [order, decision], gazetteer,
    events: [{ ...report, date: day, impacts: { actionIds: ["first"], markerOps: [{ op: "build", marker: { ...marker, name: wrong.name, lng: 7 } }] } }] }).events[0];
  assert.equal(check(vote).impacts.markerOps.length, 1);
  assert.match(check(vote).description, /Viana/);
  assert.equal(check(vote, "2030-03-19").impacts.markerOps.length, 0);
  for (const invalid of [{ ...vote, source: "suggested" }, { ...vote, ownerCode: "Rival" },
    { ...vote, result: { outcome: "refused" } }, { ...vote, text: "Consider relocating Project Heron to Viana do Castelo." },
    { ...vote, authorization: { ...vote.authorization, orderId: "unrelated" } }]) {
    assert.equal(check(invalid).impacts.markerOps.length, 0, invalid.text);
  }
  assert.match(mandateBrief({ ...context, actions: [order, vote] }), /site: Viana do Castelo/);
});

test("a genuine multi-site plan keeps both cities, and a meeting is not an additional site", () => {
  const parallel = { ...order, text: "Plan Project Heron, two clinics in Lagos and Abuja. No construction yet." };
  const event = { ...hearing, description: "A hearing in Kano reviews the clinic in Abuja and the clinic in Lagos.",
    impacts: { actionIds: ["first"], markerOps: ["Lagos", "Abuja", "Kano"].map(city => ({ op: "build", name: "Clinic", at: "city: " + city })) } };
  const item = checkMandates({ ...context, actions: [parallel], events: [event] }).events[0];
  assert.equal(item.description, event.description);
  assert.deepEqual(item.impacts.markerOps.map(marker => marker.at), ["city: Lagos", "city: Abuja"]);
});

test("a dated relocation survives the board pass and the original terms remain on file", () => {
  const vote = { id: "new-site", text: "Relocate Project Heron to Viana do Castelo.", source: "manual",
    authorization: { kind: "work", orderId: "first", date: "2030-03-20" } };
  const event = { id: "decision", date: "2030-03-22", title: "Change of location",
    description: "The assembly in Lisbon authorised the terminal site in Viana do Castelo.",
    impacts: { actionIds: [vote.id], markerOps: [{ op: "update", markerId: marker.id, changes: { lng: 7, lat: 4 } }],
      projectOps: [{ op: "update", projectId: project.id, patch: { progress: 2 } }] } };
  const actions = normalizeActions([order, vote]);
  const verified = checkMandates({ ...context, actions, gazetteer, events: [event] });
  assert.equal(verified.events[0].description, event.description);
  const applied = applyEventImpactsToWorld({ events: normalizeEvents(verified.events), world, checkedProjectOps: true }).world;
  assert.match(applied.projects[0].summary, /in Viana do Castelo with two ramps/u);
  assert.equal(applied.markers[0].lng, 7);
  assert.match(mandateBrief({ ...context, actions, world: applied }), /site: Viana do Castelo/);
  assert.match(order.text, /in Porto/);
});

test("a directly linked order works without a planning hold or a prior board entry", () => {
  const first = { id: "ward", text: "Commission a clinic in Riobamba.", source: "manual", status: "planned" };
  const event = { title: "District hospital update", description: "The clinic in Guayaquil opens next week.",
    impacts: { actionIds: [first.id], markerOps: [{ op: "build", name: "Clinic", at: "city: Guayaquil" }] } };
  const [item] = checkMandates({ actions: [first], player, events: [event] }).events;
  assert.equal(item.description, "The clinic in Riobamba opens next week.");
  assert.deepEqual(item.impacts.markerOps, []);
  assert.equal(item.mandate, undefined);
});

test("a city attached to a private or unrelated project never becomes a public site", () => {
  const plans = [{ ...project, secrecy: "secret", summary: "The site in Minsk." }];
  const secret = { ...order, text: "Open a new factory in Minsk.", private: true };
  assert.equal(mandateBrief({ world: { projects: plans }, actions: [secret], player, date }), "");
  const independent = { title: "Independent company opens a terminal in Ravenna", description: "It is the first terminal in Ravenna.",
    impacts: { markerOps: [{ op: "build", name: "Regional terminal", at: "city: Ravenna" }] } };
  const [one] = checkMandates({ ...context, events: [independent] }).events;
  assert.equal(one.title, independent.title);
  assert.equal(one.impacts.markerOps.length, 1);
});

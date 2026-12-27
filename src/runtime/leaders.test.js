/*! Open Historia — tests of who governs a country © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/runtime/leaders.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLeadersRequest, buildNewLeadersRequest, readLeaders, readNewLeaders } from "../Game/AI/leadersRequest.js";
import { normalizeWorldState } from "./gameState.js";
import { governs, leadersDue, leadersToldByOperations, samePerson, seatNewLeaders, withNewLeader, withNextLeader } from "./leaders.js";
import { leaderOf } from "./socialFeed.js";

const party = (id) => ({ id, name: id === "labour" ? "Labour Party" : "Reform UK", support: { percent: 20 } });

test("a successor weighs dated memories once and cannot replace a later government", () => {
  const date = "2031-02-05";
  const change = {
    country: "Germany", name: "Greta Miller", was: "Friedrich Merz", from: date, how: "coup",
    memory: [{ date: "2030-11-15", text: "A neighbour opened the port." }],
    dealings: [{ date: "2030-10-08", other: "Coast", text: "A levy was dropped." }],
  };
  const request = buildNewLeadersRequest([change], { player: "North" });
  assert.match(request.userMessage, /2030-11-15 A neighbour opened the port/);
  assert.match(request.userMessage, /Coast.*levy/);
  const changes = readNewLeaders({ leader1: { wants: "Peace across the region", sees: "The port matters.", feels: "warmer" } }, [change]);
  const seated = seatNewLeaders(world(), changes, date);
  assert.equal(seated.minds[0].feels, "warmer");
  assert.equal(seatNewLeaders(seated.world, [{ ...changes[0], recorded: true }], date).minds.length, 0);
  const later = withNewLeader(seated.world, { country: "Germany", name: "Kira Meyer" }, { date: "2031-02-07" });
  assert.deepEqual(seatNewLeaders(later, changes, date), { world: later, minds: [] });
});
const world = () => normalizeWorldState({
  almanac: { "United Kingdom": { population: 7e7, leader: "Keir Starmer", government: "Parliamentary monarchy" }, Mali: { population: 2e7, leader: "Assimi Goïta", government: "Military junta" }, Germany: { leader: "Friedrich Merz" } },
  countryStats: { Germany: { leader: "Friedrich Merz", capital: "Berlin", economy: { gdp: 5e12, inflation: 2 } } },
  politicalActors: { byPolity: { "United Kingdom": { polityKey: "United Kingdom", name: "United Kingdom", parties: [party("labour"), party("reform-uk")], government: { form: "Parliamentary monarchy", headOfState: "Charles III", headOfGovernment: "Keir Starmer", rulingPartyIds: ["labour"], coalitionPartyIds: [] } } } },
});

test("one person is known by any part of the name that is theirs", () => {
  assert.ok(samePerson("Keir Starmer", "Starmer") && samePerson("Sir Keir Starmer", "Keir Starmer") && samePerson("Assimi Goita", "Assimi Goïta"));
  assert.ok(!samePerson("Andy Burnham", "Keir Starmer") && !samePerson("George Bush", "Jeb Bush") && !samePerson("", "Bush"));
});

test("a country nobody looked at has the leader it began with", () => {
  assert.equal(leaderOf(world(), "Mali").name, "Assimi Goïta");
  assert.deepEqual([governs(world(), "mali").name, governs(world(), "Atlantis")], ["Assimi Goïta", null]);
});

test("whoever takes over governs everywhere the game reads it, and it is known after whom", () => {
  const next = normalizeWorldState(withNewLeader(world(), { country: "United Kingdom", name: "Andy Burnham", how: "resignation" }, { date: "2026-07-20" }));
  const { government } = next.politicalActors.byPolity["United Kingdom"];
  assert.deepEqual([government.headOfGovernment?.name ?? government.headOfGovernment, government.headOfState?.name ?? government.headOfState, government.rulingPartyIds], ["Andy Burnham", "Charles III", ["labour"]]);
  assert.equal(next.almanac["United Kingdom"].leader, "Andy Burnham");
  assert.deepEqual(governs(next, "United Kingdom"), { name: "Andy Burnham", since: "2026-07-20", how: "resignation", before: [{ name: "Keir Starmer", until: "2026-07-20" }] });
  const third = withNewLeader(next, { country: "United Kingdom", name: "Nigel Farage", how: "election", party: "Reform UK" }, { date: "2027-05-06" });
  assert.deepEqual([third.politicalActors.byPolity["United Kingdom"].government.rulingPartyIds, governs(third, "United Kingdom").before.map(({ name }) => name)], [["reform-uk"], ["Keir Starmer", "Andy Burnham"]]);
  const coup = withNewLeader(world(), { country: "Mali", name: "Moussa Barry", how: "coup", form: "Transitional council" }, { date: "2026-10-01" });
  assert.deepEqual([coup.almanac.Mali.leader, coup.almanac.Mali.government, coup.almanac.Mali.population], ["Moussa Barry", "Transitional council", 2e7]);
  const sheet = withNewLeader(world(), { country: "Germany", name: "Alice Weidel" }, { date: "2027-01-01" }).countryStats.Germany;
  assert.deepEqual([sheet.leader, sheet.capital, sheet.economy.inflation], ["Alice Weidel", "Berlin", 2]);
});

test("one who is chosen for later takes office on the day", () => {
  const waiting = normalizeWorldState(withNextLeader(world(), { country: "Mali", name: "Aminata Traoré", how: "election", from: "2027-01-01" }));
  assert.deepEqual([governs(waiting, "Mali").name, governs(waiting, "Mali").next.name], ["Assimi Goïta", "Aminata Traoré"]);
  assert.deepEqual([leadersDue(waiting, "2026-12-31"), leadersDue(waiting, "2027-01-05")], [[], [{ country: "Mali", name: "Aminata Traoré", how: "election", from: "2027-01-01", was: "Assimi Goïta" }]]);
  assert.equal(governs(withNewLeader(waiting, { country: "Mali", name: "Aminata Traoré", how: "election" }, { date: "2027-01-01" }), "Mali").next, undefined);
});

test("what an event's own operation changed is written everywhere too", () => {
  const next = world();
  next.politicalActors.byPolity["United Kingdom"].government.headOfGovernment = "Andy Burnham";
  const events = [{ id: "e", date: "2026-07-20", impacts: { politicalActorOps: [{ op: "replace-leader", polityKey: "United Kingdom" }] } }];
  const [told] = leadersToldByOperations(next, events);
  assert.deepEqual([told.name, told.was], ["Andy Burnham", "Keir Starmer"]);
  const after = withNewLeader(next, told, { date: "2026-07-20" });
  assert.deepEqual([after.almanac["United Kingdom"].leader, governs(after, "United Kingdom").before], ["Andy Burnham", [{ name: "Keir Starmer", until: "2026-07-20" }]]);
  assert.deepEqual(leadersToldByOperations(after, events), []);
});

test("the model names who is out and who is in, and only what the news bears out is taken", () => {
  const events = [{ id: "1", date: "2026-10-01", title: "Barry Seizes Power", description: "Colonel Moussa Barry arrested the president." }, { id: "2", date: "2026-10-04", title: "Brazil Votes", description: "Flávio Bolsonaro won and takes office on 1 January." }];
  const countries = [{ name: "Mali", leader: "Assimi Goïta" }, { name: "Brazil", leader: "Lula da Silva" }];
  const { systemPrompt, tool } = buildLeadersRequest(events, countries);
  assert.match(systemPrompt, /- Mali: Assimi Goïta\n- Brazil: Lula da Silva/);
  assert.deepEqual(tool.schema.properties.changes.items.properties.country.enum, ["Mali", "Brazil"]);
  const how = tool.schema.properties.changes.items.properties.how.enum;
  const read = readLeaders({ changes: [
    { event: 1, country: "Mali", in: "Colonel Moussa Barry", how: how[4], from: "2026-10-01" }, { event: 2, country: "Brazil", in: "Flavio Bolsonaro", how: how[0], from: "2027-01-01" },
    { event: 1, country: "Mali", in: "Somebody Else", how: how[4], from: "2026-10-01" }, { event: 2, country: "Atlantis", in: "Bolsonaro", how: how[0], from: "" },
  ] }, events, countries);
  assert.deepEqual(read.map(({ country, name, how: way, from }) => [country, name, way, from]), [["Mali", "Colonel Moussa Barry", "coup", "2026-10-01"], ["Brazil", "Flavio Bolsonaro", "election", "2027-01-01"]]);
  assert.deepEqual(readLeaders({ changes: [{ event: 2, country: "Brazil", in: "Nikolas Ferreira", how: how[0] }] }, events, countries), [], "nobody the event does not name");
  assert.deepEqual([readLeaders({ changes: [] }, events, countries), readLeaders(null, events, countries)], [[], []]);

  const asked = [{ ...read[0], parties: [] }, { ...read[1], parties: ["Liberal Party"] }];
  const { properties } = buildNewLeadersRequest(asked, { player: "Argentina" }).tool.schema;
  assert.deepEqual([Object.hasOwn(properties.leader1.properties, "form"), Object.hasOwn(properties.leader2.properties, "form"), Object.hasOwn(properties.leader2.properties, "party")], [true, false, true]);
  const [mali, brazil] = readNewLeaders({ leader1: { form: "Transitional council", wants: "Recognition by its neighbours.", fears: "A countercoup.", sees: "Argentina is far away.", feels: "colder" }, leader2: { party: "Liberal Party" } }, asked);
  assert.deepEqual([mali.form, mali.mind.feels, mali.mind.name, brazil.party, brazil.mind], ["Transitional council", "colder", "Mali", "Liberal Party", null]);
});

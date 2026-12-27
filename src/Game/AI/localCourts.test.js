/*! Open Historia — tests of how other governments act, as a small model says it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localCourts.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalCourtsRequest, foundEvents, readLocalCourts, secretsFor } from "./localCourts.js";
import { validateGameplayPayload } from "./gameplaySchemas.js";
import { courtForPlayer, dealingsWithOthers, publishedCourtTurn, withCourtsTurn } from "../../runtime/courts.js";
import { courtPressure } from "./politicalDecisionContext.js";
import { readLocalWar } from "./localWar.js";
import { decodeFrontOrders } from "./nativeFrontLedger.js";

test("a foreign territorial claim needs an invasion and an independent declaration in the same public event", () => {
  const player = "South";
  const finished = [{ country: "East", plan: { kind: "claim", against: "West", text: "Claim the valley in West." } }];
  const options = { player, finished, dateOf: () => "1997-06-15" };
  assert.ok(buildLocalCourtsRequest([], options).tool.schema.properties.outcome1.properties.crossing);
  const news = (crossing, opts = options) => readLocalCourts({ outcome1: {
    crossing, title: "East invades West", deed: "The army of East crossed into West on Tuesday.",
  } }, [], opts);
  const { outcomes, events } = news(true);
  const war = { war: "a war begins", one_side: ["East"], other_side: ["West"] };
  const fronts = (crossings, event1 = war, articles = events) => decodeFrontOrders(readLocalWar({ event1 }, articles, { player, crossings }).frontOrders);
  const [order] = fronts(outcomes);
  assert.deepEqual([order.battlefield, order.side, order.order, order.effort, order.eventIndexes], ["border: East / West", "East", "advance", "major", [0]]);
  assert.deepEqual(fronts(news(false).outcomes), []);
  assert.deepEqual(fronts(outcomes, { war: "no war in it" }), []);
  assert.deepEqual(fronts(outcomes, { ...war, one_side: war.other_side, other_side: war.one_side }), []);
  assert.deepEqual(fronts(outcomes, war, [{ ...events[0], date: "1997-06-16" }]), []);
  assert.deepEqual(fronts(outcomes, war, []), []);
  assert.deepEqual(fronts(news(true, { ...options, player: "West" }).outcomes), []);
});

const guest = (name, move, extra) => ({ name, move, first: false, relation: 10, ...extra });
const war = { id: "w", sideA: ["Argentina"], sideB: ["Paraguay"] };
const guests = [guest("Brazil", "letter", { first: true }), guest("Chile", "secret"), guest("Peru", "open"), guest("Uruguay", "stance", { war, sides: ["Argentina", "Paraguay"] })];
const plan = { kind: "arming", text: "It trains two brigades in the north.", against: "Argentina" };
const story = { day: 3, title: "Peru Closes Its Ports to Argentine Grain", description: "The trade ministry in Lima shut the port of Callao to it." };
const mind = { remembers: "", feels: "colder", sees: "They think they own the south." };
const answer = {
  country1: { ...mind, wants: "Lithium", fears: "A rival bloc", letter: "We will lend you two billion for a share of the lithium of Jujuy.", subject: "Lithium for credit" },
  country2: { ...mind, secret: "building up its army", against: "Argentina", plan: "It trains two brigades in the north.", lasts: "four months" },
  country3: { ...mind, ...story }, country4: { ...mind, stance: "puts sanctions on", whom: "Argentina", ...story, title: "Uruguay Freezes Argentine Accounts" },
  outcome1: { day: 5, title: "Bolivia Parades Its New Army", deed: "Two new divisions march through La Paz to the border.", answer: "The markets of the south fall.", changed: "The border is no longer empty." },
};
const read = (extra = {}) => readLocalCourts({ ...answer, ...extra }, guests, { player: "Argentina", finished: [{ country: "Bolivia", plan }], from: "2016-11-16", dateOf: (day) => `2016-11-${16 + day}`, addDays: (date, days) => `${date}+${days}` });

test("each government is asked for what its turn is", () => {
  const { tool, userMessage } = buildLocalCourtsRequest(guests, { player: "Argentina", finished: [{ country: "Bolivia", plan }], countries: ["Chile", "Paraguay"] });
  const asked = (number) => Object.keys(tool.schema.properties[`country${number}`].properties);
  assert.deepEqual([asked(1).includes("letter"), asked(1).includes("wants"), asked(2).includes("wants"), asked(2).includes("plan"), asked(3).includes("title"), asked(4).includes("stance")], [true, true, false, true, true, true]);
  assert.deepEqual(tool.schema.properties.country2.properties.against.enum, ["Argentina", "Paraguay"], "nobody plots with itself");
  assert.deepEqual(tool.schema.properties.country4.properties.whom.enum, ["Argentina", "Paraguay"]);
  assert.match(userMessage, /\[outcome1: Bolivia\] Its plan comes to its end/);
  assert.match(userMessage, /relations with Argentina: cool \(10 on a scale/);
  assert.match(tool.schema.properties.outcome1.properties.deed.description, /^Which new forces it shows/, "what came of it is asked for in its parts, not as the plan once more");
});

test("what they do in the open is news, a letter is a letter, and a secret is neither", () => {
  const { events, outreach, minds } = read();
  assert.deepEqual(events.map((event) => event.title), ["Peru Closes Its Ports to Argentine Grain", "Uruguay Freezes Argentine Accounts", "Bolivia Parades Its New Army"]);
  assert.equal(JSON.stringify([events, outreach]).includes("brigades"), false);
  assert.deepEqual([outreach.length, outreach[0].speaker, minds[0].wrote], [1, "Brazil", true]);
  assert.deepEqual(minds[1].plan, { ...plan, endsBy: "2016-11-16+120" });
  assert.equal(minds[3].stance.what, "puts sanctions on Argentina");
  assert.deepEqual(events.map((event) => event.sanctions), [undefined, "Argentina", undefined]);
  assert.equal(validateGameplayPayload("jumpForward", { events: events.map(({ sanctions: _sanctions, ...event }) => event), diplomaticOutreach: outreach, stopDate: "2016-12-16", summary: "A month." }).error ?? "", "");
  const kept = withCourtsTurn({}, { minds }, { player: "Argentina", round: 9, date: "2016-12-16" });
  assert.deepEqual([courtForPlayer(kept, "Brazil").wants, courtForPlayer(kept, "Chile").secrets.length, kept.relations.length], ["Lithium", 0, 4]);
});

test("unfinished, repeated or unpublished news cannot dispose of a plan", () => {
  assert.deepEqual(read({ outcome1: undefined }).outcomes, []);
  assert.deepEqual(read({ outcome1: { ...answer.outcome1, deed: "" } }).outcomes, []);
  assert.deepEqual(read({ outcome1: { ...answer.outcome1, title: answer.country3.title } }).outcomes, []);
  const { events, outcomes } = read();
  const turn = { finished: outcomes };
  assert.deepEqual(publishedCourtTurn(turn, events.slice(0, -1)).finished, []);
  const event = { ...events.at(-1), id: "parade" };
  const before = { courts: { Bolivia: { name: "Bolivia", plans: [{ ...plan, id: "p" }] } } };
  const after = withCourtsTurn(before, publishedCourtTurn({ finished: [{ ...outcomes[0], plan: { ...plan, id: "p" } }] }, [event]));
  const secret = courtForPlayer(after, "Bolivia").secrets[0];
  assert.equal(secret.knownDate, event.date);
  assert.deepEqual(secret.outcome, { title: event.title, eventId: event.id, date: event.date });
});

test("a government considers the public record with its neighbours and its own pressures", () => {
  const row = { a: "Chile", b: "Brazil", summary: "A dock dispute", sourceEventIds: ["e"], lastUpdatedDate: "2025-04-01" };
  const dealings = dealingsWithOthers({ relations: [row, { ...row, a: "Brazil", b: "Peru", sourceEventIds: [] },
    { ...row, a: "Argentina" }, { ...row, b: "Paraguay" }] }, "Brazil", "Argentina");
  assert.deepEqual(dealings, [{ other: "Chile", text: row.summary, date: row.lastUpdatedDate }]);
  const pressure = courtPressure({ politicalPressures: { issues: { security: { strain: 60, salience: 50, lean: -50 } } } });
  const { userMessage } = buildLocalCourtsRequest([{ ...guests[0], dealings, pressure }, guests[1]], { player: "Argentina" });
  const [first, second] = userMessage.split("[country2");
  assert.match(first, /Security.*restraint/);
  assert.match(first, /Chile.*dock dispute/);
  assert.doesNotMatch(second, /Security|dock dispute/);
});

test("aims and memories are each government's own", () => {
  const { minds } = read({ country2: { ...answer.country2, remembers: "Argentina broke the wheat treaty of March." }, country3: { ...answer.country3, remembers: "Argentina broke the wheat treaty of March." } });
  assert.deepEqual([minds[1].remembers, minds[2].remembers], ["Argentina broke the wheat treaty of March.", ""]);
});

test("weapons sent in secret are a secret, not news", () => {
  const { events, minds } = read({ country4: { ...mind, ...story, title: "Uruguay Arms Paraguay", stance: "sends weapons to the other side in secret", whom: "Paraguay" } });
  assert.equal(events.some((event) => event.title === "Uruguay Arms Paraguay"), false);
  assert.equal(minds[3].plan.kind, "weapons");
});

test("a secret that is found is told to the player, and an agent there hints at one that is not", () => {
  const [event] = foundEvents([{ country: "Chile", plan, by: "agent" }], { player: "Argentina", dateOf: () => "2016-12-01" });
  assert.equal(event.title, "Secret report: Chile is building up its army");
  assert.match(event.description, /two brigades/);
  assert.match(secretsFor([{ key: "agent_1", name: "Chile" }, { key: "agent_2", name: "Peru" }], [{ country: "Chile", plan }]).join(), /^agent_1: in truth/);
});

test("what came of a secret is one story of its parts, and none ends in half a sentence", () => {
  const bolivia = (event) => event.places[0] === "country: Bolivia";
  const told = read().events.find(bolivia);
  assert.equal(told.description, "Two new divisions march through La Paz to the border. The markets of the south fall. The border is no longer empty.");
  assert.equal(told.importance, "major");
  const deed = `${"The army marched through La Paz with all it had bought. ".repeat(5)}And then the president of the country was about to say that`.padEnd(340, " x");
  assert.match(read({ outcome1: { ...answer.outcome1, deed } }).events.find(bolivia).description, /all it had bought\. The markets/);
});

test("a headline that repeats what was asked for gives way to the first sentence of the story", () => {
  const { events } = read({ country2: { ...answer.country2, ...answer.country1, title: "Peru, by its name, and what it did" } });
  assert.equal(events.some((event) => /by its name|what it did/.test(event.title)), false);
});

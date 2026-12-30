/*! Open Historia — tests of being there when the great moments come © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildJoinsRequest, joinable, readFetched, readJoins } from "./personJoins.js";

const nell = normalizePerson({
  name: "Nell Harker", ready: true, people: [{ name: "Harry Potter", is: "a friend", feels: 70 }, { name: "Draco Malfoy", is: "a rival", feels: 30 }],
  plans: [{ id: "a", text: "If anybody goes down the trapdoor, I go with them" }],
  diary: [{ id: "t", date: "1991-10-31", round: 1, kind: "story", title: "The troll", lines: [{ who: "Harry Potter", says: "Cheers!" }], turned: "The troll lies there." }, { id: "x", date: "1992-01-01", round: 1, kind: "days", title: "Snow", text: "It snows." }],
});
const point = (id, who, more = {}) => ({ id, who, near: "far", opens: "It is black below.", title: "Through the trapdoor", seen: "The harp plays.", where: "the corridor", date: "1992-06-04", ...more });

test("a great moment of somebody close can be theirs, one of a stranger cannot", () => {
  const points = [point("stone", ["Harry Potter", "Ron Weasley"]), point("draco", ["Draco Malfoy"]), point("own", ["Harry Potter"], { near: "mine" }), point("plain", ["Harry Potter"], { opens: "" })];
  assert.deepEqual(joinable(points, nell).map((one) => one.id), ["stone"]);
});

test("a scheduled separate route rules out a second trip at the same time", () => {
  const group = ["Harry Potter", "Ron Weasley"];
  const ride = point("ride", group);
  const train = point("train", [], { near: "mine", but: group, part: "morning" });
  assert.equal(joinable([ride, train], nell).length, 0);
  assert.equal(joinable([ride, { ...train, near: "near" }], nell).length, 0);
  assert.equal(joinable([ride, { ...train, near: "far" }], nell).length, 1);
  assert.equal(joinable([{ ...ride, part: "evening" }, train], nell).length, 1);
  assert.equal(joinable([ride, { ...train, but: [group[1]] }], nell).length, 1);
});

test("it is asked by what they have been through and have set out to do", () => {
  const points = [point("stone", ["Harry Potter"])];
  const { userMessage, tool } = buildJoinsRequest(nell, points, {});
  assert.match(userMessage, /The troll lies there/);
  assert.ok(!userMessage.includes("It snows"));
  assert.match(userMessage, /I go with them/);
  const { there, would } = tool.schema.properties.moment1.properties;
  const [no, planned] = there.enum;
  const [surely, , , never] = would.enum;
  assert.deepEqual([[no, never], [planned, never], [no, surely]].map(([is, how]) => readJoins({ moment1: { there: is, would: how } }, points).length), [0, 1, 1]);
});

const life = {
  stages: { day: "09-01", names: ["first", "second"], place: { town: "North Hall", from: "09-01", to: "06-20" } },
  cast: { jo: { name: "Jo", school: [{ from: "1991-09-01", to: "1993-06-20" }], play: { town: "Vigo", lives: "Calle del Mar 5, Vigo" } } },
};
const pupil = {
  ...nell, name: "Inés", town: "Madrid", entered: "1991-09-01", term: { town: "North Hall" }, place: { name: "North Hall" },
  people: [{ name: "Jo", feels: 90 }], plans: [{ text: "I help Jo with the board game." }],
  diary: [{ title: "In the woods", date: "1992-06-03", kind: "story", who: "Jo", text: "I carry Jo to safety." }],
};
const home = point("visit", ["Jo"], { where: "Calle del Mar 5, Vigo", date: "1992-07-31" });
const term = point("school", ["Jo"]);
const context = { life, from: "1992-06-04" };
const fields = (person, near) => buildJoinsRequest(person, near).tool.schema.properties.moment1.properties;

test("a planned holiday visit cannot put the player in the same private room a week early", () => {
  const calendar = { holidays: [{ name: "Port Day", date: "07-31" }] };
  const visiting = { ...pupil, plans: [{ text: "On Port Day I visit Jo at Calle del Mar 5." }] };
  const early = { ...home, date: "1992-07-24", id: "early" };
  const near = joinable([early, home], visiting, { ...context, life: { ...life, calendar } });
  assert.deepEqual(near.map(({ id }) => id), ["visit"]);
});

test("an advance crosses both residence changes, with no summer invitation from earlier help", () => {
  const summer = point("private", ["Jo"], { where: "an upstairs room", date: "1992-08-01" });
  const back = point("back", ["Jo"], { date: "1992-09-02" });
  const near = joinable([term, home, summer, back], pupil, context);
  assert.deepEqual(near.map(({ id }) => id), ["school", "back"]);
  const inSummer = { ...pupil, term: null, place: { name: pupil.town }, people: [{ ...pupil.people[0], far: true }] };
  assert.deepEqual(joinable([summer, back], inSummer, { life, from: home.date }).map(({ id }) => id), ["back"]);
  const { userMessage } = buildJoinsRequest(pupil, near);
  assert.match(userMessage, /1992-09-02. Inés: North Hall/);
  assert.doesNotMatch(userMessage, /upstairs room|Calle del Mar/);
});

test("plans and fetching both need physical access, while friends together can still invite one another", () => {
  const near = joinable([term], pupil, context);
  const { access, there, would } = fields(pupil, near);
  const [apart, together] = access.enum;
  const [no, planned] = there.enum;
  const reply = (how, extra) => ({ moment1: { access: how, there: no, would: would.enum[0], ...extra } });
  const yes = { there: planned, line: "2", says: "I help Jo." };
  assert.deepEqual(readJoins(reply(apart, yes), near), []);
  assert.deepEqual(readFetched(reply(apart), near), []);
  assert.deepEqual(readJoins(reply(undefined, yes), near), []);
  assert.deepEqual(readJoins(reply(together, { ...yes, line: "none" }), near), []);
  assert.deepEqual(readJoins(reply(together, yes), near), ["school"]);
  assert.deepEqual(readFetched(reply(together), near), ["school"]);
});

test("a visit across towns needs the active plan for this destination and date, never a stale diary reference", () => {
  const plan = { text: "Visito a Jo en Calle del Mar 5.", day: home.date };
  const visiting = { ...pupil, plans: [...pupil.plans, plan] };
  const near = joinable([home], visiting, context);
  const { access, there, would, line } = fields(visiting, near);
  assert.deepEqual(line.enum, ["none", "3"]);
  const reply = (at) => ({ moment1: { access: access.enum[1], there: there.enum[1], line: at, says: plan.text, would: would.enum[0] } });
  assert.deepEqual(readJoins(reply("1"), near), []);
  assert.deepEqual(readJoins(reply("2"), near), []);
  assert.deepEqual(readJoins(reply("3"), near), ["visit"]);
  assert.deepEqual(readFetched({ moment1: { ...reply("3").moment1, there: there.enum[0] } }, near), []);
  for (const other of [{ ...plan, day: "1992-08-01" }, { text: "On 1 August, I visit Calle del Mar 5." }]) {
    assert.deepEqual(joinable([home], { ...pupil, plans: [other] }, context), []);
  }
});

test("no social invitation into another household or through an absence, including worlds without terms", () => {
  const local = { ...pupil, town: "Vigo", place: { name: "Vigo" }, term: null, entered: "", lives: "Calle Mayor 3, Vigo" };
  const town = { life: { cast: life.cast }, from: home.date };
  const square = { ...home, where: "the market" };
  assert.deepEqual(joinable([home], local, town), []);
  assert.deepEqual(joinable([home], { ...local, plans: [{ text: "I go to Vigo." }] }, town), []);
  assert.deepEqual(joinable([home], { ...local, lives: "Calle del Mar 5" }, town).map(({ id }) => id), ["visit"]);
  assert.deepEqual(joinable([square], local, town).map(({ id }) => id), ["visit"]);
  for (const absence of [{ away: true }, { at: "elsewhere" }, { far: true }]) {
    assert.deepEqual(joinable([square], { ...local, people: [{ ...local.people[0], ...absence }] }, town), []);
  }
  assert.deepEqual(joinable([term], { ...pupil, place: { name: "On a trip in Lyon" } }, context), []);
  const visits = { ...local, plans: [{ text: "I go to Calle del Mar 5." }] };
  assert.deepEqual(joinable([{ ...home, elsewhere: ["Jo"] }], visits, town), []);
  assert.deepEqual(joinable([{ ...home, but: ["Inés"] }], visits, town), []);
  assert.deepEqual(joinable([home], { ...visits, company: { with: ["Rui"] } }, town), []);
  for (const absence of [{ dies: "1991-03-20" }, { gone: [{ from: "1992-07-01", to: "1992-08-31" }] }]) {
    const cast = { jo: { ...life.cast.jo, ...absence } };
    assert.deepEqual(joinable([home], visits, { life: { cast }, from: home.date }), []);
  }
});

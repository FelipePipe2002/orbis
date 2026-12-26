/*! Open Historia — tests of being there when the great moments come © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildJoinsRequest, joinable, readJoins } from "./personJoins.js";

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

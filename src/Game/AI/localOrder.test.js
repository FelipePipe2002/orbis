/*! Open Historia — tests of what has to have happened before what © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalOrderRequest, orderWanted, readLocalOrder } from "./localOrder.js";

const events = [
  { title: "Bond issued", date: "2026-07-20", description: "A green bond." }, { title: "Power line delayed", date: "2026-07-23", description: "The line agreed on in Colonia waits." },
  { title: "Talks in Colonia", date: "2026-07-27", description: "They agree on a line." }, { title: "Solar farm", date: "2026-08-02", description: "A firm invests." },
];

test("what rests on something else comes after it", () => {
  const { tool } = buildLocalOrderRequest(events);
  assert.deepEqual(tool.schema.properties.event2.enum, ["none", "1", "3", "4"]);
  const { events: put, moved } = readLocalOrder({ event1: "none", event2: "3", event3: "none", event4: "1" }, events, { to: "2026-08-14" });
  assert.deepEqual(put.map((event) => event.date), ["2026-07-20", "2026-07-30", "2026-07-27", "2026-08-02"]);
  assert.deepEqual(moved, ["Power line delayed"]);
});

test("at the end of the period two change places, a circle changes nothing, and nonsense is left alone", () => {
  assert.deepEqual(readLocalOrder({ event2: "3" }, events, { to: "2026-07-28" }).events.map((event) => event.date), ["2026-07-20", "2026-07-27", "2026-07-23", "2026-08-02"]);
  assert.deepEqual(readLocalOrder({ event2: "3", event3: "2" }, events, { to: "2026-08-14" }).moved, []);
  assert.deepEqual(readLocalOrder({ event1: "9", event2: "2" }, events, {}).moved, []);
  assert.deepEqual([orderWanted(events), orderWanted(events.slice(0, 2))], [true, false]);
});

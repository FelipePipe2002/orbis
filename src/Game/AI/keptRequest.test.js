/*! Open Historia — tests for going through the player's own rules © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildKeepingRequest, buildSortRequest, inPieces, readKeeping, readSort } from "./keptRequest.js";

const rule = { id: "a", what: "Keep a list of who knows my real name, and never speak of my family" };
const { kind, seen } = buildSortRequest(rule).tool.schema.properties.parts.items.properties;
const [HOLDS, RECORDS] = kind.enum;
const [HIDDEN, OPEN] = seen.enum;

test("a rule is taken apart only into the player's own words", () => {
  const parts = readSort({ parts: [{ what: "Keep a list of who knows my real name", kind: RECORDS, record: "who knows the real name", seen: HIDDEN, now: "Orr\nthe minister" }, { what: "never speak of my family", kind: HOLDS, record: "", seen: OPEN, now: "" }] }, rule);
  assert.deepEqual(parts.map((one) => [one.what, one.record, one.secret, one.now]), [["Keep a list of who knows my real name", "who knows the real name", true, "Orr\nthe minister"], ["never speak of my family", "", false, ""]]);
  const [whole, ...none] = readSort({ parts: [{ what: "Track knowledge", kind: RECORDS, record: "who knows", seen: OPEN, now: "Nobody yet." }, { what: "Secrecy matters", kind: HOLDS }] }, rule);
  assert.deepEqual([whole.what, whole.record, whole.now, none.length], [rule.what, "who knows", "", 0]);
  assert.deepEqual(readSort({}, rule), []);
});

test("a record changes only by what was found, and loses nothing", () => {
  const records = [{ id: "a", what: rule.what, record: "who knows the real name", now: "Orr" }, { id: "b", what: "Count my debts", record: "the debts", now: "Two pounds to Pim" }];
  const { tool, userMessage } = buildKeepingRequest(records, "Mara told Pim.");
  const [none, belongs] = tool.schema.properties.record1.properties.belongs.enum;
  const told = { words: "Mara told Pim.", belongs };
  assert.match(userMessage, /record1\. who knows the real name[\s\S]*It stands so: Orr[\s\S]*Mara told Pim\./);
  assert.deepEqual(readKeeping({ record1: { ...told, found: "Pim was told.", now: "Orr\nPim" }, record2: { found: "", now: "Nothing" } }, records, "Mara told Pim."), [{ id: "a", now: "Orr\nPim" }]);
  assert.deepEqual(readKeeping({ record1: { ...told, found: "Pim was told.", now: "" } }, records, "Mara told Pim."), [{ id: "a", now: "Orr\nPim was told." }]);
  assert.deepEqual(readKeeping({ record1: { ...told, found: "Nothing new.", now: "nothing" } }, records), []);
  assert.deepEqual(readKeeping({ record1: { found: "Pim was there.", now: "Orr\nPim", words: "Hello, Pim.", belongs: none } }, records), [], "to have been there is nothing");
});

test("much that has happened is read in pieces", () => {
  const pieces = inPieces(Array.from({ length: 5 }, (_, index) => ({ id: `${index}`, date: "2001-01-01", text: "x".repeat(3000) })));
  assert.deepEqual(pieces.map((one) => one.ids), [["0", "1"], ["2", "3"], ["4"]]);
});

test("a claimed discovery needs a real quote about the actual subject", () => {
  const records = [{ id: "1", record: "Academy", what: "I have never heard of the Academy.", secret: true, now: "Unaware of the Academy." }];
  const belongs = buildKeepingRequest(records, "").tool.schema.properties.record1.properties.belongs.enum[1];
  const ask = (source, words) => readKeeping({ record1: { belongs, words, found: "Jo learns about the Academy.", now: "Jo learns about the Academy." } }, records, source);
  assert.deepEqual(ask("Jo asks for a friend.", "Jo learns about the Academy."), []);
  assert.deepEqual(ask("Jo asks for a friend.", "Jo asks for a friend."), []);
  assert.deepEqual(ask("Where is the Academy?", "Where is the Academy?"), []);
  assert.deepEqual(ask("You never visited the Academy.", "You never visited the Academy."), []);
  assert.deepEqual(ask("Did Jo learn about the Academy?", "Academy"), []);
  assert.deepEqual(ask("Do you think Jo learns about the Academy?", "Jo learns about the Academy"), []);
  assert.deepEqual(ask("Today Jo learns about the Academy.", "Jo learns about the Academy."), [{ id: "1", now: "Jo learns about the Academy." }]);
});

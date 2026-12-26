/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildIdeasRequest, layDays, readPages } from "./personChain.js";
import { buildFactsRequest, factsTouched, readFacts } from "./personFacts.js";
import { rightDays, thereWrongly, withAwayMarked } from "./personSlips.js";

const mara = normalizePerson({
  name: "Mara Lund", ready: true, people: [{ name: "Pim Holt", is: "a neighbour", feels: 50 }],
  facts: [{ id: "a", of: "the ladder", is: "in your shed", since: "2001-02-01" }, { id: "b", of: "the lamp", is: "broken", since: "2001-02-02" }],
});
const pages = [{ date: "2001-02-05", title: "Over the Fence", text: "You carry the ladder back over the fence, and Pim gives you his key." }];

test("only what the pages speak of is asked again, each by itself, and things are asked for as things", () => {
  const touched = factsTouched(mara, pages);
  assert.deepEqual(touched.map((one) => one.id), ["a"]);
  const { tool, userMessage } = buildFactsRequest(mara, pages, { touched, date: "2001-02-05" });
  assert.deepEqual(Object.keys(tool.schema.properties), ["fact1", "thing1", "thing2", "thing3", "thing4", "thing5", "life1", "life2"]);
  assert.match(userMessage, /1\. the ladder: in your shed/);
  assert.deepEqual(Object.keys(buildFactsRequest(mara, pages, { touched, date: "2001-02-05", only: "old" }).tool.schema.properties), ["fact1"]);
  const [so, other, gone] = tool.schema.properties.fact1.properties.now.enum;
  const read = (more) => readFacts({ thing1: { thing: "Nothing", is: "Nothing" }, life1: { who: "nobody", is: "Nothing" }, ...more }, mara, { touched });
  assert.deepEqual(read({ fact1: { did: "x", now: so, is: "in your shed" } }), { old: {}, fresh: [] });
  assert.deepEqual(read({ fact1: { did: "x", now: other, is: "It is back with Pim." }, thing1: { thing: "Pim's key.", is: "in the pocket of Mara Lund" }, life1: { who: "Pim Holt", is: "He owes the bank a boat." } }), { old: { a: { is: "It is back with Pim." } }, fresh: [{ of: "Pim's key", is: "in the pocket of you" }, { of: "Pim Holt", is: "He owes the bank a boat." }] });
  assert.deepEqual(read({ fact1: { did: "x", now: gone, is: "x" }, thing1: { thing: "the broken lamp", is: "mended by Pim" } }), { old: { a: { gone: true }, b: { is: "mended by Pim" } }, fresh: [] });
  assert.equal(readFacts(null, mara), null);
});

test("whoever writes has it before them", () => {
  const { systemPrompt } = buildIdeasRequest(mara, [{ date: "2001-02-06", hour: "in the morning", goes: "x" }], { settled: ["the ladder: back with Pim"] });
  assert.match(systemPrompt, /\[So it is[^\]]*\]\n- the ladder: back with Pim/);
});

test("a day is that day", () => {
  assert.equal(rightDays("It has a date on it: Friday, 19 October.", "1991-10-19"), "It has a date on it: Saturday, 19 October.");
  assert.equal(rightDays("Come on Wednesday 1 January.", "2025-12-29"), "Come on Thursday 1 January.");
  assert.equal(rightDays("“Back in my office by Tuesday noon,” he says. “Not by Friday.”", "1991-10-15"), "“Back in my office by next Tuesday noon,” he says. “Not by Friday.”");
  const [page] = readPages("# 1. The Note\nYou unfold the paper behind the shelf, and it has a date on it: Friday, 19 October. “That is today,” you say to the owl, who does not think much of it and goes on eating your sleeve.", [{ date: "1991-10-19" }]);
  assert.match(page.text, /Saturday, 19 October/);
});

test("a family far away is in nobody's kitchen", () => {
  const laid = (more) => layDays({ ...mara, skills: [], people: [{ name: "Ida Lund", is: "her mother", feels: 80, ...more }] }, [], { count: 12, from: "2001-02-01", days: 6 }).map((event) => event.goes).filter((goes) => /family/.test(goes));
  assert.ok(laid({}).every((goes) => /^Somebody of your family is in it/.test(goes)) && laid({}).length > 0);
  assert.ok(laid({ far: true }).every((goes) => /nobody of them is there, and you are not at home/.test(goes)) && laid({ far: true }).length > 0);
});

test("who is somewhere else does not stand behind the chair", () => {
  const there = "The wings click. Sophie, who has been standing behind you for three minutes, claps her hands. “You are a genius,” she says.";
  assert.deepEqual(thereWrongly(there, ["Sophie Whitmore", "Thomas Whitmore"]), ["Sophie Whitmore"]);
  assert.deepEqual(thereWrongly("“It flies,” says Sophie, and claps.", ["Sophie Whitmore"]), ["Sophie Whitmore"]);
  assert.deepEqual(thereWrongly("The letter is from Sophie. “It flies,” says Sophie in it.", ["Sophie Whitmore"]), []);
  assert.deepEqual(thereWrongly(there, []), []);
  const away = ["Eleanor Whitmore"];
  assert.deepEqual(thereWrongly("A trunk is spread over the floor, and Eleanor Whitmore searches the common room rug.", away), away);
  assert.deepEqual(thereWrongly("Eleanor Whitmore is not looking for a book, but she finds your notes on the kitchen table.", away), away);
  assert.deepEqual(thereWrongly("The phone rings. “Come on Sunday,” says Eleanor, and she hangs up.", away), []);
  assert.deepEqual(thereWrongly("“That is Eleanor's scarf,” says Ron.", away), []);
  const [marked, sure, other] = withAwayMarked([{ happens: "Eleanor wants her thimble." }, { of: "o1", happens: "Eleanor writes." }, { happens: "Ron wants his card." }], away);
  assert.match(marked.happens, /thimble\. \(Eleanor Whitmore is far away[^)]*only in a letter/);
  assert.deepEqual([sure.happens, other.happens], ["Eleanor writes.", "Ron wants his card."]);
});

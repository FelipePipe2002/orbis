/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildIdeasRequest, layDays, readPages } from "./personChain.js";
import { buildFactsRequest, factTalks, factsTouched, readFacts } from "./personFacts.js";
import { factLines, withFacts } from "../../runtime/facts.js";

test("the writer gets the current weekday for a named weekly promise and keeps unrelated dates", () => {
  const promise = { kind: "promise", by: "Jess", to: "Mai", of: "meet every Monday", is: "at the Reading Room" };
  const person = normalizePerson({ name: "Mai", facts: [
    promise, { ...promise, of: "return a book by Monday" }, { ...promise, by: "Pia" },
    { ...promise, of: "meet on Monday" }, { ...promise, of: "meet each Monday", is: "at the Art Room" },
  ], week: { hours: [{ meeting: "Reading Room", days: [4], with: "Jess", what: "Read" }] } });
  const lines = factLines(person);
  assert.match(lines[0], /Jess promised Mai to meet every Thursday/);
  assert.match(lines[1], /by Monday/);
  assert.match(lines[2], /every Monday/);
  assert.match(lines[3], /on Monday/);
  assert.match(lines[4], /each Monday/);
  assert.equal(person.facts[0].of, promise.of);
});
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
  assert.deepEqual(Object.keys(tool.schema.properties), ["fact1", "lasting", "thing1", "thing2", "thing3", "thing4", "thing5", "life1", "life2"]);
  assert.match(userMessage, /1\. the ladder: in your shed/);
  assert.deepEqual(Object.keys(buildFactsRequest(mara, pages, { touched, date: "2001-02-05", only: "old" }).tool.schema.properties), ["fact1"]);
  const [so, other, gone] = tool.schema.properties.fact1.properties.now.enum;
  const read = (more) => readFacts({ thing1: { thing: "Nothing", is: "Nothing" }, life1: { who: "nobody", is: "Nothing" }, ...more }, mara, { touched });
  assert.deepEqual(read({ fact1: { did: "x", now: so, is: "in your shed" } }), { old: {}, fresh: [] });
  assert.deepEqual(read({ fact1: { did: "x", now: other, is: "It is back with Pim." }, thing1: { thing: "Pim's key.", is: "in the pocket of Mara Lund" }, life1: { who: "Pim Holt", is: "He owes the bank a boat." } }), { old: { a: { is: "It is back with Pim." } }, fresh: [{ of: "Pim's key", is: "in the pocket of you" }, { of: "Pim Holt", is: "He owes the bank a boat." }] });
  assert.deepEqual(read({ fact1: { did: "x", now: gone, is: "x" }, thing1: { thing: "the broken lamp", is: "mended by Pim" } }), { old: { a: { gone: true }, b: { is: "mended by Pim" } }, fresh: [] });
  assert.equal(readFacts(null, mara), null);
});

test("promises belong to the speaker, even when two people promise each other the same thing", () => {
  const date = "2001-02-05";
  const person = normalizePerson({ ...mara, people: [{ ...mara.people[0], talk: [
    { date: "2001-02-04", me: true, text: "Yesterday." },
    { date, me: true, text: "I promise to bring a map." },
    { date, me: false, text: "I promise to bring a map too." },
  ] }] });
  const talks = factTalks(person, date);
  const request = buildFactsRequest(person, pages, { date, talks, only: "new" });
  assert.match(request.userMessage, /T1 \(Mara Lund to Pim Holt\): I promise/);
  assert.doesNotMatch(request.userMessage, /Yesterday/);
  const [, first, second] = request.tool.schema.properties.lasting.items.properties.source.enum;
  const promise = { kind: "promise", by: "Pim Holt", to: "Mara Lund", of: "bring a map", is: "By Friday." };
  const found = readFacts({ lasting: [{ ...promise, source: first }, { ...promise, source: second }, { ...promise, source: "unknown" }] }, person, { talks });
  const next = normalizePerson(withFacts(person, found, { round: 4, date }));
  assert.deepEqual(factLines(next, { about: ["Pim Holt"] }), ["Mara Lund promised Pim Holt to bring a map. By Friday.", "Pim Holt promised Mara Lund to bring a map. By Friday."]);
  assert.deepEqual(factLines(next, { about: ["A stranger"] }), []);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(next))).facts, next.facts);
});

test("a request or its rejection cannot supply a promise, even when the reader labels it one", () => {
  const date = "2001-02-05";
  const person = normalizePerson({ ...mara, people: [{ ...mara.people[0], talk: [
    { date, me: true, text: "Could you lend me your bicycle?" },
    { date, me: false, text: "I have no bicycle." },
    { date, me: true, text: "I will lend you my bicycle.", declined: true },
    { date, me: false, text: "I don't want to borrow a bicycle.", declined: true },
    { date, me: true, text: "Will you ask whether I will lend you my bicycle?" },
    { date, me: false, text: "I'll lend you my bicycle." },
  ] }] });
  const talks = factTalks(person, date);
  const source = buildFactsRequest(person, pages, { date, talks }).tool.schema.properties.lasting.items.properties.source.enum;
  const claim = { kind: "promise", intent: "the speaker commits", of: "lend a bicycle", is: "this weekend" };
  const read = (n, evidence, more = {}) => readFacts({ lasting: [{ ...claim, source: source[n], evidence, ...more }] }, person, { talks, pages }).fresh;
  for (let n = 1; n <= 4; n += 1) assert.deepEqual(read(n, talks[n - 1].text), []);
  assert.deepEqual(read(5, "I will lend you my bicycle"), []);
  assert.deepEqual(read(1, "I'll lend you my bicycle."), []);
  assert.deepEqual(read(6, "I'll lend you my bicycle.", { intent: "request, refusal or invitation" }), []);
  assert.deepEqual(read(6, "I'll lend you my bicycle.", { of: "buy ice cream" }), []);
  assert.deepEqual(read(6, "I'll lend you my bicycle."), [
    { kind: "promise", of: "lend a bicycle", is: "this weekend", by: "Pim Holt", to: "Mara Lund", saidOn: date },
  ]);
});

test("a promise requires the speaker's action, even when another clause shares the item", () => {
  const read = (text, of, evidence = text) => {
    const talks = [{ speaker: "Pim Holt", listener: "Mara Lund", text }];
    const row = { kind: "promise", source: "T1 (Pim Holt to Mara Lund)", intent: "the speaker commits", of, is: "tomorrow", evidence };
    return readFacts({ lasting: [row] }, mara, { talks }).fresh.map((one) => one.of);
  };
  const mixed = "I will bring the book, please lend me your van.";
  assert.deepEqual(read(mixed, "lend a van"), []);
  assert.deepEqual(read(mixed, "lend a van", "lend me your van"), []);
  assert.deepEqual(read(mixed, "bring the book"), ["bring the book"]);
  assert.deepEqual(read("I'll send a map.", "lend a map"), []);
  assert.deepEqual(read("I promise to ask the porter.", "ask the porter"), ["ask the porter"]);
  assert.deepEqual(read("I promise to ask the porter to lend a cart.", "lend a cart"), []);
  assert.deepEqual(read("We will definitely send the map and return the key.", "return the key"), ["return the key"]);
});

test("a narrative promise needs a real undertaking in the cited page and keeps its original date", () => {
  const date = "2001-02-05";
  const recent = [{ date, title: "A visit", text: "Bring a parcel tomorrow. Pim promises to send a parcel on Friday." }];
  const row = { kind: "promise", by: "Pim Holt", to: "Mara Lund", source: "on the pages", intent: "the speaker commits", of: "send a parcel", is: "By Friday." };
  const read = (evidence) => readFacts({ lasting: [{ ...row, evidence }] }, mara, { pages: recent });
  assert.deepEqual(read("Bring a parcel tomorrow.").fresh, []);
  assert.deepEqual(read("I will send a parcel.").fresh, []);
  const found = read("Pim promises to send a parcel");
  const next = withFacts(mara, found, { round: 3, date: "2001-02-19" });
  const lines = factLines(next, { render: (line, fact) => fact.saidOn ? fact.saidOn + " " + line : line });
  assert.match(lines.at(-1), /^2001-02-05 Pim Holt promised Mara Lund/);
});

test("a cited commitment in another language still needs the matching speaker and a decision", () => {
  const talks = [{ speaker: "Pim Holt", listener: "Mara Lund", text: "Je te promets de le rendre." }];
  const row = { kind: "promise", of: "le rendre", is: "vendredi", source: "T1 (Pim Holt to Mara Lund)", intent: "the speaker commits", evidence: talks[0].text };
  const read = () => readFacts({ lasting: [row] }, mara, { talks, language: "French" }).fresh;
  assert.equal(read()[0].by, "Pim Holt");
  talks[0].declined = true;
  assert.deepEqual(read(), []);
});

test("a second mention by the borrower cannot override a known owner", () => {
  const person = normalizePerson({ ...mara, facts: [{ kind: "owner", of: "Mara's compass", by: "Mara Lund", is: "In the drawer." }] });
  const row = { kind: "owner", of: "the compass", by: "Pim Holt", source: "on the pages", is: "In Pim's pocket." };
  const found = readFacts({ lasting: [row], thing1: { thing: "the compass", is: "Pim borrowed it." } }, person);
  const next = withFacts(person, found, { round: 3, date: "2001-02-19" });
  assert.deepEqual(next.facts.filter((one) => one.kind === "owner").map((one) => one.by), ["Mara Lund"]);
  assert.match(factLines(next).join(" "), /Pim borrowed/);
});

test("named places and groups, ownership and custody last separately from passing states", () => {
  const date = "2001-02-05";
  const passing = { duration: "passing or empty", is: "at rest" };
  const found = readFacts({
    thing1: { ...passing, thing: "her arms" }, life1: { ...passing, who: "Pim Holt" },
    thing2: { thing: "the compass", duration: "still worth knowing next month", is: "Pim Holt has borrowed it." },
    lasting: [
      { kind: "owner", source: "on the pages", by: "Mara Lund", to: "Pim Holt", of: "the compass", is: "Lent to Pim Holt." },
      { kind: "name", source: "on the pages", by: "Mara Lund", to: "Pim Holt", of: "North", is: "Their club" },
      { kind: "name", source: "on the pages", by: "Pim Holt", of: "Ax", is: "The workroom" },
    ],
  }, mara);
  assert.equal(found.fresh.length, 4);
  const next = normalizePerson(withFacts(mara, found, { round: 5, date }));
  const lines = factLines(next);
  assert.match(lines.join(" "), /the compass belongs to Mara Lund.*North: Their club.*Ax: The workroom.*the compass: Pim Holt has borrowed it/);
  assert.doesNotMatch(lines.join(" "), /at rest/);
  const touched = next.facts.filter((one) => one.kind === "owner");
  const transfer = { now: "it is otherwise now", owner: "Pim Holt", is: "A gift from Mara Lund." };
  const changed = readFacts({ fact1: transfer }, next, { touched });
  const after = withFacts(next, changed, { round: 6, date: "2001-02-06" });
  assert.ok(factLines(after).includes("the compass belongs to Pim Holt. A gift from Mara Lund."));
  assert.ok(!factLines(after).some((line) => line.includes("belongs to Mara Lund")));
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

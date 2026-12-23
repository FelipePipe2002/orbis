/*! Open Historia — tests of the history a small model writes on its own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test src/Game/AI/localHistory.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { EVENTS_PER_REQUEST, LOCAL_HISTORY_SOURCE, YEAR_CHARS, buildLocalHistoryRequest, foldLocalHistory, historyIsThin, historyParts, readLocalHistory, readYear, writeYear } from "./localHistory.js";
import { applyHistoryDocumentUpdate, judgeSkipHistoryAnswer } from "./historyConsolidation.js";

const event = (date, title, extra = {}) => ({ id: `e-${date}`, date, title, description: `${title} in detail.`, importance: "minor", ...extra });
const events = [
  event("2016-01-05", "Argentina and Chile sign a trade pact", { importance: "major" }),
  event("2016-01-20", "The pact takes effect"),
  event("2016-02-07", "The Austral Pact is founded", { importance: "major" }),
  event("2017-01-02", "A new president of Chile is sworn in"),
];
const answer = {
  matters: [
    { events: [4], what: "Ricardo Lagos was sworn in as president of Chile in Santiago." },
    { events: [2, 1], what: "Argentina and Chile signed a trade pact in Santiago and it took effect on 20 January." },
    { events: [1], what: "In Santiago a trade pact was signed by Argentina and Chile." },
  ],
  facts: [
    { event: 4, kind: "new_office_holder", fact: "Ricardo Lagos is president of Chile", office: "President of Chile", holder: "Ricardo Lagos" },
    { event: 4, kind: "new_office_holder", fact: "An inquiry into the president is opened.", office: "President of Chile", holder: "" },
    { event: 1, kind: "treaty_signed", fact: "Argentina and Chile signed a trade pact.", office: "" },
    { event: 9, kind: "treaty_signed", fact: "A pact nobody signed.", office: "" },
    { event: 3, kind: "new_office_holder", fact: "Brazil is an observer.", office: "Observer", holder: "Brazil (proposed, see event 3)" },
  ],
};

test("matters become dated entries in order, and a major event left out is told by its headline", () => {
  const { entries, facts } = readLocalHistory(answer, events);
  assert.deepEqual(entries.map((entry) => [entry.date, entry.text.slice(0, 27)]), [
    ["2016-01-20", "Argentina and Chile signed "], ["2016-02-07", "The Austral Pact is founded"], ["2017-01-02", "Ricardo Lagos was sworn in "],
  ]);
  assert.deepEqual(facts, [
    { date: "2017-01-02", kind: "office", text: "President of Chile: Ricardo Lagos", key: "President of Chile" },
    { date: "2016-01-05", kind: "treaty", text: "Argentina and Chile signed a trade pact." },
  ]);
  assert.equal(readLocalHistory({ matters: [] }, events), null);
  assert.equal(readLocalHistory(null, events), null);
});

test("a sentence cut by its limit goes back to the last whole one", () => {
  const what = `The ministers of both countries met in Montevideo and agreed on the text of the charter. ${"They then went on to discuss ".repeat(20)}`;
  assert.equal(readLocalHistory({ matters: [{ events: [1], what }] }, events.slice(0, 1)).entries[0].text, "The ministers of both countries met in Montevideo and agreed on the text of the charter.");
});

test("the question's own numbers are not left in the history, nor is a date it never had", () => {
  const what = "Brazil was offered a seat as an observer (see events 1 and 2) and has not answered yet.";
  assert.equal(readLocalHistory({ matters: [{ events: [1], what }] }, events).entries[0].text, "Brazil was offered a seat as an observer and has not answered yet.");
  assert.equal(writeYear(readYear("An older paragraph.\n2016-01-05: A pact.")), "An older paragraph.\n2016-01-05: A pact.");
});

test("a fold adds to the year it has, and is taken as one a skip carried", async () => {
  const current = [{ year: 2016, text: "2016-01-01: Macri governs Argentina." }];
  const fold = await foldLocalHistory(events, { ask: async () => answer, current });
  assert.deepEqual(fold.years.map((entry) => [entry.year, readYear(entry.text).length]), [[2016, 3], [2017, 1]]);
  assert.match(fold.years[0].text, /^2016-01-01: Macri/);
  const judged = judgeSkipHistoryAnswer(fold, { span: [2016, 2017] });
  assert.equal(judged.ok, true);
  const { historyDocument, canonFacts } = applyHistoryDocumentUpdate({}, { summary: judged.summary, tiers: judged.tiers, span: [2016, 2017], source: LOCAL_HISTORY_SOURCE, throughDate: "2017-01-02" });
  assert.deepEqual([historyDocument.years.length, historyDocument.source, canonFacts.length], [2, LOCAL_HISTORY_SOURCE, 2]);
  // Written again, the year is the events' and nothing of what stood there.
  assert.doesNotMatch((await foldLocalHistory(events, { ask: async () => answer, current, again: true })).years[0].text, /Macri/);
});

test("a long fold is several requests, and one unread leaves everything for later", async () => {
  const many = Array.from({ length: 65 }, (_, index) => event(`2016-0${1 + Math.floor(index / 28)}-${String(1 + (index % 28)).padStart(2, "0")}`, `Event ${index}`));
  assert.deepEqual(historyParts(many).map((part) => part.length), [22, 22, 21]);
  assert.ok(historyParts(many).every((part) => part.length <= EVENTS_PER_REQUEST));
  let asked = 0;
  assert.equal(await foldLocalHistory(many, { ask: async () => { asked += 1; return asked === 2 ? null : { matters: [{ events: [1, 2], what: "Something of weight happened in the capital that day." }] }; } }), null);
});

test("a year grown too long has its older entries told in fewer, and is kept whole when that fails", async () => {
  const long = Array.from({ length: 40 }, (_, index) => ({ date: `2016-0${1 + Math.floor(index / 28)}-${String((index % 28) + 1).padStart(2, "0")}`, text: `Entry ${index} ${"of the long year ".repeat(9).trim()}.` }));
  const text = writeYear(long);
  assert.ok(text.length > YEAR_CHARS * 1.2);
  const asked = [];
  const ask = (fails) => async (request) => {
    const { facts, matters } = request.tool.schema.properties;
    if (facts) return answer;
    assert.equal(matters.minItems, matters.maxItems);
    asked.push(matters.maxItems);
    return fails ? null : { matters: Array.from({ length: matters.maxItems }, (_, index) => ({ events: [index * 2 + 1, index * 2 + 2], what: `Matter ${index} ran through the year and ended ${"with a settlement ".repeat(8).trim()}.` })) };
  };
  // The year played is over once the fold reaches 2017: it is told in less.
  const { years } = await foldLocalHistory(events, { ask: ask(false), current: [{ year: 2016, text }] });
  assert.deepEqual(asked, [5]);
  assert.equal(readYear(years[0].text).length, 5 + 5);
  assert.ok(years[0].text.endsWith("The Austral Pact is founded."), "the newest stand as they were");
  assert.equal(readYear((await foldLocalHistory(events, { ask: ask(true), current: [{ year: 2016, text }] })).years[0].text).length, 42);
  // Still being played, it has more room; and a year over that is long is shortened though nothing is added to it.
  asked.length = 0;
  await foldLocalHistory(events.slice(0, 3), { ask: ask(false), current: [{ year: 2016, text }] });
  assert.ok(asked[0] > 5);
  const past = await foldLocalHistory(events.slice(3), { ask: async (request) => (request.tool.schema.properties.facts ? { matters: [{ events: [1], what: answer.matters[0].what }], facts: [] } : ask(false)(request)), current: [{ year: 2016, text }, { year: 2015, text: "2015-01-01: A short year." }] });
  assert.deepEqual(past.years.map((entry) => entry.year).sort(), [2016, 2017]);
});

test("a history that says too little for its events is written again, once", () => {
  const document = { text: "", years: [{ year: 2016, text: "The Austral Pact was founded and Brazil was invited." }], source: "ai" };
  assert.equal(historyIsThin(document, 35), true);
  assert.equal(historyIsThin({ ...document, source: LOCAL_HISTORY_SOURCE }, 35), false);
  assert.equal(historyIsThin(document, 5), false);
  assert.equal(historyIsThin({ ...document, text: "word ".repeat(300) }, 35), false);
});

test("nothing in the question is without an end", () => {
  const open = [];
  (function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if ((node.type === "array" && !node.maxItems) || (node.type === "string" && !node.enum && !node.maxLength)) open.push(path);
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  })(buildLocalHistoryRequest(events).tool.schema, "$");
  assert.deepEqual(open, []);
  assert.match(buildLocalHistoryRequest(events, { player: "Argentina", language: "Spanish", orders: ["Build a base"] }).systemPrompt, /Write in Spanish[\s\S]*- Build a base/);
});

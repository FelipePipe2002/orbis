/*! Open Historia — tests for the player's own rules for a game © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { keptTold, normalizeKept, recordsOf, rulesFrom, withKeptNews, withKeptRules, withRecordChanged, withRuleChanged, withRuleSorted, withRules, withoutNews } from "./kept.js";
import { worldWithPerson } from "./person.js";

test("a line is a rule, in the player's words", () => {
  assert.deepEqual(rulesFrom("- Keep a list of my debts\r\n\n2. Magic has a price\nNever name the baker").map((one) => one.what), ["Keep a list of my debts", "Magic has a price", "Never name the baker"]);
  const kept = withRules(null, "Magic has a price");
  assert.equal(withRules(kept, "Magic has a price\nNo dragons").rules.length, 2, "none twice");
  assert.equal(normalizeKept({}).rules.length, 0);
});

const sorted = () => {
  let kept = withRules(null, "Keep a list of who knows my name, and never speak of my family\nMagic has a price\nCount my debts");
  const [first, second, third] = kept.rules;
  kept = withRuleSorted(kept, first.id, [{ what: "Keep a list of who knows my name", record: "who knows the name", secret: true, now: "Orr" }, { what: "never speak of my family", record: "" }], "2001-01-01");
  kept = withRuleSorted(kept, second.id, [{ what: second.what, record: "" }], "2001-01-01");
  return withRuleSorted(kept, third.id, [{ what: third.what, record: "the debts", secret: false, now: "Two pounds to Pim" }], "2001-01-01");
};

test("one line may hold several things, each kept for what it is", () => {
  const kept = sorted();
  assert.deepEqual(kept.rules.map((one) => one.what), ["Keep a list of who knows my name", "never speak of my family", "Magic has a price", "Count my debts"]);
  assert.equal(new Set(kept.rules.map((one) => one.id)).size, 4);
  assert.deepEqual(recordsOf(kept).map((one) => one.now), ["Orr", "Two pounds to Pim"]);
});

test("who writes is told all of it, and who speaks as somebody of the story no secret record", () => {
  const all = keptTold(sorted());
  assert.match(all, /Written down for it, as of 2001-01-01: Orr/);
  const voice = keptTold(sorted(), { voice: true });
  assert.doesNotMatch(voice, /Orr|knows my name/);
  assert.match(voice, /never speak of my family[\s\S]*Magic has a price[\s\S]*Two pounds to Pim/);
  assert.equal(keptTold(withRules(null, "I am a spy"), { voice: true }), "", "what nobody has gone through yet is told to no voice");
  assert.match(withKeptRules("Write.", sorted(), "personChapter"), /^Write\.\n\n\[The player's own rules/);
  assert.match(withKeptRules("Write.", sorted(), "eventConsolidator"), /Orr/);
  assert.doesNotMatch(withKeptRules("Write.", sorted(), "personTalk"), /Orr/);
  assert.equal(withKeptRules("Write.", sorted(), "geographyResolver"), "Write.");
  assert.equal(withKeptRules("Write.", undefined, "jumpForward"), "Write.");
});

test("what happens waits until the records have been gone through, and is not kept where there are none", () => {
  const plain = withRuleSorted(withRules(null, "No dragons"), "", [], "");
  const only = withRuleSorted(plain, plain.rules[0].id, [{ what: "No dragons", record: "" }]);
  assert.equal(withKeptNews(only, ["A dragon came."]).news.length, 0);
  let kept = withKeptNews(sorted(), ["Mara told Pim her name.", ""], "2001-02-01");
  assert.equal(kept.news.length, 1);
  kept = withoutNews(withRecordChanged(kept, recordsOf(kept)[0].id, "Orr\nPim", "2001-02-01"), kept.news.map((one) => one.id));
  assert.deepEqual([kept.news.length, recordsOf(kept)[0].now, recordsOf(kept)[0].date], [0, "Orr\nPim", "2001-02-01"]);
});

test("a rule in other words is gone through anew, and one without words is taken out", () => {
  const kept = sorted();
  const next = withRuleChanged(kept, kept.rules[3].id, "Count my debts and what I am owed");
  assert.deepEqual([next.rules[3].sorted, next.rules[3].now], [false, "Two pounds to Pim"]);
  assert.equal(withRuleChanged(kept, kept.rules[2].id, "").rules.length, 3);
});

test("a life begins with the rules typed for it", () => {
  assert.deepEqual(worldWithPerson({}, { name: "Mara", rules: "No dragons" }).kept.rules.map((one) => one.what), ["No dragons"]);
  assert.equal(worldWithPerson({}, { name: "Mara" }).kept, undefined);
});

// (The pages of a life were written by new requests for a while, and the player's rules were told to none of them.)
test("whoever tells the days of a life, or of a government, is told the rules", () => {
  for (const task of ["personIdeas", "personPages", "personPortrait", "personScene", "personTalk", "localChain", "localPlayerEvents"]) assert.notEqual(withKeptRules("Write.", sorted(), task), "Write.", task);
});

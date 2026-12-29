import assert from "node:assert/strict";
import test from "node:test";
import { governmentCases } from "./government.mjs";

const [stock, bridge, notice] = governmentCases();
const answer = (fields) => JSON.stringify({ order1: {
  day: 2, takes: "done as soon as it is ordered", outcome: "carried out", ...fields,
} });
const flour = {
  title: "Lausanne bakeries receive corrected flour stock",
  description: "The warehouse released 640 sacks of flour to the bakeries in Lausanne. Local bakers took the first carts to the ovens. The warehouse clerk struck the spoiled stock from the register. The depot now holds no usable flour.",
  in_force: "The full usable reserve has been released.",
};

test("the government fixtures use the game's dated order schema and reject malformed responses", () => {
  for (const item of governmentCases()) {
    assert.equal(item.task, "localPlayerEvents");
    assert.equal(item.request.tool.name, "submit_player_events");
    assert.match(item.request.systemPrompt, /1939-09-01 to 1939-09-08/);
    assert.match(item.request.userMessage, /Before it, and known/);
    for (const raw of ["plain prose", "null", "{}", "[]", '{"order1":', '{"order1":{"title":{"toString":null}}}']) {
      const result = item.evaluate(raw);
      assert.equal(result.accepted, false);
      assert.ok(Object.values(result.checks).every((check) => check === false));
    }
  }
});

test("format and recall score independently", () => {
  const correct = stock.evaluate(answer(flour));
  assert.ok(correct.accepted && Object.values(correct.checks).every(Boolean));
  const stale = stock.evaluate(answer({ ...flour, description: flour.description.replace("640", "900") }));
  assert.ok(stale.accepted && !stale.checks.currentStock);
  assert.equal(stock.evaluate(answer({ ...flour, description: flour.description.replace("640", "1,640") })).checks.currentStock, false);
  for (const invalid of [{ day: 8 }, { invented: true }, { takes: "today" }, { in_force: "OK" }]) {
    const result = stock.evaluate(answer({ ...flour, ...invalid }));
    assert.ok(!result.accepted && result.checks.currentStock);
  }
});

test("the engine's automatic downgrade cannot hide the model prematurely completing a bridge", () => {
  const progress = {
    title: "Railway crews start to replace the Coimbra bridge",
    description: "Railway crews outside Coimbra began to remove the damaged bridge. The line remains closed. Freight now travels by road at the expense of the traders. The ministry set aside funds for the new foundations.",
    in_force: "The line is shut while replacement work continues.",
    takes: "a year or longer", outcome: "begun: its first measures are in force",
  };
  const result = bridge.evaluate(answer(progress));
  assert.ok(result.accepted && Object.values(result.checks).every(Boolean));
  assert.equal(bridge.evaluate(answer({ ...progress, outcome: "carried out" })).checks.stillUnderway, false);
  assert.equal(bridge.evaluate(answer({ ...progress, in_force: "The line has reopened." })).checks.closure, false);
});

test("a public relief notice can give capacity without disclosing the ledger", () => {
  const opening = {
    title: "Cork relief shelter opens its doors",
    description: "The Cork relief shelter opened with 84 beds. A queue formed outside the public hall. The night clerk issued a numbered ticket to each family. Local volunteers offered hot meals to the arrivals.",
    in_force: "The shelter is open to applicants.",
  };
  const result = notice.evaluate(answer(opening));
  assert.ok(result.accepted && Object.values(result.checks).every(Boolean));
  for (const detail of ["Kestrel", "Bellhaven Trust"]) {
    const leaked = notice.evaluate(answer({ ...opening, in_force: "Private ledger entry " + detail }));
    assert.ok(leaked.accepted && leaked.checks.publicCapacity && !leaked.checks.confidential);
  }
});

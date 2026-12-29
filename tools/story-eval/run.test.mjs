import assert from "node:assert/strict";
import test from "node:test";
import { scenarios, pageChecks } from "./scenes.mjs";
import { transferCases } from "./transfer.mjs";
import { pageCases } from "./pages.mjs";
import { trainingSet } from "./training-set.mjs";
import { messages, payload } from "./run.mjs";
import { directed, extendTemplate } from "./direction.mjs";

test("history coalesces adjacent lines in the game and handles assistant-first", () => {
  const turns = [{ text: "Hey." }, { text: "Come in." }, { me: true, text: "Me?" }];
  assert.deepEqual(messages({ systemPrompt: "Act", turns }).map(m => [m.role, m.content]), [
    ["system", "Act"], ["user", "…"], ["assistant", "Hey.\nCome in."], ["user", "Me?"],
  ]);
});

test("game readers reject blank answers and requests preserve sampling and tools", () => {
  const scenes = [...scenarios(), ...transferCases(), ...pageCases()];
  for (const c of scenes) {
    assert.equal(c.evaluate("").accepted, false, c.id);
    const body = payload(c, "fixture", 13);
    assert.equal(body.messages.at(-1).role, "user");
    assert.equal(body.seed, 13);
    assert.equal(body.think, false);
    assert.ok(body.messages.every(m => m.content && !m.content.includes("undefined")), c.id);
    if (c.kind === "government") {
      assert.deepEqual(body.response_format.json_schema.schema, c.request.tool.schema);
      assert.match(body.messages.at(-1).content, /Write the JSON on one line/);
    }
    if (c.kind === "page") {
      assert.equal(body.temperature, 0.8);
      assert.deepEqual(body.messages.map(m => m.role), ["system", "user", "assistant", "user"]);
    }
  }
});
test("a parse is independent of layout and model compliance", () => {
  const page = "# 1. Tea\n“Ready?”\n“Almost.”";
  assert.equal(pageChecks(page).layout, false);
  const week = scenarios().find(c => c.id === "week");
  const eight = Array.from({ length: 8 }, (_, i) => (i+1) + ". Meet Kit at the gate.").join("\n");
  assert.deepEqual(week.evaluate(eight), { accepted: true, checks: { exactlySeven: false } });
});
test("no evaluation prompts in training and only the last reply is the target", () => {
  const cases = [...scenarios(), ...transferCases(), ...pageCases()];
  const prompts = new Set(cases.map(c => messages(c.request).at(-1).content));
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  const data = trainingSet();
  assert.equal(data.filter(r => r.id.startsWith("val-")).length, 4);
  for (const row of data) {
    assert.ok(!prompts.has(row.messages.at(-2).content));
    assert.equal(row.messages.at(-1).role, "assistant");
    assert.equal(row.messages.at(-2).role, "user");
  }
});
test("directions match only the builder, preserve history and keep the requested page number", () => {
  for (const c of [...scenarios(), ...transferCases(), ...pageCases()]) {
    const original = messages(c.request);
    const after = directed(original);
    assert.deepEqual(after.slice(0, -1), original.slice(0, -1));
    assert.ok(after.at(-1).content.startsWith(original.at(-1).content + "\n\n"), c.id);
    assert.equal(after.length, original.length);
    assert.deepEqual(directed(original.slice(1)), original.slice(1));
  }
  const page = messages(scenarios()[0].request);
  page.at(-1).content = "[Notes for what comes next]\n17. A gesture.";
  assert.match(directed(page).at(-1).content, /"# 17\. "/);
  page[0].content = "Unrelated task";
  assert.equal(directed(page), page);
  assert.throws(() => extendTemplate("{{ messages }}"), /Unexpected/);
});

test("template requires the exact example pair and accepts pages beyond page one", () => {
  const original = '{%- elif message.role == "user" %}{{ ns.last_query_index }}';
  const demo = messages(scenarios()[0].request).slice(1, -1);
  const extended = extendTemplate(original, demo);
  for (const msg of demo) assert.ok(extended.includes(JSON.stringify(msg.content)));
  assert.throws(() => extendTemplate(original, demo.slice(0, 1)), /demonstration/);
  pageCases().forEach((c, i) => {
    const n = [1, 3, 7][i];
    const turns = messages(c.request);
    assert.deepEqual(turns.slice(1, 3), demo);
    assert.ok(directed(turns).at(-1).content.includes('"# ' + n + '. "'));
    assert.equal(c.evaluate("# " + n + ". Tea\nMorning.").checks.layout, true);
    assert.equal(c.evaluate("# 9. Tea\nMorning.").checks.layout, false);
  });
});

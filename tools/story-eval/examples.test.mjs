import assert from "node:assert/strict";
import test from "node:test";
import { readPages } from "../../src/Game/AI/personChain.js";
import { isNovel, readSaid } from "../../src/Game/AI/personTalk.js";
import { examples, exampleScenes } from "./examples.mjs";

const scenes = exampleScenes();
const training = scenes.filter(({ id }) => !id.startsWith("val-"));
const validation = scenes.filter(({ id }) => id.startsWith("val-"));

test("the export is reproducible and holds out an entire cast", () => {
  assert.deepEqual(examples(), scenes.map(({ id, request, answer }) => ({ id, request, answer })));
  assert.equal(new Set(scenes.map(({ id }) => id)).size, scenes.length);
  for (const { id, request } of scenes) {
    assert.match(id, /^[a-z]+(?:-[a-z]+)*$/);
    assert.ok(request.systemPrompt && (request.userMessage || request.turns.at(-1).me));
  }
  const cast = (group) => new Set(group.flatMap(({ person }) => [person.name, ...person.people.map((one) => one.name)]));
  const known = cast(training);
  for (const name of cast(validation)) assert.ok(!known.has(name), name);
  for (const [group, minimum] of [[training, 12], [validation, 4]]) {
    assert.ok(group.length >= minimum);
    assert.ok(group.filter(({ events }) => events).length >= minimum / 2);
    assert.ok(group.some(({ who, person }) => who && person.people[0].animal));
    assert.ok(group.some(({ who, person }) => who && !person.people[0].animal));
  }
});

for (const { id, person, events, who, answer } of scenes) {
  test(id + " survives the game reader unchanged", () => {
    if (events) {
      const names = person.people.map((one) => one.name);
      const mute = person.people.filter((one) => one.animal).map((one) => one.name);
      const [page] = readPages(answer, events, { you: person, names, mute });
      assert.ok(page);
      assert.equal(answer, "# 1. " + page.title + "\n" + page.text);
      const words = page.text.split(/\s+/).length;
      const lines = page.text.match(/“[^”]+”/g) ?? [];
      assert.ok(words >= 90 && words <= 150);
      assert.ok(lines.length >= 2 && lines.length <= 4);
      assert.match(page.text, /\byou\b/i);
    } else {
      assert.equal(readSaid(answer, person, who), answer);
      assert.equal(isNovel(answer), false);
      if (person.people[0].animal) assert.match(answer, /^\*[^*"“”]+\*$/);
    }
  });
}

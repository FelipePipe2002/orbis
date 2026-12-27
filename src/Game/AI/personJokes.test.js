/*! Orbis — shared jokes in the diary, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { buildLeftRequest, jokeReminder, readLeft } from "./personChain.js";
import { normalizePerson, sharedJoke, withDaysLived } from "../../runtime/person.js";

const person = normalizePerson({ name: "Nico", ready: true, age: 27, people: ["Ada", "Leo"].map(name => ({ name, is: "friend", feels: 80 })) });
const quote = "Even the fish want a refund!", joke = { who: "Ada", quote };
const scene = { text: `Ada laughs at your drawing. “${quote}”`, date: "2026-01-06", title: "A poor likeness" };
const before = { title: "Before", date: "2026-01-05", text: "You go for a walk." };
const read = (candidate, pages = [before, scene]) => readLeft({ joke: candidate }, person, { pages }).callback;

test("a shared joke must be one witnessed, complete quotation on one public page", () => {
  assert.ok(buildLeftRequest(person, [before, scene]).tool.schema.properties.joke);
  assert.deepEqual(read(joke), { nth: 1, joke });
  for (const candidate of [{ ...joke, who: "Leo" }, { ...joke, quote: "fish want a refund!" }, { ...joke, quote: "A cleverer line." }, { ...joke, hidden: true }, null]) {
    assert.equal(read(candidate), undefined);
  }
  for (const other of [{ private: true }, { lines: [{ secret: true }] }, { text: `“Ask Ada first.” Leo points. “${quote}”` }, { text: `Ada laughs. ${quote}` }]) {
    assert.equal(read(joke, [before, { ...scene, ...other }]), undefined);
  }
  assert.equal(read(joke, [scene, scene]), undefined);
});

test("the friend can reuse a joke a month later, with no invented speaker or copied line", () => {
  const after = withDaysLived(person, { between: [{ ...scene, story: scene.text, ...read(joke) }] }, { from: before.date, to: scene.date, round: 1 });
  const saved = normalizePerson(JSON.parse(JSON.stringify(after)));
  assert.equal(sharedJoke(saved, "Ada", "2026-01-12"), null);
  assert.equal(sharedJoke(saved, "Leo", "2026-02-12"), null);
  const memory = jokeReminder(sharedJoke(saved, "Ada", "2026-02-12"));
  assert.equal(memory.date, scene.date);
  assert.ok(memory.text.includes(quote));
  assert.match(memory.text, /new twist/);
  const page = saved.diary.find(entry => entry.joke);
  assert.equal(sharedJoke({ ...saved, diary: [{ ...page, text: "Ada went away." }] }, "Ada", "2026-02-12"), null);
  assert.equal(sharedJoke({ ...saved, people: [{ name: "Ada", feels: 20 }] }, "Ada", "2026-02-12"), null);
});

test("only three are in play, with no effect on older saves", () => {
  const first = { ...scene, joke, you: true, kind: "days" };
  const newer = { ...first, text: scene.text.replace("Ada", "Leo"), joke: { who: "Leo", quote } };
  const recall = diary => sharedJoke(normalizePerson({ ...person, diary }), "Ada", "2026-02-12");
  assert.equal(recall([scene]), null);
  assert.ok(recall([first, newer, newer]));
  assert.equal(recall([first, newer, newer, newer]), null);
});

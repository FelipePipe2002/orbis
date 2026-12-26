/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { personFromText } from "./personText.js";

const SHEET = `FULL NAME: Mara Lund

AGE OR BIRTHDAY: 30, 12 March 1971

START DATE: 5 February 2001

PERSONALITY: Slow to speak, quick to laugh.

FAMILY: Ida, her mother, a net maker.

FIRST ACTION:

I stand on the pier.

Somebody calls my name.

RULES:

1. Keep it warm.
2. Do not solve who her father is too soon.

SKILLS:

Rowing: 70/100`;
const kinds = (list, more = {}) => ({ name: "Mara Lund", called: "", born: "12 March 1971", age: "30", begins: "5 February 2001", place: "Skagen, Denmark", country: "Denmark", pay: "9,000 kroner", ...Object.fromEntries(list.map((kind, index) => [`piece${index + 1}`, kind])), ...more });
const KINDS = ["entry", "entry", "entry", "who", "story", "scene", "rule"];
const read = (written, sorted, more = {}) => personFromText(written, { ask: { form: async () => sorted, words: async () => "I am Mara. ".repeat(30) }, ...more });

test("a sheet fills the form: what stands there is taken as it stands", async () => {
  const { person, problems } = await read(SHEET, kinds(KINDS));
  assert.deepEqual(problems, []);
  assert.deepEqual({ ...person, skills: person.skills.map((one) => `${one.name} ${one.value}`) }, {
    name: "Mara Lund", trueName: "", date: "2001-02-05", about: "I was born on 12 March 1971.\nPersonality: Slow to speak, quick to laugh.", loreText: "Family: Ida, her mother, a net maker.",
    opening: "I stand on the pier.\n\nSomebody calls my name.", country: "Denmark", town: "Skagen, Denmark", pay: "9000", unit: "kroner", skills: ["Rowing 70"], rules: "Keep it warm.\nDo not solve who her father is too soon.",
  });
});

test("who lives under another name, and a day before there was anything", async () => {
  const { person, problems } = await read(SHEET, kinds(KINDS, { called: "Anna Berg" }), { first: "2010-01-01" });
  assert.deepEqual([person.name, person.trueName, person.date, problems], ["Anna Berg", "Mara Lund", "", ["date"]]);
  assert.deepEqual((await read("  \n", kinds([]))).problems, ["read"]);
  assert.equal((await read(SHEET, null)).person, null);
});

test("nothing is lost: what is too long for one field stands in the story, and so does what is no short rule", async () => {
  const powers = Array.from({ length: 14 }, (_, index) => `- She can lift the stone number ${index} without a hand on it.`).join("\n");
  const long = `${SHEET.replace("Slow to speak, quick to laugh.", `Slow to speak. ${"She counts the waves and never says why. ".repeat(120)}`)}\n\nPOWERS:\n\n${powers}`;
  const { person } = await read(long, kinds([...KINDS, "rule"]));
  assert.match(person.about, /^I was born on 12 March 1971\. I am Mara\./);
  assert.ok(person.about.length <= 4000 && person.loreText.includes("She counts the waves and never says why."));
  assert.ok(person.loreText.includes("the stone number 0 ") && person.loreText.includes("the stone number 13 "));
  assert.deepEqual(person.rules.split("\n"), ["Keep it warm.", "Do not solve who her father is too soon."]);
});

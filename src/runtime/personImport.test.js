/*! Open Historia — tests for a person written down as JSON © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { DROPPED_FIELD, MANY_SKILLS, NO_JSON, NO_NAME, ODD_DATE, TOO_LONG, personExample, personFromJson } from "./personImport.js";
import { ABOUT_MOST, worldWithPerson } from "./person.js";

const whole = {
  name: "Mara Reed", realName: "Mara Vance", begins: "2001-09-01", town: "York", about: "Eleven.", story: ["The Vances are old.", "Only my family knows."], opening: "On the train.",
  skills: { strength: 40, Willpower: "82", "Defence Against the Dark Arts": 62 }, rules: ["No dragons", "Count my debts"],
};
test("a whole person is read, a paragraph and a rule to an entry", () => {
  const { person, problems } = personFromJson(JSON.stringify(whole), { first: "1990-01-01" });
  assert.deepEqual(problems, []);
  assert.deepEqual([person.name, person.trueName, person.date, person.town, person.opening], ["Mara Reed", "Mara Vance", "2001-09-01", "York", "On the train."]);
  assert.equal(person.loreText, "The Vances are old.\n\nOnly my family knows.");
  assert.equal(person.rules, "No dragons\nCount my debts");
  assert.deepEqual(person.skills.map((one) => [one.name, one.value, Boolean(one.custom)]), [["Strength", 40, false], ["Willpower", 82, false], ["Defence Against the Dark Arts", 62, true]]);
  const { person: one, kept } = worldWithPerson({}, person, { date: "2001-09-01" });
  assert.deepEqual([one.opening, one.trueName, kept.rules.length], ["On the train.", "Mara Vance", 2]);
});

test("what an AI puts around it, and small slips in it, do no harm", () => {
  const { person } = personFromJson(`Here it is!\n\`\`\`json\n{ "Name": "Mara", "who you are": "First line,\nsecond {line},\t", "skills": [{ "name": "Riding", "value": 55 },], "rules": "No dragons\nNo ghosts", }\n\`\`\`\nHave fun!`);
  assert.deepEqual([person.name, person.about, person.rules], ["Mara", "First line,\nsecond {line},", "No dragons\nNo ghosts"]);
  assert.deepEqual(person.skills.map((one) => [one.name, one.value]), [["Riding", 55]]);
  assert.equal(personFromJson(JSON.stringify({ person: whole })).person.name, "Mara Reed", "one level further in");
  assert.deepEqual(personFromJson(JSON.stringify({ name: "M", skills: { general: { Agility: 60 }, custom: { Riding: 500 } } })).person.skills.map((one) => [one.name, one.value]), [["Agility", 60], ["Riding", 100]]);
  assert.equal(personFromJson(JSON.stringify({ name: "M", story: { family: "Old.", home: ["By the sea."] } })).person.loreText, "Old.\n\nBy the sea.");
});

test("what could not be used is said", () => {
  assert.deepEqual(personFromJson("no such thing"), { person: null, problems: [NO_JSON] });
  assert.deepEqual(personFromJson("{ broken").problems, [NO_JSON]);
  assert.deepEqual(personFromJson("{}").problems, [NO_NAME]);
  assert.deepEqual(personFromJson(JSON.stringify({ name: "M", begins: "1 September" })).problems, [ODD_DATE]);
  const early = personFromJson(JSON.stringify({ name: "M", begins: "1066-10-14" }), { first: "1938-08-31" });
  assert.deepEqual([early.person.date, early.problems], ["", [ODD_DATE]]);
  assert.deepEqual(personFromJson(JSON.stringify({ name: "M", about: "x".repeat(ABOUT_MOST + 1), skills: Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`Skill ${index}`, 5])) })).problems.sort(), [TOO_LONG, MANY_SKILLS].sort());
});

test("the example another AI is given can be read back", () => {
  const life = { starts: [{ date: "1991-08-31", says: "1991: the first year" }], subjects: [{ name: "Charms" }], stages: { day: "09-01" } };
  for (const given of [personExample({ life, world: "The Wizarding World" }), personExample({})]) {
    const { person, problems } = personFromJson(given);
    assert.deepEqual(problems, []);
    assert.ok(person.name && person.about && person.opening && person.loreText.includes("\n\n") && person.rules.includes("\n"));
  }
  assert.match(personExample({ life }), /Charms[\s\S]*1991-08-31|1991-08-31[\s\S]*Charms/);
  assert.match(personExample({ life }), /school year begins on 09-01/);
});

const profile = {
  sheet: [
    { key: "Year", type: "number", initial: "1985", when: { key: "Winner", value: "Yes" } },
    { key: "Winner", type: "choice", of: ["Yes", "No"], initial: "No" },
    { key: "Quartier", type: "text", initial: "Port", asks: "Private instructions" },
    { key: "Hidden role", type: "text", for: ["guard"] },
    { key: "Hidden outcome", type: "choice", of: ["Locked", "Open"], unset: "Locked" },
    { key: "Hidden tag", type: "text", tag: true },
    { key: "Hidden legacy", of: ["None", "Navy"] },
    { key: "Hidden verdict", type: "text" },
    { key: "Hidden condition", type: "text", when: { key: "Hidden verdict", value: "Guilty" } },
  ],
  gauges: [{ name: "Energy", usual: 85 }],
  story: [{ sets: { key: "Hidden verdict" } }],
};

test("JSON imports use only eligible preset fields, honor conditions and leave stats to the preset", () => {
  const read = fields => personFromJson(JSON.stringify({ name: "Lou", fields }), { profile });
  const { person, problems } = read({ Year: 2025, winner: "yes", " Quartier ": " South " });
  assert.deepEqual(problems, []);
  assert.deepEqual(person.fields, { Winner: "Yes", Year: "2025", Quartier: "South" });
  const { person: begun } = worldWithPerson({ life: profile }, person);
  assert.deepEqual(begun.gauges, { Energy: 85 });
  assert.deepEqual(begun.sheet, [{ key: "Year", value: "2025" }, { key: "Winner", value: "Yes" }, { key: "Quartier", value: "South" }]);
  assert.deepEqual(read({ Year: 0, Winner: "YES" }).person.fields, { Year: "0", Winner: "Yes" });
  assert.deepEqual(read({ Year: 1998, Winner: "No" }).person.fields, { Winner: "No" });
  for (const bad of [
    { Year: "2025" }, { Winner: "maybe" }, { Quartier: "A".repeat(161) }, { Energy: 0 }, { Unknown: "ignored" },
    ...profile.sheet.slice(3).map(field => ({ [field.key]: "Open" })),
  ]) {
    const imported = read(bad);
    assert.deepEqual(imported.person.fields, {});
    assert.deepEqual(imported.problems, [DROPPED_FIELD]);
  }
});

test("the JSON example explains editable fields without disclosing hidden decisions or model instructions", () => {
  for (const options of [{ profile }, { life: profile }]) {
    const example = personExample(options);
    assert.match(example, /one of "Yes", "No"/);
    assert.match(example, /"Year" only when "Winner" equals "Yes"/);
    assert.doesNotMatch(example, /Hidden|Guilty|Private instructions|Energy|1985/);
    const { person, problems } = personFromJson(example, { profile });
    assert.deepEqual(problems, []);
    assert.deepEqual(person.fields, { Winner: "No", Quartier: "Port" });
  }
  assert.doesNotMatch(personExample(), /"fields"/);
  assert.equal(personFromJson('{"name":"Lee","fields":{"Year":2000}}').person.fields, undefined);
});

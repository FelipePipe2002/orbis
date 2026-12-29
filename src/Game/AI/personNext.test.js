/*! Open Historia — tests of what follows on a page © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeOdd, oddDue, oddOf, oddTold } from "../../runtime/lifeOdd.js";
import { normalizePerson } from "../../runtime/person.js";
import { buildNextRequest, buildOddRequest, readNext, readOdd } from "./personNext.js";

const person = normalizePerson({
  name: "Michael Ashdown", trueName: "Michael Pendragon", ready: true, age: 12, work: "Pupil at Hogwarts", about: "I join the second year.", sheet: [{ key: "House", value: "Slytherin" }],
  lore: [{ id: "a", title: "His blood", text: "He is a Pendragon.", known: "none" }], people: [{ name: "Hermione Granger", is: "a girl from the train", feels: 50 }],
  diary: [{ id: "hat", date: "1992-09-01", round: 1, kind: "story", title: "The Sorting", lines: [{ who: "The Hat", says: "Better be SLYTHERIN!" }] }],
});
const entry = person.diary[0];

test("the next page begins where the other one ends, with whoever can be near", () => {
  const { systemPrompt, userMessage, tool } = buildNextRequest(person, entry, { wish: "the table cheers", there: [{ name: "Draco Malfoy", is: "a pupil", manner: "Proud." }], after: ["The first lesson"] });
  assert.match(userMessage, /Better be SLYTHERIN!/);
  assert.match(userMessage, /wants to see now, and it is so: the table cheers/);
  assert.match(userMessage, /written already[\s\S]*The first lesson/);
  assert.match(systemPrompt, /Draco Malfoy, a pupil/);
  assert.ok(tool.schema.properties.minds);
});

test("a continuation sees the outcome at the end of a long settlement", () => {
  const turned = "The chase continued past the river. ".repeat(12) + "The watch is back with its owner.";
  const { userMessage } = buildNextRequest(person, { ...entry, turned });
  assert.ok(userMessage.includes(turned));
  assert.match(userMessage, /supersedes earlier uncertainty/);
});

test("a page has others who speak, and never the player", () => {
  const answer = { title: "The green table", opens: "The table claps, slowly.", talk: [{ who: "Draco Malfoy", does: "moves aside", says: "A second-year? Since when?" }, { who: "Michael Ashdown", says: "Hello." }, { who: "A prefect", says: "Quiet. Sit, Pendragon." }], closes: "Everybody looks.", who: "Hermione Granger", feels: "colder", ask: "Why only now?", could: [] };
  const next = readNext(answer, person, entry);
  assert.deepEqual(next.lines.map((line) => line.who), ["", "Draco Malfoy", "A prefect", ""]);
  assert.ok(!JSON.stringify(next.lines).includes("Pendragon"), "nobody says the hidden name");
  assert.equal(next.ask, "Why only now?");
  assert.equal(readNext({ ...answer, talk: [] }, person, entry), null);
});

test("what is unusual is told for some weeks, and asked again when they are somebody else there", () => {
  assert.match(buildOddRequest(person, {}).userMessage, /Hidden, and never in your answer\] the real name; His blood/);
  const answer = { compared: "unheard of: everybody talks of it", what: "Michael Ashdown joins in the second year.", talk: "Nobody does that; where was he before?" };
  const found = readOdd(answer, person);
  assert.equal(found.length, 1);
  assert.deepEqual(readOdd({ ...answer, compared: "like the others" }, person), []);
  assert.deepEqual(readOdd({ ...answer, talk: "Is he a Pendragon by blood?" }, person), [], "nothing of what is hidden");
  const known = { ...person, odd: normalizeOdd({ of: oddOf(person), since: "1992-09-01", list: found }) };
  assert.equal(oddDue(person), true);
  assert.equal(oddDue(known), false);
  assert.match(oddTold(known, "1992-09-20"), /joins in the second year/);
  assert.equal(oddTold(known, "1992-12-20"), "");
  assert.equal(oddDue({ ...known, work: "Clerk" }), true);
  assert.deepEqual(normalizePerson(known).odd, known.odd);
});

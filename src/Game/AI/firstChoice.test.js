/*! Orbis — choices in a character's opening, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, withSceneBeat } from "../../runtime/person.js";
import { freshOptions, isPendingOpening, openingChoice, playerSpeaker, reviewFailed, takesDecision } from "./firstChoice.js";
import { buildLeftRequest, buildPagesRequest, readLeft, readPages } from "./personChain.js";
import { buildNextRequest, readNext } from "./personNext.js";
import { openingWords, readOpening } from "./personOpening.js";

const date = "2026-05-13";
const premise = "I want my own tools with me. Ari asks to borrow my saw. I have not answered yet.";
const person = normalizePerson({ name: "Sam Rivera", ready: true, opening: premise, people: [{ name: "Ari Chen", is: "a colleague" }] });
const event = { of: "opening", premise, date, told: premise };
const options = ["I lend my saw to Ari.", "I refuse to lend it.", "I promise to fetch it tomorrow."];
const request = "Ari Chen stands beside the broken table with a roll of sandpaper, pointing to the tool rack. “Will you lend me your saw?”";
const entry = { kind: "opening", id: "life-opening", date, title: "At the workbench", text: request, you: true, could: options };

test("a question already written by the player stays open and only needs a title and choices", () => {
  for (const text of [premise, "She waits for my reply.", "“¿Me prestas la sierra?”", "「貸してくれる？」"]) assert.ok(isPendingOpening(text), text);
  assert.ok(!isPendingOpening(premise + " I take it home."));
  assert.ok(isPendingOpening("My neighbour asks to borrow my saw."));
  assert.ok(!isPendingOpening("Ari asks me to help and I agree."));
  const left = buildLeftRequest(person, [entry], { authored: true });
  assert.ok(left.tool.schema.properties.heading);
  assert.ok(!left.tool.schema.properties.opening_check);
  const generated = buildPagesRequest(person, [event]);
  assert.match(generated.userMessage, /Keep the owner/);
  assert.deepEqual(generated.shown, []);
  assert.ok(buildLeftRequest(person, [entry], { premise }).tool.schema.properties.opening_check);
  assert.equal(reviewFailed({ opening_check: "contradiction", evidence: "borrow my saw" }, request, premise), true);
  assert.equal(reviewFailed({ opening_check: "contradiction", evidence: "other evidence" }, request, premise), false);
  assert.equal(reviewFailed({ opening_check: "faithful", evidence: request }, request, premise), false);
});

test("a desire or a quotation cannot authorize the player's response, even on retry", () => {
  for (const choice of ["You promise to fetch it tomorrow.", "I lend it to her.", "You nod.", "Sam agrees to lend the saw.", "“Of course,” you say.", "You answer, 'No.'"]) {
    assert.deepEqual(readPages("# 1. The saw\n" + request + " " + choice, [event], { you: person, again: true, minimum: 40 }), [], choice);
  }
  for (const offer of ["You wonder whether you agree.", "Ari says, 'Will you lend me the saw?'", "“I promise to bring it back,” Ari says."]) {
    assert.ok(!takesDecision(offer, premise), offer);
  }
  assert.ok(takesDecision("“I want to take it with me,” she says.", "I want to take a reminder of home with me."));
  assert.ok(!takesDecision("“I need to fix my bicycle,” she says.", "I want to take a reminder of home with me."));
  assert.ok(!takesDecision("You give her the saw.", "I give her the saw."));
  assert.ok(takesDecision("You give her the saw.", "I hope to give her the saw."));
  assert.equal(readPages("# 1. The saw\n" + request, [event], { you: person, minimum: 40 }).length, 1);
});

test("the structured fallback drops the player's invented dialogue and rejects a narrated choice", () => {
  const answer = { title: entry.title, opens: request, talk: [{ who: "Ari Chen", says: "I can return it tomorrow." }, { who: "Sam", says: "Yes." }], closes: "Ari watches the clock.", could: options };
  const read = readOpening(answer, person, { date });
  assert.deepEqual(read.entry.lines.map(line => line.who), ["", "Ari Chen", ""]);
  assert.ok(!readOpening({ ...answer, closes: "Sam Rivera promises to fetch the saw." }, person, { date }));
  assert.equal(playerSpeaker({ ...person, people: [{ name: "Sam Smith" }] }, "Sam"), false);
});

test("the latest page and submitted actions exclude spent options, not another person's words", () => {
  const answer = { could: options };
  assert.deepEqual(readLeft(answer, person, { last: "You promise to fetch it tomorrow." }).could, options.slice(0, 2));
  assert.deepEqual(readLeft(answer, person, { last: "“I promise to fetch it tomorrow,” Ari says." }).could, options);
  assert.deepEqual(freshOptions(options, entry, "*I lend my saw to Ari.* {I refuse to lend it.}"), options.slice(1));
  assert.deepEqual(freshOptions(["I nod and smile.", "I wave."], { text: "You nod." }), ["I wave."]);
});

test("acceptance and refusal survive storage, stay private where requested, and change the follow-up", () => {
  assert.match(openingChoice(entry), /No reply/);
  assert.equal(openingWords("The parcel waits. {For the narrator only}", { visible: true }), "The parcel waits.");
  assert.match(openingChoice({ ...entry, lines: [{ me: true, private: true, says: "I sign." }] }), /No reply/);
  for (const said of ["*I lend my saw to Ari.*", "No. *I refuse to lend it.*"]) {
    const player = normalizePerson({ ...person, diary: [entry] });
    const result = withSceneBeat(player, { entryId: entry.id, said: said + " {hidden direction}", beat: { lines: [{ who: "Ari Chen", says: "*nods* I know you need it for work." }] } }, { date });
    const saved = normalizePerson(JSON.parse(JSON.stringify(result)));
    const page = saved.diary.at(-1);
    const guidance = openingChoice(page);
    assert.ok(guidance.includes(said.includes("refuse") ? "refuse" : "lend my saw"));
    assert.doesNotMatch(guidance, /hidden direction/);
    assert.ok(buildNextRequest(saved, page).systemPrompt.includes(guidance));
    const talk = [{ who: "Ari Chen", says: "I know you need it for work.", does: "smiles" }, { who: "Ari Chen", says: "How about the paint?" }];
    const next = readNext({ title: "Time for paint", talk, could: options }, saved, page);
    assert.deepEqual(next.lines.map(line => line.says), ["How about the paint?"]);
    assert.equal(next.could.includes(options[said.includes("refuse") ? 1 : 0]), false);
    assert.equal(readNext({ title: "Repeat", talk: [talk[0], talk[0]] }, saved, page), null);
  }
});

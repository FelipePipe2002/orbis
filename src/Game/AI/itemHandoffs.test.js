/*! Orbis — actual handoff dates and parties, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { withFacts } from "../../runtime/facts.js";
import { normalizePerson } from "../../runtime/person.js";
import { contradictsHandoff, rememberedItems } from "./itemHandoffs.js";
import { contradictsCustody } from "./pageCustody.js";
import { talkFacts } from "./personDeadlines.js";
import { factTalks, readFacts } from "./personFacts.js";

const first = "2026-02-03", second = "2026-02-12", last = "2026-03-10";
const actor = "Jai Reed", friend = "Ara Voss", other = "Luz Kim";
const tool = { id: "tool", kind: "owner", of: "torque wrench", by: actor, is: "On the bench.", since: "2026-01-01" };
const scenario = (more = {}) => normalizePerson({ name: actor, ready: true, people: [{ name: friend }, { name: other }], facts: [tool], ...more });
const entry = (text, replace = {}) => ({ id: "work", date: first, kind: "days", title: "A repair", text, you: true, ...replace });
const land = (before, pages, answer = {}, date = last) => {
  const person = { ...before, diary: [...before.diary, ...pages] };
  const found = readFacts(answer, person, { pages, touched: person.facts });
  return normalizePerson(JSON.parse(JSON.stringify(withFacts(person, found, { round: 4, date }))));
};
const claim = (did, owner, borrower = "") => ({ fact1: { now: "it is otherwise now", did, is: did, owner, borrower } });

test("the original day and both parties survive a month-end review and a reload", () => {
  const loan = entry("You lend Ara Voss the torque wrench.");
  const result = land(scenario(), [loan], claim(loan.text, actor, other));
  const [item] = result.facts;
  assert.deepEqual([item.by, item.to, item.since, item.origin], [actor, friend, first, { page: loan.id, date: first }]);
  assert.match(talkFacts(result, result.people[0], last).join(" "), /Recorded 2026-02-03.*lend Ara Voss/u);
  assert.doesNotMatch(talkFacts(result, result.people[1], last).join(" "), /wrench/u);
  const recap = entry("Ara Voss recalls that you lent her the torque wrench.", { date: last, id: "recap" });
  assert.deepEqual(land(result, [recap], claim(recap.text, actor, friend)).facts, result.facts);
  assert.deepEqual(land(result, [loan]).facts, result.facts);
});

test("a return overrules a loan and its original source cannot overwrite the later day", () => {
  const item = entry("You lend the torque wrench to Ara Voss.");
  const back = entry("Ara Voss hands the torque wrench back to you.", { date: second, id: "back" });
  const outgoing = land(scenario(), [item]);
  const returned = land(outgoing, [back], claim(back.text, friend, actor));
  assert.equal(outgoing.facts[0].to, friend);
  assert.deepEqual([returned.facts[0].by, returned.facts[0].to, returned.facts[0].since], [actor, "", second]);
  assert.deepEqual(land(returned, [item]).facts, returned.facts);
  const together = land(scenario(), [back, item]);
  assert.equal(together.facts[0].origin.page, back.id);
  assert.equal(together.facts[0].to, "");
});

test("a gift changes title and an ordinary handover, refusal, offer or different item does not", () => {
  const gift = entry("You give the torque wrench to Ara Voss to keep.");
  const result = land(scenario(), [gift], claim(gift.text, other));
  assert.deepEqual([result.facts[0].by, result.facts[0].to, result.facts[0].since], [friend, "", first]);
  for (const words of [
    "You hand the torque wrench to Ara Voss.", "You promise to lend the torque wrench to Ara Voss.",
    "You do not lend the torque wrench to Ara Voss.", "You refuse to give Ara Voss the torque wrench to keep.",
    "Ara Voss gives Luz Kim the torque wrench to keep.", "You lend Ara Voss the red spanner.",
    "“You lend Ara Voss the torque wrench,” Luz Kim says.", "You are holding the torque wrench while Ara Voss waits.",
  ]) assert.deepEqual(land(scenario(), [entry(words)], claim(words, actor, friend)).facts, scenario().facts, words);
});

test("an unambiguous purchase updates only the buyer, never a bystander", () => {
  const text = "Ara Voss buys the torque wrench at auction.";
  const person = scenario();
  assert.equal(land(person, [entry(text)], claim(text, friend)).facts[0].by, friend);
  const bystander = "Luz Kim watches as Ara Voss buys the torque wrench at auction.";
  assert.deepEqual(land(person, [entry(bystander)], claim(bystander, other)).facts, person.facts);
});

test("two ordinary copies and a named object sharing a noun do not share custody", () => {
  for (const noun of ["key", "photograph", "map"]) {
    const facts = ["first " + noun, "second " + noun, "Explorer's " + noun].map((of, index) => ({ ...tool, id: String(index), of }));
    const person = scenario({ facts });
    const loan = item => land(person, [entry("You lend Ara Voss the " + item + ".")]).facts;
    assert.deepEqual(loan(noun), person.facts);
    assert.deepEqual(loan("second " + noun).map(row => [row.of, row.to]), [
      [facts[0].of, ""], [facts[2].of, ""], [facts[1].of, friend],
    ]);
    const only = scenario({ facts: [facts[2]] });
    assert.deepEqual(land(only, [entry("You lend Ara Voss the " + noun + ".")]).facts, only.facts);
  }
});

test("a fresh owner fact uses the actual evidence day", () => {
  const person = scenario({ facts: [] });
  const fresh = { ...tool, origin: { date: first, page: "shop" } };
  assert.equal(withFacts(person, { fresh: [fresh] }, { round: 3, date: last }).facts[0].since, first);
});

test("a new loan records the borrower who actually received it even when the proposed record names somebody else", () => {
  const loan = entry("You lend the torque wrench to Ara Voss.");
  const thing1 = { thing: tool.of, evidence: loan.text, owner: actor, borrower: other, intent: "loan to be returned", is: "Luz borrowed it." };
  const result = land(scenario({ facts: [] }), [loan], { thing1 });
  const [item] = result.facts;
  assert.deepEqual([item.by, item.to, item.since, item.origin], [actor, friend, first, { page: loan.id, date: first }]);
  assert.doesNotMatch(item.is, /Luz/u);
});

test("only an accepted gesture from a recorded conversation can supersede the loan", () => {
  const loan = entry("You lend the torque wrench to Ara Voss.");
  const player = land(scenario(), [loan]);
  const apply = (text, extra = {}) => {
    const talk = [{ me: true, date: second, text: "Do you still need it?" }, { me: false, date: second, text, ...extra }];
    const one = { ...player.people[0], talk };
    const person = { ...player, people: [one] };
    const found = readFacts({}, person, { talks: factTalks(person, second) });
    return { updated: withFacts(person, found, { date: last, round: 4 }).facts[0], notes: rememberedItems(person, one, last).join(" ") };
  };
  const receipt = "*I hand the torque wrench back to you.* Thank you.";
  const { updated, notes } = apply(receipt);
  assert.deepEqual([updated.to, updated.since, updated.origin], ["", second, { date: second, contact: friend }]);
  assert.match(notes, /Ara Voss handed the torque wrench to Jai Reed/u);
  assert.equal(apply(receipt, { declined: true }).updated.to, friend);
  assert.equal(apply("I will return the torque wrench to you.").updated.to, friend);
  assert.equal(apply("I returned the torque wrench to you.").updated.to, friend);
});

test("a late summary cannot invent a new handoff or shift the actual day", () => {
  const page = entry("You hand her the broken links. Ara looks at you and puts them in a bag.");
  const memory = [{ date: last, text: "Jai Reed puts the broken steel links on the table for Ara Voss." },
    { date: second, text: "Jai stayed for lunch." }];
  const person = scenario({ diary: [page], people: [{ name: friend, memory }, { name: other }] });
  const [ara, luz] = person.people;
  const notes = rememberedItems(person, ara, last).join("\n");
  assert.match(notes, /2026-02-03: Jai Reed handed the broken links to Ara Voss/u);
  assert.match(notes, /stayed for lunch/u);
  assert.doesNotMatch(notes, /table/u);
  assert.doesNotMatch(rememberedItems(person, luz, last).join(" "), /links/u);
  assert.ok(contradictsHandoff(person, ara, last, "You're bringing those broken steel links you put on the table last week."));
  assert.equal(contradictsHandoff(person, ara, last, "You handed me the broken links last month."), false);
});

test("the person who passed an unclaimed pencil cannot claim it again without evidence", () => {
  const page = entry("You sit with Ara. She found a loose pencil on the bench. “It isn't mine,” she says, and holds it out. “Someone left it.” You take it. The pencil rests in your hand.");
  const person = scenario({ diary: [page] });
  const [ara, luz] = person.people;
  assert.match(rememberedItems(person, ara, last).join(" "), /Ara Voss handed the pencil to Jai Reed/u);
  assert.ok(contradictsHandoff(person, ara, last, "I have the blue one. And the pencil someone left on the bench last week."));
  assert.ok(contradictsHandoff(person, ara, last, "*look down at the pencil still in my hand*"));
  assert.equal(contradictsHandoff(person, ara, last, "Did you keep the pencil?"), false);
  assert.equal(contradictsHandoff(person, luz, last, "I have the pencil."), false);
  for (const change of [{ hidden: true }, { date: "2026-03-11" }, { text: "You sit with Ara. She holds it out. You refuse to take it." }]) {
    assert.doesNotMatch(rememberedItems({ ...person, diary: [{ ...page, ...change }] }, ara, last).join(" "), /pencil/u);
  }
});

test("ownership in a pronoun-only reply follows a witnessed gift or loan, with the day it actually happened", () => {
  const check = (verb, by, to = "") => {
    const scene = entry("You " + verb + " the torque wrench to Ara Voss" + (verb === "give" ? " to keep." : "."));
    const owner = { ...tool, by, to, is: scene.text, since: first, origin: { date: first, page: scene.id } };
    const person = scenario({ facts: [owner], diary: [scene] });
    const [ara, luz] = person.people;
    assert.doesNotMatch(rememberedItems(person, luz, last).join(" "), /wrench/u);
    const notes = rememberedItems(person, ara, last).join(" ");
    assert.match(notes, /3 February 2026/u);
    assert.match(notes, /Ara Voss holds it/u);
    assert.ok(notes.includes(by + " owns it."));
    return (reply, said = "Who owns the torque wrench?") => contradictsHandoff(person, ara, last, reply, said);
  };
  const gift = check("give", friend);
  assert.ok(gift("It’s yours, Jai. You handed it to me back in February."));
  assert.ok(gift("It's mine. I got it last week. You gave it to me to keep."));
  assert.ok(gift("I received it on February 12th."));
  assert.ok(gift("I got it on 5 February 2026."));
  assert.ok(gift("I got it on 2026-02-24."));
  assert.equal(gift("It's mine. You gave it to me on February 3rd."), false);
  assert.equal(gift("It's yours.", "Who owns the truck?"), false);
  assert.equal(gift("Wasn't it yours before you gave it to me?"), false);
  assert.equal(gift("I think you should keep it."), false);
  const loan = check("lend", actor, friend);
  assert.ok(loan("It is mine."));
  assert.ok(loan("You still have it."));
  assert.equal(loan("It's yours, Jai. I'm holding it right now. You lent it to me on February 3rd."), false);
});

test("an item handed back cannot be picked up or claimed in the same reply without returning it to the speaker first", () => {
  const scene = entry("Ara Voss hands the brass compass back to you.");
  const person = scenario({ diary: [scene] });
  const check = words => contradictsHandoff(person, person.people[0], last, words, "Where is the compass now?");
  assert.ok(check("*The brass compass sits on the workbench. I pick it up, turning it over in my hands.*"));
  assert.ok(check("It's here. I've had it since Thursday."));
  assert.equal(check("I handed it back to you. You're the one holding it."), false);
  assert.equal(check("Have you still got it?"), false);
  assert.equal(check("I had it before I gave it back."), false);
});

test("a private title or an unseen later correction cannot leak through the public handover", () => {
  const scene = entry("You hand the torque wrench to Ara Voss.");
  const owner = { ...tool, by: actor, to: friend, origin: { date: first, page: scene.id } };
  for (const change of [{ private: true }, { origin: { date: second, page: "other" } }]) {
    const person = scenario({ facts: [{ ...owner, ...change }], diary: [scene] });
    const [ara] = person.people;
    const notes = rememberedItems(person, ara, last).join(" ");
    assert.match(notes, /Ara Voss holds it/u);
    assert.doesNotMatch(notes, /owns it|belongs to/u);
    assert.equal(contradictsHandoff(person, ara, last, "It's mine.", "Whose is the torque wrench?"), false);
  }
});

test("a stranded object cannot travel between adjacent pages without a retrieval", () => {
  const lost = entry("The little bell rolls out and comes to rest under Alex's large trunk. The bell is under Alex's trunk.", { at: { name: "Station" } });
  const claim = "At the new hall the clerk says, “The bell in your pocket is making a racket.”";
  const read = (text, pages = [lost], told = "") => contradictsCustody({ diary: [] }, { date: first, at: { name: "Hall" }, text, told }, pages);
  assert.ok(read(claim));
  assert.ok(read("The bell is in your pocket."));
  assert.ok(read("You pick up your book. " + claim));
  assert.equal(read("You retrieve the bell before boarding. " + claim), false);
  assert.equal(read(claim, [lost], "I retrieve the bell."), false);
  assert.equal(read(claim, [lost, entry("", { lines: [{ me: true, says: "*I tuck the bell I got back from under the trunk into my bag.*" }] })]), false);
  assert.equal(read("“Is the bell in your pocket?”"), false);
  assert.equal(read("The clerk mentions the little bell still under the trunk."), false);
  assert.equal(read("The whistle in your pocket rings."), false);
  assert.equal(read(claim, [{ ...lost, private: true }]), false);
});

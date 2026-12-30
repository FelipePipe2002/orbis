/*! Open Historia — tests for animals on a page or in a talk. AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { asKnown } from "../../runtime/lifeWorld.js";
import { normalizePerson, withTalk } from "../../runtime/person.js";
import { animalInScene, animalSafeStories, animalSpeech, fillMissing, silentNames } from "./personAnimals.js";
import { firstGoodPage } from "./personBest.js";
import { buildPagesRequest, readPages } from "./personChain.js";
import { buildOpeningRequest, readOpening } from "./personOpening.js";
import { readPlay } from "./personScene.js";
import { readOthers } from "./personSkills.js";
import { buildSaidRequest, buildTalkRequest, freshAnswers, readSaid, readTalk } from "./personTalk.js";

const date = "2017-06-05";
const pip = { name: "Pip", is: "a terrier", animal: true };
const person = normalizePerson({ name: "Ari Flint", work: "Carpenter", ready: true, money: { unit: "coins", inHand: 400 }, people: [pip, { name: "Mira", is: "a neighbour" }] });
const mute = silentNames(person);
const actor = "Pip";
const question = "Will you take 20 coins to open the gate?";
const sound = "*scratches at the gate and whines*";
const lie = "Yes, I'll open it for twenty.";
const gift = { money: "gives", sum: 20, work: "Gatekeeper", agreed: { text: "Open the gate" }, meeting: { name: "At the gate", day: "Tuesday", text: "Wait there." } };

test("an animal gets no human dialogue instructions, deal, pay, job or appointment", () => {
  const speech = buildSaidRequest(person, actor, question, { date });
  assert.match(speech.systemPrompt, /animal action or natural sound/);
  assert.doesNotMatch(speech.systemPrompt, /pay|deal|dialogue/);
  const tool = buildTalkRequest(person, actor, question, { date, replied: sound }).tool;
  assert.deepEqual(Object.keys(tool.schema.properties), ["feels", "remembers"]);
  for (const says of [lie, "*" + lie + "*", "“Hello.”", sound + " Fine.", "*asks for more*"]) {
    assert.equal(readSaid(says, person, actor), "");
    assert.equal(readTalk({ says }, person, actor, question), null);
  }
  assert.equal(readSaid("*levanta una pata*", person, actor), "*levanta una pata*");
  assert.deepEqual(freshAnswers(person, actor, question, [lie, sound]), [sound]);
  const reply = readTalk({ says: sound, ...gift }, person, actor, question);
  assert.deepEqual(reply, { says: sound, sum: 0, feels: "the same", remembers: "" });
  const after = withTalk(person, { who: actor, said: question, reply: { ...reply, ...gift }, sum: 20 }, { date });
  for (const field of ["work", "money", "agreed", "week"]) assert.deepEqual(after[field], person[field], field);
  assert.equal(after.people.find(one => one.name === actor).talk.at(-1).text, sound);
  assert.equal(readSaid(lie, person, "Mira"), lie);
});

test("a cast member allowed to speak stays that way through a save and a skills reading", () => {
  const cast = { name: "Cloud", is: "a dog", speaks: true, animal: true };
  const own = normalizePerson({ ...person, people: [asKnown(cast, { date })] });
  const saved = normalizePerson(JSON.parse(JSON.stringify(own)));
  assert.equal(saved.people[0].animal, false);
  assert.deepEqual(silentNames(saved, [cast]), []);
  assert.equal(readSaid(lie, saved, "Cloud"), lie);
  const skills = readOthers({ person1: { skill: "Hearing", being: "an animal" } }, saved, saved.people);
  assert.ok(!skills.Cloud.animal);
});

test("direct lines and attribution count, being addressed or responding with a movement does not", () => {
  for (const text of ["Pip: Let me in.", "Pip: *wags tail* Let me in.", "Pip whispered, “Wait.”", "“Wait,” says Pip.", "—Espera —dijo Pip.", "Pip dijo: «Espera»."]) {
    assert.ok(animalSpeech(text, mute), text);
  }
  for (const text of ["Mira says, “Pip, come here.”", "Pip answers with a bark.", "Pip: *barks*", "Pippin says hello."]) {
    assert.ok(!animalSpeech(text, mute), text);
  }
  assert.equal(readPlay("Pip: Come and play.", person, {}), null);
  const cast = silentNames(person, [{ name: "Tod", animal: true }]);
  assert.equal(readPlay("**Tod:** Let me in.", person, {}, { mute: cast }), null);
  assert.equal(readPlay("- Tod: *scratches the gate*", person, {}, { mute: cast }).scene[0].who, "Tod");
  const others = silentNames({ ...person, archive: [{ name: "Blue Sky", animal: true }] }, [{ ...pip, name: "Mira Moon", aliases: ["June"] }]);
  assert.ok(others.includes("Blue") && others.includes("June") && !others.includes("Mira"));
});

const first = "# 5. The loaf\nYou put the loaf on a board by the door and take off the cloth. Mira pulls a knife from the kitchen drawer. A crust breaks under her thumb and lands by your shoe before you can catch it.";
const second = "# 6. The gate\nA bell rings on the other side of the gate. “I can open it,” says Pip. The gate swings towards you on its new hinges, and a bundle of broken washing line drops to the ground.";
const third = "# 7. The letter\nAt the end of the lane the postman hands you an envelope. Somebody has stuck a stamp on it upside down, and under your address there is a second address, crossed out in pencil.";
const fixed = second.replace("“I can open it,” says Pip.", "Pip paws at the latch.");
const events = [4, 5, 6].map(nr => ({ date, nr, told: "A visitor arrives." }));
const guard = { strictAnimals: true, mute, you: person };

test("a silent visit rules out quotes attributed to a third person even on a relaxed retry", () => {
  const visit = [{ ...events[1], of: "a0", visitors: ["Pip"], told: "Pip waits for you to open the gate." }];
  for (const line of ['"Wait," he says.', 'She replies, “Wait.”', '«Espera», dijo él.']) {
    const draft = second.replace("“I can open it,” says Pip.", line);
    for (const again of [false, true]) {
      const options = { ...guard, at: 5, again, quiet: true };
      assert.deepEqual(readPages(draft, visit, options), []);
      assert.equal(readPages(draft, visit, { ...options, quiet: false }).length, 1);
      assert.equal(readPages(draft, events.slice(1, 2), options).length, 1);
    }
  }
  for (const line of ['“Wait,” you tell Pip.', 'He answers with a bark.', 'You say, “Wait for me.”']) {
    const draft = second.replace("“I can open it,” says Pip.", line);
    assert.equal(readPages(draft, visit, { ...guard, at: 5, quiet: true }).length, 1);
  }
});

test("only the offending page needs rewriting, and a relaxed reread still checks it", async () => {
  const draft = [first, second, third].join("\n");
  const kept = readPages(draft, events, { ...guard, at: 4 });
  assert.deepEqual(kept.map(page => page.nr), [4, 6]);
  assert.deepEqual(readPages(draft, events, { ...guard, at: 4, again: true }), kept);
  const asked = [];
  const written = await fillMissing(events, kept, (event, previous) => {
    asked.push(event.nr);
    const options = { ...guard, at: event.nr, soFar: previous, again: true };
    assert.match(buildPagesRequest(person, [event], options).userMessage, /Write page 6/);
    return readPages(fixed, [event], options)[0];
  });
  assert.deepEqual(asked, [5]);
  assert.deepEqual(written.map(page => page.nr), [4, 5, 6]);
  assert.equal(written[0], kept[0]);
  assert.equal(written[2], kept[1]);
  const read = again => readPages(second, [events[1]], { ...guard, at: 5, again });
  assert.deepEqual(await firstGoodPage(() => read(false), { pages: [], elsewhere: [], reread: () => read(true) }), []);
});

test("a first page cannot open with an animal speaking, in prose or a structured exchange", () => {
  const page = { title: "The gate", opens: "By the time you reach the old wall the back of your coat is wet with rain.", talk: [{ who: "Mira", says: "Can you hear me?" }], closes: "Mira pushes the gate open and waits." };
  assert.ok(readOpening(page, person, { date }));
  assert.match(buildOpeningRequest(person, { date }).systemPrompt, /Pip.*no dialogue/);
  assert.equal(readOpening({ ...page, talk: [{ who: "Pip", says: lie }] }, person, { date }), null);
  assert.equal(readOpening({ ...page, closes: "Pip whispers, “I can hear you.”" }, person, { date }), null);
  assert.deepEqual(readPages(second, [{ date, of: "opening" }], { ...guard, at: 5 }), []);
});

test("a structured fallback retries just the offending story and keeps unrelated entries", async () => {
  const pages = { plans: [{ id: 1 }, { id: 2 }], acts: [{ who: "Mira" }] };
  const bad = { scene: [{ who: "Pip", says: lie }] };
  const good = { scene: [{ who: "Mira", says: lie }] };
  const original = { plan1: good, plan2: bad, act1: good };
  for (const replacement of [good, bad]) {
    const calls = [];
    const answer = await animalSafeStories(pages, mute, request => {
      calls.push(request);
      return calls.length === 1 ? original : { plan1: replacement };
    });
    assert.deepEqual(calls, [pages, { plans: [pages.plans[1]] }]);
    assert.equal(answer.plan1, good);
    assert.equal(answer.act1, good);
    assert.equal(answer.plan2, replacement === good ? good : undefined);
    assert.ok(!animalInScene(answer.plan2, mute));
  }
});

test("an anonymous non-speaking animal is not a ban on all speakers beginning with an article", () => {
  const bird = { name: "The bird", animal: true, speaks: false };
  const mute = silentNames({}, [bird]);
  assert.deepEqual(mute, [bird.name]);
  assert.ok(animalSpeech("“Come in,” says the bird.", mute));
  assert.ok(!animalSpeech("“Come in,” says the messenger.", mute));
  assert.ok(!animalSpeech("“Come in,” says the bird.", silentNames({}, [{ ...bird, speaks: true }])));
});

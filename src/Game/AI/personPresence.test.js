/*! Orbis — evidence of a meeting, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson, withSceneBeat } from "../../runtime/person.js";
import { buildNextRequest, readNext } from "./personNext.js";
import { buildComesRequest, readOpening } from "./personOpening.js";
import { buildPlayRequest, buildSceneRequest, missedDisclosure, readPlay, readScene, sceneSoFar, urgentWords } from "./personScene.js";
import { absentOnPage, actsHere, sceneCast, sceneFacts } from "./personPresence.js";
import { readPages } from "./personChain.js";
import { readStories } from "./personRequest.js";

const date = "1984-08-01";
const life = { cast: {
  pilot: { name: "Lina Vinci", aliases: ["Lina", "Vinci"], is: "a pilot", play: { town: "Naples" } },
  clerk: { name: "Milo Dale", aliases: ["Milo"], is: "a clerk" },
} };
const entry = { id: "first", kind: "opening", date, title: "Outside", text: "A stranger stops at the gate." };
const person = normalizePerson({ name: "Ash Hill", age: 10, town: "Oslo", opening: entry.text, diary: [entry] });
const scene = (lines, more = {}) => readScene({ scene: lines, ...more }, person, "Hello.", entry, { life });

test("an unavailable companion can be identified by a unique owner's name and species", () => {
  const pet = { name: "Swift", is: "Lina’s fox at the outpost", animal: true, species: "fox", gone: [{ from: date, to: "1984-08-10" }] };
  const preset = { cast: { ...life.cast, pet } };
  const invalid = (text, day = date, cast = preset) => absentOnPage(person, { date: day, text }, cast);
  const sight = "Lina’s fox, a small red animal with a torn ear, bats at the paper.";
  assert.equal(invalid(sight), true);
  assert.equal(invalid("Lina's fox leaps onto the desk."), true);
  assert.equal(invalid("You remember how Lina's fox leaps onto the desk."), false);
  assert.equal(invalid("A small red fox with a torn ear bats at the paper."), false);
  assert.equal(invalid(sight, "1984-08-11"), false);
  assert.equal(invalid(sight, date, { cast: { ...preset.cast, second: { ...pet, name: "Pax", gone: [] } } }), false);
});

test("a tagged group does not give the player its rivals' rooms", () => {
  const preset = { sheet: [{ key: "Team", tag: true, of: ["Red", "Blue", "TBD"], unset: "TBD" }] };
  const player = { ...person, sheet: [{ key: "Team", value: "Blue" }] };
  const invalid = text => absentOnPage(player, { date, text }, preset);
  assert.equal(invalid("Jo finds you sitting on a high bench in the Red locker room."), true);
  assert.equal(invalid("You enter the Red locker room."), true);
  for (const text of ["You sit in the Blue locker room.", "You wait outside the Red locker room.",
    "You see Jo in the Red locker room.", "You enter the Red locker room as an invited guest.",
    "You meet in the Red café.", "“You wait in the Red locker room,” says Jo."]) assert.equal(invalid(text), false, text);
});

test("a letter can be sent but a blocked recipient cannot answer it by post", () => {
  const pilot = { ...life.cast.pilot, noMail: [{ from: date, to: "1984-08-02" }] };
  const preset = { cast: { ...life.cast, pilot } };
  const told = "I send Lina a drawing by courier and ask if my plan is correct.";
  const invalid = (text, extra) => absentOnPage(person, { date, text, told, ...extra }, preset);
  const reply = "You seal the envelope and the courier collects it at the desk. That evening a letter arrives from a new courier. It says, “Perfect.”";
  assert.equal(invalid(reply), true);
  assert.equal(invalid("The reply comes before supper."), true);
  assert.equal(invalid("Lina writes back to you."), true);
  assert.equal(invalid(reply, { date: "1984-08-03" }), false);
  assert.equal(invalid("You wait all week, but no reply comes."), false);
  assert.equal(invalid("You send the drawing and hope a reply comes."), false);
  assert.equal(invalid("A letter arrives from Milo."), false);
  assert.equal(invalid("At the gate, Lina says, “Perfect.”"), false);
  assert.equal(invalid("The reply comes before supper.", { told: "I hand Lina the parcel in person." }), false);
  assert.equal(invalid("Lina calls you on the phone from the office."), false);
  for (const again of [true, false]) {
    assert.deepEqual(readPages("# 1. The courier\n" + reply, [{ of: "p0", date, told }], { you: person, life: preset, again }), []);
  }
});

test("a courier takes the parcel to the chosen person or an explicitly authorized relay", () => {
  const preset = { letters: "by courier", cast: { pilot: { ...life.cast.pilot, play: { lives: "A flat above the harbour" } } } };
  const order = "I post the sketch by courier to Lina.";
  const invalid = (text, told = order) => absentOnPage(person, { date, text, told }, preset);
  const diverted = "You watch the courier, who takes the sketch and rides toward the Admiralty post box.";
  assert.equal(invalid(diverted), true);
  assert.equal(invalid(diverted, order + " I use the Admiralty post box."), false);
  assert.equal(invalid("The courier rides toward your parents’ house."), true);
  assert.equal(invalid("The courier heads toward Lina’s house."), false);
  assert.equal(invalid("You post the sketch and head to your parents’ house."), false);
  assert.equal(invalid("The courier rides toward your parents’ house.", "I send my father a parcel."), false);
});

test("an absent cast member cannot act in the news even on a relaxed reread", () => {
  const preset = { cast: { pilot: { ...life.cast.pilot, aliases: ["Vinci", "Captain Vinci"],
    gone: [{ from: "1984-07-30", to: "1984-08-04", by: "departure" }] } } };
  const context = { life: preset, storyNow: { points: { departure: { standing: "done" } } } };
  const article = { of: "n0", date, told: "The pilot is away on leave." };
  const report = "You hear the news at breakfast. “The pilot is on leave,” says Milo. He slides a plate of toast to you and unfolds his timetable.";
  const bad = report + " “I don't remember anything,” Vinci says, waving a spoon. You hand her a napkin.";
  const read = (text, again, options = context) => readPages("# 1. The late flight\n" + text, [article], { ...options, you: person, again });
  for (const relaxed of [false, true]) {
    assert.equal(read(report, relaxed).length, 1);
    assert.equal(read(bad, relaxed).length, 0);
    assert.equal(read(bad, relaxed, { ...context, storyNow: { points: { departure: { standing: "off" } } } }).length, 1);
  }
  const response = { news1: { title: "Breakfast", story: bad }, news2: { title: "The flight", story: report } };
  const result = readStories(response, { ...context, news: [article, article] }, person);
  assert.deepEqual(result.news.map(page => page.title), ["The flight"]);
  assert.equal(readStories(response, { ...context, news: [{ date: "1984-08-05" }] }, person).news.length, 1);
  const observed = text => absentOnPage(person, { text, date }, context.life, context.storyNow);
  assert.ok(observed("“Pass the jam,” says Captain Vinci."));
  assert.ok(observed("Lina Vinci steps into the hall."));
  for (const line of [
    "Milo says Vinci is away.", "The announcement reports that Vinci arrives on Friday.",
    "“Vinci says she is safe,” Milo tells you.", "You remember how Vinci walks across the runway.",
    "In her letter, Vinci says nothing about the flight.", "The newspaper says Vinci arrives tomorrow.",
    "Paolo Vinci sits beside you.", "You sit beside Captain Vinci in the infirmary.",
  ]) assert.equal(observed(line), false, line);
});

test("an invalid fallback scene keeps its dated action and the original authored event", () => {
  const preset = { cast: { pilot: { ...life.cast.pilot, gone: [{ from: "1984-07-30" }] } } };
  const plan = { date, id: "a", text: "I buy a ticket.", comes: "The clerk prints your ticket." };
  const point = { date, id: "b", title: "Arrival", seen: "The ship is here." };
  const invalid = { title: "A conversation", story: "Vinci says the ship is ready." };
  const result = readStories({ plan1: invalid, story1: invalid, days: invalid },
    { life: preset, plans: [plan], points: [point], ordinary: { date } }, person);
  assert.equal(result.plans[0].story, plan.comes);
  assert.equal(result.story[0].story, point.seen);
  assert.equal(result.days, undefined);
});

test("the played reply registers the person who introduced themselves, never the one they ask about", () => {
  const play = readPlay("Stranger: *nods* I am Tavi. Have you heard of Lina?\nTavi: Can you hear me?", person, entry, { life });
  const beat = readScene(play, person, "Hello.", entry, { life });
  assert.equal(beat.introduced?.name, "Tavi");
  assert.equal(beat.introduced.was, "Stranger");
  const next = withSceneBeat(person, { entryId: entry.id, said: "Hello.", beat }, { date });
  assert.deepEqual(next.people.map(one => one.name), ["Tavi"]);
  assert.equal(next.diary.at(-1).who, "Tavi");
  assert.deepEqual(next.diary.at(-1).lines.slice(-2).map(line => line.who), ["Tavi", "Tavi"]);
  assert.equal(scene([{ who: "Tavi", says: "I am looking for a boat." }]).introduced, undefined);
});

test("only genuine introductions become contacts across openings and later events", () => {
  const answer = { title: "The gate opens", opens: "A stranger walks to the gate and holds up a hand.", talk: [
    { who: "The keeper", says: "My name is Lee Moss." }, { who: "Lee Moss", says: "Were you waiting for me?" },
  ] };
  assert.equal(readOpening(answer, person, { date, life }).introduced?.name, "Lee Moss");
  assert.equal(readNext(answer, person, entry, { life }).introduced?.name, "Lee Moss");
  assert.deepEqual(readNext(answer, person, entry, { life }).lines.filter(line => line.who).map(line => line.who), ["Lee Moss", "Lee Moss"]);
  assert.equal(scene([], { spoken_to: "the keeper", reply: { name: "Tavi", says: "Do you know Tavi?" } }).introduced, undefined);
  for (const says of ["I am Sorry.", "I am Alone.", "My neighbour is Tavi.", "Did you hear ‘I am Tavi’?", "*I am Tavi.*", "I am not Tavi."]) {
    assert.equal(scene([{ who: "A visitor", says }])?.introduced, undefined, says);
  }
});

test("an incidental name never becomes a local speaker through the generated dialogue", () => {
  const line = { who: "Lina", says: "Here I am." };
  assert.equal(readPlay("Lina: Here I am.", person, entry, { life, said: "I've never met Lina." }), null);
  assert.equal(scene([line]), null);
  assert.equal(readNext({ title: "An answer", talk: [line, { ...line, says: "Did you miss me?" }] }, person, entry, { life }), null);
  assert.ok(readPlay("Lina: Here I am.", person, { ...entry, lines: [line] }, { life }));
  assert.ok(readPlay("Lina: Here I am.", person, entry, { life, near: ["Lina Vinci"] }));
  assert.ok(readPlay("The gatekeeper: Here I am.", person, entry, { life }));
  assert.equal(readPlay("Stranger: I am looking for someone named Lina.", person, entry, { life }), null);
  assert.equal(readPlay("Stranger: I am Lina Vinci.", person, entry, { life }), null);
  assert.equal(readPlay("Lina arrives at the gate.\nStranger: Look who it is.", person, entry, { life }), null);
  assert.ok(readPlay("Lina: Hello there.", person, entry, { life, said: "*I turn to Lina.* Hello!" }));
  assert.ok(readPlay("Stranger: I am looking for Lina.", person, entry, { life, said: "Can you help find Lina?" }));
  assert.ok(readPlay("Stranger: I am looking for a missing ship.", person, entry, { life }));
  assert.equal(readPlay("Stranger: I was sent to look for a pilot named Lina.", person, entry, { life }), null);
  assert.equal(readPlay("Stranger: Se llama Lina.", person, { ...entry, lines: [{ who: "Stranger", says: "Busco a una piloto." }] }, { life }), null);
  assert.equal(readPlay("Stranger: A girl vanished. Her name was Lina.", person, entry, { life }), null);
});

test("hearing about an acquaintance does not make them a witness", () => {
  const ash = normalizePerson({ ...person, people: [{ name: "Lina Vinci", is: "a pilot" }] });
  const page = { ...entry, lines: [{ who: "Visitor", says: "Have you seen Lina?" }] };
  const line = { who: "Lina Vinci", says: "I was listening." };
  assert.equal(readScene({ scene: [line] }, ash, "I've never seen Lina here.", page, { life }), null);
  assert.ok(readScene({ scene: [line] }, ash, "Lina, come in!", page, { life }));
});

test("a known witness can answer under a cast alias when the contact lacks aliases", () => {
  const ash = normalizePerson({ ...person, people: [{ name: "Lina Vinci", is: "a pilot" }, { name: "Milo Dale", is: "a clerk" }] });
  const page = { ...entry, text: "The clerk takes a form. “Wait,” Lina whispers." };
  const line = { who: "Lina Vinci", says: "It needs a signature." };
  const reply = (who, opts = {}) => readScene({ scene: [{ ...line, who }] }, ash, "Can I start over?", page, { life, voice: true, ...opts });
  assert.equal(reply(line.who).lines[0].who, line.who);
  assert.equal(reply(line.who, { absent: [line.who] }), null);
  assert.equal(reply("Milo Dale"), null);
  assert.ok(reply("The clerk"));
  const request = buildSceneRequest(ash, page, "Can I start over?", { life });
  assert.match(request.systemPrompt, /Acquaintances present on this page: Lina Vinci\./);
  assert.doesNotMatch(request.systemPrompt, /Acquaintances present on this page:[^.]*Milo/);
});

test("a scenario mention and a physical witness have different evidence", () => {
  const seen = page => sceneCast(life, page, date).map(one => one.name);
  for (const text of [
    "He considers the impossibility of finding Lina here.", "Milo says, “Lina stands outside.”",
    "You remember how Lina stands by the window.", "If Lina enters, please knock.",
    "You hear that Lina is not here.", "An old picture of Lina hangs by the window.",
  ]) assert.ok(!seen({ text }).includes("Lina Vinci"), text);
  assert.deepEqual(seen({ text: "Lina Vinci steps through the gate." }), ["Lina Vinci"]);
  assert.deepEqual(seen({ lines: [{ who: "Lina", says: "Milo is waiting nearby." }] }), ["Lina Vinci"]);
  assert.deepEqual(seen({ lines: [{ secret: true, who: "Lina", says: "Hello." }] }), []);
  assert.deepEqual(seen({ lines: [{ who: "", says: "Milo stands by the window." }] }), ["Milo Dale"]);
  assert.ok(!actsHere({ text: "Carolina smiles." }, life.cast.pilot));
});

test("a visible arrival in the settled ending permits the next speaker under a cast alias", () => {
  const pilot = { ...life.cast.pilot, aliases: ["Vinci", "Captain Vinci"] };
  const world = { cast: { ...life.cast, pilot } };
  const ended = { ...entry, over: true, turned: "The gate swung shut, but before you could leave, Captain Vinci appeared at the far end of the hall." };
  const answer = { title: "At the gate", talk: [
    { who: "Captain Vinci", says: "Wait a minute!" }, { who: "The keeper", says: "We are closed." },
  ] };
  const read = (page, context = {}) => readNext(answer, person, page, { life: world, ...context });
  assert.deepEqual(sceneCast(world, ended, date).map(one => one.name), [pilot.name]);
  assert.ok(read(ended));
  assert.ok(read({ ...entry, turned: "Lina Vinci arrived at the gate." }));
  assert.equal(read(ended, { away: [pilot.name] }), null);
  assert.equal(read(ended, { absent: ["Vinci"] }), null);
  assert.equal(read(entry), null);
  assert.equal(read({ ...ended, private: true }), null);
  for (const turned of [
    "The keeper said, “Captain Vinci appeared at the gate.”", "You remember how Captain Vinci arrived here.",
    "If you shout, Captain Vinci appears.", "Captain Vinci could have appeared.", "Captain Vinci appeared to be missing.",
  ]) assert.equal(read({ ...entry, turned }), null, turned);
});

test("local context retains background conditions without introducing distant names as participants", () => {
  const facts = "It has been a dry summer. Lina Vinci crossed the ocean years ago. The river is low.";
  const seen = { ...entry, lines: [{ who: "Lina", says: "Come here." }] };
  assert.equal(sceneFacts(facts, life, person, date), "It has been a dry summer. The river is low.");
  assert.equal(sceneFacts(facts, life, { ...person, diary: [seen] }, date), facts);
  assert.equal(sceneFacts(facts, life, { ...person, name: "Lina Vinci" }, date), facts);
  assert.equal(sceneFacts(facts, null, person, date), facts);
});

test("the adjudicator changes a concern only when the exchange explicitly changed it", () => {
  const worried = { ...person, trouble: "Who has the key?" };
  const request = buildSceneRequest(worried, entry, "Hello.", { setup: "Keeps an old token.", played: "The keeper gives you the key." });
  assert.match(request.tool.schema.properties.concern.description, /Who has the key/);
  assert.match(request.systemPrompt, /narrator only.*\nKeeps an old token/);
  assert.doesNotMatch(request.userMessage, /old token/);
  const read = concern => readScene({ scene: [{ who: "Visitor", says: "Here is the key." }], concern }, worried, "Thanks.", entry);
  assert.equal(read("resolved").concern, "resolved");
  assert.equal(read("unchanged").concern, undefined);
  assert.equal(read("Find the lock.").concern, "Find the lock.");
  assert.equal(read().concern, undefined);
});

test("a vulnerable child's disclosure changes the next exchange without prescribing anyone's choice", () => {
  const page = { ...entry, now: "The visitor just learned you live alone.", lines: [{ who: "The visitor", says: "Are you hurt?" }] };
  const action = "No, I live alone.";
  const request = buildSceneRequest(person, page, action, { life, setup: "Knows nothing of Milo Dale. Speaks Swedish.", lore: [
    { text: "I have never heard of Lina Vinci.", known: "all" },
    { text: "I know the local trails.", known: "all" },
  ] });
  const play = buildPlayRequest(person, page, request);
  assert.match(play.systemPrompt, /child/i);
  assert.match(play.systemPrompt, /local trails/);
  assert.doesNotMatch(play.systemPrompt, /Lina Vinci|Milo Dale/);
  assert.match(play.systemPrompt, /Speaks Swedish/);
  assert.match(request.tool.schema.properties.changed.description, /learn/i);
  assert.match(sceneSoFar(person, page), /learned you live alone/);
  assert.match(buildNextRequest(person, page, { life }).systemPrompt, /child/i);
  assert.doesNotMatch(buildComesRequest(person, { date, life, could: [life.cast.pilot] }).systemPrompt, /Lina Vinci/);
});

test("a disclosure retry is grounded in speech and an actual listener's response", () => {
  const spoken = "*I think about the train* I lost my brother yesterday.";
  const disclosure = "I lost my brother";
  assert.equal(urgentWords(person, "*I feel alone for years* Hello"), "");
  assert.equal(urgentWords(person, "Alone, four months."), "Alone, four months.");
  const response = "Where did you last see him?";
  const ignored = { scene: [{ who: "-", says: response }, { who: "Tavi", says: "I need a ticket." }] };
  assert.equal(missedDisclosure({ disclosure, response }, spoken, ignored), disclosure);
  assert.equal(missedDisclosure({}, "I need help!", ignored, "I need help!"), "I need help!");
  assert.equal(missedDisclosure({ disclosure: "I think about the train" }, spoken, ignored), "");
  assert.equal(missedDisclosure({ disclosure, response }, spoken, { scene: [{ who: "Tavi", says: response }] }), "");
  const request = buildSceneRequest(person, entry, spoken, { played: "Tavi: I need a ticket." });
  assert.ok(request.tool.schema.properties.disclosure);
  assert.match(buildPlayRequest(person, entry, request, { focus: disclosure }).userMessage, /I lost my brother/);
});

test("the writer cannot turn an isolated person's unspoken history into a stranger's mission", () => {
  const child = { ...person, setupFacts: { isolated: true }, seems: "A child in a red scarf.", about: "Lived at the mill until 1979." };
  const detail = { setup: "Lost a brother in 1979.", lore: [{ known: "none", who: [], text: "The mill burned in 1979." }] };
  const prompt = buildSceneRequest(child, entry, "What is your name?", detail);
  assert.doesNotMatch(prompt.systemPrompt, /1979|mill|lost a brother/i);
  assert.match(prompt.systemPrompt, /red scarf/);
  assert.match(buildSceneRequest(child, entry, "Hello", { ...detail, played: "Visitor: Hi" }).systemPrompt, /1979/);
});

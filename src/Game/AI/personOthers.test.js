/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildMatterRequest, buildNewsOfRequest, matterPeers, needsWords, nextStep, postsOf, readLife, readMatter } from "./personOthers.js";
import { buildInitiativeRequest } from "./personInitiative.js";
import { buildStoriesRequest, readStories, sideOf } from "./personRequest.js";
import { buildTalkRequest, readTalk } from "./personTalk.js";
import { AREAS, OTHERS_EVERY, describePerson, normalizePerson, sharedNews, stoppedAt, toTell, whoMoves, withDaysLived, withOwnLives, withTalk, withTold } from "../../runtime/person.js";
import { addGameDays } from "../../runtime/gameDates.js";

const from = "2026-07-20";
const to = "2026-07-27";
const carlos = (more = {}) => normalizePerson({
  name: "Carlos Gomez", town: "Tandil", ready: true, work: "Electrician", lives: "A flat over a bakery", trouble: "The rent.", money: { unit: "pesos", inHand: 900000, pay: 1450000 },
  people: [{ name: "Ana Ruiz", is: "his sister", feels: 85 }, { name: "Nico Paz", is: "his best friend, a bus driver", feels: 78 }, { name: "Sergio Diaz", is: "his boss", feels: 50 }, { name: "Volta", is: "his cat", animal: true, feels: 70 }], ...more,
});
const move = (more = {}) => ({ who: "Nico Paz", date: "2026-07-22", area: "craft", count: 1, well: true, tells: true, posts: true, ...more });
const laid = { matter: "Nico rebuilds a pump for Dario Luna.", first: "Dario Luna hands Nico a cracked pump", second: "Two weeks later, the pump leaks and Dario refuses to pay.", third: "Dario's wife offers Nico a job.", well: "The van runs and Nico is paid.", ill: "Dario drives north and leaves the engine." };
const matter = () => readMatter(laid, move());

test("the five closest keep moving even with a full address book, inside the same request limits", () => {
  const people = Array.from({ length: 16 }, (_, i) => ({ name: "Friend " + i, feels: 30 + i * 4, is: "a neighbour" }));
  let person = carlos({ people });
  const busy = [people.at(-1).name];
  for (let round = 1; round <= 4; round++) {
    const dates = { from: addGameDays(from, (round - 1) * 7), to: addGameDays(from, round * 7) };
    const moves = whoMoves(person, { ...dates, round, busy });
    assert.ok(moves.length <= 5 && moves.filter(m => m.area).length <= 3);
    assert.ok(moves.filter(m => m.tells).length <= 1);
    assert.ok(moves.every(m => !m.tells || !busy.includes(m.who)));
    const lives = moves.map(m => readLife(null, { ...m, matter: m.area ? readMatter(laid, m) : person.people.find(p => p.name === m.who).matter }));
    person = normalizePerson(withOwnLives(person, lives, dates));
  }
  assert.ok(person.people.slice(-5).every(p => p.own.length >= 2 && p.own[0].text !== p.own[1].text));
  assert.ok(person.people.slice(0, -5).some(p => p.own?.length));
});

test("three dated updates in People, even when untold or private news was more recent", () => {
  const own = Array.from({ length: 4 }, (_, i) => ({ date: addGameDays(from, i), known: true, text: "Step " + i }));
  own.push({ date: to, text: "Untold" });
  for (const flag of ["secret", "private", "hidden"]) own.push({ date: to, text: "Hidden", known: true, [flag]: true });
  const [one] = carlos({ people: [{ name: "Ana", is: "a friend", own }] }).people;
  const after = withTold(one, "Hidden");
  assert.deepEqual(sharedNews(after), own.slice(1, 4).reverse());
  assert.deepEqual(toTell(after), [own[4]]);
  assert.deepEqual(sharedNews({}), []);
});

test("once a week some of them move, whatever the player does, and an animal never", () => {
  assert.deepEqual(whoMoves(carlos({ othersSince: "2026-07-24" }), { from, to }), [], "not before a week has passed");
  for (let round = 1; round < 40; round += 1) {
    const moves = whoMoves(carlos({ othersSince: from }), { from, to, round });
    assert.ok(moves.length >= 1 && moves.length <= 3);
    assert.ok(moves.every((one) => one.who !== "Volta" && one.date > from && one.date <= to && one.area in AREAS));
    assert.equal(new Set(moves.map((one) => one.area)).size, moves.length, "each in another part of life");
  }
  const month = whoMoves(carlos({ othersSince: from }), { from, to: addGameDays(from, 30), round: 3 });
  assert.ok(month.every((one) => one.count === 2) && OTHERS_EVERY === 7);
});

test("the player is not named where a matter is laid out, nor is where they live", () => {
  const { systemPrompt, userMessage, tool } = buildMatterRequest(carlos(), move(), { country: "Argentina" });
  assert.doesNotMatch(`${systemPrompt} ${userMessage} ${JSON.stringify(tool)}`, /Carlos|bakery|rent/);
  assert.match(systemPrompt, /"This is my best friend, a bus driver\."/);
});

test("a matter goes step by step to one of its two ends, and is then over", () => {
  assert.deepEqual([matter().ahead[0], matter().ahead[1]], ["Dario Luna hands Nico a cracked pump.", "The pump leaks and Dario refuses to pay."]);
  assert.equal(readMatter({ ...laid, third: "" }, move()), null);
  assert.deepEqual([nextStep(matter()).ends, nextStep(matter(), { count: 2 }).ahead.length], [false, 1]);
  const last = { ...matter(), ahead: [] };
  assert.deepEqual([nextStep(last, { well: true }).told, nextStep(last, { well: false }).told], [laid.well, laid.ill]);
  assert.deepEqual(readLife(null, { ...move(), matter: last }).matter, { area: "craft" });
});

test("only who tells or posts is asked for words, and nobody who hides it", () => {
  assert.equal(needsWords({ ...move({ tells: false, posts: false }), matter: matter() }), false);
  assert.equal(needsWords({ ...move(), matter: { ...matter(), secret: true } }), false);
  const { tool, userMessage } = buildNewsOfRequest(carlos(), { ...move({ posts: false }), matter: matter() });
  assert.deepEqual(Object.keys(tool.schema.properties), ["detail", "message", "title"]);
  assert.match(userMessage, /hands Nico a cracked pump/);
});

test("what they write is on a page of its own and in the talk; what they do not is told later, or never", () => {
  const told = readLife({ message: "\"Dario gave me a pump.\"", title: "A cracked pump.", post: "Pump day" }, { ...move(), matter: matter() });
  const kept = readLife(null, { ...move({ who: "Ana Ruiz", tells: false, posts: false }), matter: matter() });
  const hidden = readLife(null, { ...move({ who: "Sergio Diaz" }), matter: { ...matter(), secret: true } });
  const after = withDaysLived(carlos(), { others: [told, kept, hidden] }, { from, to, round: 4 });
  const [ana, nico, sergio] = after.people;
  assert.deepEqual(after.diary.map((entry) => [entry.kind, entry.who, entry.title, entry.lines[0].says]), [["heard", "Nico Paz", "A cracked pump", "Dario gave me a pump."]]);
  assert.deepEqual([nico.talk.length, nico.own[0].known, nico.matter.steps, nico.matter.ahead.length, after.othersSince], [1, true, 1, 2, to]);
  assert.deepEqual([toTell(ana).length, toTell(nico).length, toTell(sergio).length], [1, 0, 0]);
  assert.doesNotMatch(describePerson(normalizePerson({ ...after, people: [sergio] })), /In their own life/);
  assert.deepEqual(normalizePerson(after), after);
  const [post] = postsOf(carlos(), [told, kept], to);
  assert.deepEqual([post.author, post.text, post.reach.likes < 2000], ["Nico Paz", "Pump day", true]);
});

test("a private turn of events remains in the speaker's life without being given to the dialogue writer", () => {
  const who = "Nico Paz";
  const person = normalizePerson(withOwnLives(carlos(), [
    { who, date: from, text: "The pump has broken." },
    { who, date: to, text: "The price was 740.", secret: true, matter: { ...matter(), secret: true } },
  ], { to }));
  const request = buildTalkRequest(person, who, "Any news?", { date: to });
  assert.match(request.systemPrompt, /The pump has broken/);
  assert.doesNotMatch(JSON.stringify(request), /740|Dario Luna/);
  assert.equal(person.people[1].own.at(-1).text, "The price was 740.");
});

test("in a talk they know their own life, and what they have told is known", () => {
  const person = withOwnLives(carlos(), [readLife(null, { ...move({ tells: false, posts: false }), matter: matter() })], { to });
  const { systemPrompt, tool } = buildTalkRequest(person, "Nico Paz", "How are you?", { date: to });
  assert.match(systemPrompt, /\[Your own life, apart from Carlos Gomez\][\s\S]*cracked pump\. \(Carlos Gomez does not know yet/);
  const [, told] = tool.schema.properties.told.enum;
  const reply = readTalk({ says: "Dario gave me a cracked pump.", told, feels: "the same" }, person, "Nico Paz", "How are you?", { date: to });
  assert.equal(toTell(withTalk(person, { who: "Nico Paz", said: "How are you?", reply }, { date: to }).people[1]).length, 0);
  assert.equal("told" in buildTalkRequest(carlos(), "Nico Paz", "Hi", { date: to }).tool.schema.properties, false);
});

test("days without a plan are lived all the same", () => {
  const ordinary = { date: to, side: sideOf(4) };
  const { tool, userMessage } = buildStoriesRequest(carlos(), { ordinary, from, days: 7, country: "Argentina" });
  assert.deepEqual([Object.keys(tool.schema.properties), userMessage.includes(ordinary.side)], [["days"], true]);
  const told = readStories({ days: { title: "The new sign", story: "A sign goes up." } }, { ordinary }, carlos());
  const after = withDaysLived(carlos(), told, { from, to, round: 4 });
  assert.deepEqual([after.diary[0].kind, after.diary[0].title, after.diary[0].date], ["days", "The new sign", to]);
  assert.equal(new Set([1, 2, 3, 4, 5, 6, 7].map(sideOf)).size, 7, "another side of that life each time");
});

test("what had not happened yet when the days stopped is left out", () => {
  const { lived } = stoppedAt({ acts: [{ who: "Ana Ruiz", date: "2026-07-22", waits: true, ask: "Are you coming?" }], others: [{ who: "Nico Paz", date: "2026-07-21" }, { who: "Sergio Diaz", date: "2026-07-25" }] }, { from, to });
  assert.deepEqual(lived.others.map((one) => one.who), ["Nico Paz"]);
});

test("a companion can tell their side of a shared step but cannot read ahead or learn the rest of the month", () => {
  const together = carlos({ diary: [{ id: "race", date: from, title: "The race", kind: "days",
    lines: [{ who: "Ana Ruiz", says: "My turn." }, { who: "Nico Paz", says: "Go on." }] }] });
  const change = move({ area: "quarrel", count: 2 });
  const peers = matterPeers(together, change);
  assert.deepEqual(peers, ["Ana Ruiz"]);
  assert.deepEqual(matterPeers(together, { ...change, hides: true }), []);
  assert.deepEqual(matterPeers(together, change, { stays: true, around: [] }), []);
  assert.deepEqual(buildMatterRequest(together, change).tool.schema.properties.partner.enum, ["none", "Ana Ruiz"]);
  const first = "Ana Ruiz and Nico Paz fall out over a bent wheel.";
  const second = "Nico Paz quietly buys a new rim.";
  const outline = { ...laid, partner: "Ana Ruiz", first, second, third: "Ana Ruiz wins the next race." };
  const planned = readMatter(outline, change, peers);
  assert.ok(!readMatter({ ...outline, partner: "Sergio Diaz" }, change, peers).partner);
  const state = message => normalizePerson(withOwnLives(together, [readLife({ message }, { ...change, matter: planned })], { to }));
  const after = state("Ana Ruiz and I fell out over a bent wheel.");
  const ask = name => buildTalkRequest(after, name, "What happened?", { date: to }).systemPrompt;
  assert.ok(ask("Ana Ruiz").includes(first));
  assert.doesNotMatch(ask("Ana Ruiz"), /new rim|wins the next race|Dario Luna/);
  assert.doesNotMatch(ask("Sergio Diaz"), /bent wheel|new rim/);
  assert.ok(ask("Nico Paz").includes(second));
  assert.ok(buildInitiativeRequest(after, { date: to }).systemPrompt.includes(first));
  assert.doesNotMatch(buildInitiativeRequest(state(""), { date: to }).systemPrompt, /bent wheel/);
  const hidden = readLife({}, { ...change, matter: { ...planned, secret: true } });
  assert.ok(!hidden.together);
  assert.deepEqual(normalizePerson(after), after);
});

test("what begins for one of the scenario's own people has those in it who are there, and nobody new", () => {
  const about = { date: "2026-07-15", stays: true, place: "The Island", around: [{ name: "Cy Marsh", is: "a student" }] };
  const asked = buildMatterRequest(carlos(), { who: "Nico Paz", date: "2026-07-15", area: "quarrel" }, about);
  assert.match(asked.systemPrompt, /lives in or near The Island[\s\S]*Cy Marsh, a student/);
  assert.match(asked.userMessage, /Nobody new is in it/);
  assert.match(buildMatterRequest(carlos(), { who: "Nico Paz", date: "2026-07-15", area: "quarrel" }, {}).userMessage, /first names begin with/);
});

/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildMatterRequest, buildNewsOfRequest, matterPeers, needsWords, nextStep, postsOf, readLife, readMatter } from "./personOthers.js";
import { buildInitiativeRequest } from "./personInitiative.js";
import { buildStoriesRequest, readStories, sideOf } from "./personRequest.js";
import { buildSaidRequest, buildTalkRequest, freshAnswers, readTalk } from "./personTalk.js";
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
  assert.match(asked.systemPrompt, /does not establish a friendship or a family tie/);
  assert.match(asked.userMessage, /Nobody new is in it/);
  assert.match(buildMatterRequest(carlos(), { who: "Nico Paz", date: "2026-07-15", area: "quarrel" }, {}).userMessage, /first names begin with/);
});

test("a promise can be acknowledged without naming the person or disclosing their trouble", () => {
  const who = "Nico Paz";
  const words = "Can I ask what you promised?";
  const protectedNote = "The applicant was Lucia Vera. You promised to keep her eviction hearing between you.";
  const friend = { name: who, is: "a close friend", feels: 100, hides: protectedNote };
  const person = carlos({ people: [friend] });
  const context = { date: to, letters: "by post", keeps: "The guarantor is Sol Torres." };
  for (const ask of [buildTalkRequest, buildSaidRequest]) {
    const prompt = JSON.stringify(ask(person, who, words, context));
    assert.doesNotMatch(prompt, /Lucia|Vera|eviction|Torres|slip out/);
    assert.match(prompt, /gave your word/);
  }
  const clean = "I gave my word, and I mean to keep it. Are you coming by tomorrow?";
  const guesses = ["Lucia Vera faces eviction.", "I never said there was an eviction hearing.", "It isn't Vera.", "Sol Torres signed for her.", clean];
  assert.deepEqual(freshAnswers(person, who, words, guesses, context), [clean]);
  assert.equal(readTalk({ says: guesses[0] }, person, who, words, context), null);
  const reply = readTalk({ says: clean, remembers: protectedNote }, person, who, words, context);
  assert.equal(reply.says, clean);
  assert.equal(reply.remembers, "");
  const saved = withTalk(person, { who, said: words, reply }, { date: to });
  assert.equal(saved.people[0].hides, protectedNote);
  assert.doesNotMatch(JSON.stringify(saved.people[0].talk), /Lucia|Vera|eviction/);
});

test("a confidential step advances in private even with a requested letter and post", () => {
  const person = carlos();
  const change = move({ area: "quarrel" });
  const privateStep = "Ana Ruiz tells Nico Paz about her eviction.";
  const outline = { ...laid, matter: "Ana Ruiz faces eviction.", first: privateStep, partner: "Ana Ruiz" };
  const values = buildMatterRequest(person, change).tool.schema.properties.share.enum;
  const plan = share => readMatter({ ...outline, share }, change, ["Ana Ruiz"]);
  const hidden = { ...change, matter: plan(values[1]) };
  assert.equal(needsWords(hidden), false);
  assert.equal(buildNewsOfRequest(person, hidden), null);
  const fake = { title: "A private matter", message: "Ana faces eviction.", post: "Ana faces eviction." };
  const result = readLife(fake, hidden, person);
  assert.equal(result.secret, true);
  assert.deepEqual([result.title, result.message, result.post, result.together], ["", "", "", undefined]);
  const saved = normalizePerson(withDaysLived(person, { others: [result] }, { from, to, round: 3 }));
  const friend = saved.people[1];
  assert.equal(friend.matter.steps, 1);
  assert.equal(friend.own[0].text, privateStep);
  assert.deepEqual([toTell(friend), sharedNews(friend), saved.diary, friend.talk, postsOf(saved, [result], to)], [[], [], [], [], []]);
  for (const who of ["Ana Ruiz", "Nico Paz", "Sergio Diaz"]) {
    assert.doesNotMatch(JSON.stringify(buildTalkRequest(saved, who, "Any news?", { date: to })), /eviction/);
  }
  const allowed = readLife(fake, { ...change, matter: plan(values[0]) }, person);
  const permitted = withDaysLived(person, { others: [allowed] }, { from, to, round: 3 });
  assert.equal(allowed.together.with, "Ana Ruiz");
  assert.equal(sharedNews(permitted.people[1])[0].text, privateStep);
  assert.equal(permitted.diary[0].lines[0].says, fake.message);
  assert.equal(postsOf(permitted, [allowed], to)[0].text, fake.post);
});

test("news and letters can mention another person without giving away their private note", () => {
  const person = carlos({ people: [{ name: "Nico Paz", is: "an old friend" }, { name: "Ana Ruiz", hides: "She is facing eviction." }] });
  const change = { ...move(), matter: matter() };
  const wrong = "Ana Ruiz faces eviction.";
  const okay = "Ana Ruiz and I fixed the pump.";
  assert.equal(readTalk({ says: "Monday works for me." }, carlos({ people: [{ name: change.who, hides: "The rent falls due on Monday." }] }), change.who, "Monday?")?.says, "Monday works for me.");
  assert.equal(readLife({ message: wrong }, change, person).message, "");
  const result = readLife({ message: okay, title: wrong, post: wrong }, change, person);
  assert.deepEqual([result.message, result.title, result.post], [okay, "", ""]);
  assert.equal(readTalk({ says: wrong }, person, "Nico Paz", "Any news?"), null);
  assert.equal(readTalk({ says: okay }, person, "Nico Paz", "Any news?").says, okay);
  assert.equal(buildNewsOfRequest(person, { ...change, matter: { ...matter(), text: wrong } }), null);
  assert.equal(postsOf(person, [{ ...result, post: wrong }], to).length, 0);
  const rewritten = withDaysLived(person, { others: [{ ...result, title: wrong, story: wrong }] }, { from, to, round: 3 });
  assert.equal(rewritten.diary[0].lines[0].says, okay);
  assert.doesNotMatch(JSON.stringify(rewritten.diary), /eviction/);
});

test("old private markers survive reloading an ongoing matter and block discussion", () => {
  for (const flag of ["private", "hidden", "secret"]) {
    const person = carlos({ people: [{ name: "Nico Paz", is: "a friend", matter: { ...matter(), [flag]: true },
      own: [{ date: from, text: "The pump was sold.", known: true }], memory: [{ date: to, text: "The footnote.", [flag]: true }] }] });
    assert.equal(person.people[0].matter.secret, true);
    const prompt = JSON.stringify(buildSaidRequest(normalizePerson(person), "Nico Paz", "Any news?", { date: to }));
    assert.doesNotMatch(prompt, /Dario Luna|footnote/);
    assert.match(prompt, /pump was sold/);
  }
});

test("permission to use a private name in a talk is not permission to publish it", () => {
  const who = "Nico Paz";
  const person = carlos({ trueName: "Carlos Noval", nameTo: [{ who, date: from }] });
  const context = { date: to, keeps: "His name is Carlos Noval." };
  const words = "Carlos Noval, welcome back.";
  assert.equal(readTalk({ says: words }, person, who, "Hello.", context).says, words);
  const news = readLife({ post: words }, { ...move(), matter: matter() }, person);
  assert.equal(news.post, "");
  assert.deepEqual(postsOf(person, [{ ...news, post: words }], to), []);
});

/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { publishedForTalk, checkQualifiedWeek, isNovel, readSaid, buildLinesRequest, buildTalkRequest, readLines, readTalk, talkedSum, logUnchangedYes, buildSaidRequest, freshAnswers, repeatedAnswer, buildStopsRequest, readStops, stopsTold } from "./personTalk.js";
import { agreedDue, agreedPlan, normalizePerson, withDaysLived, withTalk, withTalkBegunAnew } from "../../runtime/person.js";
import { meetingsIn, meetingsWith, withMeeting, withWeek } from "../../runtime/week.js";
import { layDays, chainTold } from "./personChain.js";

const date = "2026-07-19";
const carlos = (more = {}) => normalizePerson({
  name: "Carlos Gomez", about: "Secretly in debt to a loan shark.", ready: true, work: "Electrician", lives: "A flat with Ana", money: { unit: "pesos", inHand: 900000, pay: 1450000 },
  people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home", feels: 85 }, { name: "Lucho Benitez", is: "his oldest friend", wants: "him as a partner", feels: 70, memory: [{ date: "2026-07-01", text: "They fished together." }] }],
  asks: [{ who: "Lucho Benitez", text: "Are you in?", date }],
  diary: [{ id: "a", date: "2026-07-17", kind: "plan", title: "Tools", text: "He bought tools in secret.", who: "Ana Ruiz" }], ...more,
});
const answer = (more) => ({ thinks: "Good.", answer: "says yes", settled: "they will meet or do something on a day both named", says: "Lucho Benitez: \"Saturday it is.\"", feels: "closer", remembers: "Carlos wants to see the place.", agreed: "They look at the workshop together.", day: "Saturday 25 July", ...more });

test("the other is told what they can know, and nothing of what they cannot", () => {
  const { systemPrompt, userMessage, tool } = buildTalkRequest(carlos(), "Lucho Benitez", "Are you free on Saturday?", { country: "Argentina", date });
  assert.match(systemPrompt, /They fished together/);
  assert.doesNotMatch(systemPrompt, /loan shark|bought tools in secret|900000|900,000/);
  assert.match(userMessage, /Carlos Gomez: Are you free on Saturday\?/);
  assert.ok(tool.schema.properties.day.enum.includes("Saturday 25 July") && tool.schema.properties.day.enum[1].startsWith("today"));
  assert.equal("money" in tool.schema.properties, false);
});

test("a hand-drawn map cannot acquire another map's name or powers in a chat summary", () => {
  const person = carlos({ facts: [{ of: "Explorer’s Map", by: "Ana Ruiz", kind: "owner", is: "It reveals hidden passages." }] });
  const remember = remembers => readTalk({ says: "The map is easy to read.", remembers }, person, "Lucho Benitez", "Did you keep the map I drew?", { date })?.remembers;
  assert.equal(remember("Lucho kept the Explorer’s Map."), "");
  assert.equal(remember("The hand-drawn map reveals hidden passages."), "");
  assert.equal(remember("Lucho liked the hand-drawn map."), "Lucho liked the hand-drawn map.");
});

test("a reader receives every word and the signature of an abbreviated card", () => {
  const person = carlos({ diary: [{ id: "card", date: "2026-07-18", title: "A card", kind: "plan",
    plan: "I write a card for Ana Ruiz saying 'Find me by the blue gate. Carlos Gomez.'", went: "done", text: "You hand the card to Ana Ruiz." }] });
  const ask = who => buildTalkRequest(person, who, "What does the card say?", { date }).systemPrompt;
  assert.match(ask("Ana Ruiz"), /Find me by the blue gate\. Carlos Gomez\./);
  assert.doesNotMatch(ask("Lucho Benitez"), /blue gate/);
});

test("the first reply in a long talk is still known after a reload", () => {
  const who = "Ana Ruiz";
  let person = carlos();
  for (let index = 0; index < 16; index += 1) {
    person = withTalk(person, { who, said: "Another?", reply: { says: "At stop " + index } }, { date });
  }
  const saved = normalizePerson(JSON.parse(JSON.stringify(person)));
  assert.deepEqual(freshAnswers(saved, who, "Where?", ["At stop 0", "At stop 16"]), ["At stop 16"]);
  const talk = (current) => current.people.find((one) => one.name === who).talk;
  assert.equal(talk(withTalkBegunAnew(saved, who)).length, 0);
  const next = withTalk(saved, { who, said: "Hello", reply: { says: "A new day!" } }, { date: "2026-07-20" });
  assert.equal(talk(next).length, 24);
});

test("a new last line does not make the same anecdote a fresh reply", () => {
  const who = "Ana Ruiz";
  const story = "The ticket inspector chased my little brother through six carriages before he noticed the season pass sewn onto his hat.";
  const player = "I borrowed the little green bicycle from the shop on the corner and rode to the fair before lunch.";
  const when = "Meet me at the station at six on Saturday.";
  const person = carlos({ people: [{ name: who, talk: [
    { date, me: true, text: player }, { date, text: "Remember? " + story + " What a day!" }, { date, text: when + " Bring a coat." },
  ] }] });
  const again = "Oh, listen. " + story.toUpperCase().replace("CARRIAGES", "CARRIAGES,") + " It still makes me laugh.";
  const news = "The ticket inspector just called. My brother left his hat on the train again.";
  const reminder = when + " My brother will be there too.";
  assert.deepEqual(freshAnswers(person, who, "What happened?", [again, news, reminder]), [news, reminder]);
  assert.equal(repeatedAnswer(person.people[0], player + " Was that you?"), false);
});

test("a full reply survives saving, reloading and the next conversation", () => {
  const person = carlos(), who = "Ana Ruiz", said = "Which train?";
  const last = "I promised to meet you at the station.";
  const full = "The train leaves at noon. ".repeat(25) + "Be on time! " + last;
  assert.equal(full.length, 700);
  const save = (words) => {
    const reply = readTalk({ says: readSaid(words, person, who) }, person, who, said, { date });
    const saved = withTalk(person, { who, said, reply, sum: 0 }, { date });
    const back = normalizePerson(JSON.parse(JSON.stringify(saved)));
    assert.equal(back.people[0].talk.at(-1).text, reply.says);
    assert.ok(buildSaidRequest(back, who, "And then?", { date }).turns.some(line => line.text === reply.says));
    return reply.says;
  };
  assert.equal(save(full), full);
  assert.equal(save(full + " More words."), full);
  const end = "I can meet you. ".repeat(40).trim();
  assert.equal(save(end + " " + "very ".repeat(20)), end);
});

test("only fresh speech can be selected, including at the saved message length", () => {
  const who = "Ana Ruiz";
  const line = "You know I take the early train.";
  const long = "x".repeat(600);
  const person = carlos({ people: [{ name: who, talk: [
    { date: "2026-07-12", me: false, text: line }, { date, me: true, text: "When?" },
    { date, me: false, text: long },
  ] }] });
  assert.deepEqual(freshAnswers(person, who, "And now?", [line, line.toUpperCase(), long + " changed"]), []);
  assert.deepEqual(freshAnswers(person, who, "And now?", [line, "At ten.", "At ten!", "When?"]), ["At ten.", "When?"]);
  assert.equal(repeatedAnswer(person.people[0], line), true);
  const request = buildSaidRequest(person, who, "And now?", { date });
  assert.match(request.turns[0].text, /12 July/);
  assert.match(request.turns[1].text, /Today, .*19 July/);
});

test("both sides of a declined favour are marked and undo restores only removed meeting notes", () => {
  const who = "Ana Ruiz";
  const note = { id: "a", kind: "promise", by: who, to: "Carlos Gomez", of: "meet every Sunday", is: "The River Walk" };
  const item = { id: "b", kind: "owner", by: who, of: "boots", is: "At home" };
  const old = withMeeting(carlos({ facts: [note, item] }), who, { meeting: "River Walk", weekday: "Sunday" });
  const talk = (person, said, form) => withTalk(person, { who, said, reply: readTalk(answer(form), person, who, said, { date }) }, { date });
  const no = talk(old, "Can I borrow them?", { answer: "says no", says: "No, I need them." });
  assert.deepEqual(no.people[0].talk.map((line) => line.declined), [true, true]);
  const moved = talk(no, "Monday?", { which: "River Walk", weekday: "Monday", settled: "they agree to meet every week or change their weekly meeting" });
  assert.deepEqual(moved.facts.map((f) => f.id), ["b"]);
  // (Whoever gives it up has given it up, whatever the other says to it.)
  const left = talk(moved, "I won't come any more.", { answer: "says no", settled: "nothing is settled yet", stops: "River Walk" });
  assert.equal((left.week?.hours ?? []).some((hour) => hour.meeting), false);
  assert.ok(talk(moved, "Shall we stop?", { answer: "says no", settled: "nothing is settled yet", stops: "" }).week.hours.some((hour) => hour.meeting));
  const closed = talk(moved, "End it?", { which: "River Walk", settled: "they agree to end a weekly meeting" });
  assert.deepEqual(closed.facts.map((f) => f.id), ["b"]);
  const restored = withTalkBegunAnew(normalizePerson(closed), who);
  assert.deepEqual(restored.facts.find((f) => f.id === "a"), old.facts[0]);
  assert.equal(restored.facts.length, 2);
  assert.deepEqual(restored.week.hours[0].days, [0]);
});

test("a meeting has one identity across punctuation, articles, moves, reload and cancellation", () => {
  const who = "Ana Ruiz";
  const first = withMeeting(carlos(), who, { meeting: "The River Walk", weekday: "Monday", where: "Park" });
  const step = (person, form) => {
    const reply = readTalk(answer({ settled: "they agree to meet every week or change their weekly meeting", ...form }), person, who, "Shall we?", { date });
    return withTalk(person, { who, said: "Shall we?", reply }, { date });
  };
  const moved = step(first, { meeting: "RIVER-WALK!", which: "none", weekday: "Sunday" });
  assert.deepEqual(meetingsWith(moved, who).map((hour) => [hour.id, hour.meeting, hour.days, hour.where]), [["m1", "The River Walk", [0], "Park"]]);
  const both = withMeeting(moved, "Lucho Benitez", { meeting: "River Walk", weekday: "Friday" });
  const legacy = normalizePerson({ ...both, week: { hours: [...first.week.hours, ...both.week.hours] } });
  assert.equal(legacy.week.hours.length, 2);
  assert.deepEqual(meetingsWith(legacy, who)[0].days, [0]);
  const ended = step(legacy, { which: "‘river WALK’", settled: "they agree to end a weekly meeting" });
  assert.deepEqual(ended.week.hours.map((hour) => hour.with), ["Lucho Benitez"]);
});

const clubTalk = (person, said, fields) => {
  const who = "Lucho Benitez";
  const reply = readTalk(answer({ settled: "they agree to meet every week or change their weekly meeting",
    says: "Yes, that works for me.", part: "afternoon", ...fields }), person, who, said, { date });
  return normalizePerson(JSON.parse(JSON.stringify(withTalk(person, { who, said, reply }, { date }))));
};

test("an explicitly named group keeps its title after a move, even with the old venue in both reader answers", () => {
  const who = "Lucho Benitez";
  const first = clubTalk(carlos(), "Can we draw every Wednesday afternoon by the bench outside the shop? Let’s call it the Robin Club. I’ll bring a notebook.",
    { meeting: "Robin Club at the bench", weekday: "Wednesday", where: "bench outside the shop", activity: "drawing together" });
  const [club] = meetingsWith(first, who);
  assert.equal(club.meeting, "Robin Club");
  assert.deepEqual(meetingsIn(first, "2016-01-01", 39, 10).map(entry => entry.date),
    ["2016-01-06", "2016-01-13", "2016-01-20", "2016-01-27", "2016-02-03"]);
  const moved = clubTalk(first, "Can we move our weekly Robin Club to Friday afternoons by the bakery entrance instead?",
    { which: "Robin Club at the bench", meeting: "Robin Club at the bench", weekday: "Friday", where: "the bakery entrance" });
  assert.deepEqual(meetingsWith(moved, who), [{ ...club, where: "the bakery entrance", days: [5] }]);
  const scenes = layDays(moved, [], { from: "2016-02-09", days: 50, count: 21 }).filter(event => event.week === club.id);
  assert.deepEqual(scenes.map(event => event.date), ["2016-02-12", "2016-02-19", "2016-02-26", "2016-03-04", "2016-03-11", "2016-03-18", "2016-03-25"]);
  for (const page of scenes) {
    assert.match(page.told, /Robin Club/);
    assert.match(page.told, /bakery entrance/);
    assert.doesNotMatch(page.told, /bench|shop/);
  }
});

test("a title containing a place survives a move, and only an explicit rename changes the chosen club", () => {
  const who = "Lucho Benitez";
  const first = clubTalk(carlos(), "Let’s call it “Music at the Mill”. Every Wednesday at the mill?", {
    meeting: "Music", where: "the mill", weekday: "Wednesday", activity: "practice" });
  const both = clubTalk(first, "Let’s call this club the Sketch Circle. Sunday mornings by the river?", {
    meeting: "Sketch Circle by the river", which: "Music at the Mill", where: "the river", weekday: "Sunday", activity: "drawing" });
  assert.deepEqual(meetingsWith(both, who).map(hour => hour.meeting), ["Music at the Mill", "Sketch Circle"]);
  const moved = clubTalk(both, "Move Music at the Mill to the cafe on Friday?", {
    meeting: "Music at the cafe", which: "Sketch Circle", weekday: "Friday", where: "the cafe" });
  assert.deepEqual(meetingsWith(moved, who).map(hour => [hour.id, hour.meeting, hour.where]),
    [["m2", "Sketch Circle", "the river"], ["m1", "Music at the Mill", "the cafe"]]);
  const renamed = clubTalk(moved, "Can we rename Music at the Mill to “Friday’s Tunes”?", {
    meeting: "Music at the Mill", which: "Music at the Mill" });
  const [other, music] = meetingsWith(renamed, who);
  assert.deepEqual(music, { ...meetingsWith(moved, who)[1], meeting: "Friday’s Tunes" });
  assert.deepEqual(other, meetingsWith(moved, who)[0]);
  const conflict = clubTalk(renamed, "Can we rename Friday’s Tunes to Sketch Circle?", {
    which: "Friday’s Tunes", meeting: "Sketch Circle" });
  assert.deepEqual(meetingsWith(conflict, who), meetingsWith(renamed, who));
});

test("changing only the order of two saved meetings is still an unchanged yes", () => {
  const who = "Ana Ruiz";
  const first = withMeeting(carlos(), who, { meeting: "Walk", weekday: "Sunday" });
  const both = withMeeting(first, who, { meeting: "Coffee", weekday: "Friday" });
  const log = [];
  logUnchangedYes({ answer: "says yes" }, who, both, { ...both, week: { ...both.week, hours: [...both.week.hours].reverse() } }, (...args) => log.push(args));
  assert.equal(log.length, 1);
});

test("an empty qualified answer gets a calendar check without treating counteroffers as agreements", async () => {
  const person = carlos(), who = "Ana Ruiz", said = "Every Saturday evening at the park for a walk?", replied = "Saturday is fine, but bring a coat.";
  const request = buildTalkRequest(person, who, said, { date, replied });
  const about = { person, who, said, replied };
  const form = { answer: "says yes on a condition", settled: "nothing is settled yet" };
  const check = (value, first = form) => checkQualifiedWeek(first, request, about, async ({ tool, userMessage }) => {
    assert.ok(userMessage.includes(replied));
    const choices = tool.schema.properties.decision.enum;
    return { decision: choices[2], proposed: "Every Saturday evening", accepted: "Saturday is fine", meeting: "Park walk", weekday: "Saturday", part: "evening", where: "the park", ...value };
  });
  for (const invalid of [{ decision: "asks for a different day or time" }, { proposed: "Every Friday" }, { accepted: "Yes, I'll go." }, { weekday: "none" }]) {
    assert.equal(await check(invalid), form);
  }
  const ambiguous = { ...about, replied: "We could meet then if you finish early." };
  const vague = await checkQualifiedWeek(form, request, ambiguous, async ({ tool }) => ({
    decision: tool.schema.properties.decision.enum[2], proposed: "Every Saturday evening", accepted: "We could meet then",
    meeting: "Park walk", weekday: "Saturday",
  }));
  assert.equal(vague, form);
  assert.equal((await check({ accepted: replied + " More..." })).weekday, "Saturday");
  const conflict = { ...form, settled: answer().settled, day: "no day was named", meeting: "Park walk", weekday: "Saturday" };
  assert.equal((await check({}, conflict)).settled, (await check({})).settled);
  const once = { ...conflict, day: "Saturday 25 July" };
  assert.equal(await checkQualifiedWeek(once, request, about, assert.fail), once);
  const read = readTalk({ ...await check({}), says: replied }, person, who, said, { date });
  assert.equal(read.meeting.weekday, "Saturday");
  for (const answer of ["says no", "will think about it"]) {
    const original = { ...form, answer };
    assert.equal(await checkQualifiedWeek(original, request, about, assert.fail), original);
  }
});

test("a qualified yes with a weekday moves the meeting, a refusal or deferral leaves it alone", () => {
  const who = "Ana Ruiz";
  const person = withMeeting(carlos(), who, { meeting: "Market", weekday: "Sunday" });
  const proposed = { which: "Market", weekday: "Monday", answer: "says yes on a condition",
    settled: "they agree to meet every week or change their weekly meeting", says: "Monday works. But I need to leave early." };
  const logs = [];
  const play = (more) => {
    const form = answer({ ...proposed, ...more });
    const reply = readTalk(form, person, who, "Can we change days?", { date });
    const next = withTalk(person, { who, said: "Can we change days?", reply }, { date });
    logUnchangedYes(form, who, person, next, (...args) => logs.push(args));
    return meetingsWith(next, who).map((hour) => hour.days);
  };
  const end = { settled: "they agree to end a weekly meeting" };
  assert.deepEqual(play({}), [[1]]);
  assert.deepEqual(play(end), []);
  for (const verdict of ["says no", "will think about it"]) {
    assert.deepEqual(play({ answer: verdict }), [[0]]);
    assert.deepEqual(play({ ...end, answer: verdict }), [[0]]);
    assert.equal(readTalk(answer({ answer: verdict }), person, who, "Saturday?", { date }).agreed, undefined);
  }
  assert.equal(logs.length, 0);
  assert.deepEqual(play({ weekday: "none" }), [[0]]);
  assert.deepEqual(play({ weekday: "Sunday", answer: "says yes" }), [[0]]);
  assert.equal(logs.length, 2);
  assert.equal(logs[0][2].weekday, "none");
});

test("a weekly meeting survives a new timetable and can move, end or be taken back", () => {
  const who = "Lucho Benitez";
  const set = (person, change, on = date) => {
    const reply = readTalk(answer({ settled: "they agree to meet every week or change their weekly meeting", ...change }), person, who, "Agreed?", { date: on });
    return withTalk(person, { who, said: "Agreed?", reply }, { date: on });
  };
  const first = { weekday: "Thursday", part: "morning", meeting: "River Circle", where: "Pier 6", others: "Ana" };
  const hours = Array.from({ length: 16 }, (_, i) => ({ what: `Job ${i}`, days: [0, 1, 3], part: "morning" }));
  const agreed = set(withWeek(carlos(), hours, { date }), first);
  assert.equal(agreed.agreed.length, 0);
  assert.equal(agreed.week.hours.length, 17);
  const pages = layDays(agreed, [], { from: date, days: 21, count: 9 }).filter((one) => one.of);
  assert.deepEqual(pages.map((one) => one.date), ["2026-07-23", "2026-07-30", "2026-08-06"]);
  const dates = (nearby) => layDays(agreed, [], { from: date, days: 21, count: 9, nearby }).filter((one) => one.of).map((one) => one.date);
  assert.deepEqual(dates((one, day) => one.name === who && day < "2026-07-30"), ["2026-07-23"]);
  assert.deepEqual(dates((one, day) => one.name === who && day >= "2026-07-30"), ["2026-07-30", "2026-08-06"]);
  assert.ok(pages.every((one) => /you and Lucho Benitez call “River Circle”, with Ana: .+, at Pier 6\. You are both there/.test(one.told)));
  const lived = withDaysLived(agreed, { between: chainTold(pages.map((one) => ({ ...one, title: "A visit", text: "You both arrive." }))).between }, { from: date, to: "2026-08-09" });
  const next = normalizePerson(withWeek(lived, hours, { date: "2026-08-20", stage: "new" }));
  assert.equal(meetingsWith(next, who)[0].last, "2026-08-06");
  const moved = set(next, { which: first.meeting, weekday: "Monday" }, "2026-08-20");
  assert.deepEqual(meetingsWith(moved, who).map((one) => [one.where, one.days]), [["Pier 6", [1]]]);
  assert.match(buildTalkRequest(moved, who, "When?", { date }).systemPrompt, /River Circle every Monday/);
  assert.doesNotMatch(buildTalkRequest(moved, "Ana Ruiz", "When?", { date }).systemPrompt, /River Circle/);
  assert.deepEqual(meetingsWith(withTalkBegunAnew(moved, who), who), meetingsWith(next, who));
  const end = { which: first.meeting, settled: "they agree to end a weekly meeting" };
  assert.equal(meetingsWith(set(moved, end), who).length, 0);
  const ended = set(moved, end, "2026-08-21");
  const other = withMeeting(ended, "Ana Ruiz", { meeting: "Rowing", weekday: "Monday" });
  const restored = withTalkBegunAnew(other, who);
  assert.notEqual(meetingsWith(restored, who)[0].id, meetingsWith(restored, "Ana Ruiz")[0].id);
  assert.equal(meetingsWith(set(moved, { ...end, answer: "says no" }), who).length, 1);
  assert.equal(set(carlos(), { ...first, answer: "will think about it" }).week, undefined);
  assert.equal(set(carlos(), { ...first, weekday: "none" }).week, undefined);
  assert.equal(layDays({ ...moved, people: [] }, [], { from: date, days: 50 }).some((one) => one.of), false);
});

test("a visitor asking for information does not accept a date offered in the answer", () => {
  const who = "Lucho Benitez";
  const person = carlos();
  const [none, proposed, accepted] = buildTalkRequest(person, who, "When can I come?", { date }).tool.schema.properties.commitment.enum;
  const says = "Come by Saturday if you like.";
  const reply = (state, said, commitment, whenOffered = "Saturday") =>
    readTalk(answer({ commitment, whenOffered, says }), state, who, said, { date });
  const asked = "When can I come?";
  assert.ok(!reply(person, asked, none).agreed);
  assert.ok(!reply(person, asked, proposed).agreed);
  assert.ok(!reply(person, asked, accepted).agreed);
  assert.ok(!reply(person, asked, proposed, "").agreed);
  assert.ok(!reply(person, "Could you do Friday?", proposed, "Friday").agreed, "Saturday was not proposed");
  const after = withTalk(person, { who, said: asked, reply: reply(person, asked, none), id: "a" }, { date });
  assert.equal(after.agreed.length, 0);
  assert.deepEqual(after.people[1].memory, person.people[1].memory);
  assert.equal(after.people[1].talk.at(-1).text, says);
  assert.equal(reply(after, "Yes, I'll be there.", accepted).agreed.day, "2026-07-25");
  assert.equal(reply(person, "How about Saturday?", proposed).agreed.day, "2026-07-25");
});

test("what both agreed on is kept with its day, and comes to pass on it", () => {
  const reply = readTalk(answer(), carlos(), "Lucho Benitez", "Saturday?", { date });
  assert.deepEqual([reply.says, reply.agreed.day], ["Saturday it is.", "2026-07-25"]);
  const after = withTalk(carlos(), { who: "Lucho Benitez", said: "Saturday?", reply, id: "x" }, { date });
  assert.deepEqual([after.asks.length, after.agreed.length, after.people[1].feels, after.people[1].talk.length], [0, 1, 73, 2]);
  assert.equal(agreedDue(after, "2026-07-24").length, 0);
  assert.match(agreedPlan(agreedDue(after, "2026-07-25")[0], "25 July").text, /on 25 July, as agreed with Lucho Benitez: They look/);
  assert.equal(withDaysLived(after, {}, { from: date, to: "2026-07-26" }).agreed.length, 0);
  assert.equal(readTalk(answer({ answer: "says no" }), carlos(), "Lucho Benitez", "Saturday?", { date }).agreed, undefined, "nothing is agreed where one says no");
  assert.equal(readTalk(answer({ settled: "nothing is settled yet" }), carlos(), "Lucho Benitez", "Saturday?", { date }).agreed, undefined);
  const deed = { settled: "one of them will do or bring something", agreed: "Carlos must tell the truth first." };
  assert.equal(readTalk(answer({ ...deed, answer: "says yes on a condition" }), carlos(), "Lucho Benitez", "x", { date }).agreed, undefined, "a condition is not agreed on yet");
  assert.ok(readTalk(answer({ ...deed, answer: "says yes" }), carlos(), "Lucho Benitez", "x", { date }).agreed);
});

test("a sum changes hands only where it was named, and not beyond what they have", () => {
  const said = "Can you lend me 300,000 pesos?";
  assert.equal(talkedSum(carlos(), carlos().people[1], said), 300000);
  const money = (words, more) => { const reply = readTalk(answer({ money: words, ...more }), carlos(), "Lucho Benitez", said, { date }); return withTalk(carlos(), { who: "Lucho Benitez", said, reply, sum: reply.sum }, { date }).money.inHand; };
  assert.equal(money("Lucho Benitez hands it to Carlos Gomez now"), 1200000);
  assert.equal(money("Carlos Gomez hands it to Lucho Benitez now"), 600000);
  assert.equal(money("nothing changes hands now"), 900000);
  assert.equal(money("Lucho Benitez hands it to Carlos Gomez now", { answer: "says no" }), 900000);
  const reply = { says: "Thanks.", feels: "closer", money: "gives" };
  assert.equal(withTalk(carlos(), { who: "Ana Ruiz", said: "x", reply, sum: 5000000 }, { date }).money.inHand, 900000);
});

test("one afternoon of kind words wins nobody over, and leaves one memory", () => {
  let person = carlos();
  for (let turn = 0; turn < 8; turn += 1) person = withTalk(person, { who: "Lucho Benitez", said: "You are great.", reply: { says: "Stop it.", feels: "closer", remembers: `Praise ${turn}.` } }, { date });
  assert.equal(person.people[1].feels, 76);
  assert.deepEqual(person.people[1].memory.map((entry) => entry.text), ["They fished together.", "They talked: Praise 7."]);
  person = withTalk(person, { who: "Lucho Benitez", said: "x", reply: { says: "Hm.", feels: "closer", remembers: "More." } }, { date: "2026-07-20" });
  assert.deepEqual([person.people[1].feels, person.people[1].memory.length], [79, 3]);
});

test("the ideas are three ways to go, each once", () => {
  assert.deepEqual(Object.keys(buildLinesRequest(carlos(), "Ana Ruiz", { date }).tool.schema.properties), ["warm", "curious", "firm"]);
  assert.deepEqual(readLines({ warm: "Carlos Gomez: How are you?", curious: "Why?", firm: "Why?" }, carlos()), ["How are you?", "Why?"]);
});

test("who was shown what they asked for wants something else", () => {
  const reply = readTalk(answer({ wants: "Him to start on Monday" }), carlos(), "Lucho Benitez", "*shows him the plans*", { date });
  assert.equal(withTalk(carlos(), { who: "Lucho Benitez", said: "x", reply }, { date }).people[1].wants, "Him to start on Monday");
  assert.match(buildTalkRequest(carlos(), "Lucho Benitez", "*shows him the plans*", { date }).userMessage, /has really happened before their eyes: shows him the plans/);
});

test("on return, a conversation can use a published outcome without reading private, stale or future news", () => {
  const person = carlos();
  const who = "Ana Ruiz";
  const life = {
    cast: { ana: { name: who, gone: [{ from: "2026-07-02", to: "2026-07-18", by: "storm" }] } },
    story: [{ public: "The harbour reopened.", truth: "The captain forged a permit." },
      { public: "The expedition vanished." }, { public: "The ferry docked." }, { public: "Rescue delayed." }],
  };
  const event = (day, description) => ({ date: day, description, source: "scenario" });
  const events = [event("2026-07-01", "Rescue delayed."), event(date, "The harbour reopened."),
    event("2026-07-20", "The expedition vanished."), event(date, "Unconfirmed rumour.")];
  const published = publishedForTalk(person, who, { life, events, date });
  assert.match(published, /first day Ana Ruiz is available again/);
  for (const build of [buildSaidRequest, buildTalkRequest]) {
    const request = build(person, who, "How are you?", { date, life, published });
    assert.match(request.systemPrompt, /2026-07-19: The harbour reopened/);
    assert.doesNotMatch(request.systemPrompt, /forged|expedition vanished|ferry docked|Rescue delayed|Unconfirmed rumour/);
  }
  assert.equal(publishedForTalk(person, who, { life, date, events: [] }), "");
  const storyNow = { points: { storm: { standing: "off" } } };
  assert.doesNotMatch(publishedForTalk(person, who, { life, date, events, storyNow }), /after an absence/);
});

test("a talk remembers the whole scene, keeps the papers out of it, and tells one day from another", () => {
  const person = normalizePerson({ name: "Carlos Rivera", ready: true, money: { unit: "$", inHand: 100, usual: 800 }, people: [{ name: "Mr. Gutierrez", is: "the landlord", wants: "The rent", feels: 54, talk: [{ me: true, text: "Yes.", date: "2026-07-25" }, { me: false, text: "Let us go right now.", date: "2026-07-25" }] }],
    diary: [{ id: "a", date: "2026-08-01", kind: "people", who: "Mr. Gutierrez", title: "The Visit", lines: [{ who: "Mr. Gutierrez", says: "I have a delivery route in the neighbourhood for you." }] }] });
  const ask = (said) => buildTalkRequest(person, "Mr. Gutierrez", said, { date: "2026-08-01", papers: ["China Blocks Trade Routes"] });
  assert.match(ask("What do you mean?").systemPrompt, /delivery route in the neighbourhood/);
  assert.match(ask("How much is it?").systemPrompt, /a small flat costs about \$260 a month/);
  assert.doesNotMatch(ask("How much is it?").systemPrompt, /China/);
  assert.match(ask("What does China want?").systemPrompt, /China Blocks/);
  assert.match(ask("Hello").userMessage, /They talked on Saturday 25 July\. That is over[\s\S]*right now\.\n\n\[Now, Saturday 1 August/);
});

test("work is theirs once they have said yes to it, and may stand beside what they do", () => {
  const person = normalizePerson({ name: "Carlos Rivera", ready: true, work: "Clerk", money: { unit: "$", inHand: 100, usual: 800, pay: 580 }, people: [{ name: "Mr. Gutierrez", is: "the landlord", feels: 54 }] });
  const { work } = buildTalkRequest(person, "Mr. Gutierrez", "Hello", { date: "2026-08-01" }).tool.schema.properties;
  const read = (said) => readTalk({ says: "The route is yours.", answer: "says yes", settled: "nothing is settled yet", work: said, new_work: "Delivery route in the evenings", pay: "the same", feels: "closer" }, person, "Mr. Gutierrez", "x", { date: "2026-08-01" });
  assert.equal(read(work.enum[1]).work, undefined);
  const next = withTalk(person, { who: "Mr. Gutierrez", said: "Deal.", reply: read(work.enum[3]), sum: 0 }, { date: "2026-08-01" });
  assert.equal(next.work, "Clerk; and Delivery route in the evenings");
  assert.ok(next.money.pay > 800 && next.money.pay < 1000);
});

test("a talk that went astray is begun anew", () => {
  const person = normalizePerson({ name: "Carlos Rivera", ready: true, people: [{ name: "Mr. Gutierrez", is: "the landlord", wants: "The rent", feels: 54, talk: [{ me: false, text: "Shall we?", date: "2026-08-01" }] }] });
  const said = (who, words) => withTalk(who, { who: "Mr. Gutierrez", said: words, reply: { says: "Sign first.", feels: "colder", wants: "That he stop asking", remembers: "He asks too much.", agreed: { text: "They sign.", day: "" } }, sum: 0 }, { date: "2026-08-01" });
  const anew = withTalkBegunAnew(said(said(person, "What?"), "Why?"), "Mr. Gutierrez");
  const [one] = anew.people;
  assert.deepEqual([one.wants, one.feels, one.talk.map((line) => line.text), one.memory.length, anew.agreed.length], ["The rent", 54, ["Shall we?"], 0, 0]);
});

test("an answer told as in a novel is a deed and what is said", () => {
  const person = { name: "Mara Pohl", people: [{ name: "Pim", is: "a neighbour", feels: 50 }] };
  assert.equal(readSaid('I laughed until I cried. "Badly? You spun like a top." I pushed the jar over. "Take it.', person, "Pim"), "*laughed until I cried.* Badly? You spun like a top. *pushed the jar over.* Take it.");
  assert.equal(readSaid('*nods* He called it "a hole", and it was.', person, "Pim").includes("*nods*"), true);
});

test("an answer told as a novel is known for one", () => {
  assert.equal(isNovel('Ordering" is the wrong approach," I say, adjusting my glasses. "Magic needs precision."'), true);
  assert.equal(isNovel("*The people here are... varied,* I say, closing my book."), true);
  assert.equal(isNovel("*closes the book* The people? Varied. I say what I think, and Ron eats while he thinks. Why do you ask?"), false);
});

test("an action between two spoken replies cannot replace the answer to an invitation", () => {
  const words = '"Yes, I can meet you tonight." *I tap the desk with my pencil, pointing to the venue on the map.* "The main entrance, at six."';
  assert.equal(readSaid(words, carlos(), "Pim"), "Yes, I can meet you tonight. *tap the desk with my pencil, pointing to the venue on the map.* The main entrance, at six.");
});

test("what is said between the asterisks and told outside of them is what is said", () => {
  const person = { name: "Mara Pohl", people: [{ name: "Pim", is: "a neighbour", feels: 50 }] };
  assert.equal(readSaid("*Filch is a nuisance,* I say, my voice tight. *He has no sense of humour at all.* I tap my notebook. *And yes, I finished the map.*", person, "Pim"), "Filch is a nuisance. He has no sense of humour at all. And yes, I finished the map.");
  assert.equal(readSaid("*taps the notebook with her quill* I finished the map. The stairs are difficult.", person, "Pim"), "*taps the notebook with her quill* I finished the map. The stairs are difficult.");
});

test("whether a weekly meeting is given up is asked of the player's words alone", () => {
  const who = "Ana Ruiz";
  const person = withMeeting(carlos(), who, { meeting: "River Walk", weekday: "Sunday", where: "the park" });
  assert.equal(buildStopsRequest(carlos(), who, "I stop."), null);
  const { tool, userMessage, systemPrompt } = buildStopsRequest(person, who, "I won't come any more.");
  assert.equal(userMessage, "Carlos Gomez: I won't come any more.");
  assert.match(systemPrompt, /River Walk every Sunday/);
  const [gives, once] = tool.schema.properties.means.enum;
  assert.equal(readStops({ about: "River Walk", means: gives }, person, who), "River Walk");
  assert.equal(readStops({ about: "River Walk", means: once }, person, who), "");
  assert.equal(readStops({ about: "none of them", means: gives }, person, who), "");
  assert.equal(readStops(null, person, who), "");
  assert.match(stopsTold(person, "River Walk"), /given up “River Walk”/);
  assert.equal(stopsTold(person, ""), "");
});

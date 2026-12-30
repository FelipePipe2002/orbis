/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { actAbout, buildBornRequest, buildNewsRequest, buildPlansRequest, buildStoriesRequest, isTold, linesOf, newsFor, readBorn, readNews, readPlans, readStories, saysLater, weekdayOf } from "./personRequest.js";
import { normalizePerson, planMoney, stoppedAt, withDaysLived } from "../../runtime/person.js";

const carlos = normalizePerson({
  name: "Carlos Gomez", town: "Rosario", ready: true, work: "Electrician", money: { unit: "pesos", inHand: 1000000, pay: 1450000, usual: 1500000 },
  people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home", feels: 85 }, { name: "Sergio Paz", is: "his boss", wants: "the job done", feels: 50 }],
  plans: [{ id: "a", text: "Ask Sergio for a raise" }, { id: "b", text: "Build a rocket" }],
});
const plan = (more) => ({ depends: "Sergio", reach: "easy for them", takes: "done these days", comes: "He says yes to it.", went: "done", day: "Friday 17 July", who: "Sergio Paz", feels: "closer", wants: "", paid: "nothing", earned: "nothing", ...more });
const same = { work: "the same work", work_now: "", pay: "the same", home: "the same home", home_now: "", health: "the same", mood: "the same", met: "", met_is: "" };

test("a date knows its weekday, before and after the one it is counted from", () => {
  assert.equal(weekdayOf("2026-07-19"), "Sunday");
  assert.equal(weekdayOf("1991-09-01"), "Sunday");
});

test("the days of a week are picked by name, a season's by their date", () => {
  const week = buildPlansRequest(carlos, { country: "Argentina", from: "2026-07-15", days: 7 });
  assert.equal(week.tool.schema.properties.plan1.properties.day.enum.length, 7);
  assert.match(week.userMessage, /Sunday 19 July/);
  assert.match(buildPlansRequest(carlos, { from: "2026-07-15", days: 60 }).tool.schema.properties.plan1.properties.day.description, /between 16 July and 13 September/);
  assert.deepEqual(buildPlansRequest(carlos, { from: "2026-07-15", days: 0.25 }).tool.schema.properties.plan1.properties.day.enum, ["Wednesday 15 July"]);
  assert.doesNotMatch(week.systemPrompt, /1450000|1000000/);
});

test("what takes long is not done in a week, and what is out of reach is not done at all", () => {
  const read = readPlans({ plan1: plan({ takes: "some months" }), plan2: plan({ reach: "out of their reach", who: "nobody they know" }), after: same }, carlos, { from: "2026-07-15", days: 7 });
  assert.deepEqual(read.plans.map((one) => [one.went, one.who, one.date]), [["under way", "Sergio Paz", "2026-07-17"], ["turned down", "", "2026-07-17"]]);
  assert.equal(read.after.work, "same");
  assert.equal(readPlans({ plan1: plan({}) }, carlos, { from: "2026-07-15", days: 7 }), null, "a plan nobody judged leaves them all where they were");
});

test("what was agreed on for a day is told on that day", () => {
  const agreed = { ...carlos, plans: [{ id: "x", text: "Be there on Saturday 18 July, as agreed with Ana Ruiz: dancing", day: "2026-07-18" }] };
  const { tool } = buildPlansRequest(agreed, { from: "2026-07-15", days: 4 });
  assert.deepEqual(tool.schema.properties.plan1.properties.day.enum, ["Saturday 18 July"]);
  assert.match(tool.schema.properties.plan1.properties.comes.description, /how it goes on Saturday 18 July itself/);
  assert.equal(readPlans({ plan1: plan({ day: "Thursday 16 July" }), after: same }, agreed, { from: "2026-07-15", days: 4 }).plans[0].date, "2026-07-18");
});

test("somebody met is known by name from then on", () => {
  const read = readPlans({ plan1: plan({ who: "somebody not named above" }), plan2: plan({}), after: { ...same, met: "Lucho Benitez", met_is: "a customer" } }, carlos, { from: "2026-07-15", days: 7 });
  assert.equal(read.plans[0].who, "Lucho Benitez");
  assert.deepEqual(read.after.met, { name: "Lucho Benitez", is: "a customer" });
});

test("a settled absence overrides a named request, but permits care and a later meeting", () => {
  const life = { cast: { boss: { name: "Sergio Paz", aliases: ["Sergio"], gone: [{ from: "2026-07-16", to: "2026-07-18", by: "accident" }] } } };
  const storyNow = { points: { accident: { standing: "done" } } };
  const context = { from: "2026-07-15", days: 7, life, storyNow };
  const person = { ...carlos, plans: [
    { id: "a", text: "Ask Sergio for a raise", day: "2026-07-16" },
    { id: "b", text: "Visit Sergio's bedside quietly", day: "2026-07-17" },
    { id: "c", text: "Check in with Sergio", day: "2026-07-20" },
  ] };
  const request = buildPlansRequest(person, context);
  assert.match(request.systemPrompt, /unable to act or answer: Sergio Paz/);
  const before = { ...context, asOf: "2026-07-16", storyNow: { open: "accident", points: {} } };
  assert.doesNotMatch(buildPlansRequest(person, before).systemPrompt, /unable to act or answer/);
  assert.ok(buildPlansRequest(person, before).tool.schema.properties.plan1.properties.who.enum.includes("Sergio Paz"));
  const choices = request.tool.schema.properties;
  assert.ok(!choices.plan1.properties.who.enum.includes("Sergio Paz"));
  assert.ok(choices.plan3.properties.who.enum.includes("Sergio Paz"));
  const care = "You sit beside Sergio and read the paper. He lies still.";
  const answer = { plan1: plan({ comes: "Sergio agrees to the raise.", wants: "Meet tomorrow." }),
    plan2: plan({ comes: care }), plan3: plan({ comes: "Sergio nods and smiles." }), after: same };
  const [asked, visit, back] = readPlans(answer, person, context).plans;
  assert.deepEqual([asked.who, asked.feels, asked.wants], ["", "the same", ""]);
  assert.doesNotMatch(asked.comes, /agrees/);
  assert.deepEqual([visit.who, visit.comes, visit.went], ["", care, "done"]);
  assert.deepEqual([back.who, back.comes], ["Sergio Paz", answer.plan3.comes]);
  for (const updated of [{ points: {} }, { points: { accident: { standing: "off" } } },
    { points: { accident: { standing: "done", how: "The driver stopped in time." } } }]) {
    const changed = { ...context, storyNow: updated };
    assert.doesNotMatch(buildPlansRequest(person, changed).systemPrompt, /unable to act or answer/);
    assert.equal(readPlans(answer, person, changed).plans[0].who, "Sergio Paz");
  }
});

test("a second actor out of reach cannot intervene in a plan or become a new contact", () => {
  const life = { cast: { cat: { name: "Mrs Banks", animal: true, gone: [{ from: "2026-07-14", to: "2026-09-01" }] } } };
  const context = { from: "2026-07-15", days: 7, life };
  const person = { ...carlos, plans: [{ id: "map", text: "Show the map at work." }] };
  const answer = { plan1: plan({ comes: "Sergio knocks the map off the desk where Mrs. Banks begins to bat it away." }),
    after: { ...same, met: "Mrs Banks", met_is: "the office cat" } };
  const judged = readPlans(answer, person, context);
  assert.equal(judged.plans[0].who, "Sergio Paz");
  assert.match(judged.plans[0].comes, /knocks the map/);
  assert.doesNotMatch(judged.plans[0].comes, /Banks/);
  assert.equal(judged.after.met, undefined);
  assert.doesNotMatch(buildPlansRequest(person, context).systemPrompt, /Mrs Banks/);
  const together = { ...person, company: { with: ["Mrs Banks"] } };
  assert.equal(readPlans(answer, together, context).plans[0].comes, answer.plan1.comes);
});

test("a birth keeps the town the player gave and turns feelings into points", () => {
  const request = buildBornRequest(carlos, { country: "Argentina", date: "2026-07-15" });
  assert.match(request.userMessage, /Lives in: Rosario/);
  const born = readBorn({ age: 34, work: "Electrician", town: "Villa Ballester", lives: "A flat", trouble: "Rent", pay: "about the average wage", home_costs: "half of the pay", savings: "in debt", people: [{ name: "Ana Ruiz", is: "his wife", wants: "a home", feels: "loves or trusts them" }, { name: "Carlos", is: "himself" }] }, carlos);
  assert.deepEqual([born.town, born.people.length, born.people[0].feels], ["Rosario", 1, 85]);
  assert.equal(readBorn({ work: "", people: [] }, carlos), null);
});

test("a short family roster stays small despite an anecdote and hopes of meeting friends", () => {
  const player = { name: "Iris Bell", about: "I am a girl. I live with Mum and Dad. I once helped a younger boy past some bullies. I hope to make friends at college." };
  const { tool, systemPrompt } = buildBornRequest(player);
  const { people } = tool.schema.properties;
  assert.equal(people.minItems, 0);
  assert.equal(people.maxItems, 8);
  assert.match(people.description, /past encounters/);
  assert.match(systemPrompt, /pronouns/);
  assert.doesNotMatch(people.items.properties.is.description, /his wife|her foreman/);
  const [current, group, passing, future] = people.items.properties.contact.enum;
  const roster = [
    { first_name: "Mum", is: "mother", contact: current },
    { first_name: "Dad", is: "father", contact: current },
    { first_name: "younger boy", contact: passing },
    { first_name: "bullies", contact: group },
    { first_name: "friends", contact: future },
    { first_name: "Kit", family_name: "Hahn", contact: future },
  ];
  const born = readBorn({ work: "Student", people: roster }, player);
  assert.deepEqual(born.people.map(one => [one.name, one.is]), [["Mum", "mother"], ["Dad", "father"]]);
  assert(!born.people.some(one => "contact" in one));
});

test("a connected newcomer may have no contacts yet, and a missing list still signals a broken reply", () => {
  const player = { name: "Sam", about: "I moved here today and want to meet people." };
  assert.deepEqual(readBorn({ work: "Baker", people: [] }, player).people, []);
  assert.deepEqual(readBorn({ work: "Baker", people: [{ name: "Unknown" }] }, player).people, []);
  assert.equal(readBorn({ work: "Baker" }, player), null);
  const { contact, kind } = buildBornRequest(player).tool.schema.properties.people.items.properties;
  const animal = { first_name: "Stranger", kind: kind.enum[1], contact: contact.enum[0], species: "mountain fox", is: "companion" };
  assert.equal(readBorn({ work: "Baker", people: [animal] }, player).people[0].name, "Stranger");
});

test("reloading a past turn filters the headlines before picking the most recent ones", async () => {
  const { publishedByDay } = await import("./personRequest.js");
  const day = "2025-11-03";
  const events = ["harbour", "story-open", "story-a", "story-b", "story-c", "story-d"].map(id => ({ id, date: day }));
  events.push({ id: "future", date: "2027-07-30" }, { id: "undated" });
  const storyNow = { open: "open", points: { a: { standing: "off" }, b: { standing: "done", observation: "unresolved" }, c: { standing: "done" } } };
  assert.deepEqual(publishedByDay(events, day, storyNow).map(e => e.id), ["harbour", "story-c"]);
});

test("news of their own country is asked about first, and the nearest of what reaches them is kept", () => {
  const events = Array.from({ length: 14 }, (_, index) => ({ title: index === 2 ? "Argentina raises tariffs" : `Event ${index}`, description: "", date: "2026-07-16" }));
  const asked = newsFor(events, { country: "Argentina", since: "2026-07-15" });
  assert.equal(asked.length, 9);
  assert.ok(asked.some((event) => event.title.startsWith("Argentina")));
  assert.equal(newsFor(events, { since: "2026-07-20" }).length, 0);
  assert.equal(Object.keys(buildNewsRequest(carlos, asked).tool.schema.properties).length, 9);
  const answer = { news1: "through the town they live in", news2: "not at all", news3: "through their own work" };
  assert.deepEqual(readNews(answer, asked, { days: 7 }).map((entry) => entry.event), [asked[2]]);
  assert.equal(readNews(answer, asked, { days: 30 }).length, 2);
});

test("a plan without a story keeps the referee's words, and a question is only what was said", () => {
  const period = { plans: [{ id: "a", text: "Ask", date: "2026-07-17", went: "done", comes: "Yes.", who: "Sergio Paz" }], acts: [{ who: "Ana Ruiz", date: "2026-07-18" }], news: [] };
  assert.deepEqual(Object.keys(buildStoriesRequest(carlos, { ...period, from: "2026-07-15", days: 7 }).tool.schema.properties), ["plan1", "act1"]);
  const read = readStories({ plan1: { title: "", story: "", ask: "Sergio asks: 'Can you start on Monday?'" } }, period);
  assert.deepEqual([read.plans[0].comes, read.plans[0].ask, read.acts.length], ["Yes.", "Can you start on Monday?", 0]);
  assert.equal(readStories({ plan1: { title: "Flowers", story: "She smiled.", ask: "Thank you, they are lovely." } }, period).plans[0].ask, "", "a thank-you waits for no answer");
});

test("good luck and the player's own word cannot be refused, bad luck can", () => {
  const ends = (plan) => { const { others, went } = buildPlansRequest({ ...carlos, plans: [{ id: "a", ...plan }] }, { from: "2026-07-15", days: 3 }).tool.schema.properties.plan1.properties; return [others.enum.includes("refuse"), went.enum.includes("turned down"), went.enum.includes("impossible")]; };
  assert.deepEqual(ends({ text: "Ask for work", luck: "with" }), [false, false, true]);
  assert.deepEqual(ends({ text: "Ask for work", luck: "even" }), [false, false, true], "neither good nor bad luck: a part of it, or a condition");
  assert.deepEqual(ends({ text: "Ask for work", luck: "against" }), [true, true, true]);
  assert.deepEqual(ends({ text: "Look for work {I find it}", luck: "against" }), [false, false, false]);
  const settled = { ...carlos, plans: [{ id: "a", text: "Look for work {I find it}" }] };
  assert.equal("reach" in buildPlansRequest(settled, { from: "2026-07-15", days: 3 }).tool.schema.properties.plan1.properties, false);
  assert.equal(readPlans({ plan1: { comes: "A firm in Tandil takes him on.", went: "under way", reach: "out of their reach", takes: "years" }, after: {} }, settled, { from: "2026-07-15", days: 3 }).plans[0].went, "done");
});

test("those who like them seldom come with a demand", () => {
  const share = (feels) => Array.from({ length: 100 }, (_, index) => actAbout(index / 100, feels)).filter((about) => /annoyed|what this person wants/.test(about)).length;
  assert.ok(share(85) < 20 && share(20) > 50);
});

test("in a scene speak only those who are there, and to a visitor nobody answers for the player", () => {
  const lines = { title: "A visit", opens: "Rain on the window.", talk: [{ who: "Ana Ruiz", says: "Sit down." }, { who: "Sergio Paz", says: "I am not here." }, { who: "Carlos Gomez", says: "I accept." }, { who: "the neighbour", says: "Good evening." }], closes: "She waits.", ask: "Will you come?", waits: "they stand there and wait for it now" };
  const read = readStories({ act1: lines }, { acts: [{ who: "Ana Ruiz", date: "2026-07-17" }] }, carlos).acts[0];
  assert.deepEqual(read.lines.map((line) => line.who), ["", "Ana Ruiz", "the neighbour", ""]);
  assert.equal(read.waits, true);
});

test("stage directions are deeds, nobody talks to themselves, and people come with something else each time", () => {
  assert.deepEqual(linesOf({ talk: [{ who: "Mateo", says: "(He tastes it.) It is good." }] }), [{ who: "Mateo", says: "*He tastes it* It is good." }]);
  const plan = { id: "a", text: "Save money", date: "2026-07-17", went: "done", comes: "Saved.", who: "" };
  const read = readStories({ plan1: { title: "The jar", opens: "A quiet kitchen.", talk: [{ who: "Carlos", says: "I saved a little." }], closes: "The lid is closed." } }, { plans: [plan] }, normalizePerson({ name: "Carlos Gomez" }));
  assert.deepEqual(read.plans[0].lines.map((line) => line.who), ["", ""]);
  const kinds = new Set(Array.from({ length: 50 }, (_, index) => actAbout(index / 50, 80)));
  for (const kind of kinds) assert.equal(Array.from({ length: 50 }, (_, index) => actAbout(index / 50, 80, kind)).includes(kind), false);
});

test("a page may be told, and what was said that counts stands in it", () => {
  const plan = { id: "a", text: "Test the rig", date: "2026-07-17", went: "done", comes: "It holds.", who: "Nico Hale", told: true };
  const person = normalizePerson({ name: "Carlos Gomez", people: [{ name: "Nico Hale", is: "his boss" }] });
  const { properties } = buildStoriesRequest(person, { plans: [plan, { ...plan, who: "" }], acts: [{ who: "Nico Hale", date: "2026-07-18", told: false }], from: "2026-07-15", days: 3 }).tool.schema;
  assert.deepEqual(["story" in properties.plan1.properties, "talk" in properties.plan1.properties, "line" in properties.plan2.properties, "talk" in properties.act1.properties], [true, false, false, true]);
  const told = (story) => readStories({ plan1: { title: "The rig", line: "The file works", by: "Nico Hale", story, ask: 'Nico Hale asks, "Are we going again?"' } }, { plans: [plan] }, person).plans[0];
  assert.equal(told("The wind drops at four.").story, 'The wind drops at four. "The file works." — Nico Hale');
  assert.equal(told('Nico nods. "The file works."').story, 'Nico nods. "The file works."');
  assert.equal(told("x").ask, "Are we going again?");
  assert.ok(isTold({ alone: true }, 0.99) && isTold({ days: 30 }, 0.7) && !isTold({ visit: true }, 0.5));
});

test("what somebody comes for today is not what they want in life", () => {
  const acts = [{ who: "Nico Hale", date: "2026-07-18" }];
  const wants = (value) => readStories({ act1: { title: "A gift", talk: [{ who: "Nico Hale", says: "For you." }], wants: value } }, { acts }, normalizePerson({ name: "Carlos Gomez", people: [{ name: "Nico Hale", is: "his boss" }] })).acts[0].wants;
  assert.deepEqual([wants("a present, thanks, good news"), wants("The file finished by Friday")], ["", "The file finished by Friday"]);
});

test("what is told of somebody is not put in their mouth", () => {
  const lines = linesOf({ scene: [{ who: "Draco Malfoy", does: "leans in", says: "Malfoy sees the gap closing and pushes his broom harder." }, { who: "Draco Malfoy", does: "", says: "Malfoy never loses, and you know it." }, { who: "Draco Malfoy", does: "", says: "Draco. Remember the name." }] });
  assert.deepEqual(lines.map((line) => line.who), ["", "Draco Malfoy", "Draco Malfoy"]);
});

test("under their own name it is not said again who does it", () => {
  const does = (who, value) => linesOf({ scene: [{ who, does: value, says: "Come on." }] })[0].says;
  assert.equal(does("Harry Potter", "Harry stops, panting, and points back."), "*stops, panting, and points back* Come on.");
  assert.equal(does("Harry Potter", "He turns and runs."), "*turns and runs* Come on.");
  assert.equal(does("Severus Snape", "Professor Snape points at the door"), "*points at the door* Come on.");
  assert.equal(does("Harry Potter", "Ron holds him back"), "*Ron holds him back* Come on.");
});

test("a plan is not read aloud by the one who has it", () => {
  const nell = { name: "Nell Harker", people: [{ name: "Mary Harker" }] };
  const plan = { id: "a", text: "I write to Mum that I cannot come home in December, and ask what she wants for Christmas", who: "Mary Harker" };
  const read = readStories({ plan1: { title: "Home", opens: "The fire crackles.", talk: [{ who: "Nell Harker", says: "I cannot come home in December, and ask what she wants for Christmas." }, { who: "Nell Harker", says: "Dear Mum, they keep us here until the snow." }, { who: "Mary Harker", says: "Keep safe, my dear." }], closes: "The owl leaves." } }, { plans: [plan] }, nell);
  assert.deepEqual(read.plans[0].lines.map((line) => line.says), ["The fire crackles.", "Dear Mum, they keep us here until the snow.", "Keep safe, my dear.", "The owl leaves."]);
});

test("where a plan becomes a matter of life and death, it stops there and is theirs to act in", () => {
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [], plans: [{ id: "a", text: "I practise on the beach with my brother" }] });
  const { tool, systemPrompt } = buildPlansRequest(nell, { days: 45, from: "1992-06-29" });
  const { grave, turns } = tool.schema.properties.plan1.properties;
  assert.equal(grave.enum.length, 2);
  assert.ok(turns, "nor is a match they play in told without them");
  assert.match(systemPrompt, /bad luck is as large as the thing itself/);
  const read = (value) => readPlans({ plan1: { comes: "A wave takes him.", went: "turned down", grave: value, day: "3 July" }, after: {} }, nell, { from: "1992-06-29", days: 45 }).plans[0];
  assert.deepEqual([read(grave.enum[1]).hangs, read(grave.enum[1]).grave, read(grave.enum[0]).hangs], [true, true, undefined]);
  const story = buildStoriesRequest(nell, { plans: [{ ...read(grave.enum[1]), text: "I practise" }], days: 45, from: "1992-06-29" });
  assert.match(story.userMessage, /has not happened yet: it is about to/);
});

test("a first lesson in a longer course can continue, but a danger or a decisive trial waits", () => {
  const pupil = { ...carlos, plans: [{ id: "a", text: "I learn how to solder." }] };
  const span = { from: "2026-07-15", days: 14 };
  const { grave, turns, lasts } = buildPlansRequest(pupil, span).tool.schema.properties.plan1.properties;
  const read = (extra) => readPlans({ plan1: plan({
    times: 1, turns: turns.enum[1], lasts: lasts.enum[1], takes: "some weeks", went: "under way",
    begins: "He shows me how to heat the iron safely.", ...extra,
  }), after: same }, pupil, span).plans[0];
  assert.equal(read({}).hangs, undefined);
  assert.ok(read({}).begins);
  assert.equal(read({ grave: grave.enum[1] }).hangs, true);
  assert.equal(read({ lasts: lasts.enum[0] }).hangs, true);
  assert.equal(read({ went: "turned down" }).hangs, true);
});

test("a single lesson can finish without a pause unless it becomes dangerous or a scheduled test", () => {
  const actor = { ...carlos, plans: [{ ...carlos.plans[0], text: "I learn a new stitch.", trains: true }] };
  const context = { from: "2026-07-15", days: 14, attend: [{ id: "test", date: "2026-07-17", title: "The guild test", where: "Guild hall" }] };
  const { turns, grave, is_at: at } = buildPlansRequest(actor, context).tool.schema.properties.plan1.properties;
  const read = (more, change) => readPlans({ plan1: plan({ turns: turns.enum[1], times: 1, ...more }), after: same },
    { ...actor, plans: [{ ...actor.plans[0], ...change }] }, context).plans[0];
  assert.equal(read({}).hangs, undefined);
  assert.equal(read({ grave: grave.enum[1] }).hangs, true);
  assert.equal(read({ is_at: at.enum[1] }).hangs, true);
  assert.equal(read({}, { tried: true }).hangs, true);
});

test("in a month, a trial they set out for stops there; what is done every week does not", () => {
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [], plans: [{ id: "a", text: "I try out as keeper" }] });
  const attend = [{ id: "trials", title: "Trials", date: "1992-09-12", where: "the pitch" }];
  const { is_at: at, turns } = buildPlansRequest(nell, { days: 32, from: "1992-08-13", attend }).tool.schema.properties.plan1.properties;
  const read = (value, times = 1) => readPlans({ plan1: { comes: "She keeps.", went: "done", times, is_at: value, turns: turns.enum[1], day: "12 September" }, after: {} }, nell, { attend, from: "1992-08-13", days: 32 }).plans[0];
  assert.deepEqual([read(at.enum[1]).at, read(at.enum[1]).hangs, read(at.enum[0]).at, read(at.enum[1], 5).hangs], ["trials", true, undefined, undefined]);
  // (With somebody else, and about something else, it is not told there.)
  const with_ = (text, who = []) => { const one = { ...nell, people: [{ name: "Filius Flitwick", is: "a teacher" }], plans: [{ id: "a", text }] }; return readPlans({ plan1: { comes: "x", went: "done", times: 1, is_at: at.enum[1], turns: turns.enum[1], day: "12 September" }, after: {} }, one, { attend: [{ ...attend[0], who }], from: "1992-08-13", days: 32 }).plans[0].at; };
  assert.deepEqual([with_("I bring my broken knight to Flitwick"), with_("I ask Flitwick to come to the trials"), with_("I go with Flitwick", ["Filius Flitwick"])], [undefined, "trials", "trials"]);
});

test("a personal action on a scheduled journey belongs to that journey, with its real transport", () => {
  const journey = { id: "trip", title: "The crossing", date: "2026-07-17", where: "Queen’s Quay and the North Star",
    seen: "Families wave as the ferry takes on bicycles. The upper deck is full.", truth: "The captain is an impostor." };
  const context = { from: "2026-07-15", days: 2, attend: [journey, { ...journey, id: "arrival", title: "Dinner", where: "The Old Lodge" }] };
  const actor = { ...carlos, plans: [{ id: "trip-plan", text: "I go to Queen's Quay with Ana. I help the children with their bicycles and offer them a seat." }] };
  const request = buildPlansRequest(actor, context);
  const at = request.tool.schema.properties.plan1.properties.is_at;
  assert.match(request.userMessage, /Queen’s Quay and the North Star.*ferry/);
  assert(!request.userMessage.includes(journey.truth));
  assert.match(request.systemPrompt, /route, transport/);
  const result = extra => readPlans({ plan1: plan({ is_at: at.enum[0], ...extra }), after: same }, actor, context).plans[0];
  assert.equal(result({}).at, journey.id);
  assert.equal(result({ day: "Thursday 16 July" }).at, undefined);
  assert.equal(result({ day: "unknown" }).at, undefined);
  assert.equal(result({ times: 3 }).at, undefined);
  assert.equal(result({ is_at: at.enum[1] }).at, journey.id);
  assert.equal(result({}).date, journey.date);
  assert.equal(readPlans({ plan1: plan({ is_at: at.enum[0] }), after: same }, actor, { ...context, attend: [] }).plans[0].at, undefined);
  assert.equal(readPlans({ plan1: plan({ is_at: at.enum[0] }), after: same }, actor,
    { ...context, attend: [journey, { ...journey, id: "another", title: "The return trip" }] }).plans[0].at, undefined);
  const both = { ...actor, plans: [...actor.plans, { id: "b", text: "I board the North Star for the crossing." }] };
  const readBoth = is_at => readPlans({ plan1: plan({ is_at: at.enum[0] }), plan2: plan({ is_at }), after: same }, both, context).plans;
  assert.deepEqual(readBoth(at.enum[1]).map(item => item.at), [undefined, journey.id]);
  assert.deepEqual(readBoth(at.enum[0]).map(item => item.at), [journey.id, undefined]);
  const shared = readPlans({ plan1: plan({ is_at: at.enum[1] }), plan2: plan({ is_at: at.enum[1] }), after: same }, both, context);
  assert.deepEqual(shared.plans.map(item => item.at), [journey.id, undefined]);
  const written = withDaysLived(both, shared, { from: context.from, to: journey.date });
  assert.ok(written.diary.some(entry => entry.plan === both.plans[1].text));
});

test("the same place alone, a refusal, and a separate purpose do not put an action on the event page", () => {
  const event = { id: "show", date: "2026-07-17", title: "The concert", where: "the park and North Plaza", seen: "The musicians greet the crowd." };
  const context = { from: "2026-07-15", days: 2, attend: [event] };
  const [none, concert] = buildPlansRequest(carlos, context).tool.schema.properties.plan1.properties.is_at.enum;
  const read = (text, extra = {}, is_at = none) => readPlans({ plan1: plan({ is_at }), after: same },
    { ...carlos, plans: [{ id: "a", text, ...extra }] }, context).plans[0];
  assert.equal(read("I watch the concert at North Plaza.").at, event.id);
  assert.equal(read("I watch the concert at North Plaza.", { day: "2026-07-16" }).at, undefined);
  assert.equal(read("I'm not going to the concert at North Plaza.", {}, concert).at, undefined);
  assert.equal(read("I avoid the concert at North Plaza.", {}, concert).at, undefined);
  assert.equal(read("I go to the concert at North Plaza but avoid the crowd.", {}, concert).at, event.id);
  for (const action of [
    "I go to the park with my own musicians.", "I meet Ana at North Plaza to return the keys.",
    "I repair the musicians' van at North Plaza.", "I go to North Plaza to repair the musicians' van.",
    "I go to North Plaza to buy a book before the concert.", "I don't go to the concert at North Plaza.",
    "I skip the concert at North Plaza.", "I visit the concert at North Plaza Eastside.",
  ]) assert.equal(read(action).at, undefined, action);
});

test("a scheduled event cannot absorb a payment, a series of visits or an ongoing project", () => {
  const event = { id: "show", date: "2026-07-17", title: "The concert", where: "North Plaza", seen: "The musicians greet the crowd." };
  const context = { from: "2026-07-15", days: 2, attend: [event] };
  const actor = { ...carlos, plans: [{ id: "a", text: "I pay the musicians 100 pesos at North Plaza to repair their van." }] };
  const { is_at, sum, lasts } = buildPlansRequest(actor, context).tool.schema.properties.plan1.properties;
  for (const label of is_at.enum) {
    const read = (more, change) => readPlans({ plan1: plan({ is_at: label, ...more }), after: same },
      { ...actor, plans: [{ ...actor.plans[0], ...change }] }, context).plans[0];
    const payment = read({ sum: sum.enum[0] });
    assert.equal(payment.named, "pays");
    assert.equal(planMoney(actor.money, payment), -100);
    const visit = { text: "I go to the concert at North Plaza." };
    assert.ok(planMoney(actor.money, read({ paid: "pocket money" }, visit)) < 0);
    assert.ok(planMoney(actor.money, read({ earned: "a day of pay" }, visit)) > 0);
    assert.equal(read({ times: 2 }, visit).at, undefined);
    assert.equal(read({ lasts: lasts.enum[1] }, visit).at, undefined);
    assert.equal(read({ went: "under way" }, visit).at, undefined);
    assert.equal(read({}, { ...visit, pursuit: true }).at, undefined);
  }
});

test("a told page is up to the words, the words, and what is done on them", () => {
  const plan = { id: "a", text: "I ask for the job", date: "2026-07-17", went: "done", comes: "Yes.", who: "Sergio Paz", told: true };
  const read = (more) => readStories({ plan1: { title: "The job", story: "He wipes his hands.", by: "Sergio Paz", line: "“Monday, then.”", then: "He goes back to the oven.", ...more } }, { plans: [plan] }, carlos).plans[0];
  assert.deepEqual(read().lines, [{ who: "", says: "He wipes his hands." }, { who: "Sergio Paz", says: "Monday, then." }, { who: "", says: "He goes back to the oven." }]);
  assert.equal(read().story, "");
  assert.equal(read({ by: "somebody else who is there" }).lines[1].says, "“Monday, then.”");
});

test("a plan for a day that comes after these is kept, and nobody's question ends a month that was to pass", () => {
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [], plans: [{ id: "a", text: "On Halloween I go to the party" }] });
  const { when } = buildPlansRequest(nell, { days: 5, from: "1992-09-14" }).tool.schema.properties.plan1.properties;
  assert.equal(when.enum.length, 1);
  assert.match(when.enum[0], /only later/);
  assert.deepEqual(readPlans({ plan1: { when: "in these days", comes: "They dance." }, after: {} }, nell, { from: "1992-09-14", days: 5 }).plans, [{ id: "a", later: true }]);
  const flexible = { ...nell, plans: [{ id: "a", text: "I visit my mother at Christmas, after the exam." }] };
  assert.match(buildPlansRequest(flexible, { days: 5, from: "1992-09-14" }).tool.schema.properties.plan1.properties.when.description, /19 September/);
  const asks = { acts: [{ who: "Ana", date: "1992-09-16", ask: "Can you stay?", waits: true }] };
  assert.deepEqual([5, 48].map((asked) => stoppedAt(asks, { from: "1992-09-14", to: "1992-09-19", asked }).to), ["1992-09-16", ""]);
});

test("in a long period a day is its date, not its number", () => {
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [], plans: [{ id: "a", text: "I go to the party" }] });
  const on = (day) => readPlans({ plan1: { comes: "They dance.", went: "done", day }, after: {} }, nell, { from: "1992-09-19", days: 43 }).plans[0].date;
  assert.deepEqual(["31 October", "Saturday 3 October", "20", "x"].map(on), ["1992-10-31", "1992-10-03", "1992-09-20", "1992-11-01"]);
  nell.plans[0].text = "On Halloween I go to the party";
  assert.deepEqual(["31 October", "Saturday 3 October", "20", "x"].map(on), Array(4).fill("1992-10-31"));
});

test("in a long period not everything they set out to do is on one day", () => {
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [], plans: ["a", "b", "c"].map((id) => ({ id, text: `Plan ${id}` })) });
  const one = { comes: "It goes well.", went: "done", day: "15 February" };
  const dates = readPlans({ plan1: one, plan2: one, plan3: one, after: {} }, nell, { from: "1993-02-14", days: 75 }).plans.map((plan) => plan.date);
  assert.deepEqual(dates, ["1993-02-15", "1993-03-24", "1993-04-18"]);
});

test("somebody who comes twice, once without a family name, is one person", () => {
  const born = readBorn({ work: "Baker in the old town", people: [{ name: "Rui", is: "her ex-husband" }, { name: "Rui Prado", is: "her ex-husband" }, { name: "Rui Lima", is: "her brother" }] }, { name: "Ines Prado", about: "", town: "Porto" });
  assert.deepEqual(born.people.map((one) => one.name), ["Rui Prado", "Rui Lima"]);
});

test("what anybody can simply do is not put off, unless the player names a day", () => {
  const person = normalizePerson({ name: "Eli Whit", people: [{ name: "Neville", is: "a friend", feels: 60 }] });
  const fields = (text, more = {}) => buildPlansRequest({ ...person, plans: [{ id: "a", text, luck: "even", simple: true, ...more }] }, { days: 9, from: "1991-09-24" }).tool.schema.properties.plan1.properties;
  assert.equal("when" in fields("I go down to the gamekeeper's hut with Neville"), false);
  assert.equal("when" in fields("I visit my mother at Christmas, after the exam"), true);
  assert.equal("when" in fields("I help George with his flying book on Saturday, but only after dinner", { simple: false }), false);
  assert.equal(saysLater("I meet Ron on Saturday", { from: "1991-10-07", days: 2 }), true);
  assert.equal(saysLater("I meet Ron on Tuesday", { from: "1991-10-07", days: 2 }), false);
  assert.equal(saysLater("El sábado voy a verlo", { from: "1991-10-07", days: 9, language: "Spanish" }), true);
  assert.deepEqual(fields("I go down to the hut").went.enum, ["done", "done in part"]);
  assert.equal(fields("I go down to the hut", { simple: false }).went.enum.includes("under way"), true);
});

test("a family of bears is one of bears, and whoever has no name yet is not known yet", () => {
  const somebody = normalizePerson({ name: "Arn Holt", ready: true, about: "I was raised by bears." });
  const { kind } = buildBornRequest(somebody, {}).tool.schema.properties.people.items.properties;
  const one = (first_name, is, of) => ({ first_name, family_name: "Holt", is, wants: "to keep him safe and fed", feels: "loves or trusts them", kind: of, species: "a snow bear" });
  const { people } = readBorn({ age: 11, work: "nothing yet", town: "a forest", lives: "in a den", trouble: "Somebody comes.", people: [one("Mother", "his adoptive mother", kind.enum[1]), one("Ida", "his aunt", kind.enum[0]), { ...one("Unknown", "the stranger", kind.enum[0]), family_name: "" }] }, somebody);
  assert.deepEqual(people.map((other) => [other.name, other.is, other.animal === true]), [["Mother", "his adoptive mother, a snow bear", true], ["Ida Holt", "his aunt", false]]);
});

test("a referee cannot fold a different club into a scheduled meeting", () => {
  const event = { id: "debate", title: "The Debate Club", date: "2026-07-17", where: "Union Hall" };
  const context = { from: "2026-07-16", days: 1, attend: [event] };
  const is_at = buildPlansRequest(carlos, context).tool.schema.properties.plan1.properties.is_at.enum[1];
  const run = text => readPlans({ plan1: plan({ is_at }), after: same }, { ...carlos, plans: [{ id: "a", text }] }, context).plans[0];
  assert.equal(run("At Chess Club I ask Sergio to show me a new defence.").at, undefined);
  assert.equal(run("At the Debate Club I ask Sergio a question.").at, event.id);
  assert.equal(run("At River Hall I attend the Debate Club.").at, undefined);
});

test("interrupted post permits a one-way letter without a return, reward, or relationship change", () => {
  const one = { name: "Sergio Paz", aliases: ["Sergio"], noMail: [{ from: "2026-07-16", to: "2026-07-17" }] };
  const life = { letters: "mail", cast: { manager: one } };
  const context = { life, from: "2026-07-16", days: 1 };
  const using = text => ({ ...carlos, plans: [{ id: "a", text }] });
  const writer = using("I send Sergio a birthday drawing by courier.");
  const answer = { plan1: plan({ comes: "A reply arrives the next day.", earned: "a little", learnt: "The office is closing." }), after: same };
  const choices = actor => buildPlansRequest(actor, context).tool.schema.properties.plan1.properties.who.enum;
  assert.ok(!choices(writer).includes(one.name));
  const result = readPlans(answer, writer, context).plans[0];
  assert.match(result.comes, /no response/);
  assert.deepEqual([result.who, result.earned, result.feels, result.learnt], ["", "nothing", "the same", undefined]);
  const mixed = readPlans({ plan1: plan({ comes: "You repair a bicycle. A reply arrives the next day." }) }, writer, context).plans[0];
  assert.equal(mixed.comes, "You repair a bicycle. There is no response from Sergio Paz.");
  const post = readPlans({ plan1: plan({ comes: "You put the drawing in the mail.", who: "" }) }, writer, context).plans[0];
  assert.equal(post.went, "done");
  assert.equal(post.comes, "You put the drawing in the mail.");
  for (const words of ["I deliver a letter to Sergio in person.", "I phone Sergio.", "I help Sergio at the workshop.", "I write a play with Sergio."]) {
    assert.ok(choices(using(words)).includes(one.name));
    assert.equal(readPlans(answer, using(words), context).plans[0].who, one.name);
  }
  assert.equal(readPlans(answer, writer, { ...context, from: "2026-07-17" }).plans[0].who, one.name);
});

/*! Open Historia — tests for a person's days as one chain © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { isStuck, entersMeetingName, beatsOf, buildGoalEventRequest, buildIdeasRequest, buildLeftRequest, buildPagesRequest, chainTold, eventsFor, inSteps, layDays, placesIn, readIdeas, toldToYou, toYou, readLeft, readPages } from "./personChain.js";
import { buildEditorRequest } from "./personBest.js";
import { normalizePerson, pageTold, withDaysLived } from "../../runtime/person.js";
import { buildSaidRequest } from "./personTalk.js";

test("a reviewed return can settle the specific worry only while its page survives", () => {
  const trouble = "She is worried about Mina Lee’s safety after she left camp.";
  const person = normalizePerson({ name: "Jo", ready: true, trouble, people: [{ name: "Mina Lee", is: "a friend" }] });
  const date = "2026-06-05";
  const quote = "Mina Lee arrives, out of breath, and hands you the map.";
  const page = { date, title: "The route", text: "You wait at the gate. " + quote };
  const settings = { from: "2026-05-20", to: "2026-06-28", round: 1 };
  const pages = [page, { ...page, date: settings.to, text: "You have a quiet evening." }];
  const fields = buildLeftRequest(person, pages).tool.schema.properties;
  assert.deepEqual(fields.concern.enum, ["unchanged", "resolved"]);
  assert.ok(fields.concern.description.includes(quote));
  assert.ok(fields.concern.description.includes(trouble));
  const left = readLeft({ concern: "resolved" }, person, { pages });
  assert.deepEqual(left.resolvedConcern, { concern: trouble, date, quote });
  const lived = JSON.parse(JSON.stringify({ ...left, between: [{ date, title: page.title, story: page.text }] }));
  const apply = (changes, who = person) => withDaysLived(who, { ...lived, ...changes }, settings).trouble;
  assert.equal(apply({}), "");
  assert.equal(apply({ between: [] }), trouble, "stopped early or took back the page");
  assert.equal(apply({ between: [{ ...lived.between[0], date: settings.to }] }), trouble);
  assert.equal(apply({ between: [{ ...lived.between[0], story: "Only the gate is there." }] }), trouble);
  assert.equal(apply({}, { ...person, trouble: "A different worry." }), "A different worry.");
  assert.equal(apply({ after: { trouble: "A new worry." } }), "A new worry.");
  for (const answer of [{}, { concern: "unchanged" }, { concern: "maybe" }]) {
    assert.equal(readLeft(answer, person, { pages }).resolvedConcern, undefined);
  }
});

test("waiting, hearsay and an unrelated return cannot settle a concern", () => {
  const trouble = "Worried about the whereabouts of Mina Lee.";
  const person = normalizePerson({ name: "Jo", ready: true, trouble, people: [{ name: "Mina Lee", is: "a friend" }] });
  const page = { date: "2099-06-05", title: "Much later", text: "Mina Lee returns to camp." };
  const keep = (entry, worry = trouble) => {
    const subject = { ...person, trouble: worry }, pages = [entry];
    assert.equal(buildLeftRequest(subject, pages).tool.schema.properties.concern, undefined);
    assert.equal(readLeft({ concern: "resolved" }, subject, { pages }).resolvedConcern, undefined);
  };
  keep(page, "Mina Lee owes me rent.");
  keep(page, "My safety is at risk after a threat by Mina Lee.");
  keep({ ...page, of: "n0" });
  keep({ ...page, kind: "letter" });
  for (const text of ["Many years pass.", "Mina Green returns to camp.", "Mina Lee returns the letter by post.",
    "“Mina Lee returns to camp,” someone says.", "What if Mina Lee returns to camp?", "Mina Lee arrives injured.",
    "Mina Lee has not returned.", "Mina Lee arrives tomorrow."]) keep({ ...page, text });
});

test("the final review can raise a witnessed new concern after a reunion, only while both moments stand", () => {
  const trouble = "Worried about Mina Lee’s safety.";
  const before = normalizePerson({ name: "Jo", ready: true, trouble, people: [{ name: "Mina Lee" }] });
  const from = "2026-06-01", date = "2026-06-05";
  const quote = "The only bridge to your village has collapsed.";
  const pages = [{ date: "2026-06-03", title: "The gate", text: "Mina Lee comes back." },
    { date, title: "The road home", text: quote }];
  assert.match(buildLeftRequest(before, pages).tool.schema.properties.newConcern.description, /final page/);
  const got = readLeft({ concern: "resolved", newConcern: quote }, before, { pages });
  const apply = items => withDaysLived(before, { ...got, between: items.map(page => ({ ...page, story: page.text })) },
    { from, to: date, round: 2 });
  const after = apply(pages);
  assert.equal(after.trouble, quote);
  assert.equal(after.troubleSource.page, after.diary.at(-1).id);
  assert.equal(apply(pages.slice(1)).trouble, trouble);
  assert.equal(apply(pages.slice(0, 1)).trouble, "");
  for (const text of ["You are safe.", "“" + quote + "”", "If " + quote, "[Private] " + quote]) {
    assert.equal(readLeft({ newConcern: quote }, before, { pages: [{ date, text }] }).newConcern, undefined);
  }
});

test("a decisive moment stays with the witness after an ordinary favour and a reload", () => {
  const who = "Tom Boot";
  const line = "We’re friends, then.";
  const date = "2026-03-09";
  const page = { date, text: 'Tom Boot nods. “' + line + '”' };
  const answer = { who, now: "closer", because: "You agreed to be friends.", turn: "Became friends", scene: '"We\'re friends, then."' };
  const advance = (person, changes, pages = [page]) => {
    const { bonds } = readLeft({ bonds: [{ ...answer, ...changes }] }, person, { pages });
    return withDaysLived(person, { bonds }, { from: date, to: "2026-03-15", round: 3 });
  };
  const step = person => person.people.find(one => one.name === who).moment;
  const met = advance(eli, {});
  const moment = { kind: answer.turn, date, text: line };
  assert.deepEqual(step(met), moment);
  const saved = normalizePerson(JSON.parse(JSON.stringify(advance(met, { turn: "ordinary", because: "You brought the bread." }))));
  assert.deepEqual(step(saved), moment);
  assert.ok(buildSaidRequest(saved, who, "Hello", { date }).systemPrompt.includes(line));
  assert.equal(step(advance(eli, { scene: "No such scene." })), undefined);
  assert.equal(step(advance(eli, {}, [{ ...page, who: "Ida Marsh" }])), undefined);
  assert.equal(step(advance(eli, {}, [{ ...page, secret: true }])), undefined);
  assert.equal(step(advance(eli, { turn: "Made up" })), undefined);
  assert.equal(step(advance(eli, { turn: "Shared a secret" })), undefined);
  assert.equal(step(advance(eli, { now: "colder" })), undefined);
  assert.equal(step(advance(eli, { turn: "Stood up for you" })).kind, "Stood up for you");
  assert.equal(step(advance(eli, { now: "colder", turn: "Became rivals" })).kind, "Became rivals");
  const left = advance(saved, { now: "colder", turn: "Fell out" });
  assert.equal(step(advance(left, {})).kind, "Fell out");
  assert.equal(step(advance(left, { turn: "Made up" })).kind, "Made up");
});

const eli = normalizePerson({ name: "Eli Marsh", ready: true, about: "I am a carpenter's son.", money: { unit: "$", inHand: 5, usual: 80 }, people: [{ name: "Ida Marsh", is: "his mother", feels: 80 }, { name: "Tom Boot", is: "a friend", feels: 60 }], skills: [{ name: "Flying", value: 4 }, { name: "Carving", value: 60 }], plans: [{ id: "k", text: "I ask the knight to move {it does}" }] });
const roll = () => 0.4;

test("a secret name from an old page does not become a new public story, even on a retry", () => {
  const player = { ...eli, trueName: "Eli Thorn", about: "I am Eli Thorn, a runaway.", seems: "A carpenter's apprentice." };
  const before = [{ date: "2001-01-01", title: "The Thorns", text: "A presenter once called you Eli Thorn." }];
  const event = { of: "opening", date: "2001-01-02", hour: "in the morning", told: "A prize is given to Eli Thorn.", happens: "Someone mentions Thorn." };
  for (const make of [buildIdeasRequest, buildPagesRequest]) {
    const request = make(player, [event], { before, soFar: before, settled: ["Thorn won."], loose: ["Tell Thorn at noon."] });
    assert.doesNotMatch(request.systemPrompt + request.userMessage, /Thorn|runaway/);
    assert.match(request.systemPrompt, /A carpenter's apprentice/);
  }
  const plot = readIdeas("1. She holds up Thorn’s prize.", [event], player);
  assert.doesNotMatch(plot[0].happens, /Thorn/);
  const raw = "# 1. Thorn’s prize\nThe presenter waits while the baker wipes the flour from his hands. “Eli Thorn, over here,” she says. You walk over to the stand. “Thorn, you left this on the counter.”";
  for (const again of [false, true]) {
    const [page] = readPages(raw, [event], { you: player, again });
    assert.equal(page.title, "Marsh’s prize");
    assert.match(page.text, /“Eli Marsh, over here/);
    assert.doesNotMatch(page.text, /Thorn/);
  }
  assert.equal(before[0].text, "A presenter once called you Eli Thorn.");
});

test("a gathering has a name and a separate venue, also on a retry and on the map", () => {
  const meeting = "The Paper Trail";
  const hour = { meeting, id: "m1", with: "Pia", days: [3], what: "trade books", where: "Reading Hall", part: "evening" };
  const you = normalizePerson({ ...eli, week: { hours: [hour] } });
  const event = { week: "m1", date: "2026-07-15" };
  const words = "Pia slides you a parcel with a note tucked under the string. “I thought you wanted my copy. I have been looking for yours all week,” she says.";
  const page = (line) => "# 1. A swap\n" + line + " " + words;
  assert.equal(entersMeetingName("We step inside Paper Trail.", meeting), true);
  for (const again of [false, true]) {
    assert.deepEqual(readPages(page("You walk into The Paper Trail."), [event], { you, again }), []);
    assert.equal(readPages(page("You walk into Reading Hall for The Paper Trail."), [event], { you, again }).length, 1);
  }
  assert.deepEqual(placesIn("We attend Paper Trail in Raven Hill.", [], [meeting]), ["Raven Hill"]);
  assert.equal(normalizePerson({ ...eli, week: { hours: [{ ...hour, where: "Paper Trail" }] } }).week.hours[0].where, "");
});

test("a new acquaintance can share the current residence or just visit", () => {
  const residence = { town: "The Island", lives: "the Oak hall" };
  const schema = buildLeftRequest(eli, [], { residence }).tool.schema.properties.met.items.properties;
  assert.match(schema.nearby.description, /The Island/);
  const { met } = readLeft({ met: [{ name: "Jo", is: "a colleague", nearby: "yes" }, { name: "Ken", is: "a visitor", nearby: "no" }] }, eli);
  const next = normalizePerson(withDaysLived(eli, { met }, { from: "2000-10-01", to: "2000-10-03" }));
  assert.deepEqual(next.people.slice(-2).map((one) => one.at), ["school", "elsewhere"]);
});

test("a day is not one page, and a month not thirty", () => {
  assert.deepEqual([0.5, 1, 2, 7, 30, 90].map((days) => eventsFor(days)), [2, 5, 7, 8, 9, 11]);
  assert.ok(eventsFor(1, 6) >= 8, "what is certain has something between");
  assert.equal(eventsFor(90, 30), 12);
});

test("an opening evening followed by a day in transit leaves no room for extra practice at either end", () => {
  const person = { ...eli, goal: "Practise diving with a coach", routine: "I swim laps",
    place: { name: "Hill Farm" }, diary: [{ date: "2031-03-02", kind: "opening", text: "It is night. You pack your bag." }] };
  const departure = { id: "s0", date: "2031-03-03", hour: 0, told: "The ferry leaves." };
  const arrival = { id: "s1", date: "2031-03-03", hour: 3, told: "The team checks in." };
  const order = { id: "p0", date: "2031-03-02", told: "You leave a note for the caretaker." };
  const beats = [order, departure, arrival];
  const interval = { from: "2031-03-01", days: 2, count: 8, roll };
  assert.deepEqual(layDays(person, beats, interval).map(page => page.of), ["p0", "s0", "s1"]);
  const later = layDays(person, beats, { ...interval, days: 4 });
  assert(later.some(page => !page.of));
  assert(later.filter(page => !page.of).every(page => page.date > arrival.date));
  const same = layDays(person, [], { ...interval, days: 1, partial: true });
  assert(same.length && same.every(page => page.date === order.date));
  assert.match(buildGoalEventRequest(person, { date: order.date }).userMessage, /Current location: Hill Farm/);
});

test("what is certain keeps its day and its order, and the rest stands on the days that have least", () => {
  const beats = [{ id: "s0", date: "1991-09-01", hour: 0, told: "The train." }, { id: "s1", date: "1991-09-01", hour: 3, told: "The hat." }, { id: "p0", date: "1991-09-02", told: "The knight." }];
  const laid = layDays(eli, beats, { count: 8, from: "1991-08-31", days: 2, roll });
  assert.equal(laid.length, 8);
  assert.deepEqual(laid.filter((one) => one.of).map((one) => one.of), ["s0", "s1", "p0"]);
  assert.deepEqual(laid.map((one) => one.date), [...laid.map((one) => one.date)].sort());
  assert.ok(laid.filter((one) => !one.of).every((one) => one.goes.length > 20));
  assert.equal(new Set(laid.filter((one) => !one.of).map((one) => one.goes)).size, 5, "each brings something else");
  assert.equal(laid[0].hour, "in the morning");
  assert.equal(layDays(eli, beats, { count: 8, from: "1991-08-31", days: 2, roll, end: "s1" }).at(-1).of, "s1", "where the days stop in one of them, it is the last");
});

test("what goes on for days begins on one page and goes on on another", () => {
  const [beat] = beatsOf(eli, { plans: [{ id: "k", text: "I ask the knight to move {it does}", so: "The knight takes half a step.", date: "1991-09-04", went: "done", comes: "It moves.", begins: "It stays what it is, and faces away in the morning.", first: "1991-09-03" }] });
  assert.match(beat.told, /“I ask the knight to move” This has come true, wholly: The knight takes half a step/);
  assert.deepEqual(inSteps([beat], 4).map((one) => [one.id, one.date]), [["p0+", "1991-09-03"], ["p0", "1991-09-04"]]);
  assert.match(inSteps([beat], 4)[0].told, /first try[\s\S]*faces away/);
  assert.equal(inSteps([beat], 1).length, 1);
});

test("the notes and the pages are read from plain words, and find their way back", () => {
  const laid = [{ of: "p0", date: "1991-09-03", hour: "in the evening", told: "The knight." }, { of: "", date: "1991-09-03", hour: "late, before sleep", goes: "A shoe is lost." }];
  const events = readIdeas("Here they are:\n1. **Tom** borrows it.\n\n2. The shoe is on the owl.\nIt minds.", laid);
  assert.deepEqual(events.map((one) => one.happens), ["Tom borrows it.", "The shoe is on the owl. It minds."]);
  const long = "You set it on your palm and wait, and it does what wood does. Tom says that he has known quicker tables. You put it back beside the lamp, where it looks at the wall.";
  const pages = readPages(`# 4. The Knight Declines\n${long}\n\n# 5. **A Shoe Too Few**\n${long.replaceAll("it", "she")}`, events, { at: 3 });
  assert.deepEqual(pages.map((page) => page.title), ["The Knight Declines", "A Shoe Too Few"]);
  const single = "# A Shoe Too Few\n" + long;
  assert.equal(readPages(single, [events[0]], { at: 3 })[0].title, "A Shoe Too Few");
  assert.deepEqual(readPages(single, events, { at: 3 }), []);
  assert.deepEqual(readPages(single + "\n# Another\n" + long, [events[0]], { at: 3 }), []);
  assert.deepEqual(readPages("# 2. Another\n" + long, [events[0]], { at: 3 }), []);
  assert.deepEqual(readPages("# Short\nNo.", [events[0]], { at: 3 }), []);
  assert.deepEqual(readPages(`4. The Knight Declines\n${long}\n\n**5. A Shoe Too Few**\n${long.replaceAll("it", "she")}`, events, { at: 3 }).map((page) => page.title), ["The Knight Declines", "A Shoe Too Few"]);
  const told = chainTold(pages);
  assert.deepEqual([told.p[0].nth, told.between[0].nth, told.between[0].title], [0, 1, "A Shoe Too Few"]);
  assert.equal(readPages("# 4. Short\nNo.", events, { at: 3 }).length, 0);
  const fresh = "Tom holds the shoe up to the lamp and counts the holes in it, twice, because he does not trust the first number, and then he gives it back to the owl.";
  assert.equal(readPages(`# 4. Again\nYou walk past the rows of buses sleeping in the dust. ${fresh}`, [events[0]], { at: 3, soFar: [{ text: "You nod. You walk past the rows of buses sleeping in the dust." }] })[0].text, fresh);
});

test("the pages before stand in view, how they stop is said, and what is open is handed on", () => {
  const event = { of: "", date: "1991-09-03", hour: "in the evening", goes: "", happens: "The shoe is found." };
  const asked = buildPagesRequest(eli, [event], { at: 1, soFar: [{ title: "One", happens: "A shoe is lost.", text: `${"It rains. ".repeat(60)}You go on one shoe.` }], last: true, cliff: "asks" }).userMessage;
  assert.match(asked, /1\. One\. A shoe is lost\.\nThe last of these pages ended so: … [\s\S]{200,320}You go on one shoe\.[\s\S]*2\. Tuesday 3 September, in the evening\. The shoe is found/);
  assert.match(asked, /asks you to decide something/);
  assert.match(buildPagesRequest(eli, [event], { last: true, holds: "The door opens." }).userMessage, /stops in this very moment[\s\S]*The door opens/);
  const { systemPrompt } = buildIdeasRequest(eli, [event], { loose: ["Tom waits for an answer, Thursday"], before: [{ date: "1991-09-02", title: "Two", text: `${"x ".repeat(400)}and the light goes out.` }] });
  assert.match(systemPrompt, /Still open from before[\s\S]*Tom waits/);
  assert.match(systemPrompt, /ended so: … [\s\S]*the light goes out/);
  assert.ok(systemPrompt.length < 6000);
  const left = readLeft({ asks: "Tom", ask: "Are you in?", could: [] });
  assert.equal(left.ask, "Are you in?");
});

test("the pages stand in the diary in the order they were told, and say who \"you\" is", () => {
  const after = withDaysLived(eli, {
    plans: [{ id: "k", text: "I ask the knight to move", date: "1991-09-03", went: "done", comes: "It moves.", title: "Half a Step", story: "You wait, and it moves.", lines: [], nth: 2 }],
    between: [{ date: "1991-09-03", title: "First", story: "You lose a shoe.", nth: 0 }, { date: "1991-09-03", title: "Last", story: "Tom looks at you.", nth: 3, could: ["I nod."] }],
    story: [{ point: { id: "x", date: "1991-09-03" }, title: "Second", story: "A hat sings.", lines: [], nth: 1 }],
    ask: { who: "Tom Boot", text: "Are you in?", date: "1991-09-03" },
  }, { from: "1991-09-02", to: "1991-09-04", round: 2 });
  const pages = after.diary.filter((entry) => entry.round === 2 && !["skill", "money"].includes(entry.kind));
  assert.deepEqual(pages.map((entry) => entry.title), ["First", "Second", "Half a Step", "Last"]);
  assert.deepEqual([pages[3].could, after.asks.map((ask) => ask.text)], [["I nod."], ["Are you in?"]]);
  assert.match(pageTold(pages[0]), /“You” is the player.*You lose a shoe/);
  assert.deepEqual(normalizePerson(after), after);
});

test("in a note the player is always you", () => {
  assert.equal(toYou("Eli waits. Eli Marsh's mother, Ida Marsh, asks Eli why Elias left.", eli), "You wait. Your mother, Ida Marsh, asks you why Elias left.");
  assert.equal(toYou("Eli has a knife, and Eli carries it. Eli never misses. Tom hands Eli plans, and Eli as a knight does nothing. When Eli goes, Eli isn't seen.", eli), "You have a knife, and you carry it. You never miss. Tom hands you plans, and you as a knight does nothing. When you go, you aren't seen.");
});

test("a signed note in the player's action stays verbatim through planning, editing and writing", () => {
  const date = "1991-09-04";
  const text = "I send a bell to Tom with a note that says 'It's yours, as promised. Love, Eli.'";
  const plan = { date, text, went: "done", comes: "Eli carries the parcel.", first: "1991-09-03", begins: "Eli looks for a stamp." };
  const [beat] = beatsOf(eli, { plans: [plan] });
  assert.ok(beat.told.includes(text));
  assert.ok(beat.begins.includes(text));
  assert.match(beat.told, /you carry the parcel/);
  const event = { of: beat.id, date, hour: "in the afternoon", told: beat.told, happens: "You pay for the stamp." };
  for (const build of [buildIdeasRequest, buildEditorRequest, buildPagesRequest]) {
    assert.ok(build(eli, [event], {}).userMessage.includes(text), build.name);
  }
});

test("dialogue keeps names and pronouns while the surrounding narration changes person", () => {
  const note = "'I'm Eli. Don't forget Eli’s key, or me.'";
  assert.equal(toldToYou("I write " + note + " I close my book."), "You write " + note + " You close your book.");
  assert.equal(toYou("‘Eli’s here,’ Eli says. Eli’ll wait.", eli), "‘Eli’s here,’ you say. You’ll wait.");
  assert.equal(toYou("Eli writes “I tell Tom “Love, Eli.” and sign Eli.” Eli isn’t late.", eli), "You write “I tell Tom “Love, Eli.” and sign Eli.” You aren’t late.");
});

test("a page says where it is, by the towns it names and nobody's own name", () => {
  assert.deepEqual(placesIn("Tom drives to Hogsmeade and on to San Luis, where Tom Boot says that Ida waits. Rain falls.", ["Tom Boot", "Ida Marsh"]), ["Hogsmeade", "San Luis"]);
  const after = withDaysLived(eli, { plans: [{ id: "k", text: "I ask the knight to move", date: "1991-09-03", went: "done", comes: "It moves.", title: "Half a Step", story: "You wait.", lines: [], nth: 0, spot: { name: "Hogsmeade", lng: -4.8, lat: 57.1 } }] }, { from: "1991-09-02", to: "1991-09-04", round: 2 });
  assert.equal(after.diary.find((entry) => entry.kind === "plan").at.name, "Hogsmeade");
  assert.equal(after.plans.length, 0, "a place is no page of the scenario's");
});

test("a page that says one thing over and over says it once, and is asked for again where little is left", () => {
  const loop = `# 1. The Key\nPim looks for the key of the shed in his coat, his hat and the dog's basket. ${"“I lost it,” he says. ".repeat(40)}`;
  assert.deepEqual(readPages(loop, [{ date: "2001-02-01" }]), []);
  const [page] = readPages(`# 1. The Key\nPim looks for the key of the shed in his coat, his hat and the dog's basket. “I lost it,” he says. “I lost it,” he says. You hold the lamp while Mara climbs in by the window, which was open all the time, and she opens the door from inside with a bow. “After you,” she says, and hands him a rake.`, [{ date: "2001-02-01" }]);
  assert.equal(page.text.split("I lost it").length, 2);
});

test("what is asked at the end stands on the last page", () => {
  const last = "Mara holds up two tickets. “Are you coming or not?” she says.";
  assert.equal(readLeft({ asks: "Mara", ask: "Are you coming or not?" }, null, { last }).ask, "Are you coming or not?");
  assert.equal(readLeft({ asks: "Mara", ask: "What does this last page leave?" }, null, { last }).ask, "");
});

test("a page stuck in a turn of phrase is asked for again", () => {
  assert.equal(isStuck("The owl brings a letter, which is a thing that happens. You put it away, which is a thing you do, and close the trunk, which is a thing it needs."), true);
  assert.equal(isStuck("“It's a light one,” she says, and it is not. “My sister will say she told me so,” she says, and she sits down. Pim lifts it alone."), false);
});

test("a page is told to you, and what somebody says stays theirs", () => {
  const [page] = readPages("# 1. The Rule\nI ask Mara for a bread without a rule in it, and she looks at my hands. “I have one,” she says, “and it is that there is one.” I am still laughing when I put the flour on the table. “No,” says you, and Mara hands me the salt.", [{ date: "2001-02-01" }]);
  assert.equal(page.text, "You ask Mara for a bread without a rule in it, and she looks at your hands. “I have one,” she says, “and it is that there is one.” You are still laughing when you put the flour on the table. “No,” you say, and Mara hands you the salt.");
});

test("a list of small sentences is asked for once more, and taken the second time", () => {
  const told = "# 1. The Stairs\nYou walk with Mara. The stairs move. She points left. “Here,” she says. Pim gets lost. You draw a line. The map grows. It is late now. You go back to the hall. “Good,” says Mara, and she folds the map.";
  assert.deepEqual(readPages(told, [{ date: "2001-02-01" }]), []);
  assert.equal(readPages(told, [{ date: "2001-02-01" }], { again: true }).length, 1);
});

test("the plan as it was put is no part of the page", () => {
  const [page] = readPages("# 1. The Copper\nYou set out to do this, in your own words: “I do my detention, and read every name on the cups.” The silver is cold, and Filch leans in the door with a rag of his own. “You’re missing a spot,” he says, and takes the cloth out of your hand to show you how one does it.", [{ date: "2001-02-01" }]);
  assert.match(page.text, /^The silver is cold/);
});

test("an attached plan cannot spill instructions into the middle of a story, even on retry", () => {
  const instruction = "You have set out to do this, in your own words: “I ask for a lower starting height.”";
  const pending = "It goes up to the moment on which it hangs, and how it ends is not known.";
  const event = { of: "s0", date: "2001-02-01", told: instruction + " " + pending };
  const request = buildPagesRequest(eli, [event]).userMessage;
  assert.match(request, /lower starting height/);
  assert.doesNotMatch(request, /moment on which it hangs|in your own words/);
  const beginning = "# 1. A short drop\nYou check the strap on the harness. The instructor takes the rope in both hands.";
  const end = "She points to a platform halfway up the wall and offers you the end of the rope. “How about that one?”";
  for (const again of [true, false]) {
    for (const note of [instruction, pending, instruction + " " + pending]) {
      assert.deepEqual(readPages([beginning, note, end].join(" "), [event], { again }), []);
    }
    const [page] = readPages([beginning, "“Can I start lower?” you ask.", end].join(" "), [event], { again });
    assert.match(page.text, /start lower/);
  }
});

test("Mr. and Mrs. end no sentence", () => {
  const [page] = readPages("# 1. The Roses\nMrs. Gable says that Mr. Thorne's roses have stolen the sun from her pumpkins, and Mr. Thorne says that the sun was never hers. “Bring me the shears, Mr. Pim,” she says. Mrs. Gable is not laughing when you hand them over the fence to her.", [{ date: "2001-02-01" }]);
  assert.match(page.text, /^Mrs\. Gable says that Mr\. Thorne's roses/);
  assert.match(page.text, /Mrs\. Gable is not laughing/);
});

test("a note given back is no page, and what the writer is told does not stand among the notes", () => {
  const event = { of: "p0", date: "2001-02-01", hour: "in the morning", told: "You have set out to do this, in your own words: “I write to my mother and ask what she was like at school” What comes of it: The letter reaches Eleanor, who writes back describing her school years and a silver chalice that was moved. It comes off.", happens: "" };
  const { userMessage } = buildPagesRequest({ name: "Eli", people: [], skills: [] }, [event]);
  assert.match(userMessage, /Page 1 is about what the player has set out to do/);
  assert.doesNotMatch(userMessage.slice(0, userMessage.indexOf("Write page 1")), /read before anything else/);
  assert.deepEqual(readPages("# 1. A Letter\nYou write to my mother and ask what she was like at school. The letter reaches Eleanor, who writes back describing her school years and a silver chalice that was moved. It comes off.", [event]), []);
  assert.equal(readPages("# 1. A Letter\nThe answer comes with the toast. “I was dreadful,” she writes, “ask Flitwick about the chalice, he still has the scar.” You read it twice and pass it over the marmalade to Hermione, who reads it three times and asks where the chalice is now.", [event]).length, 1);
});

test("an animal has no opinion, and a page that has lost its beginning is asked for again", () => {
  const owl = "# 1. The Shelf\nArchimedes lands on the toast and looks at your plate. “I am not a shelf,” says Archimedes. You move the books away before he can sit on them, and Hermione moves the ink. “He wants the bacon,” she says, and she is right, because it is gone before she has said it.";
  const [page] = readPages(owl, [{ date: "2001-02-01" }], { mute: ["Archimedes"] });
  assert.doesNotMatch(page.text, /shelf/);
  assert.match(page.text, /he wants the bacon/i);
  const lost = "# 1. The Cabinet\n“I bring you the cabinet,” says Archimedes. “This is the best I can do,” he says, “but it's stable.” You nod and set the cabinet on your table, next to the window, where it stands a little crooked and hums. He leaves without his scarf.";
  assert.deepEqual(readPages(lost, [{ date: "2001-02-01" }], { mute: ["Archimedes"] }), []);
  assert.match(buildPagesRequest({ name: "Eli", people: [{ name: "Archimedes", is: "his owl", animal: true, feels: 60 }], skills: [] }, [{ of: "", date: "2001-02-01", hour: "in the morning", goes: "" }]).userMessage, /Archimedes is an animal and says no word/);
});

test("one thing that happened is one page", () => {
  const ink = (end) => `The corridor by the dungeons is empty but for three older pupils, who toss a satchel over a small boy's head until the ink breaks in it and drips on the stones. The tallest trips over his robes and spills the bottle, and you catch it before it shatters. ${end}`;
  const pages = readPages(`# 1. The Fall\n${ink("“Watch your feet,” he says.")}\n\n# 2. The Spill\n${ink("“That’s worth more than your wand,” he says.")}\n\n# 3. The Nest\nQuirrell points at the rafters, where the owl has built something of twigs and stolen spoons. “It has been there for weeks,” he says, and hands you the handle of a wooden horse that your father carved last winter.`, [{ date: "2001-02-01" }, { date: "2001-02-01" }, { date: "2001-02-01" }]);
  assert.deepEqual(pages.map((page) => page.title), ["The Fall", "The Nest"]);
});

test("on a page the player is you, too, except where somebody calls them by name", () => {
  const answer = "# 1. The Corridor\nElliot and Hermione wait in the corridor with a lamp that has gone out twice. “Elliot, hold it higher,” she says, and Elliot holds it higher until the oil runs down his sleeve and onto her shoes. “Not that high,” she says.";
  const [page] = readPages(answer, [{ date: "1991-10-16" }], { you: { name: "Elliot Whitmore" } });
  assert.match(page.text, /^You and Hermione wait/);
  assert.match(page.text, /“Elliot, hold it higher,” she says, and you hold it higher/);
});

const atThePool = "The coach puts two cards on the starting block and turns them over one at a time. The swimmers at the far end hang on to the rope and watch.";
const poolPage = (body, again, event = {}, options = {}, title = "The Relay") =>
  readPages("# 1. " + title + "\n" + atThePool + "\n" + body, [{ date: "2026-08-03", ...event }], { again, ...options });

test("a question is still open after reading the draft, even across separate lines", () => {
  const asks = "“Which of them will swim tonight?” she asks.";
  for (const again of [false, true]) {
    assert.deepEqual(poolPage(asks + "\n“Lee,” you reply.", again), []);
    assert.deepEqual(poolPage("The coach asks you which swimmer to take. “Lee,” you answer.", again), []);
    assert.deepEqual(poolPage('"Will you sign the entry form?"\nYou answer, "Yes, I promise."', again), []);
    assert.deepEqual(poolPage("“Will you sign the entry form?” You sign the entry form.", again), []);
    assert.deepEqual(poolPage(asks + " You choose Lee.", again, { told: "I choose Dana." }), []);
    assert.equal(poolPage(asks + " “Lee,” says Dana.", again).length, 1);
    assert.equal(poolPage(asks + " You turn the cards over.", again).length, 1);
    assert.equal(poolPage("“Will you sign?” she asks. “If you agree, I can take the form upstairs.”", again).length, 1);
    assert.equal(poolPage(asks + " “Lee,” you reply.", again, { of: "p0", told: "You have set out to do this, in your own words: “I say Lee.”" }).length, 1);
    assert.equal(poolPage(asks + " You choose Dana.", again, { of: "s0", told: "You choose Dana." }).length, 1);
  }
});

test("reject a copied heading, a note broken over lines or a passage lifted from the demonstration", () => {
  const note = "The three swimmers must choose a fourth before the coach takes the form upstairs.";
  const opening = atThePool.split(".")[0];
  for (const again of [false, true]) {
    assert.deepEqual(poolPage("The clock stops.", again, {}, {}, "The Relay. " + opening.toUpperCase()), []);
    assert.deepEqual(poolPage("The clock stops.", again, {}, {}, "The Relay. A team of four young swimmers waits in the water."), []);
    assert.deepEqual(poolPage("The clock stops.", again, {}, {}, "The Freezer Wins on Points"), []);
    assert.deepEqual(poolPage("He stops you at the boot rack with one glove on.", again), []);
    assert.deepEqual(poolPage(note.replace("before", "\nbefore"), again, { happens: note }), []);
    assert.deepEqual(poolPage(note, again, { of: "a0", told: note }), []);
    assert.equal(poolPage(note, again, { of: "s0", told: note }).length, 1);
    assert.equal(poolPage("Three swimmers watch the clock. A fourth name is missing.", again, { happens: note }).length, 1);
  }
});

test("a real name licenses only that person, including in the heading", () => {
  const options = { names: ["Bruno Vale"] };
  for (const again of [false, true]) {
    assert.deepEqual(poolPage("Bruno asks Ilse for a towel.", again, {}, options), []);
    assert.deepEqual(poolPage("Bruno fetches a towel.", again, {}, options, "ILSE TAKES FIRST"), []);
    const [page] = poolPage("Bruno hands Ilse a towel.", again, { of: "s0", told: "Ilse waits at the pool." }, options);
    assert.match(page.text, /Bruno hands Ilse/);
    assert.equal(poolPage("Bruno asks Ilsema for a towel.", again, {}, options).length, 1);
    assert.equal(poolPage("Ilse is waiting for you.", again, {}, { you: { name: "Dana", archive: [{ name: "Ilse Bell" }] } }).length, 1);
  }
});

test("long endings across short sentences are checked before cleanup on the first and recovery reads", () => {
  const last = "Is it yours? Is it mine? Go on. Who gets the boat? You choose.";
  const earlier = ["Rain soaks the deck. " + last];
  const before = "A paper boat goes past the theatre steps. The children look up from the puddle as a man nudges it with his cane and sends it along the gutter. ";
  const read = (end, again, event = {}) => readPages("# 1. The boat\n" + before + end, [{ date: "2026-08-03", ...event }], { earlier, again });
  for (const again of [false, true]) {
    assert.deepEqual(read(last, again), []);
    assert.deepEqual(read(last.toUpperCase().replaceAll("?", "!"), again), []);
    assert.equal(read("Who gets the boat? You choose.", again).length, 1);
    assert.equal(read(last, again, { of: "s1", told: last }).length, 1);
    assert.equal(read("The children climb down. You choose.", again).length, 1);
  }
  const chinese = "街道旁边的孩子们穿过公园来到河边，他们看着船长慢慢打开那个木头箱子。";
  assert.deepEqual(readPages("# 1. The river\n" + before + chinese, [{ date: "2026-08-03" }], { earlier: ["窗外。 " + chinese] }), []);
});

test("a sentence of the days before does not come again", () => {
  const line = "“You are making a mess,” Vera says, and takes a sip of the hot, bitter mate.";
  const answer = `# 1. The Bank\nYou hold the phone with your shoulder and count the notes on the table a third time, and one is missing. ${line} Nahuel has it in his shoe, for luck, and gives it back without a word.`;
  const read = (earlier) => readPages(answer, [{ date: "2026-08-03" }], { earlier })[0].text;
  assert.match(read([]), /making a mess/);
  assert.doesNotMatch(read([`The thermos leaks. ${line}`]), /making a mess/);
});

test("where the player has written the beginning, the first page may speak of it", () => {
  const opening = "Dozens of stones float around me above the stream. Pip tries to catch whichever of them comes close enough to him.";
  const answer = "# 1. The Two-Legged One\nDozens of stones float around you above the stream. Mother is on her feet now, and the man at the edge of the trees lifts both his hands to show that there is nothing in them. “I mean no harm,” he says slowly, as one speaks to a fox.";
  const [page] = readPages(answer, [{ of: "opening", date: "1991-05-15", told: opening }]);
  assert.match(page.text, /I mean no harm/);
});

test("an explicit preparation precedes the named event on that day only", () => {
  const person = normalizePerson({ name: "Lee Reed" });
  const date = "2001-06-04";
  const order = (text, point) => beatsOf(person, { plans: [{ text, comes: "You do.", date }], points: [{ date, ...point }] }).map(beat => beat.id);
  assert.deepEqual(order("Before I board, I fasten my belt and head for the ferry.", { seen: "The ferry runs aground." }), ["p0", "s0"]);
  assert.deepEqual(order("Before the recital begins, I check the keys.", { part: "evening", title: "Recital", seen: "It begins." }), ["p0", "s0"]);
  assert.deepEqual(order("Before I eat, I check the keys.", { title: "Recital", seen: "It begins." }), ["s0", "p0"]);
  assert.deepEqual(order("Before boarding the ferry, I buy a ticket.", { date: "2001-06-03", seen: "The ferry runs." }), ["s0", "p0"]);
});

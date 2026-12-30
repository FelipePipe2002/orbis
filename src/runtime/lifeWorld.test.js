/*! Open Historia — tests for a scenario's world to live in © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { asKnown, atSchool, castNamed, factsAhead, factsAt, fallenOf, isAlive, isFar, isLost, isPupil, unreachable, leavesSchool, livesAmong, livesInWorld, metIn, nearness, normalizeStoryNow, openingAt, personFromCast, placeInWorld, playable, pointOf, reconsiderStory, restless, scenesFor, settles, stageAt, stageTold, storyDue, storyHolds, storyThroughHold, tagsOn, termAt, thereIn, todoAt, withLeft, withSheet, withStory } from "./lifeWorld.js";
import { isFirstTurn, normalizePerson, worldWithPerson } from "./person.js";
import { addGameDays } from "./gameDates.js";

const life = {
  world: "An academy on an island.", letters: "by boat",
  facts: [{ text: "It rains." }, { from: "09-01", to: "05-31", for: ["student"], text: "It is term." }, { from: "2001-01-10", by: "fire", text: "The tower is a ruin." }],
  money: { unit: "crowns", usual: 100 }, things: ["lantern"],
  sheet: [{ key: "Hall", of: ["Oak", "Ash", "Not chosen"], unset: "Not chosen", tag: true, asks: "Their hall." }, { key: "Boat", asks: "Their boat." }],
  subjects: [{ name: "Sailing", what: "boats" }], gauges: [{ name: "Breath", usual: 70 }],
  stages: { day: "09-01", names: ["a first-year", "a second-year"], before: "about to begin", after: "done with it", caps: [10, 30, 50, 90], tags: ["student"], place: { town: "The Island", lives: "the {Hall} hall", from: "09-01", to: "05-31" } },
  roles: [{ id: "student", says: "a student", tags: ["student"], stage: true, paid: false }, { id: "cook", says: "a cook", tags: ["staff"] }],
  cast: {
    mara: { name: "Mara Voss", aliases: ["Mara"], born: "1989-03-01", is: "a student", school: [{ from: "2000-09-01", to: "2002-05-31" }], manner: "Quick.", skills: { Sailing: 20 },
      play: { from: "2000-08-31", work: "Student", tags: ["student"], entered: "2000-09-01", meant: { Hall: "Oak" }, sheet: { Hall: "Not chosen" }, town: "Port", lives: "a loft", trouble: "The sea", about: "Eleven.", people: [{ id: "orr", is: "her teacher", feels: 60 }, { name: "Ina Voss", is: "her mother", feels: 90 }] } },
    orr: { name: "Edmund Orr", aliases: ["Orr"], born: "1950-01-01", is: "a teacher", school: [{ from: "1980-01-01", to: "2001-01-09" }], dies: "2001-01-09", diesIn: "fire", skills: { Sailing: 80 } },
    shade: { name: "The Shade", apart: true, is: "nobody knows" },
  },
  story: [
    { id: "choice", date: "2000-09-02", title: "The choosing", who: ["Mara Voss"], for: ["first-2000"], own: true, sets: { key: "Hall", meant: { "Mara Voss": "Oak" } }, truth: "Everybody is given a hall.", seen: "A bowl of leaves.", opens: "Draw one.", needs: "" },
    { id: "fire", date: "2001-01-09", title: "The fire", who: ["Edmund Orr"], for: ["student"], dead: ["Edmund Orr"], truth: "Orr drops the lantern in the tower.", seen: "The tower burns.", needs: ["Orr has the lantern"] },
    { id: "war", date: "2001-04-01", title: "The war", who: ["Mara Voss"], for: ["port"], leaves: { who: ["Mara Voss"], as: "At sea" }, truth: "Ships come.", seen: "Ships.", opens: "They land.", needs: ["There is a fleet"], rests: ["fire"] },
    { id: "fair", date: "05-05", yearly: { from: 1990, to: 2010, except: [2002] }, title: "The fair", for: ["student"], stages: [2], but: ["Mara Voss"], seen: "Stalls.", truth: "", needs: "" },
  ],
  scenes: [{ id: "knots", for: ["student"], from: "09-05", to: "05-20", skip: ["12-20", "01-05"], weekday: true, with: ["orr"], where: "the quay", seen: "Rope.", opens: "Tie it." }, { id: "beds", for: ["student"], where: "the hall", seen: "Beds.", opens: "Who snores?" }],
};
const mara = () => normalizePerson(personFromCast(life, "mara"));

test("a world to live in is known by its story or its people", () => {
  assert.equal(livesInWorld({ life }), life);
  assert.equal(livesInWorld({ life: { world: "x" } }), null);
  assert.deepEqual(playable(life).map((one) => one.id), ["mara"]);
});

test("a life begins as one of the cast, with their people and what is still to be settled", () => {
  const one = mara();
  assert.equal(one.age, 11);
  assert.deepEqual(one.people.map((other) => other.name), ["Edmund Orr", "Ina Voss"]);
  assert.deepEqual(one.meant, { Hall: "Oak" });
  assert.deepEqual(one.gauges, { Breath: 70 });
  assert.equal(worldWithPerson({ life }, { castId: "mara" }, { date: "2000-08-31" }).person.name, "Mara Voss");
});

test("the years are counted from the day of entering, and what belongs to the school ends with it", () => {
  assert.equal(stageAt(life, "2000-09-01", "2000-08-31"), 0);
  assert.equal(stageTold(life, "2000-09-01", "2000-08-31"), "about to begin");
  assert.equal(stageTold(life, "2000-09-01", "2001-09-01"), "a second-year");
  assert.equal(stageTold(life, "2000-09-01", "2002-09-01"), "done with it");
  assert.equal(stageTold(life, "", "2002-09-01"), "");
  assert.deepEqual(tagsOn(life, mara(), "2000-10-01"), ["student", "first-2000"]);
  assert.deepEqual(tagsOn(life, mara(), "2003-10-01"), []);
  assert.equal(leavesSchool(life, mara(), "2002-08-20", "2002-09-03"), "done with it");
  assert.equal(leavesSchool(life, mara(), "2001-08-20", "2001-09-03"), "");
});

test("somebody new who comes in the holidays begins the year that is ahead, and does not know yet what a point will settle", () => {
  const first = placeInWorld(life, { role: "a student", stage: 1, sheet: { Hall: "Ash", Boat: "a skiff" } }, "2000-08-31");
  assert.equal(first.entered, "2000-09-01");
  assert.deepEqual(first.meant, { Hall: "Ash" });
  assert.deepEqual(first.tags, ["student"]);
  assert.equal(first.sheet[0].value, "Not chosen");
  const second = placeInWorld(life, { role: "a student", stage: 2, sheet: { Hall: "Ash" } }, "2000-10-05");
  assert.equal(second.entered, "1999-09-01");
  assert.equal(second.meant, undefined);
  assert.deepEqual(second.tags, ["student", "ash"]);
  assert.equal(placeInWorld(life, { role: "a cook" }, "2000-08-31").paid, true);
});

test("facts hold in their days, for whom they are meant, and not where what they come of came otherwise", () => {
  assert.equal(factsAt(life, "2000-10-01", ["student"]), "It rains. It is term.");
  assert.equal(factsAt(life, "2001-07-01", ["student"]), "It rains. The tower is a ruin.");
  assert.equal(factsAt(life, "2001-07-01", [], { points: { fire: { standing: "off" } } }), "It rains.");
  assert.equal(factsAt(life, "2001-07-01", [], { points: { fire: { standing: "done", how: "Orr was stopped." } } }), "It rains.");
});

test("a point is theirs, near or far, and the days stop at the first that is theirs", () => {
  const due = storyDue(life, null, mara(), { from: "2000-08-31", to: "2001-06-01" });
  assert.deepEqual(due.map((point) => [point.id, point.near]), [["choice", "mine"], ["fire", "near"], ["war", "mine"], ["fair@2001", "far"]]);
  assert.equal(storyHolds(due).id, "war", "what only settles something of them is passed through");
  const own = (id, date) => ({ id, date, near: "mine", opens: "Now." });
  assert.equal(storyHolds([own("train", "2000-09-01"), own("lake", "2000-09-01"), own("feast", "2000-09-02"), own("duel", "2000-10-01")]).id, "feast", "one evening is told through to its end");
  const other = { name: "Pim", tags: ["student"], entered: "2000-09-01" };
  assert.equal(nearness(life.story[0], other, life), "mine");
  assert.equal(nearness({ ...life.story[0], own: false }, other, life), "near");
  assert.equal(nearness(life.story[2], other, life), "far");
  assert.deepEqual(storyDue(life, { points: { fire: { standing: "off" } } }, other, { from: "2000-09-03", to: "2002-08-01" }).filter((point) => point.near !== "far").map((point) => point.id), []);
});

test("a late entrant who continued the opening reaches the choice before supper on the first day", () => {
  const date = "2000-09-01";
  const moment = (id, day = date) => ({ id, date: day, for: ["student"], own: true, opens: "What now?" });
  const choosing = { ...moment("choice", "09-01"), yearly: { from: 1999 }, stages: [1], sets: { key: "Hall" }, late: "Another place for {name}." };
  const world = { ...life, story: [moment("arrival"), choosing, moment("supper"), moment("race", "2000-09-05")] };
  const arrival = placeInWorld(world, { role: "student", stage: 2, sheet: { Hall: "Not chosen" }, meant: { Hall: "Ash" } }, date);
  const person = { name: "Pim", ...arrival, diary: ["start", "opening", "next"].map((kind) => ({ kind, date, round: 0 })) };
  assert.equal(stageAt(world, person.entered, date), 2);
  assert.equal(person.sheet[0].value, "Not chosen");
  const from = isFirstTurn(person) ? addGameDays(date, -1) : date;
  const due = storyDue(world, null, person, { from, to: "2000-09-06" });
  const { hold, points } = storyThroughHold(due);
  assert.equal(hold.id, "supper");
  assert.deepEqual(points.map((point) => point.id), ["arrival", "choice@2000", "supper"]);
  const choice = points[1];
  assert.deepEqual([choice.near, choice.seen], ["mine", "Another place for Pim."]);
  const { key, meant } = settles(world, choice, person);
  const after = withSheet(world, person, key, meant);
  assert.equal(after.sheet[0].value, "Ash");
  assert.deepEqual(after.tags, ["student", "ash"]);
  const now = withStory(null, { open: hold.id, points: [{ id: choice.id, standing: "done" }] }, { date });
  assert.ok(!storyDue(world, now, after, { from, to: date }).some((point) => point.id === choice.id));
});

test("without a stop the whole list of due points stays", () => {
  const due = storyDue(life, null, mara(), { from: "2000-08-31", to: "2001-02-01" });
  assert.deepEqual(due.map((point) => point.id), ["choice", "fire"]);
  assert.deepEqual(storyThroughHold(due), { hold: null, points: due });
  assert.deepEqual(storyThroughHold([]), { hold: null, points: [] });
});

test("what comes every year has an id of its own for each, and is found by it", () => {
  assert.equal(pointOf(life, "fair@2001").date, "2001-05-05");
  assert.equal(pointOf(life, "fair"), null);
  assert.equal(pointOf(life, "fire@2001"), null);
  assert.equal(pointOf(life, "fire").id, "fire");
});

test("only what names somebody or something the player had to do with can be touched, each fact once", () => {
  const more = { ...life, story: [...life.story, { id: "later", date: "2001-03-01", needs: ["Orr has the lantern", "Orr is alive"], truth: "", seen: "x" }] };
  const ahead = (said, now = null) => factsAhead(more, now, "2000-10-01", { said, but: "Mara Voss" });
  assert.deepEqual(ahead("I write a long letter to my mother"), []);
  assert.deepEqual(ahead("I ask Orr's opinion of the wind"), ["Orr has the lantern", "Orr is alive"]);
  assert.deepEqual(ahead("I hide the lantern under my bed"), ["Orr has the lantern"]);
  assert.deepEqual(ahead("I tell Mara the truth"), [], "their own name is no reason");
  more.story.push({ id: "after", date: "2001-05-01", needs: ["Orr is dead"], rests: ["fire"], truth: "", seen: "x" });
  assert.deepEqual(ahead("I ask Orr"), ["Orr has the lantern", "Orr is alive"], "what is only so later is not held against today");
  const now = withStory(null, { fallen: [{ fact: "Orr has the lantern", words: "I hide it" }] }, { date: "2000-10-02" });
  assert.deepEqual(ahead("I ask Orr", now), ["Orr is alive"], "what has fallen is not asked again");
  assert.deepEqual(fallenOf(more.story.find((point) => point.id === "later"), now).map((one) => one.words), ["I hide it"]);
  assert.deepEqual(restless(more.story.filter((point) => !point.yearly), now).map((point) => point.id), ["fire", "later"]);
  assert.deepEqual(factsAhead(more, null, "2001-02-01", { said: "Orr's grave" }), [], "whoever is dead is not there to be named");
});

test("an explicit earlier event can cancel a later choice even when the author entered no conditions", () => {
  const crossing = { id: "crossing", rests: ["bridge"], date: "2026-04-08", who: ["Rae"], opens: "Stop the lorry?" };
  const now = withStory(null, { points: [{ id: "bridge", standing: "off" }] });
  assert.deepEqual(restless([crossing], now), [crossing]);
  for (const earlier of [
    { id: "bridge", standing: "done" },
    { id: "bridge", standing: "done", how: "A different design was chosen." },
    { id: "bridge", standing: "changed", how: "The bridge is narrower." },
  ]) assert.deepEqual(restless([crossing], withStory(null, { points: [earlier] })), []);
  assert.deepEqual(restless([crossing], null), [], "a missing record in an older save is not a cancellation");
  for (const standing of ["done", "changed", "off"]) {
    assert.deepEqual(restless([crossing], withStory(now, { points: [{ id: "crossing", standing }] })), []);
  }
});

test("a lost prerequisite removes its whole chain of choices on short and long skips alike", async () => {
  const world = { story: [
    { id: "delivery", date: "2026-04-12", rests: ["crossing"], who: ["Rae"], opens: "Sign for the delivery?" },
    { id: "crossing", date: "2026-04-08", rests: ["permit", "bridge"], needs: [], who: ["Rae"], opens: "Stop the lorry?" },
    { id: "bridge", date: "2026-04-06", needs: ["The road is ready."], who: ["Rae"] },
    { id: "fair", date: "2026-04-14", rests: ["permit"], who: ["Rae"], opens: "Buy a ticket?" },
  ] };
  const person = { name: "Rae" };
  const start = withStory(null, { points: [{ id: "permit", standing: "done" }], fallen: [{ fact: "The road is ready.", words: "The road washed out." }] });
  const play = async (now, from, to) => {
    const due = storyDue(world, now, person, { from, to });
    return reconsiderStory(due, now, { date: from, reconsider: async (point, known) => {
      assert.equal(point.id, "bridge", "an explicit link alone needs no model call");
      return withStory(known, { points: [{ id: point.id, standing: "off" }] }, { date: from });
    } });
  };
  const from = "2026-04-01";
  const to = "2026-04-16";
  const first = await play(start, from, "2026-04-09");
  assert.equal(first.points.delivery, undefined);
  const resumed = await play(JSON.parse(JSON.stringify(first)), "2026-04-09", to);
  const together = await play(start, from, to);
  for (const now of [resumed, together]) {
    for (const id of ["bridge", "crossing", "delivery"]) assert.equal(now.points[id].standing, "off");
    const left = storyDue(world, now, person, { from, to });
    assert.deepEqual(left.map(point => point.id), ["fair"]);
    assert.equal(storyHolds(left).id, "fair");
  }
  assert.deepEqual(Object.keys(start.points), ["permit"]);
});

test("an event with its own facts can still be revised when a linked predecessor disappears", async () => {
  const now = withStory(null, { points: [{ id: "bridge", standing: "off" }] });
  const points = [
    { id: "crossing", rests: ["bridge"], needs: ["A boat is available."] },
    { id: "delivery", rests: ["crossing"] },
  ];
  const amended = await reconsiderStory(points, now, { date: "2026-04-01", reconsider: async (point, known) => {
    assert.equal(point.id, "crossing");
    return withStory(known, { points: [{ id: point.id, standing: "changed", how: "A ferry crosses." }] });
  } });
  assert.equal(amended.points.crossing.how, "A ferry crosses.");
  assert.equal(amended.points.delivery, undefined, "the delivery can still go ahead");
  assert.deepEqual(restless(points, amended), []);
});

test("what rests on something that came otherwise is thought over, and comes as it was mended", () => {
  const due = (now) => storyDue(life, now, mara(), { from: "2001-03-01", to: "2001-04-02" });
  assert.deepEqual(restless(due(null), null), []);
  const changed = withStory(null, { points: [{ id: "fire", standing: "off" }] }, { date: "2001-01-09" });
  assert.deepEqual(restless(due(changed), changed).map((point) => point.id), ["war"]);
  const mended = withStory(changed, { points: [{ id: "war", standing: "changed", how: "One ship came.", seen: "A ship.", opens: "It lands." }] }, { date: "2001-03-01" });
  assert.deepEqual(restless(due(mended), mended), [], "once is enough");
  assert.deepEqual([due(mended)[0].seen, due(mended)[0].opens], ["A ship.", "It lands."]);
});

test("a point settles a line of the sheet, and the tag goes with it", () => {
  assert.deepEqual(settles(life, life.story[0], mara()), { key: "Hall", of: ["Oak", "Ash"], meant: "Oak" });
  assert.equal(settles(life, life.story[1], mara()), null);
  const one = withSheet(life, mara(), "Hall", "Ash");
  assert.equal(one.sheet[0].value, "Ash");
  assert.deepEqual(one.tags, ["student", "ash"]);
  assert.equal(one.meant, undefined);
  assert.deepEqual(withSheet(life, one, "Hall", "Oak").tags, ["student", "oak"]);
  const gone = withLeft(life, life.story[2], one);
  assert.deepEqual([gone.work, gone.entered, gone.tags], ["At sea", undefined, ["ash"]]);
});

test("on the run only those who came along are there, until it is over", () => {
  const away = withLeft(life, { leaves: { who: ["Mara Voss"], as: "On the run", lives: "a boat", company: ["Mara Voss", "Edmund Orr"] } }, normalizePerson({ ...mara(), lives: "a loft" }));
  assert.deepEqual([away.work, away.lives, normalizePerson(away).company.home], ["On the run", "a boat", "a loft"]);
  const [orr, mother] = away.people;
  assert.deepEqual([isFar(life, away, orr, "2001-04-10"), isFar(life, away, mother, "2001-04-10")], [false, true]);
  const back = withLeft(life, { returns: { who: ["Mara Voss"], as: "Home again" } }, away);
  assert.deepEqual([back.work, back.lives, back.company], ["Home again", "a loft", undefined]);
});

test("uncatalogued neighbours share the term even in saves without a placement", () => {
  const met = "2000-10-01";
  const friend = { name: "Jo", is: "une amie", met, since: "2001-02-01" };
  const one = { ...mara(), diary: [{ kind: "opening", who: friend.name, date: met }] };
  const near = (person, other = friend) => !isFar(life, person, other, "2001-02-01");
  assert.ok(near(one));
  assert.ok(!near(one, { ...friend, away: true }));
  assert.ok(!near(one, { ...friend, at: "elsewhere" }));
  assert.ok(!near({ ...one, diary: [{ ...one.diary[0], kind: "heard" }] }));
  assert.ok(isFar(life, one, friend, "2001-07-01"));
  const shared = (since, name) => ({ ...mara(), week: { since, hours: [{ with: name }] } });
  assert.ok(near(shared(met, friend.name)));
  assert.ok(!near(shared("2001-07-01", friend.name)));
  assert.ok(!near(shared(met, "Edmund Orr"), one.people[0]), "the cast's dates still hold");
});

test("in term they live at the school, and who is not there can only write", () => {
  const one = withSheet(life, mara(), "Hall", "Oak");
  assert.deepEqual(termAt(life, one, "2000-10-01"), { town: "The Island", lives: "the Oak hall" });
  assert.equal(termAt(life, one, "2001-07-01"), null);
  const [orr, mother] = one.people;
  assert.deepEqual([isFar(life, one, orr, "2000-10-01"), isFar(life, one, mother, "2000-10-01")], [false, true]);
  assert.deepEqual([isFar(life, one, orr, "2001-07-01"), isFar(life, one, mother, "2001-07-01")], [true, false]);
  assert.equal(isFar(life, { ...one, entered: "" }, mother, "2000-10-01"), false);
});

test("somebody is at the school while what keeps them there holds", () => {
  const orr = { ...life.cast.orr, while: "Orr has the lantern" };
  const now = withStory(null, { fallen: [{ fact: "Orr has the lantern", words: "x" }] }, { date: "2000-10-01" });
  assert.deepEqual([atSchool(orr, "2000-10-05"), atSchool(orr, "2000-10-05", now)], [true, false]);
  assert.equal(factsAt({ facts: [{ text: "Orr teaches.", while: "Orr has the lantern" }] }, "2000-10-05", [], now), "");
});

test("who dies in a point lives on where it came otherwise", () => {
  const { orr } = life.cast;
  assert.equal(isAlive(orr, "2001-02-01"), false);
  assert.equal(isAlive(orr, "2001-02-01", { points: { fire: { standing: "done", how: "Orr was stopped." } } }), true);
  assert.equal(isAlive(orr, "2001-02-01", { points: { fire: { standing: "done", how: "as it was written" } } }), false);
  assert.equal(isAlive(orr, "2001-02-01", { points: { fire: { standing: "done", how: "It was the boathouse.", dead: ["Edmund Orr"] } } }), false);
  assert.deepEqual(castNamed(life, "Orr, the Shade and Mara", "2000-10-01").map((one) => one.name), ["Mara Voss", "Edmund Orr"]);
  assert.deepEqual(castNamed(life, "Mara", "1980-01-01"), [], "not born yet");
  assert.deepEqual(thereIn(life, life.story[1], mara()).map((one) => one.name), ["Edmund Orr"]);
  assert.deepEqual(thereIn(life, { ...life.story[1], elsewhere: ["Edmund Orr"] }, mara()), [], "who is still to come is not given away");
});

test("those who were in it together know each other after it", () => {
  assert.deepEqual(metIn(life, { who: ["Mara Voss"], meets: ["orr", "shade"] }).map((one) => one.name), ["Edmund Orr", "Mara Voss"]);
  assert.deepEqual(metIn(life, { who: Array(9).fill("Mara Voss") }), []);
});

test("pupils of the cast learn on with the years", () => {
  const sails = (date) => asKnown(life.cast.mara, { date }).skills.find((skill) => skill.name === "Sailing").value;
  assert.equal(sails("2000-08-31"), 20);
  assert.equal(sails("2002-09-10"), 36);
});

test("everyday moments come on their days, with whoever is there, and others before the same again", () => {
  const one = mara();
  const found = scenesFor(life, null, one, { from: "2000-10-01", to: "2000-10-22", roll: () => 0 });
  assert.deepEqual(found.map((scene) => scene.scene), ["knots", "beds"]);
  assert.deepEqual(found[0].meets, ["orr"]);
  assert.equal(found[0].near, "mine");
  assert.deepEqual(scenesFor(life, null, one, { from: "2000-12-22", to: "2000-12-29", roll: () => 0 }).map((scene) => scene.scene), ["beds"], "none of term in the holidays");
  assert.deepEqual(scenesFor(life, null, one, { from: "2001-01-20", to: "2001-01-29", roll: () => 0 }).map((scene) => scene.scene), ["beds"], "the teacher is dead");
  assert.deepEqual(scenesFor(life, { scenes: ["beds"] }, one, { from: "2000-10-01", to: "2000-10-08", roll: () => 0.5 }).map((scene) => scene.scene), ["knots"]);
  assert.deepEqual(scenesFor(life, null, one, { from: "2000-10-01", to: "2000-10-01" }), []);
});

test("what has become of the story is kept, and nothing else", () => {
  const now = withStory(null, { points: [{ id: "fire", standing: "changed", how: "The boathouse burns." }], open: "war", scenes: ["beds"], changes: ["Orr has lost the lantern."] }, { date: "2000-11-01" });
  assert.deepEqual(now.points.fire, { standing: "changed", how: "The boathouse burns.", date: "2000-11-01" });
  assert.equal(now.open, "war");
  assert.deepEqual(now.scenes, ["beds"]);
  assert.deepEqual(normalizeStoryNow({ points: { x: { standing: "odd" } }, open: 3, junk: 1 }), { points: {}, open: "3", scenes: [], fallen: [], changes: [] });
});

test("a pupil is one of the cast of that age who is there, or somebody else who is one", () => {
  assert.equal(isPupil(life, { name: "Mara Voss" }, "2000-10-01"), true);
  assert.equal(isPupil(life, { name: "Edmund Orr" }, "2000-10-01"), false);
  assert.equal(isPupil(life, { name: "Pim", is: "a friend from her year", at: "school" }, "2000-10-01"), true);
  assert.equal(isPupil(life, { name: "Hild", is: "her Head of House", at: "school" }, "2000-10-01"), false);
  assert.equal(isPupil(life, { name: "Ina Voss", is: "her mother" }, "2000-10-01"), false);
});

test("whom nobody can find is not at the school, not named, and out of reach but for those they hide with", () => {
  // An absence cannot start before the event that causes it.
  const away = { ...life, story: [...life.story, { id: "departure", date: "2000-11-01" }], cast: { ...life.cast, orr: { ...life.cast.orr, gone: [{ from: "2000-11-01", to: "2000-11-30", by: "departure" }] } } };
  const one = mara();
  const lost = (date, person = one, now = null) => isLost(away, person, { name: "Edmund Orr" }, date, now);
  assert.deepEqual([lost("2000-10-31"), lost("2000-11-05"), lost("2000-12-01")], [false, true, false]);
  assert.equal(lost("2000-11-05", one, { points: { departure: { standing: "off" } } }), false, "it never came to that");
  assert.equal(lost("2000-11-05", { ...one, company: { with: ["Edmund Orr"] } }), false);
  assert.equal(atSchool(away.cast.orr, "2000-11-05"), false);
  assert.deepEqual(castNamed(away, "I look for Orr", "2000-11-05"), []);
});

test("whoever comes in a later year is settled as the first ones are, by who they are", () => {
  const late = placeInWorld(life, { role: "a student", stage: 2, sheet: { Hall: "Not chosen" } }, "2000-08-31");
  assert.equal(late.entered, "1999-09-01");
  const choice = { ...life.story[0], for: ["student"], stages: [1] };
  assert.equal(nearness(choice, { name: "Pim", ...late }, life), "mine");
  assert.equal(nearness(choice, { name: "Pim", ...late, sheet: [{ key: "Hall", value: "Ash" }] }, life), "far");
  assert.deepEqual(settles(life, choice, { name: "Pim", ...late }), { key: "Hall", of: ["Oak", "Ash"], meant: "" });
});

test("what could be done, and where a life begins, is by the day and by who they are", () => {
  const world = { stages: { day: "09-01", names: ["a first-year", "a second-year"], tags: ["student"] }, todo: [{ from: "09-01", to: "09-01", for: ["student"], text: "I board the boat." }, { from: "12-19", to: "01-05", text: "I stay in bed." }, { from: "09-01", to: "09-30", stages: [2], text: "I greet my friends." }], openings: [{ from: "08-01", to: "08-31", text: "At home." }] };
  const someone = { tags: ["student"], entered: "2000-09-01" };
  assert.deepEqual(todoAt(world, someone, "2001-09-01"), ["I board the boat.", "I greet my friends."]);
  assert.deepEqual(todoAt(world, { tags: ["keeper"] }, "2002-01-02"), ["I stay in bed."]);
  assert.deepEqual([todoAt(world, someone, undefined), todoAt(world, someone, ""), todoAt(world, null, "2002-01-02")], [[], [], []], "a page that is only being loaded has no day yet");
  assert.deepEqual([openingAt(world, someone, "2001-08-15"), openingAt(world, someone, "2001-10-15"), openingAt(null, someone, "2001-08-15")], ["At home.", "", ""]);
});

test("whoever is settled in a later year is not told of as one of the first", () => {
  const world = { roles: [{ id: "student", says: "a student", tags: ["student"], stage: true }], stages: { day: "09-01", names: ["first", "second"], tags: ["student"] }, sheet: [{ key: "House", of: ["Red", "Not yet"], unset: "Not yet" }], story: [{ id: "choosing", date: "2001-09-02", stages: [1], for: ["student"], own: true, sets: { key: "House" }, seen: "The new ones stand in a line.", late: "One more is called: {name}.", opens: "It is {name}'s turn." }] };
  const due = (entered, value) => storyDue(world, null, { name: "Mara", tags: ["student"], entered, sheet: [{ key: "House", value }] }, { from: "2001-09-01", to: "2001-09-03" })[0];
  assert.equal(due("2001-09-01", "Not yet").seen, "The new ones stand in a line.");
  assert.equal(due("2000-09-01", "Not yet").seen, "One more is called: Mara.");
  assert.equal(due("2000-09-01", "Red").near, "far");
});

test("somebody of the cast lives among their own: those they are named with first, pupils with pupils, and nobody at home", () => {
  const pupil = (name, born, hall, about = []) => ({ name, born, is: "a student", about, school: [{ from: "2000-09-01", to: "2002-05-31" }], play: { sheet: { Hall: hall } } });
  const world = { ...life, cast: { ...life.cast, bo: pupil("Bo Lind", "1989-01-01", "Ash"), cy: pupil("Cy Marsh", "1985-01-01", "Ash", ["Mara Voss is his friend."]), di: pupil("Di Holt", "1987-01-01", "Oak") } };
  const { place, around } = livesAmong(world, { name: "Nell" }, world.cast.mara, "2000-10-01");
  assert.deepEqual([place, around.map((one) => one.name)], ["The Island", ["Cy Marsh", "Di Holt", "Bo Lind"]]);
  assert.ok(!livesAmong(world, { name: "Bo Lind" }, world.cast.mara, "2000-10-01").around.some((one) => one.name === "Bo Lind"));
  assert.deepEqual(livesAmong(world, { name: "Nell" }, world.cast.mara, "2002-07-01"), { place: "", around: [] });
});

test("a postal interruption doesn't make someone disappear, and only blocks a distant postal chat", () => {
  const one = { name: "Rae Bell", noMail: [{ from: "2028-03-16", to: "2028-03-21" }] };
  const life = { letters: "by courier", cast: { rae: one } };
  const person = { name: "Ben", company: { with: [] } };
  assert.ok(unreachable(life, person, one, "2028-03-18"));
  assert.ok(!unreachable(life, person, one, "2028-03-22"));
  assert.ok(!unreachable(life, { ...person, company: { with: [one.name] } }, one, "2028-03-18"));
  assert.ok(!unreachable({ ...life, letters: "" }, person, one, "2028-03-18"));
});

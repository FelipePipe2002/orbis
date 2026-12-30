/*! Open Historia — tests for a scenario's hidden story in one life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { AS_WRITTEN, withStory } from "../../runtime/lifeWorld.js";
import { activeAt } from "../../runtime/castProfile.js";
import { normalizePerson } from "../../runtime/person.js";
import { buildStoriesRequest, isEcho, readStories } from "./personRequest.js";
import { atSceneEnd, buildFallenRequest, buildInsteadRequest, buildPaperRequest, buildSettleRequest, buildStillRequest, canStill, buildTouchedRequest, isFallen, publicEvent, readInstead, readPaper, readSettled, readTouchedFacts, reportOf, settledOn, settleStory } from "./personStory.js";

const mara = normalizePerson({ name: "Mara Voss", ready: true, age: 11, work: "Student", town: "Port", people: [{ name: "Edmund Orr", is: "her teacher", feels: 60 }, { name: "Ina Voss", is: "her mother", feels: 90 }], diary: [] });
const fire = { id: "fire", date: "2001-01-09", title: "The fire", who: ["Edmund Orr"], truth: "Orr drops the lantern in the tower because he is a traitor.", seen: "The tower burns.", opens: "The stairs are still free.", needs: ["Orr has the lantern"], dead: ["Edmund Orr"], public: "The tower has burnt down.", headline: "Fire", great: true };
const page = { date: "2001-01-02", title: "The quay", plan: "Take the lantern from Orr", went: "done", lines: [{ who: "Edmund Orr", says: "Give it back." }] };

test("whether what a point rests on has fallen is held against the report alone, by words that are in it", () => {
  const report = reportOf([page], "Mara Voss");
  assert.match(report[0], /Mara Voss set out to .*Take the lantern/);
  const request = buildTouchedRequest(report, fire.needs);
  assert.doesNotMatch(JSON.stringify(request), /traitor/, "nothing is said of what is to come");
  const [, , untrue] = request.tool.schema.properties.fact1.properties.now.enum;
  const read = (now, words) => readTouchedFacts({ fact1: { against: "x", now, words } }, fire.needs, report);
  assert.deepEqual(read(untrue, "Take the lantern from Orr"), [{ fact: "Orr has the lantern", words: "Take the lantern from Orr" }]);
  assert.deepEqual(read(untrue, "Orr has the lantern"), [], "the statement given back");
  assert.deepEqual(read(untrue, "She sank the lantern in the harbour"), [], "not in the report");
  assert.deepEqual(read("it is still true after that", "Take the lantern from Orr"), [], "nothing was found against it");
  const found = { fact1: { against: "Mara set out to take the lantern from Orr", now: "it is still true after that", words: "" } };
  assert.deepEqual(readTouchedFacts(found, fire.needs, report), [], "an argument against a statement cannot reverse the verdict");
  assert.deepEqual(readTouchedFacts({ fact1: { ...found.fact1, now: "the report does not touch it" } }, fire.needs, report), []);
  const check = { fact: "Orr has the lantern", words: "Orr handed the lantern to Mara." };
  const { which: sure } = buildFallenRequest(check).tool.schema.properties;
  assert.deepEqual(sure.enum.map(which => isFallen({ which, happened: check.words }, check)), [false, true]);
  assert.deepEqual(buildFallenRequest({ fact: "Orr is free", words: "He is in the hills", undone: ["Orr has been caught", "Orr has died"] }).tool.schema.properties.which.enum, ["none of these", "Orr has been caught", "Orr has died"]);
  assert.equal(buildFallenRequest({ fact: "Orr is alive", words: "x", undone: "Orr has died" }).tool.schema.properties.which.enum[1], "Orr has died");
});

test("an appointment is not evidence of dismissal even when the verifier repeats an option twice", () => {
  const fact = "Paz works at the clinic";
  const words = "The clinic hired Paz as its new receptionist.";
  const report = [words, "The post office dismissed its own clerk."];
  const undone = ["Paz resigned", "The clinic dismissed Paz"];
  const [silent, yes, no] = buildTouchedRequest(report, [fact]).tool.schema.properties.fact1.properties.now.enum;
  for (const now of [yes, silent, "unknown", undefined]) {
    assert.deepEqual(readTouchedFacts({ fact1: { now, against: words, words: "" } }, [fact], report), []);
  }
  const read = quote => readTouchedFacts({ fact1: { now: no, words: quote, against: words } }, [fact], report);
  assert.deepEqual(read(""), []);
  assert.deepEqual(read("The clinic dismissed Paz"), [], "the right words from two different events cannot be stitched into evidence");
  const check = { fact, words, report, undone };
  const invented = { which: undone[1], happened: undone[1] };
  assert.equal(isFallen(invented, check), false);
  assert.equal(isFallen({ which: undone[0] }, check), false);
  assert.match(buildFallenRequest(check).userMessage, /Paz works at the clinic/);
});

test("a family decision does not change the address of someone mentioned in passing", () => {
  const life = { cast: {
    alex: { name: "Alexander Cole", aliases: ["Alex", "Cole", "Ace"] },
    aunt: { name: "Susan Cole", aliases: ["Aunt Sue"] },
    other: { name: "Morgan West", aliases: ["Ace"] },
  } };
  const fact = "Alex lives with Susan Cole";
  const undone = "Alex moved away";
  const report = ["I want to spend the break with Alex. Mum nods. Then I will sign the form. Mum closes the trunk.",
    "Susan Cole signed the papers. Alexandra moved to a flat. Ace left home. Alexander Cole moved out."];
  const now = buildTouchedRequest(report, [fact]).tool.schema.properties.fact1.properties.now.enum[2];
  const check = (words, expected) => {
    const found = readTouchedFacts({ fact1: { now, words } }, [fact], report, life);
    assert.equal(found.length, expected ? 1 : 0, words);
    assert.equal(isFallen({ which: undone, happened: words }, { fact, report, undone, life }), expected, words);
  };
  check("Then I will sign the form.", false);
  check("Mum closes the trunk.", false);
  check("Susan Cole signed the papers.", false);
  check("Alexandra moved to a flat.", false);
  check("Ace left home.", false);
  check("Alexander Cole moved out.", true);
  const shared = "Ace lives on a farm";
  assert.deepEqual(readTouchedFacts({ fact1: { now, words: "Ace left home." } }, [shared], report, life), []);
});

test("a subject can be identified by an alias in another language or script", () => {
  const life = { cast: { a: { name: "Cecilia Márquez", aliases: ["Céci", "小茜"] } } };
  const fact = "Cecilia Márquez leads the team";
  const undone = "She left the team";
  const report = ["Céci dejó el equipo.", "小茜离开了队伍。"];
  const now = buildTouchedRequest(report, [fact]).tool.schema.properties.fact1.properties.now.enum[2];
  for (const words of report) {
    assert.deepEqual(readTouchedFacts({ fact1: { now, words } }, [fact], report, life), [{ fact, words }]);
    assert.equal(isFallen({ which: undone, happened: words }, { fact, report, undone, life }), true);
  }
});

test("explicit departures and missing property can still invalidate later events in the report's language", () => {
  for (const [fact, words, way] of [
    ["Paz works at the clinic", "Paz resigned from the clinic", "Paz left the job"],
    ["Inés tiene el diario", "Inés entregó el diario a Juan", "Inés regaló el diario"],
    ["阿云持有钥匙", "阿云把钥匙给了小华", "阿云交出了钥匙"],
  ]) {
    const report = ["“" + words + ".”"];
    const now = buildTouchedRequest(report, [fact]).tool.schema.properties.fact1.properties.now.enum[2];
    const found = readTouchedFacts({ fact1: { now, against: words, words } }, [fact], report);
    assert.deepEqual(found, [{ fact, words }]);
    const check = { ...found[0], report, undone: way };
    assert.equal(isFallen({ which: way, happened: words + "." }, check), true);
    assert.equal(isFallen({ which: "Some other outcome", happened: words }, check), false);
  }
});

test("a point that has lost what it rested on does not come, or comes as its page was mended", () => {
  const fallen = [{ fact: "Orr has the lantern", words: "Take the lantern" }];
  const { can } = buildStillRequest(fire, fallen).tool.schema.properties;
  assert.deepEqual(can.enum.map((one) => canStill({ can: one })), [false, true]);
  assert.match(buildStillRequest(fire, fallen, { before: [{ date: "2001-01-08", title: "The oil", truth: "Orr spills the oil." }] }).userMessage, /What it follows on\]\n- 2001-01-08, The oil: Orr spills the oil/);
  assert.deepEqual(readInstead(null, fire, fallen), { points: [{ id: "fire", standing: "off" }], changes: ['"The fire" will not come: it is no longer so that Orr has the lantern.'] });
  assert.match(buildInsteadRequest(fire, fallen).tool.schema.properties.seen.description, /mended/);
  const [other] = readInstead({ seen: "The boathouse burns.", opens: "The stairs are free.", how: "Orr set fire to the boathouse.", dies1: "dies in it all the same" }, fire, fallen).points;
  assert.deepEqual(other, { id: "fire", standing: "changed", how: "Orr set fire to the boathouse.", seen: "The boathouse burns.", opens: "The stairs are free.", dead: ["Edmund Orr"] });
});

test("how a point ended is as it was written unless something is told to differ", () => {
  const schema = buildSettleRequest(mara, fire, page).tool.schema.properties;
  assert.equal(readSettled({ told: "" }, fire), null);
  assert.deepEqual(readSettled({ told: "The tower was gone.", ended: schema.ended.enum[0], differs: "Orr lives." }, fire), { told: "The tower was gone.", how: AS_WRITTEN, dead: ["Edmund Orr"], changes: [] });
  const other = readSettled({ told: "They came down in time.", ended: schema.ended.enum[1], differs: "Orr lives." }, fire);
  assert.equal(other.how, "Orr lives.");
  assert.deepEqual(other.dead, []);
  const same = readSettled({ told: "It was Orr.", ended: schema.ended.enum[1], differs: "Orr died in the fire.", dies1: "dies in it all the same" }, fire);
  assert.equal(same.how, AS_WRITTEN, "whoever was to die has died: that it is told in other words is nothing new");
  const fair = { ...fire, dead: [], otherwise: ["the tower still stands"] };
  const { turned } = buildSettleRequest(mara, fair, page).tool.schema.properties;
  const ended = (which) => readSettled({ told: "So it was.", ended: schema.ended.enum[1], differs: "Orr wore a red hat.", turned: which }, fair).changes.length;
  assert.deepEqual([ended(turned.enum[0]), ended(turned.enum[1])], [0, 1]);
});

test("a first, immediate attempt beside an active speaker belongs to the end of the same scene", () => {
  const end = { ...page, over: true, lines: [{ me: true, says: "I am coming!" }, { who: "Ina Voss", says: "My leg!" }], turned: "Ina is trapped." };
  const now = { id: "a", text: "Right there beside Ina, I ask for help." };
  const later = { id: "b", text: "At dinner I visit Ina." };
  assert.equal(atSceneEnd(end, [now, later], end.date), now);
  assert.equal(atSceneEnd(end, [later, now], end.date), null);
  for (const other of [{ ...end, over: false }, { ...end, hangs: {} }, { ...end, turned: "" }, { ...end, date: "2001-01-08" }]) {
    assert.equal(atSceneEnd(other, [now], end.date), null);
  }
  for (const other of [{ day: end.date }, { approach: "bold" }, { text: "Right there beside Ed, I call for help." }, { text: "Right there beside Ina, {end at lunch}" }]) {
    assert.equal(atSceneEnd(end, [{ ...now, ...other }], end.date), null);
  }
  const request = buildSettleRequest(mara, fire, end, { follow: now });
  assert.match(request.userMessage, /Right there beside Ina/);
  assert.ok(request.tool.schema.required.includes("went"));
  assert.equal(readSettled({ told: "The rescue team arrived in time.", went: "done in part" }, fire).went, "part");
});

test("a warning cannot name a culprit supplied only in the hidden ending", () => {
  const point = { ...fire, truth: "The fire was started by Calder. Orr died getting the crew out.", public: "Calder was treated for burns." };
  const played = { ...page, plan: "", lines: [
    { me: true, says: "Someone set the fire!" }, { who: "Ina", says: "Call for help." },
  ] };
  const follow = { text: "Right here with Ina, I warn the first guard that someone started the fire." };
  const request = buildSettleRequest(mara, point, played, { follow });
  assert.match(request.systemPrompt, /outline and its alternatives are private/);
  assert.match(request.tool.schema.properties.did.description, /original speaker/);
  const answer = { did: "Mara named Calder as the culprit.", title: "Calder's Arson",
    told: "The guard came running. I immediately tell her that Calder started the fire, and she gives chase. The crew reached safety.",
    went: "done", ended: AS_WRITTEN };
  const result = readSettled(answer, point, { person: mara, page: played, follow });
  assert.deepEqual(result, { told: "The guard came running. The crew reached safety.", went: "done", how: AS_WRITTEN, dead: fire.dead, changes: [] });
  const named = { text: "Right here with Ina, I warn the guard that Calder started the fire." };
  assert.equal(readSettled(answer, point, { person: mara, page: played, follow: named }).told, answer.told);
  const told = "You warned the guard that someone started the fire, prompting her to call Calder. You were told that Calder had been rescued.";
  assert.equal(readSettled({ told }, point, { person: mara, page: played, follow }).told, told);
});

test("a story recap cannot put another speaker's accusation in the player's mouth", () => {
  const played = { ...page, lines: [
    { me: true, says: "What did you call her?" },
    { who: "Edmund Orr", says: "You are a rotten cheat, Mara!" },
  ] };
  const visible = "Orr sneered at Mara, calling her a rotten cheat.";
  const claimed = "Mara Voss stepped up beside her teammate, calling him a rotten cheat.";
  const read = () => readSettled({ told: claimed + " " + visible }, fire, { person: mara, page: played }).told;
  assert.equal(read(), visible);
  played.lines.push({ me: true, says: "You are a rotten cheat yourself!" });
  assert.equal(read(), claimed + " " + visible);
});

test("a hidden outcome cannot be replaced by an earlier state of the same object", () => {
  const point = { title: "The evacuation", truth: "The sealed ledger is destroyed." };
  const lead = "The wounded clerk was carried out for treatment.";
  const told = "The wounded clerk was carried out for treatment, while the sealed ledger remains hidden.";
  const read = (text, source = point) => readSettled({ told: text }, source, { person: mara, page });
  assert.equal(read(told).told, lead);
  assert.equal(read(told, { truth: "The clerk destroys the sealed ledger." }).told, lead);
  assert.equal(read("The sealed ledger is still intact."), null);
  for (const text of [
    "The brass ledger is still hidden.", "The sealed ledger case is safe.",
    "We wondered whether the sealed ledger was safe.", "The sealed ledger was hidden. The sealed ledger was destroyed.",
  ]) assert.equal(read(text).told, text);
  const changed = { ...point, otherwise: ["The sealed ledger is safe."] };
  assert.equal(readSettled({ told, turned: changed.otherwise[0] }, changed, { person: mara, page }).told, told);
  assert.equal(readSettled({ told }, point, { person: mara, page, fallen: [{ fact: "The clerk has the ledger" }] }).told, told);
  assert.equal(read(told, { ...point, now: { how: "The sealed ledger is safe." } }).told, told);
});

test("a settled ending cannot switch a quoted speaker or give a silent companion a voice", () => {
  const played = { ...page, lines: [{ who: "Ina", says: "Save the crew first." }, { who: "Orr", says: "Take the ladder." }] };
  const life = { cast: { bird: { name: "Blue Sky", animal: true, aliases: ["Swift"] } } };
  const read = sentence => readSettled({ told: sentence + " The hatch opened." }, fire, { person: mara, page: played, life }).told;
  assert.equal(read("Orr says, “Save the crew first.”"), "The hatch opened.");
  assert.equal(read("“Save the crew first,” says Orr."), "The hatch opened.");
  assert.match(read("“Save the crew first,” says Ina."), /says Ina/);
  assert.equal(read("“Use the ladder,” Swift whispers."), "The hatch opened.");
  assert.match(read("Orr calls to Swift."), /Orr calls/);
  life.cast.bird.speaks = true;
  assert.match(read("“Use the ladder,” Swift whispers."), /Swift whispers/);
});

test("a closed exchange supplies its actual last state after the story outline", () => {
  const point = { title: "The harbour", date: page.date, truth: "Ina swims to the shore and calls for help." };
  const end = { ...page, lines: [{ me: true, says: "Catch the rope!" }], turned: "Ina is trapped under a beam." };
  const request = buildSettleRequest(mara, point, end);
  assert.ok(request.userMessage.indexOf(end.turned) > request.userMessage.indexOf(point.truth));
  assert.match(request.userMessage, /rescue or recovery/);
  const unwritten = buildSettleRequest(mara, point, { ...end, lines: [] });
  assert.doesNotMatch(unwritten.userMessage, /Where the played exchange actually ended/);
});

test("a fixed story point asks for the visible outcome, never a change it cannot record", () => {
  const point = { title: "The spill", date: page.date, truth: "The mayor secretly ordered the leak. Ina closes the valve. Her crew gets a medal." };
  const midRescue = { ...page, lines: [{ me: true, says: "Turn it left!" }, { who: "Ina", says: "The wheel is stuck!" }] };
  const request = buildSettleRequest(mara, point, midRescue);
  const fields = request.tool.schema.properties;
  assert.deepEqual(request.tool.schema.required, ["did", "title", "told", "verdict", "proof"]);
  assert.deepEqual(fields.verdict.enum, ["confirmed", "changed", "unverified"]);
  assert.ok(request.userMessage.indexOf("Fixed final outcome") > request.userMessage.indexOf("The wheel is stuck"));
  assert.match(request.userMessage, /lasting visible consequence/);
  assert.match(fields.told.description, /No hidden causes/);
  assert.ok(fields.told.maxLength <= 360);
  const told = "Ina used a wrench to close the valve. Her crew received a medal.";
  assert.deepEqual(readSettled({ told }, point), { told, how: AS_WRITTEN, changes: [], dead: [] });
  const blocked = buildSettleRequest(mara, point, midRescue, { fallen: [{ fact: "The valve exists", words: "It was removed." }] });
  assert.doesNotMatch(blocked.userMessage, /Fixed final outcome/);
  assert.match(blocked.userMessage, /Never restore/);
  assert.ok(buildSettleRequest(mara, { ...point, otherwise: ["The harbour flooded."] }, midRescue).tool.schema.properties.turned);
  assert.ok(buildSettleRequest(mara, { ...point, dead: ["Orr"] }, midRescue).tool.schema.properties.ended);
});

test("an old scenario can continue from an initial denial without confusing the witness with the affected person", async () => {
  const point = { id: "film", title: "Last reel", date: page.date, truth: "The director bribed a guard. Ina sees her parents on the film." };
  const played = { ...page, lines: [{ me: true, says: "Can you see them?" }, { who: "Ina", says: "No. There's only static." }] };
  const proof = "Ina recognised both her parents on the screen.";
  const replies = [{ told: "Ina saw nothing but static. You left her to try again.", verdict: "unverified", proof: "" },
    { told: "The projectionist threaded a second reel. " + proof + " [Secret] The director bribed a guard.", verdict: "confirmed", proof }];
  const result = await settleStory(async request => {
    if (replies.length === 1) assert.match(request.userMessage, /beyond the last setback/u);
    return replies.shift();
  }, mara, point, played, {});
  assert.equal(replies.length, 0);
  assert.equal(result.how, AS_WRITTEN);
  assert.deepEqual(result.record, { observation: "observed", witnessed: proof });
  assert.doesNotMatch(JSON.stringify(result), /bribed|guard/iu);
  const missed = await settleStory(async () => ({ told: "The usher closed the door before you could enter.", verdict: "confirmed", proof: "unseen" }), mara, point, played, {});
  assert.deepEqual(missed.record, { observation: "missed" });
});

test("consuming an inconclusive legacy scene cannot release linked facts, deaths or unearned rewards", async () => {
  const life = { story: [fire] };
  const storyNow = { open: fire.id, points: {} };
  const context = { life, storyNow, settles: { key: "Medal", of: ["Gold"] } };
  const told = "The searchers looked for Orr. You did not see him drop the lantern.";
  for (const answer of [{}, { verdict: "unverified" }, { verdict: "confirmed", proof: fire.truth }, { verdict: "changed", proof: page.plan },
    { verdict: "confirmed", proof: "The searchers looked for Orr." }, { verdict: "confirmed", proof: "see him drop the lantern" }]) {
    let attempts = 0;
    const result = await settleStory(async () => {
      attempts++;
      return { told, settled: "Gold", ...answer };
    }, mara, fire, page, context);
    assert.equal(attempts, 2);
    assert.equal(result.told, told);
    assert.deepEqual(result.record, { observation: "unresolved" });
    assert.deepEqual(result.dead, []);
    assert.deepEqual(result.changes, []);
    assert.equal(result.settled, undefined);
    const now = withStory(storyNow, { open: "", points: [{ id: fire.id, standing: "done", how: result.how, ...result.record }] }, { date: fire.date });
    assert.deepEqual(now.points.fire, { date: fire.date, standing: "done", observation: "unresolved" });
    assert.equal(activeAt({ by: fire.id }, fire.date, now, life), false);
    assert.doesNotMatch(JSON.stringify(result), /traitor/iu);
  }
});

test("a completed intervention can change a legacy ending, while a player proposal or secret alone cannot", async () => {
  const point = { id: "archive", date: page.date, title: "The archives", truth: "The sealed ledger is destroyed." };
  const proof = "You rescue the ledger from the burning shelves.";
  const told = "The sealed ledger is intact. The officials carry it to a waiting van.";
  const act = line => settleStory(async () => ({ told, verdict: "changed", proof }),
    mara, point, { ...page, lines: [{ me: true, says: proof }, line] }, {});
  const saved = await act({ says: proof });
  assert.equal(saved.how, told);
  assert.deepEqual(saved.changes, [told]);
  assert.deepEqual(saved.record, { observation: "observed", witnessed: proof });
  for (const line of [{ says: proof, private: true }, { says: proof, who: "Orr" }, { says: "You wait." }]) {
    assert.equal((await act(line)).record.observation, "unresolved");
  }
  const prior = { standing: "changed", how: "The archive is closed for repairs." };
  const old = await settleStory(async () => ({ told: "The gate never opened." }), mara, point, page, { storyNow: { points: { archive: prior } } });
  assert.equal(old.how, prior.how);
  assert.deepEqual(old.changes, [prior.how]);
});

test("a pending plan and the outcome of a story are settled separately", () => {
  const point = { id: "ferry", date: page.date, title: "The lost parcel", truth: "Ina finds the parcel and earns a place on the crew.", otherwise: ["Ina did not join the crew"] };
  const played = { ...page, plan: "I ask the captain for a rope.", hangs: { went: "done" }, went: "", lines: [
    { me: true, says: "Please throw me a rope." }, { who: "Captain", says: "There are none left." }, { says: "Ina sets off after the parcel." },
  ] };
  const request = buildSettleRequest(mara, point, played);
  const fields = request.tool.schema.properties;
  assert.match(request.userMessage, /Ina sets off after the parcel/);
  assert.match(fields.turned.description, /unfinished attempt/);
  assert.match(fields.went.description, /I ask the captain for a rope/);
  assert.equal(fields.turned.enum[0], point.truth);
  assert.equal(fields.ended, undefined);
  assert.ok(request.userMessage.lastIndexOf(point.truth) > request.userMessage.indexOf("Ina sets off after the parcel"));
  assert.match(fields.told.description, /no new decisions/);
  assert.equal(buildSettleRequest(mara, point, page).tool.schema.properties.went, undefined);
  assert.match(reportOf([played], mara.name)[0], /still undecided/);
  const same = { turned: fields.turned.enum[0], told: "Ina fished the parcel out of the water. The captain invited her aboard." };
  for (const [index, went] of ["done", "part", "refused"].entries()) {
    const result = readSettled({ ...same, went: fields.went.enum[index] }, point);
    assert.deepEqual(result, { went, how: AS_WRITTEN, changes: [], dead: [], told: same.told });
  }
  assert.equal(readSettled({ ...same, went: "missing" }, point).went, undefined);
  assert.equal(readSettled({ ...same, ended: "otherwise, by what was done", turned: "The parcel is out of sight", differs: "It sank." }, point).how, AS_WRITTEN);
  // A named turn from the author is decisive even if a second label
  // disagrees. A free-form recap cannot substitute a different change.
  const altered = readSettled({ ...same, ended: AS_WRITTEN, turned: point.otherwise[0], differs: "It rained.", told: "The captain refused to let Ina aboard.", went: fields.went.enum[0] }, point);
  assert.equal(altered.how, point.otherwise[0]);
  assert.equal(altered.went, "done");
  assert.deepEqual(altered.changes, ['"The lost parcel": Ina did not join the crew']);
});

test("what a page settles is what is called out on it, and what was meant where the player left it alone", () => {
  const settles = { key: "Hall", of: ["Oak", "Ash"], meant: "Oak" };
  assert.equal(settledOn(settles, { lines: [{ who: "Orr", says: "Somebody goes to Ash." }] }), "Oak");
  assert.equal(settledOn(settles, { lines: [{ who: "Orr", says: "Oak!" }, { me: true, says: "Not Oak, please." }, { who: "Orr", says: "Not Oak? Then Ash." }, { who: "Ina", says: "Ash has a new one!" }] }), "Ash");
  assert.equal(settledOn(settles, { lines: [{ me: true, says: "Hm." }, { who: "Orr", says: "Hm." }] }), "");
  assert.equal(settledOn(null, null), "");
  assert.equal(buildSettleRequest(mara, fire, page, { settles: { ...settles, is: "Ash" } }).tool.schema.properties.settled, undefined);
  assert.equal(readSettled({ told: "Done." }, fire, { settles: { ...settles, is: "Ash" } }).settled, "Ash");
  assert.equal(readSettled({ told: "Done.", settled: "Oak" }, fire, { settles }).settled, "Oak");
  assert.equal(readSettled({ told: "Done.", settled: "Elm" }, fire, { settles }).settled, undefined);
});

test("whoever tells a point is given what can be seen of it, and never what lies behind it", () => {
  const points = [{ ...fire, near: "mine", sight: fire.seen, there: [{ name: "Edmund Orr", is: "her teacher", manner: "Gruff." }] }];
  const request = buildStoriesRequest(mara, { from: "2001-01-08", days: 1, points });
  const all = JSON.stringify(request);
  assert.match(all, /The tower burns/);
  assert.match(all, /The stairs are still free/);
  assert.match(all, /Edmund Orr, her teacher \(Gruff\.\)/);
  assert.doesNotMatch(all, /traitor/);
});

test("somebody who is somewhere else writes a letter, and says nothing where they are not", () => {
  const act = { who: "Ina Voss", date: "2001-01-08", letter: "by boat", about: "news" };
  const request = buildStoriesRequest(mara, { from: "2001-01-08", days: 1, acts: [act] });
  assert.ok(request.tool.schema.properties.act1.properties.letter);
  const told = readStories({ act1: { title: "A letter from home", comes: "The boat is late.", letter: "Dear Mara, the roof leaks. Your mother", ask: "Are you warm?", feels: "the same" } }, { acts: [act] }, mara);
  assert.equal(told.acts[0].story, "The boat is late. “Dear Mara, the roof leaks. Your mother”");
  assert.equal(told.acts[0].waits, false);
  const far = { ...mara, people: mara.people.map((one) => (one.name === "Ina Voss" ? { ...one, far: true } : one)) };
  const plan = { id: "p", text: "Write home", date: "2001-01-08", who: "Ina Voss" };
  const scene = readStories({ plan1: { title: "Ink", talk: [{ who: "Ina Voss", says: "I read every line." }, { who: "Edmund Orr", says: "Lights out." }] } }, { plans: [plan] }, { ...far, people: far.people.filter((one) => one.far) });
  assert.deepEqual(scene.plans[0].lines.map((line) => line.who), ["Edmund Orr"]);
});

test("a surname is enough to know who speaks, and one visit is not told twice", () => {
  const act = { who: "Edmund Orr", date: "2001-01-08" };
  const told = readStories({ act1: { title: "The knock", opens: "Rain.", talk: [{ who: "Orr", says: "May I come in for a moment?" }, { who: "Voss", says: "Of course you may, sit down." }], ask: "May I?" } }, { acts: [act] }, { ...mara, people: mara.people.slice(0, 1) });
  assert.deepEqual(told.acts[0].lines.map((line) => line.who), ["", "Edmund Orr"], "what the player's person says is theirs to say");
  const page = (who) => ({ lines: [{ who, says: "I am so afraid of the shadows, Professor." }, { who, says: "Could you show me a trick or two?" }] });
  assert.equal(isEcho(page("Orr"), page("Ina")), true);
  assert.equal(isEcho(page("Orr"), { lines: [{ who: "Ina", says: "I have brought you some bread." }] }), false);
  assert.equal(isEcho({ story: "He came in the rain and stood there. He said nothing at all for a while." }, { story: "He came in the rain and stood there. Nobody spoke." }), true);
});

test("the paper has its small news on the days it covers, and a point of the story its own", () => {
  const life = { paper: { name: "the Gull", about: "Small.", kinds: ["boats", "weather"] } };
  const { item1, item2 } = buildPaperRequest({ paper: { ...life.paper, places: ["Port", "Quay"] } }, { from: "2001-01-01", days: 7, roll: () => 0 }).tool.schema.properties;
  assert.deepEqual([item1.properties.about.enum, item1.properties.where.enum, item2.properties.about.enum], [["boats"], ["Port"], ["weather"]]);
  assert.deepEqual(readPaper({ item1: { title: "Boat found.", text: "It was found.", day: 3 } }, { told: ["Boat Found"] }), [], "printed already");
  const news = readPaper({ item1: { title: "Boat found.", text: "It was found.,", day: 3 }, item2: { title: "", text: "x" }, item3: { title: "Rain", text: "It rained.", day: 40 } }, { from: "2001-01-01", days: 7 });
  assert.deepEqual(news.map((one) => [one.date, one.title, one.description]), [["2001-01-04", "Boat found", "It was found."], ["2001-01-08", "Rain", "It rained."]]);
  assert.deepEqual(readPaper({ item1: { title: "The Shade seen", text: "In the lane.", day: 1 } }, { from: "2001-01-01", days: 7, never: ["shade"] }), []);
  assert.deepEqual([publicEvent(fire).title, publicEvent(fire).importance], ["Fire", "major"]);
  assert.equal(publicEvent({ ...fire, public: "" }), null);
});

test("an ending has a headline of its own, and what they did in it by itself", () => {
  const read = readSettled({ did: "She kept watch at the door.", title: "Whiskers", told: "It was a cat's hair." }, { id: "x", truth: "It was a cat's." });
  assert.deepEqual([read.title, read.did, read.told], ["Whiskers", "She kept watch at the door.", "It was a cat's hair."]);
  assert.equal(readSettled({ did: "Nothing", told: "It was a cat's hair." }, { id: "x" }).did, undefined);
});

test("how it ended is asked by the end of the page they played, and what fell by it is no longer so", () => {
  const page = { date: "1993-02-14", title: "The diary", lines: [{ who: "", says: "A white page. ".repeat(200) }, { who: "Nell", says: "Please destroy it.", me: true }, { who: "", says: "The sword goes through it, and it is gone." }] };
  const point = { id: "x", date: "1993-02-14", title: "A diary", truth: "It is stolen back.", opens: "It asks." };
  const fallen = [{ fact: "Nobody has destroyed the diary", words: "the sword goes through it" }];
  const { userMessage } = buildSettleRequest(mara, point, page, { fallen });
  assert.match(userMessage, /The sword goes through it, and it is gone/);
  assert.match(userMessage, /Never restore what the player has already undone/);
  assert.doesNotMatch(userMessage, /Bridge from the last played action to this result/);
  assert.match(userMessage, /no longer so, and what was written of it does not come\]\n- Nobody has destroyed the diary/);
  assert.match(reportOf([page], "Nell").join(""), /and it is gone/);
  assert.equal(readSettled({ told: "They went back to bed." }, point, { fallen }).how, "They went back to bed.");
});

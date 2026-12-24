/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildAfarRequest, buildSignsRequest, buildTimesRequest, farAway, hasChanged, mattersOf, needsSigns, readAfar, readSigns, readTimes } from "./personTimes.js";
import { buildPlansRequest, buildStoriesRequest, readStories, whole } from "./personRequest.js";
import { buildTalkRequest } from "./personTalk.js";
import { CALLED_UP, hardTimes, normalizePerson, timesDue, timesSign, timesTold, whoMoves, withDaysLived, withTimes } from "../../runtime/person.js";

const date = "2026-08-01";
const carlos = (more = {}) => normalizePerson({ name: "Carlos Rivera", ready: true, age: 24, town: "Tandil", work: "Data entry clerk", mood: 60, worldSince: date, money: { unit: "$", inHand: 500, pay: 490, costs: 300 }, people: [{ name: "Roberto Rivera", is: "his father", feels: 77 }], ...more });
const war = { id: "w1", title: "China–Argentina War", status: "active", sideA: ["China"], sideB: ["Argentina"], startedDate: "2026-07-28" };
const events = [
  { id: "old", date: "2026-01-02", title: "An Old Strike in Argentina", importance: "major" },
  { id: "block", date: "2026-07-28", title: "China Blocks Argentine Trade Routes", description: "Exports are halted.", warId: "w1", importance: "major" },
  { id: "treaty", date: "2026-07-29", title: "Argentina and Paraguay Sign a Customs Treaty", importance: "minor" },
  { id: "moon", date: "2026-07-30", title: "Japan Lands on the Moon", importance: "major" }, { id: "far", date: "2026-07-30", title: "A Bridge Opens in Norway", importance: "minor" },
];
const matters = (more = {}) => mattersOf({ country: "Argentina", events, wars: [war, { ...war, id: "w2", sideB: ["India"] }], date, ...more });
const DAYS = "ordinary days are no longer as they were for many people there";
const TALK = "people speak of it and live as before";
const NONE = "nobody notices who does not deal with such things";

test("what could weigh on life there is gathered: their own war, the figures, home and the great events abroad", () => {
  assert.deepEqual(matters().map((one) => one.id), ["war:w1", "event:treaty", "event:moon"], "the war's own events are part of it, and neither old nor small ones abroad");
  assert.match(matters()[0].about, /China Blocks Argentine Trade Routes/);
  const economy = (figures) => matters({ figures }).find((one) => one.id === "economy");
  assert.deepEqual([economy({ inflation: 31 }).least, economy({ inflation: 80 }).least, economy({ inflation: 340, unemployment: 17 }).least, economy({ inflation: 9, unemployment: 7, growth: 2 })], [1, 2, 3, undefined]);
  assert.match(economy({ inflation: 340, unemployment: 17, growth: -6 }).title, /340% a year.*17 in a hundred.*shrinks by 6%/, "one matter, not three");
  assert.ok(matters({ forces: [{ kind: "street", patience: 8, because: "Prices." }] }).some((one) => one.id === "street"));
});

test("how far it reaches is the model's to say, and not less than the game's own figures", () => {
  const all = matters();
  const { tool, systemPrompt } = buildTimesRequest(all, { town: "Tandil", country: "Argentina", date });
  assert.deepEqual(Object.keys(tool.schema.properties.matter1.properties), ["seen", "reach", "name"]);
  assert.match(systemPrompt, /A treaty, a summit/);
  const times = readTimes({ matter1: { seen: "Nothing.", reach: NONE, name: "The \"blockade\"" }, matter2: { seen: "Nothing.", reach: DAYS, name: "The treaty" }, matter3: { seen: "Nothing.", reach: NONE, name: "The moon" } }, all);
  assert.deepEqual(times.map((time) => [time.id, time.level, time.was]), [["war:w1", 2, 0], ["event:treaty", 1, 0]], "a war of their own is felt; nothing seen is no more than talk");
  assert.deepEqual(readTimes({ matter2: { seen: "Trucks wait.", reach: DAYS, name: "The treaty" } }, all)[0].level, 1, "a small thing is no more than talk");
  assert.deepEqual(readTimes(null, all), []);
});

test("what is far away has to be felt plainly, asked alone; and a war is called by its enemy", () => {
  const all = matters();
  const answer = { matter1: { seen: "No parts.", reach: DAYS, name: "The Falklands War" }, matter3: { seen: "Rice is dear.", reach: DAYS, name: "the moon" } };
  const times = readTimes(answer, all);
  assert.deepEqual(times.map((time) => [time.name, time.level]), [["The war with China", 2], ["The moon", 2]]);
  assert.equal(readTimes(answer, all, { language: "Spanish" })[0].name, "The Falklands War", "in another language the name is the model's");
  assert.deepEqual(farAway(times).map((time) => time.id), ["event:moon"]);
  const [, felt] = buildAfarRequest(farAway(times), {}).tool.schema.properties.event1.properties.felt.enum.slice(1);
  assert.deepEqual([readAfar({ event1: { felt } }, times)[1].level, readAfar({ event1: { felt: "no" } }, times)[1].level, readAfar(null, times)[0].level], [2, 1, 2]);
});

test("what is lived with is looked at again, grows, eases and passes", () => {
  const person = withTimes(carlos(), [{ id: "war:w1", name: "The blockade", title: "War", since: "2026-07-28", level: 2, seen: "No parts.", signs: ["The bus stands."], them: "No overtime." }], { date });
  assert.deepEqual([timesDue(carlos()), timesDue(person), timesDue({ ...person, worldSince: "2026-08-08" })], [true, false, true]);
  const again = matters({ times: person.times, since: date, wars: [] });
  assert.match(again[0].about, /it has passed/);
  assert.match(buildTimesRequest(again, {}).userMessage, /called it "The blockade"/);
  const read = (reach) => readTimes({ matter1: { seen: "The buses run.", reach, name: "The blockade" } }, again)[0];
  const [worse, same, over] = [read("it turns everybody's life upside down"), read(DAYS), read("it is over, or hardly felt any more")];
  assert.deepEqual([worse, same, over].map((time) => [time.level, needsSigns(time), hasChanged(time)]), [[3, true, true], [2, false, false], [0, false, true]]);
  assert.deepEqual([needsSigns({ ...same, signed: date }, "2026-08-10"), needsSigns({ ...same, signed: date }, "2026-08-25")], [false, true], "people get used to a queue");
  assert.deepEqual([same.signs, withTimes(person, [over], { date }).times], [["The bus stands."], []]);
});

test("the heaviest are kept, and what is only talked of goes with the weeks", () => {
  const time = (id, level, since) => ({ id, name: id, title: id, level, since, signs: [] });
  const { times } = withTimes(carlos(), [time("a", 1, "2026-06-01"), time("b", 1, "2026-07-20"), time("c", 2, "2026-07-01"), time("d", 3, "2026-07-02"), time("e", 2, "2026-07-20"), time("f", 2, "2026-07-10"), time("g", 2, "2026-06-10")], { date });
  assert.deepEqual(times.map((one) => one.id), ["d", "e", "f", "c", "b"]);
});

test("what one sees of it is asked for by corners of life, and the army calls only where the dice let it", () => {
  const [time] = readTimes({ matter1: { seen: "No parts.", reach: DAYS, name: "The blockade" } }, matters());
  const does = (drafts) => buildSignsRequest(carlos(), [time], { date, drafts }).tool.schema.properties.time1.properties.does.enum.includes(CALLED_UP);
  assert.deepEqual([does(false), does(true)], [false, true]);
  const [shown] = readSigns({ time1: { signs: { sign1: "The bus stands.", sign2: "A queue for oil." }, them: "No overtime.", does: "living gets dearer for them" } }, [time]);
  assert.deepEqual([shown.signs.length, shown.them, shown.does], [2, "No overtime.", "living gets dearer for them"]);
});

const lived = () => withTimes(carlos(), [{ id: "war:w1", name: "The blockade", title: "Argentina is at war with China", since: "2026-07-28", level: 3, seen: "No parts.", signs: ["The bus stands."], them: "No overtime." }], { date });
test("it is told to whoever judges, tells or talks, and nothing is where there is nothing", () => {
  assert.match(timesTold(lived()), /The blockade: Argentina is at war with China, since 2026-07-28; it has turned life there upside down\. The bus stands\. For Carlos Rivera: No overtime\./);
  assert.match(buildTalkRequest(lived(), "Roberto Rivera", "Hi", { date }).systemPrompt, /\[What everybody there lives with, you too\]/);
  assert.doesNotMatch(buildTalkRequest(carlos(), "Roberto Rivera", "Hi", { date }).systemPrompt, /lives with/);
  assert.match(buildPlansRequest({ ...lived(), plans: [{ id: "a", text: "Take the bus" }] }, { times: timesTold(lived()) }).systemPrompt, /stands in the way[\s\S]*The bus stands/);
  assert.deepEqual([hardTimes(carlos()).length, timesSign(carlos(), "x"), timesSign(lived(), "x", { 3: 1 })], [0, "", "The blockade. The bus stands."]);
  const touched = (person) => Array.from({ length: 60 }, (_, round) => whoMoves(person, { from: date, to: "2026-08-08", round })).flat().filter((move) => move.touched).length;
  assert.ok(touched(lived()) > touched(carlos()) * 1.5, "their lives come of it more often");
});

test("what has come over everybody has a page of its own, and does what it does once", () => {
  const time = { ...lived().times[0], was: 0, does: "living gets dearer for them" };
  const period = { news: [{ time, date: "2026-08-03" }] };
  const { tool, userMessage } = buildStoriesRequest(lived(), { ...period, from: date, days: 7 });
  assert.ok("story" in tool.schema.properties.news1.properties && !("does" in tool.schema.properties.news1.properties));
  assert.match(userMessage, /It has come: The blockade/);
  const told = readStories({ news1: { title: "No bus", story: "The bus stands. \"Walk,\" says the driver.", mood: "worse" } }, period, lived());
  const after = withDaysLived(lived(), told, { from: date, to: "2026-08-08", round: 5 });
  assert.deepEqual([after.diary[0].kind, after.diary[0].what, after.money.costs], ["news", "living gets dearer for them", 312]);
  const month = (person) => withDaysLived(person, {}, { from: date, to: "2026-08-31" }).mood;
  assert.ok(month(lived()) < month(carlos()), "hard times weigh on everybody");
});

test("a stray sign of another script is dropped, and a text in it is not", () => {
  assert.equal(whole("Families sell gold to buy菜", 200), "Families sell gold to buy");
  assert.equal(whole("家族は金を売る。", 200), "家族は金を売る。");
});

/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildChapterRequest, buildEraRequest, buildSiftRequest, pagesAbout, pagesTouched, witnessRecall, readChapter, readEra, readSift } from "./personMemory.js";
import { TALK_CONTEXT_LINES, buildLinesRequest, buildSaidRequest, buildTalkRequest, recentScenes, scenesForTalk, sharedScene, withSceneReminder } from "./personTalk.js";
import { CHAPTER_AT, chapterDue, chapterPages, describePerson, eraDue, forLife, normalizePerson, openPages, siftDue, withChapter, withDaysLived, withEra, withSifted, withTalk } from "../../runtime/person.js";
import { createVectorReader, nearestTo } from "./vectorReader.js";
import { addGameDays } from "../../runtime/gameDates.js";

const START = "2026-07-15";
const page = (index, more = {}) => ({ id: `life-${index}-p1`, date: addGameDays(START, index * 5), round: index, kind: "people", who: "Nico Paz", title: `Page ${index}`, text: `Tea number ${index}.`, ...more });
const carlos = (pages, more = {}) => normalizePerson({ name: "Carlos Rivera", ready: true, work: "Engineer", money: { unit: "$", inHand: 500, pay: 490 }, people: [{ name: "Nico Paz", is: "his friend", feels: 60, base: 60 }, { name: "Elena Rivera", is: "his mother", feels: 90 }], diary: Array.from({ length: pages }, (_, index) => page(index + 1)), ...more });
const LOAN = "a debt or a word never kept";

test("every page is kept, and those of the months gone by become a chapter", () => {
  assert.equal(carlos(900).diary.length, 900);
  assert.equal(chapterDue(carlos(CHAPTER_AT - 1)), null);
  const person = carlos(CHAPTER_AT);
  const pages = chapterDue(person);
  assert.deepEqual([pages.length, pages[0].title], [20, "Page 1"]);
  const { tool, userMessage } = buildChapterRequest(person, pages, { date: START });
  assert.match(userMessage, /^\[The pages\]\n1\. .*Page 1\./);
  assert.equal(tool.schema.properties.thing1.properties.page.enum.includes("none"), false, "something is always kept");
  assert.deepEqual(readChapter({ thing1: { page: "4", line: "Carlos drank tea with Nico Paz, page seven, number 7000." }, title: "T" }, pages.map((entry, index) => (index === 6 ? { ...entry, text: "Tea number 7000, and seven more." } : entry))).lines[0].date, pages[6].date, "by what it says, where the number is a neighbour's");
  const answer = { thing1: { page: "12", line: "Nico sold the van." }, thing2: { page: "3", line: "Carlos lent Nico the money." }, thing3: { page: "12", line: "Again." }, thing4: { page: "none", line: "Nothing at all." }, title: "\"The Van.\"" };
  const chapter = readChapter(answer, pages);
  assert.deepEqual(chapter, { title: "The Van", lines: [{ date: pages[2].date, text: "Carlos lent Nico the money." }, { date: pages[11].date, text: "Nico sold the van." }] }, "in the order of their dates, each page once");
  assert.equal(readChapter({ ...answer, thing1: null, thing2: null, thing3: null }, pages), null);
  const next = normalizePerson(withChapter(person, pages, chapter));
  assert.deepEqual([openPages(next).length, chapterPages(next)[0].length, next.chapters[0].pages, chapterDue(next)], [14, 20, 20, null]);
  assert.deepEqual(normalizePerson(next), next);
  assert.match(describePerson(next), /\[The story of Carlos Rivera so far\]\n- .*Carlos lent Nico the money\.\n- .*Nico sold the van\./);
});

test("many chapters become one, by the lines that stay as they are", () => {
  let person = carlos(90);
  for (let index = 1; index <= 9; index += 1) person = withChapter(person, person.diary.slice((index - 1) * 9, index * 9), { title: `T${index}`, lines: [{ date: person.diary[(index - 1) * 9].date, text: `Line ${index}.` }] });
  const first = eraDue(person);
  assert.deepEqual([first.length, buildEraRequest(person, first).userMessage.split("\n").length], [4, 4]);
  const next = normalizePerson(withEra(person, first, readEra({ keep1: "3", keep2: "1", keep3: "none", title: "Early days" }, first)));
  assert.deepEqual([next.chapters.length, next.chapters[0].lines.map((line) => line.text), next.chapters[0].pages, eraDue(next)], [6, ["Line 1.", "Line 3."], 36, null]);
  assert.deepEqual([chapterPages(next)[0].length, chapterPages(next)[1].length, openPages(next).length], [36, 9, 9]);
});

test("what falls out of somebody's memory is sifted, and what they never forget stays word for word", () => {
  const talked = (person, index) => withTalk(person, { who: "Nico Paz", said: "Hi", reply: { says: "Hi.", feels: "the same", remembers: index === 2 ? "Carlos lent him the money for the van." : `Tea ${index}.` } }, { date: addGameDays(START, index) });
  let person = carlos(1);
  for (let index = 1; index <= 10; index += 1) person = talked(person, index);
  assert.deepEqual([person.people[0].memory.length, person.people[0].older.length, siftDue(person).length], [6, 4, 0]);
  person = talked(person, 11);
  const ones = siftDue(person);
  assert.deepEqual(ones.map((one) => one.name), ["Nico Paz"]);
  const lines = buildSiftRequest(person, ones).tool.schema.properties.person1.properties;
  const [life] = lines.line2.enum.filter((weight) => weight.includes(LOAN));
  const [found] = readSift({ person1: { line2: life, line3: "everyday, gone by next month: a visit, a chat, the weather" } }, ones);
  assert.deepEqual([found.lasting.map((entry) => entry.text), found.after], [["They talked: Carlos lent him the money for the van."], -1]);
  const next = normalizePerson(withSifted(person, [found]));
  assert.deepEqual(forLife(next.people[0]).length, 1);
  assert.deepEqual([next.people[0].older, next.people[0].base, siftDue(next).length], [undefined, 55, 0]);
  assert.match(buildTalkRequest(next, "Nico Paz", "Hi", { date: "2027-07-15" }).systemPrompt, /Never forgotten: 2026-07-17 They talked: Carlos lent him/);
  const years = Object.keys(Object.fromEntries(lines.line1.enum.map((weight) => [weight, 1]))).filter((weight) => /after years/.test(weight))[0];
  assert.equal(readSift({ person1: Object.fromEntries(Object.keys(lines).map((line) => [line, years])) }, ones)[0].lasting.length, 2, "of what is only remembered for years, two");
});

const WORDS = ["money", "hand", "phone"];
const vectorOf = (text) => { const raw = [...WORDS.map((word) => (text.toLowerCase().includes(word) ? 1 : 0)), 0.2]; const norm = Math.hypot(...raw); return Float32Array.from(raw.map((value) => value / norm)); };
const model = { id: "fake", near: [0.7, 0.5], asks: () => "" };
const reader = (ask = async (texts) => ({ model, vectors: texts.map(vectorOf) })) => createVectorReader({ ask, carried: async () => { throw new Error("no worker"); } });

test("the page that has to do with what is said comes back, of those lived with them, and none for small talk", async () => {
  const person = carlos(0, { diary: [page(1, { title: "Three Hundred", text: "He lends Nico money." }), page(2, { who: "Elena Rivera", title: "Rent", text: "She counts the money." }), page(3), page(4, { kind: "days", text: "money" })] });
  assert.deepEqual(pagesAbout(person).map((doc) => doc.id), ["life-1-p1", "life-2-p1", "life-3-p1"]);
  const pages = pagesAbout(person, { who: "Nico Paz", skip: new Set(["life-3-p1"]) });
  const [found, ...rest] = await nearestTo(reader(), "Where is my money?", pages, { narrow: true });
  assert.deepEqual([found.id, rest.length], ["life-1-p1", 0]);
  assert.match(found.told, /with Nico Paz: Three Hundred\. He lends Nico money\./);
  assert.deepEqual(await nearestTo(reader(), "My phone rang", pages), []);
  assert.deepEqual(await nearestTo(reader(async () => null), "Where is my money?", pages), [], "and without a model nothing comes back");
  assert.match(buildTalkRequest(person, "Nico Paz", "Where is my money?", { date: START, recalled: [found.told] }).systemPrompt, /Comes back to Nico Paz now, from long ago: .*Three Hundred/);
});

test("a shared scene keeps the two speakers and their promises distinct after the talk window closes", () => {
  const person = carlos(6);
  const friend = person.people[0];
  const said = "Do you remember where we met and what we each promised?";
  friend.talk = Array.from({ length: TALK_CONTEXT_LINES + 8 }, (_, i) => ({ me: i % 2 === 0, text: i ? "More talk " + i : "The window is shut." }));
  person.diary[0].text = "At the glassworks you promised Nico a print. Nico promised you a basket.";
  const recalled = [pagesAbout(person, { who: friend.name })[0].told];
  const evidence = sharedScene(person, friend, recalled);
  const request = buildSaidRequest(person, friend.name, said, { recalled });
  assert.match(evidence, /“you” means Carlos Rivera/);
  assert.match(evidence, /promised Nico a print.*Nico promised you a basket/);
  assert.equal(request.systemPrompt.split(evidence).length, 2);
  assert.match(request.systemPrompt, /“I” for what Nico Paz did or promised, “you” for what Carlos Rivera/);
  assert.doesNotMatch(JSON.stringify(request.turns), /window is shut|basket/);
  assert.equal(request.turns.at(-1).text, person.name + ": " + said);
  const concealed = { ...person, trueName: "Carlos Morgan" };
  assert.doesNotMatch(sharedScene(concealed, friend, ["Carlos Morgan returned the basket."]), /Morgan/);
  assert.equal(sharedScene(person, friend, []), "");
  assert.equal(sharedScene(person, { ...friend, animal: true }, recalled), "");
  assert.doesNotMatch(buildSaidRequest(person, friend.name, said).systemPrompt, /glassworks|Past scenes shared/);
});

test("the judge gets the last visible shared scene with the same names as the speaker", () => {
  const person = carlos(0, { trueName: "Carlos Morgan", diary: [
    page(1, { text: "The shutters rattled." }),
    page(2, { text: "Carlos Morgan caught the falling tile." }),
    page(3, { who: "Elena Rivera", text: "She drew a sparrow." }),
    page(4, { text: "They ate a late supper." }),
  ] });
  const [one] = person.people;
  const date = page(3).date;
  const last = recentScenes(person, one, date, 1);
  assert.match(last, /caught the falling tile/);
  assert.doesNotMatch(last, /shutters|Morgan|sparrow|supper/);
  const { systemPrompt } = buildSaidRequest(person, one.name, "What did you see last?", { date });
  assert.equal(systemPrompt.split("falling tile").length, 2);
  assert.match(systemPrompt, /shutters rattled[\s\S]*falling tile[\s\S]*personally saw/);
  assert.doesNotMatch(systemPrompt, /Morgan|sparrow|supper/);
  const request = buildSaidRequest(person, one.name, "And last time?", { date });
  const variant = withSceneReminder(request, last);
  assert.equal(withSceneReminder(request, ""), request);
  assert.match(variant.turns.at(-1).text, /falling tile[\s\S]*Carlos Rivera: And last time\?$/);
  assert.doesNotMatch(variant.turns.at(-1).text, /Morgan|sparrow|supper/);
  assert.doesNotMatch(request.turns.at(-1).text, /falling tile/);
  assert.equal(recentScenes(person, { ...one, animal: true }, date), "");
});

test("only the old speakers on the recalled date can disambiguate a promise", () => {
  const person = carlos(6), [friend, other] = person.people;
  const date = person.diary[0].date;
  friend.talk = [
    { date: START, me: true, text: "On a different day." },
    { date, me: true, text: "I promise to fetch a bicycle. {GM: surprise him at the bridge.}" },
    { date, me: false, text: "*smiles* I promise to buy the helmets." },
    { date, me: false, text: "Something hidden.", private: true },
    ...Array.from({ length: TALK_CONTEXT_LINES }, () => ({ date, me: false, text: "Already in the window." })),
  ];
  other.talk = [{ date, me: true, text: "A private aside." }, ...friend.talk.slice(-TALK_CONTEXT_LINES)];
  const doc = pagesAbout(person, { who: friend.name })[0];
  const [first, repeat] = scenesForTalk(person, friend.name, [doc, doc]);
  assert.match(first, /Carlos Rivera told Nico Paz: “I promise to fetch a bicycle\.”/);
  assert.match(first, /Nico Paz told Carlos Rivera: “I promise to buy the helmets\.”/);
  assert.doesNotMatch(first, /different day|bridge|smiles|hidden|private aside|window/);
  assert.equal(repeat, doc.told);
  assert.doesNotMatch(JSON.stringify(doc), /bicycle|helmets/);
  friend.talk = [];
  assert.deepEqual(scenesForTalk(person, friend.name, [doc]), [doc.told]);
});

test("a mention does not share a private exchange or a player's intentions with the person named", () => {
  const [owner, guest, other] = ["Mira Lin", "Ana West", "Ana Grey"];
  const person = normalizePerson({
    name: "Jo Vale", ready: true, people: [owner, guest, other].map(name => ({ name, is: "a friend" })),
    diary: [
      { id: "a", kind: "heard", who: owner, text: "Mira writes that Ana West must not know about the kiln." },
      { id: "b", kind: "plan", who: owner, plan: "Get her to sell it in secret", text: "Mira shows you the kiln for Ana." },
      { id: "c", kind: "days", lines: [{ who: owner, says: "The kiln is ready for Ana." }], text: "Mira mentions Ana." },
      { id: "d", kind: "opening", text: "“Ask Ana West about the kiln,” you say." },
      { id: "e", kind: "days", text: "Ana pays for the kiln." },
      { id: "f", kind: "story", text: "Ana West hangs a notice in the window." },
      { id: "g", kind: "people", who: guest, private: true, text: "Private page." },
      { id: "h", kind: "people", lines: [{ who: guest, hidden: true, says: "Private line." }] },
    ].map(entry => ({ date: START, title: "The shop", you: true, ...entry })),
    facts: [{ of: "Ana West", is: "Private note.", private: true }],
    threads: [{ id: "t", who: guest, what: "Private deadline.", hidden: true, due: START }],
    agreed: [{ id: "p", who: guest, text: "Private agreement.", hidden: true, day: START }],
  });
  const loaded = normalizePerson(JSON.parse(JSON.stringify(person)));
  assert.equal(loaded.facts.length, 1);
  assert.equal(loaded.threads.length, 1);
  assert.equal(loaded.agreed.length, 1);
  const saw = who => pagesAbout(loaded, { who });
  assert.deepEqual(saw(owner).map(p => p.id), ["a", "b", "c"]);
  assert.doesNotMatch(JSON.stringify(saw(owner)), /sell it in secret/);
  assert.match(JSON.stringify(pagesAbout(loaded)), /sell it in secret/);
  assert.deepEqual(saw(guest).map(p => p.id), ["f"]);
  assert.deepEqual(saw(other), []);
  const about = "Who hangs a notice in the window?";
  assert.match(buildSaidRequest(loaded, other, about, { date: START }).systemPrompt, /You were not there/);
  assert.doesNotMatch(buildSaidRequest(loaded, guest, about, { date: START }).systemPrompt, /You were not there/);
  for (const name of [owner, guest, other]) {
    const context = { date: START, recalled: saw(name).map(p => p.told) };
    for (const request of [buildSaidRequest(loaded, name, "Any news?", context),
      buildTalkRequest(loaded, name, "Any news?", context), buildLinesRequest(loaded, name, context)]) {
      assert.doesNotMatch(request.systemPrompt, /Private (note|deadline|agreement|page|line)|sell it in secret/);
      assert.equal(request.systemPrompt.includes("kiln"), name === owner);
      assert.equal(request.systemPrompt.includes("hangs a notice"), name === guest);
    }
  }
});

test("the opening and ordinary scenes can return to a witness, without repeating recent pages", async () => {
  const person = carlos(0, { diary: [
    page(1, { kind: "opening", you: true, who: "", text: "Nico Paz picks up the phone." }),
    page(2, { kind: "days", you: true, who: "", text: "Nico Paz lends a hand." }),
    page(3, { kind: "days", who: "", lines: [{ who: "Elena Rivera", says: "Tea?" }] }),
    page(4, { kind: "days", who: "", text: "A quiet week." }),
  ] });
  const pages = pagesAbout(person, { who: "Nico Paz" });
  assert.deepEqual(pages.map((one) => one.id), ["life-1-p1", "life-2-p1"]);
  assert.match((await nearestTo(reader(), "The phone?", pages, { narrow: true }))[0].told, /picks up the phone/);
  assert.deepEqual(pagesAbout(person, { who: "Elena Rivera" }).map((one) => one.id), ["life-3-p1"]);
  assert.deepEqual(pagesAbout(person, { skip: new Set(["life-1-p1"]) }).map((one) => one.id), ["life-2-p1", "life-3-p1"]);
});

test("a cold read of several seconds fits a talk, and the question shares its deadline", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const read = (delay) => reader(async (texts) => {
    await Promise.resolve(); // let inTime start the timer before moving the clock
    t.mock.timers.tick(delay);
    return { model, vectors: texts.map(vectorOf) };
  });
  const pages = pagesAbout(carlos(1));
  const options = { narrow: true, waitMs: 20000, sharedDeadline: true };
  assert.equal((await nearestTo(read(6900), "Tea", pages, options)).length, 1);
  const logged = [];
  assert.deepEqual(await nearestTo(read(11000), "Tea", pages, { ...options, onTimeout: (event) => logged.push(event) }), []);
  assert.equal(logged.length, 1);
});

test("slow recall reports a timeout once, without logging the question or the page", async () => {
  const logged = [];
  const options = { waitMs: 10, onTimeout: (event) => logged.push(event) };
  const never = () => new Promise(() => {});
  const pages = pagesAbout(carlos(1));
  assert.deepEqual(await nearestTo(reader(never), "Private", pages, options), []);
  assert.deepEqual(logged, [{ waitMs: 10, count: 1 }]);
  assert.deepEqual(await nearestTo(reader(), "Private", [], options), []);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(nearestTo(reader(async () => { throw controller.signal.reason; }), "Private", pages, { ...options, signal: controller.signal }), { name: "AbortError" });
  assert.equal(logged.length, 1);
});

test("a life without anything to look back on is as it was", () => {
  const person = carlos(3);
  assert.deepEqual([person.chapters, chapterDue(person), siftDue(person), chapterPages(person)], [[], null, [], []]);
  assert.equal(withDaysLived(person, {}, { from: START, to: "2026-07-22" }).diary.length, 3);
});

test("a page can come back by what stands at its end, whole, and to whoever spoke in it", () => {
  const long = `${"It rained and nobody said a word about it. ".repeat(12)}The key is inside the plaster saint.`;
  const person = normalizePerson({ name: "Carlos Rivera", ready: true, people: [{ name: "Ana Lopez", is: "a friend" }, { name: "Lucho Benitez", is: "his partner" }], diary: [
    { id: "a", date: "2026-01-01", kind: "people", who: "Lucho Benitez", title: "Rain", text: long },
    { id: "b", date: "2026-01-02", kind: "story", title: "The fire", lines: [{ who: "Ana Lopez", says: "Get out!" }, { who: "", says: "Smoke." }] },
  ] });
  const [page] = pagesAbout(person, { who: "Lucho Benitez" });
  assert.match(page.text, /plaster saint/);
  assert.match(page.told, /plaster saint/);
  assert.deepEqual(pagesAbout(person, { who: "Ana Lopez" }).map((one) => one.id), ["b"]);
  assert.equal(pagesAbout(person).length, 2);
});

test("a plan about something of the last days is judged with that page in view", () => {
  const person = normalizePerson({ name: "Eli Whit", people: [{ name: "Hermione Granger", is: "a friend", feels: 60 }], diary: [
    { id: "a", date: "1991-09-25", kind: "days", title: "The Broken Wand", text: "Neville shows you the pieces of the wand he has sat on." },
    { id: "b", date: "1991-09-28", kind: "days", title: "A Vial Falls", text: "Snape pins a note to your sleeve. “Meet me at midnight,” it reads, “and tell nobody.”" },
    { id: "c", date: "1991-09-28", kind: "days", title: "Porridge", text: "Hermione Granger reads at breakfast, and the porridge is cold." }] });
  const pages = pagesTouched(person, "I show Hermione Snape's note and ask her whether I should go");
  assert.deepEqual(pages.map((page) => page.id), ["b"]);
  assert.match(pages[0].told, /midnight/);
  assert.deepEqual(pagesTouched(person, "I buy a new quill"), []);
});

test("a witness can recall a resolved event beyond the recent window with no embeddings", () => {
  const who = "Avery Brook";
  const page = { id: "catch", date: "2026-06-01", kind: "story", title: "The glass medal",
    text: "Avery watches the medal fall.", you: true, turned: "Jo caught the medal in a dive." };
  const next = { id: "after", kind: "next", date: page.date, title: "On the lawn",
    lines: [{ who, says: "Jo caught the glass medal." }] };
  const person = { name: "Aris Cole", people: [{ name: who }], diary: [
    page, next, { ...page, id: "hidden", private: true }, { ...page, id: "future", date: "2026-07-01" },
    ...Array.from({ length: 4 }, (_, i) => ({ ...page, id: "visit" + i, title: "Lunch", turned: "", text: "Avery comes in." })),
  ] };
  const about = "Avery, what happened to the glass medal? Who caught it?";
  const recall = name => witnessRecall(person, name, about, pagesAbout(person, { who: name, date: "2026-06-02" }), []);
  const records = recall(who);
  assert.deepEqual(records.map(one => one.id).sort(), ["after", "catch"]);
  assert.match(records.find(one => one.id === "catch").told, /Jo caught the medal/u);
  assert.deepEqual(recall("Morgan Grey"), []);
});

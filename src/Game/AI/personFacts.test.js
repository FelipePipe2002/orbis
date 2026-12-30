/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { buildPlansRequest } from "./personRequest.js";
import { buildIdeasRequest, layDays, readPages } from "./personChain.js";
import { buildFactsRequest, changedItems, factTalks, factsTouched, readFacts, sceneItems } from "./personFacts.js";
import { factLines, withFacts } from "../../runtime/facts.js";
import { talkFacts } from "./personDeadlines.js";
import { buildSaidRequest } from "./personTalk.js";

test("a scene updates a misplaced item before the next pages, using just the accepted lines", () => {
  const person = normalizePerson({ name: "Eva", ready: true, facts: [
    { id: "a", of: "brass token", is: "You keep the brass token in your wallet." },
    { id: "b", of: "school jacket", is: "The jacket is being mended." },
  ] });
  const entry = { id: "crossing", date: "2001-06-14" };
  const request = { tool: { name: "scene", schema: { properties: { mood: { type: "string" } } } } };
  const said = "I try to pay my fare.";
  const played = "You put the brass token into the slot.";
  assert.equal(sceneItems(person, said, { comes: "The train arrives." }, request).request, request);
  const review = sceneItems(person, said, { comes: played }, request);
  assert.deepEqual(review.request.tool.schema.properties.items.properties.fact1.properties.did.enum, ["Nothing", played]);
  assert.deepEqual(review.touched.map(one => one.id), ["a"]);
  assert.deepEqual(review.request.tool.schema.required, ["mood", "items"]);
  const answer = { items: { fact1: { did: played } } };
  const changes = lines => changedItems(answer, person, entry, said, lines, review.touched);
  assert.equal(changes([{ says: "You do not pay." }]), null);
  assert.equal(changes([{ who: "Liar", says: played }]), null);
  const after = withFacts(person, changes([{ says: played }]), { round: 2, date: entry.date });
  assert.equal(after.facts.find(f => f.id === "a").is, played);
  assert.equal(after.facts.find(f => f.id === "b").is, person.facts[1].is);
});

test("a loan returned on its opening page can have a different name when unpacked", () => {
  const entry = { id: "workshop", round: 3, date: "2001-06-15", title: "The Striped Package",
    text: "Kai unwraps a striped bundle. Inside is a pocket watch. He lends it to you for the afternoon." };
  const loan = { id: "a", kind: "owner", of: "striped package", by: "Kai Soto", to: "Eva Holt", is: "In Eva's pocket", since: entry.date, origin: null };
  const other = { ...loan, id: "b", of: "sports jacket", by: "Sam Dyer", is: "With Eva" };
  const person = normalizePerson({ name: loan.to, ready: true, facts: [loan, other], people: [{ name: loan.by }] });
  const said = "*I unwrap the striped bundle and offer it back to Kai.* It's yours.";
  const comes = "Kai takes the watch back, carefully checking the time. You step away.";
  const did = "Kai takes the watch back";
  const lines = [{ says: comes }, { who: "Kai", says: "Thanks for looking after it." }];
  const request = { tool: { schema: { properties: {} } } };
  const review = sceneItems(person, said, { comes }, request, entry);
  assert.deepEqual(review.touched.map(one => one.id), ["a"]);
  assert.deepEqual(review.request.tool.schema.properties.items.properties.fact1.properties.returned.enum, ["Nothing", did]);
  const changed = "Eva Holt returns the pocket watch to Kai Soto.";
  const answer = { changed, items: { fact1: { returned: did } } };
  const read = (reply, accepted = lines, words = said, page = entry) => changedItems(reply, person, page, words, accepted, review.touched);
  for (const found of [read(answer), changedItems({ changed }, person, entry, said, lines, [])]) {
    const after = reload(withFacts(person, found, entry));
    const item = after.facts.find(one => one.id === "a");
    assert.deepEqual([item.by, item.to, item.is], [loan.by, "", did]);
    assert.deepEqual(item.origin, { page: entry.id, date: entry.date });
    assert.equal(item.previous.to, loan.to);
    assert.doesNotMatch(factLines(after).join(" "), /Eva's pocket/);
    assert.deepEqual(after.facts.find(one => one.id === "b"), person.facts[1]);
  }
  assert.equal(read({ changed, items: { fact1: { returned: "Nothing" } } }), null);
  assert.equal(read({ changed: "Eva Holt returns the broken watch to Kai Soto." }), null);
  assert.equal(read(answer, lines, "{I offer it back to Kai.}"), null);
  assert.equal(read(answer, lines, "I won't give it back."), null);
  assert.equal(read(answer, lines, "Shall I return it?"), null);
  assert.equal(read(answer, lines, said, { ...entry, private: true }), null);
  assert.equal(read(answer, lines, said, { ...entry, date: "2001-06-16" }), null);
  for (const line of [{ says: comes, private: true }, { says: comes, me: true }, { says: comes, who: "Sam" },
    { says: "Kai refuses to take the watch." }, { says: "Kai might take it later." }, { says: "Kai takes the watch back?" },
    { says: "Kai takes the pen back." }, { says: "Sam takes the watch back." }]) {
    assert.equal(read(answer, [line]), null);
    assert.equal(read({ changed }, [line]), null);
  }
});

test("a pronoun can resolve to one loan on this page, never another page, an ambiguous loan or a namesake", () => {
  const entry = { id: "quay", date: "2001-07-02", title: "The launch", text: "Mira lends you her jacket." };
  const origin = { page: entry.id, date: entry.date };
  const loan = { id: "a", of: "rain jacket", kind: "owner", by: "Mira Hill", to: "Jon", is: "With Jon", origin };
  const person = normalizePerson({ name: "Jon", facts: [loan] });
  const said = "*I hand it back.*";
  const comes = "Mira takes it back.";
  const request = { tool: { schema: { properties: {} } } };
  const review = (p, words = said, body = comes) => sceneItems(p, words, { comes: body }, request, entry);
  const answer = { items: { fact1: { returned: comes } } };
  const read = p => changedItems(answer, p, entry, said, [{ says: comes }], review(p).touched);
  assert.equal(read(person).old.a.to, "");
  for (const p of [
    { ...person, facts: [{ ...loan, origin: { ...origin, page: "pier" }, since: entry.date }] },
    { ...person, facts: [{ ...loan, private: true }] },
    { ...person, facts: [loan, { ...loan, id: "b", of: "fishing rod" }] },
    { ...person, people: [{ name: "Mira Wright" }] },
  ]) {
    assert.equal(review(p).request, request);
    assert.equal(read(p), null);
  }
  assert.equal(review(person, "*I take my own hat and offer it back.*").request, request);
  assert.equal(review(person, said, "Mira takes the map back.").request, request);
});

test("the writer gets the current weekday for a named weekly promise and keeps unrelated dates", () => {
  const promise = { kind: "promise", by: "Jess", to: "Mai", of: "meet every Monday", is: "at the Reading Room" };
  const person = normalizePerson({ name: "Mai", facts: [
    promise, { ...promise, of: "return a book by Monday" }, { ...promise, by: "Pia" },
    { ...promise, of: "meet on Monday" }, { ...promise, of: "meet each Monday", is: "at the Art Room" },
  ], week: { hours: [{ meeting: "Reading Room", days: [4], with: "Jess", what: "Read" }] } });
  const lines = factLines(person);
  assert.match(lines[0], /Jess promised Mai to meet every Thursday/);
  assert.match(lines[1], /by Monday/);
  assert.match(lines[2], /every Monday/);
  assert.match(lines[3], /on Monday/);
  assert.match(lines[4], /each Monday/);
  assert.equal(person.facts[0].of, promise.of);
});
import { rightDays, thereWrongly, withAwayMarked } from "./personSlips.js";

const mara = normalizePerson({
  name: "Mara Lund", ready: true, people: [{ name: "Pim Holt", is: "a neighbour", feels: 50 }],
  facts: [{ id: "a", of: "the ladder", is: "in your shed", since: "2001-02-01" }, { id: "b", of: "the lamp", is: "broken", since: "2001-02-02" }],
});
const pages = [{ date: "2001-02-05", title: "Over the Fence", text: "You carry the ladder back over the fence, and Pim gives you his key." }];

const reload = person => normalizePerson(JSON.parse(JSON.stringify(person)));
const first = { id: "p1", round: 1, date: "2001-01-01", kind: "days", title: "Arrival", who: "Eva Holt",
  text: "Eva Holt's brass key is in the stable." };
const second = { ...first, id: "p2", round: 2, date: "2001-01-02", title: "Discovery", who: "Rob Lake",
  text: "Rob finds Eva Holt's brass key at the old well." };
const initial = () => {
  const person = normalizePerson({ name: "Mai", people: [{ name: first.who }, { name: second.who }, { name: "Ira Reed" }],
    archive: [{ name: "Eva Cole" }], diary: [first] });
  const thing1 = { thing: "Eva Holt's brass key", is: "In the stable.", evidence: first.text };
  return reload(withFacts(person, readFacts({ thing1 }, person, { pages: person.diary }), first));
};
const update = (person, options, did, is) => readFacts({ fact1: { now: "it is otherwise now", did, is } },
  person, { ...options, touched: person.facts });
const notes = (person, index) => talkFacts(person, person.people[index], "2001-02-10").join(" ");

test("a witness keeps the old account after someone else corrects it, including after a reload", () => {
  const before = initial();
  const person = normalizePerson({ ...before, diary: [first, second] });
  const found = update(person, { pages: [second] }, second.text, "At the old well.");
  const revised = reload(withFacts(person, found, second));
  const [current] = revised.facts;
  assert.equal(current.id, before.facts[0].id);
  assert.deepEqual(current.origin, { page: second.id, date: second.date });
  assert.deepEqual(current.previous.origin, { page: first.id, date: first.date });
  assert.deepEqual(factLines(revised), ["Eva Holt's brass key: At the old well."]);
  assert.match(notes(revised, 0), /stable/);
  assert.doesNotMatch(notes(revised, 0), /old well/);
  assert.match(notes(revised, 1), /old well/);
  assert.doesNotMatch(notes(revised, 1), /stable/);
  assert.equal(notes(revised, 2), "");
  assert.deepEqual(talkFacts(revised, revised.archive[0]), []);
  const heard = name => buildSaidRequest(revised, name, "Where is the key?", { date: "2001-02-10" }).systemPrompt;
  assert.match(heard(first.who), /stable/);
  assert.doesNotMatch(heard(first.who), /old well/);
  assert.doesNotMatch(heard(second.who), /stable/);
  assert.doesNotMatch(heard("Ira Reed"), /old well|stable/);
  assert.deepEqual(withFacts(revised, found, { round: 3, date: "2001-01-03" }).facts, revised.facts);
  const hidden = reload({ ...revised, diary: [first, { ...second, private: true }] });
  assert.equal(notes(hidden, 1), "");
  const next = { ...second, id: "p3", date: "2001-01-03", round: 3, text: "Eva Holt's brass key is at the quay." };
  const again = reload(withFacts({ ...revised, diary: [...revised.diary, next] },
    update(revised, { pages: [next] }, next.text, "At the quay."), next));
  assert.equal(again.facts[0].previous.origin.page, second.id);
  assert.equal(again.facts[0].previous.previous, undefined);
  assert.doesNotMatch(JSON.stringify(again.facts), /stable/);
});

test("the player can correct a fact privately without giving the subject or a namesake that conversation", () => {
  const before = initial();
  const { date } = second;
  const said = "Eva Holt's brass key is now in the attic.";
  const reply = "Eva Holt's brass key is under the bridge.";
  const person = normalizePerson({ ...before, people: before.people.map((one, index) => index === 1
    ? { ...one, talk: [{ me: true, text: said, date }, { me: false, text: reply, date }] } : one) });
  const talks = factTalks(person, date);
  const revised = reload(withFacts(person, update(person, { talks }, said, "In the attic."), second));
  assert.deepEqual(revised.facts[0].origin, { contact: second.who, date });
  assert.match(notes(revised, 1), /attic/);
  assert.doesNotMatch(notes(revised, 0), /attic/);
  assert.deepEqual(talkFacts(revised, revised.archive[0]), []);
  assert.deepEqual(update(person, { talks }, reply, "Under the bridge.").old, {});
  assert.deepEqual(update(person, { talks: [{ ...talks[0], listener: "Unknown" }] }, said, "In the attic.").old, {});
  assert.deepEqual(update(person, { talks }, said, "In the vault.").old, {});
  const forged = withFacts(person, { old: { [person.facts[0].id]: { is: "In the vault." } } }, second);
  assert.doesNotMatch(notes(reload(forged), 0), /vault/);
});

test("unverified and private corrections stay out and old notes never guess between two first names", () => {
  const person = initial();
  const changed = pages => update(person, { pages }, second.text, "At the old well.").old;
  assert.deepEqual(changed([{ ...second, private: true }]), {});
  assert.deepEqual(changed([{ ...second, title: second.text, text: "You stop to rest." }]), {});
  assert.deepEqual(changed([{ ...second, lines: [{ who: second.who, says: second.text }] }]), {});
  assert.deepEqual(changed([{ ...second, lines: [{ me: true, says: "Look. {" + second.text + "}" }] }]), {});
  assert.deepEqual(changed([second, { ...second, id: "other", who: "Ira Reed" }]), {});
  const other = { ...second, text: first.text + " The old well is dry." };
  assert.deepEqual(update(person, { pages: [other] }, first.text, "At the old well.").old, {});
  const duplicate = { thing1: { thing: "Eva Holt's brass key", is: "In the vault.", evidence: "No proof." } };
  assert.deepEqual(readFacts(duplicate, person, { pages: [second] }), { old: {}, fresh: [] });
  const legacy = reload({ ...person, facts: [{ of: "Eva", is: "An ambiguous note." },
    { of: "Eva Holt", is: "First account." }, { of: "Eva Cole", is: "Second account." }] });
  assert.deepEqual(talkFacts(legacy, legacy.people[0]), ["Eva Holt: First account."]);
  assert.deepEqual(talkFacts(legacy, legacy.archive[0]), ["Eva Cole: Second account."]);
});

test("a witnessed transfer replaces the current owner without disclosing it to the former one", () => {
  const before = initial();
  const page = { ...second, text: "Rob Lake buys the brass key at the auction." };
  const person = reload({ ...before, diary: [first, page], facts: [
    { ...before.facts[0], kind: "owner", by: first.who, of: "brass key" },
  ] });
  const transfer = owner => readFacts({ fact1: { now: "it is otherwise now", did: page.text, is: "At the auction.", owner } },
    person, { pages: [page], touched: person.facts });
  assert.deepEqual(transfer("Ira Reed").old, {});
  assert.deepEqual(transfer("unknown").old, {});
  const revised = reload(withFacts(person, transfer(second.who), page));
  assert.equal(revised.facts.length, 1);
  assert.equal(revised.facts[0].previous.by, first.who);
  assert.match(notes(revised, 0), /belongs to Eva Holt/);
  assert.doesNotMatch(notes(revised, 0), /Rob Lake|auction/);
  assert.match(notes(revised, 1), /belongs to Rob Lake/);
  assert.deepEqual(factLines(revised), ["brass key belongs to Rob Lake. At the auction."]);
});

test("only what the pages speak of is asked again, each by itself, and things are asked for as things", () => {
  const touched = factsTouched(mara, pages);
  assert.deepEqual(touched.map((one) => one.id), ["a"]);
  const { tool, userMessage } = buildFactsRequest(mara, pages, { touched, date: "2001-02-05" });
  assert.deepEqual(Object.keys(tool.schema.properties), ["fact1", "lasting", "thing1", "thing2", "thing3", "thing4", "thing5", "life1", "life2"]);
  assert.match(userMessage, /1\. the ladder: in your shed/);
  assert.deepEqual(Object.keys(buildFactsRequest(mara, pages, { touched, date: "2001-02-05", only: "old" }).tool.schema.properties), ["fact1"]);
  const [so, other, gone] = tool.schema.properties.fact1.properties.now.enum;
  const read = (more) => readFacts({ thing1: { thing: "Nothing", is: "Nothing" }, life1: { who: "nobody", is: "Nothing" }, ...more }, mara, { touched });
  assert.deepEqual(read({ fact1: { did: "x", now: so, is: "in your shed" } }), { old: {}, fresh: [] });
  assert.deepEqual(read({ fact1: { did: "x", now: other, is: "It is back with Pim." }, thing1: { thing: "Pim's key.", is: "in the pocket of Mara Lund" }, life1: { who: "Pim Holt", is: "He owes the bank a boat." } }), { old: { a: { is: "It is back with Pim." } }, fresh: [{ of: "Pim's key", is: "in the pocket of you" }, { of: "Pim Holt", is: "He owes the bank a boat." }] });
  assert.deepEqual(read({ fact1: { did: "x", now: gone, is: "x" }, thing1: { thing: "the broken lamp", is: "mended by Pim" } }), { old: { a: { gone: true }, b: { is: "mended by Pim" } }, fresh: [] });
  assert.equal(readFacts(null, mara), null);
});

test("promises belong to the speaker, even when two people promise each other the same thing", () => {
  const date = "2001-02-05";
  const person = normalizePerson({ ...mara, people: [{ ...mara.people[0], talk: [
    { date: "2001-02-04", me: true, text: "Yesterday." },
    { date, me: true, text: "I promise to bring a map." },
    { date, me: false, text: "I promise to bring a map too." },
  ] }] });
  const talks = factTalks(person, date);
  const request = buildFactsRequest(person, pages, { date, talks, only: "new" });
  assert.match(request.userMessage, /T1 \(Mara Lund to Pim Holt\): I promise/);
  assert.doesNotMatch(request.userMessage, /Yesterday/);
  const [, first, second] = request.tool.schema.properties.lasting.items.properties.source.enum;
  const promise = { kind: "promise", by: "Pim Holt", to: "Mara Lund", of: "bring a map", is: "By Friday." };
  const found = readFacts({ lasting: [{ ...promise, source: first }, { ...promise, source: second }, { ...promise, source: "unknown" }] }, person, { talks });
  const next = normalizePerson(withFacts(person, found, { round: 4, date }));
  assert.deepEqual(factLines(next, { about: ["Pim Holt"] }), ["Mara Lund promised Pim Holt to bring a map. By Friday.", "Pim Holt promised Mara Lund to bring a map. By Friday."]);
  assert.deepEqual(factLines(next, { about: ["A stranger"] }), []);
  assert.deepEqual(normalizePerson(JSON.parse(JSON.stringify(next))).facts, next.facts);
});

test("a request or its rejection cannot supply a promise, even when the reader labels it one", () => {
  const date = "2001-02-05";
  const person = normalizePerson({ ...mara, people: [{ ...mara.people[0], talk: [
    { date, me: true, text: "Could you lend me your bicycle?" },
    { date, me: false, text: "I have no bicycle." },
    { date, me: true, text: "I will lend you my bicycle.", declined: true },
    { date, me: false, text: "I don't want to borrow a bicycle.", declined: true },
    { date, me: true, text: "Will you ask whether I will lend you my bicycle?" },
    { date, me: false, text: "I'll lend you my bicycle." },
  ] }] });
  const talks = factTalks(person, date);
  const source = buildFactsRequest(person, pages, { date, talks }).tool.schema.properties.lasting.items.properties.source.enum;
  const claim = { kind: "promise", intent: "the speaker commits", of: "lend a bicycle", is: "this weekend" };
  const read = (n, evidence, more = {}) => readFacts({ lasting: [{ ...claim, source: source[n], evidence, ...more }] }, person, { talks, pages }).fresh;
  for (let n = 1; n <= 4; n += 1) assert.deepEqual(read(n, talks[n - 1].text), []);
  assert.deepEqual(read(5, "I will lend you my bicycle"), []);
  assert.deepEqual(read(1, "I'll lend you my bicycle."), []);
  assert.deepEqual(read(6, "I'll lend you my bicycle.", { intent: "request, refusal or invitation" }), []);
  assert.deepEqual(read(6, "I'll lend you my bicycle.", { of: "buy ice cream" }), []);
  assert.deepEqual(read(6, "I'll lend you my bicycle."), [
    { kind: "promise", of: "lend a bicycle", is: "this weekend", by: "Pim Holt", to: "Mara Lund", saidOn: date },
  ]);
});

test("a promise requires the speaker's action, even when another clause shares the item", () => {
  const read = (text, of, evidence = text) => {
    const talks = [{ speaker: "Pim Holt", listener: "Mara Lund", text }];
    const row = { kind: "promise", source: "T1 (Pim Holt to Mara Lund)", intent: "the speaker commits", of, is: "tomorrow", evidence };
    return readFacts({ lasting: [row] }, mara, { talks }).fresh.map((one) => one.of);
  };
  const mixed = "I will bring the book, please lend me your van.";
  assert.deepEqual(read(mixed, "lend a van"), []);
  assert.deepEqual(read(mixed, "lend a van", "lend me your van"), []);
  assert.deepEqual(read(mixed, "bring the book"), ["bring the book"]);
  assert.deepEqual(read("I'll send a map.", "lend a map"), []);
  assert.deepEqual(read("I promise to ask the porter.", "ask the porter"), ["ask the porter"]);
  assert.deepEqual(read("I promise to ask the porter to lend a cart.", "lend a cart"), []);
  assert.deepEqual(read("We will definitely send the map and return the key.", "return the key"), ["return the key"]);
});

test("a narrative promise needs a real undertaking in the cited page and keeps its original date", () => {
  const date = "2001-02-05";
  const recent = [{ date, title: "A visit", text: "Bring a parcel tomorrow. Pim promises to send a parcel on Friday." }];
  const row = { kind: "promise", by: "Pim Holt", to: "Mara Lund", source: "on the pages", intent: "the speaker commits", of: "send a parcel", is: "By Friday." };
  const read = (evidence) => readFacts({ lasting: [{ ...row, evidence }] }, mara, { pages: recent });
  assert.deepEqual(read("Bring a parcel tomorrow.").fresh, []);
  assert.deepEqual(read("I will send a parcel.").fresh, []);
  const found = read("Pim promises to send a parcel");
  const next = withFacts(mara, found, { round: 3, date: "2001-02-19" });
  const lines = factLines(next, { render: (line, fact) => fact.saidOn ? fact.saidOn + " " + line : line });
  assert.match(lines.at(-1), /^2001-02-05 Pim Holt promised Mara Lund/);
});

test("a cited commitment in another language still needs the matching speaker and a decision", () => {
  const talks = [{ speaker: "Pim Holt", listener: "Mara Lund", text: "Je te promets de le rendre." }];
  const row = { kind: "promise", of: "le rendre", is: "vendredi", source: "T1 (Pim Holt to Mara Lund)", intent: "the speaker commits", evidence: talks[0].text };
  const read = () => readFacts({ lasting: [row] }, mara, { talks, language: "French" }).fresh;
  assert.equal(read()[0].by, "Pim Holt");
  talks[0].declined = true;
  assert.deepEqual(read(), []);
});

test("a rejected transfer cannot come back as a newly bestowed name or an ordinary personal note", () => {
  const by = "Pim Holt";
  const owner = { kind: "owner", of: "silver watch", by, is: "In his pocket." };
  const person = normalizePerson({ ...mara, facts: [owner] });
  const evidence = "The watch belongs to you now";
  const page = { ...first, text: "Pim shows you the silver watch. “The watch belongs to you now,” you say." };
  const item = "Pim Holt's silver watch";
  const name = { kind: "name", source: "on the pages", by: mara.name, to: mara.name, of: item, is: mara.name, evidence };
  const suspect = { lasting: [name],
    thing1: { thing: item, intent: "permanent gift", owner: mara.name, is: "Mara keeps the watch.", evidence },
    life1: { who: mara.name, is: "Mara Lund owns Pim Holt's silver watch", evidence },
  };
  assert.deepEqual(readFacts(suspect, person, { pages: [page] }), { old: {}, fresh: [] });
  const quote = "You call the silver watch North Star.";
  const actual = { ...name, of: "North Star", is: "The silver watch", evidence: quote };
  const read = (row, body) => readFacts({ lasting: [row] }, person, { pages: [{ ...page, text: body }] }).fresh;
  assert.equal(read(actual, quote)[0].of, "North Star");
  assert.deepEqual(read(actual, "You show Pim the watch."), []);
  assert.deepEqual(read({ ...actual, of: "silver watch" }, quote), []);
  assert.deepEqual(read({ ...actual, evidence: "North Star belongs to you." }, "North Star belongs to you."), []);
  assert.deepEqual(read(actual, "[Internal] " + quote), []);
});

test("a wrongly attributed promise cannot bypass its evidence check through a personal note", () => {
  const evidence = "You say you will draw his route later.";
  const page = { ...first, who: "Pim Holt", text: "“I am patient,” says Pim. " + evidence };
  const reversed = { kind: "promise", intent: "the speaker commits", source: "on the pages", evidence: "I am patient",
    by: "Pim Holt", to: mara.name, of: "draw Mara's route later", is: "Pim Holt" };
  const life = { who: "Pim Holt", is: "Pim Holt promises to draw Mara's route later" };
  const read = (promise, life2 = life) => readFacts({ lasting: [promise], life2 }, mara, { pages: [page] }).fresh;
  assert.deepEqual(read(reversed), []);
  assert.deepEqual(read({ ...reversed, evidence }, { ...life, evidence }), []);
  const correct = { ...reversed, evidence, by: mara.name, to: "Pim Holt", of: "draw Pim's route", is: "Later." };
  assert.deepEqual(read(correct), [{ kind: "promise", of: correct.of, by: mara.name, to: "Pim Holt", is: "Later.",
    saidOn: page.date, origin: { page: page.id, date: page.date } }]);
});

test("a personal change has to match both the subject and the original words", () => {
  const evidence = "Pim loses his job at the station.";
  const line = { who: "Pim Holt", evidence, is: "Pim Holt loses his job at the station." };
  const read = (change, text = evidence) => readFacts({ life1: { ...line, ...change } }, mara, { pages: [{ ...first, text }] }).fresh;
  assert.equal(read({})[0].of, "Pim Holt");
  assert.deepEqual(read({ who: mara.name }), []);
  assert.deepEqual(read({ is: "Pim Holt loses his job at the bakery." }), []);
  assert.deepEqual(read({}, "[Private] " + evidence), []);
  const own = "You lose your job at the station.";
  assert.equal(read({ who: mara.name, evidence: own, is: own }, own)[0].of, "You");
});

test("the actual plan referee sees separate grants after a month, and a withdrawal affects only its subject", () => {
  const grant = (of, date, person, round) => {
    const evidence = "You have my permission to " + of + ".";
    const talks = [{ speaker: "Pim Holt", listener: person.name, text: evidence, date }];
    const row = { kind: "permission", intent: "permission granted", source: "T1 (Pim Holt to Mara Lund)",
      evidence, by: person.name, to: "Pim Holt", of, is: "Every Saturday." };
    const found = readFacts({ lasting: [row] }, person, { talks });
    assert.equal(found.fresh[0].to, person.name);
    assert.equal(found.fresh[0].by, "Pim Holt");
    return withFacts(person, found, { round, date });
  };
  const first = grant("use the boathouse", "2001-01-01", mara, 1);
  const second = grant("use the stable", "2001-01-02", first, 2);
  const other = Array.from({ length: 30 }, (_, i) => ({ of: "other item " + i, is: "in town" }));
  const later = withFacts(second, { fresh: other }, { round: 3, date: "2001-01-31" });
  const plan = { id: "p1", text: "I use the boathouse and the stable." };
  const loaded = normalizePerson(JSON.parse(JSON.stringify({ ...later, plans: [plan] })));
  const referee = person => {
    const request = buildPlansRequest(person, { from: "2001-02-03", days: 1 });
    return request.systemPrompt + request.userMessage;
  };
  assert.match(referee(loaded), /Pim Holt gave Mara Lund permission to use the boathouse/);
  assert.match(referee(loaded), /permission to use the stable/);
  const pages = [{ date: "2001-02-02", text: "Pim Holt withdrew the boathouse permission." }];
  const touched = factsTouched(loaded, pages);
  assert.deepEqual(touched.map(one => one.of), ["use the boathouse"]);
  const newNotes = buildFactsRequest(loaded, pages, { only: "new", touched });
  assert.match(newNotes.userMessage, /Pim Holt gave Mara Lund permission to use the boathouse/);
  assert.doesNotMatch(newNotes.userMessage, /use the stable/);
  assert.equal(newNotes.tool.schema.properties.fact1, undefined);
  const gone = readFacts({ fact1: { now: "it is used up, over, or matters to nobody any more" } }, loaded, { touched, pages });
  const revised = withFacts(loaded, gone, { round: 4, date: "2001-02-02" });
  assert.doesNotMatch(referee(revised), /permission to use the boathouse/);
  assert.match(referee(normalizePerson(revised)), /Mara Lund may no longer use the boathouse/);
  assert.match(referee(revised), /Withdrawing one permission leaves every other grant in force/);
  assert.match(referee(revised), /permission to use the stable/);
  const renewal = { ...first.facts[0], intent: "permission granted", evidence: "You may use the boathouse again.", source: "T1 (Pim Holt to Mara Lund)" };
  const talks = [{ speaker: "Pim Holt", listener: "Mara Lund", text: renewal.evidence }];
  const renewed = withFacts(revised, readFacts({ lasting: [renewal] }, revised, { talks }), { round: 5, date: "2001-02-03" });
  assert.match(referee(renewed), /permission to use the boathouse/);
  assert.doesNotMatch(referee(renewed), /no longer use/);
  assert.equal(renewed.facts.filter(f => f.kind === "permission").length, 2);
});

test("each plan sees the specific relevant item, including its loss, with the player text unchanged", () => {
  const access = { kind: "permission", by: "Pim Holt", to: mara.name, of: "use the printing press", is: "Every afternoon." };
  const facts = [access, { ...access, of: "use the kiln", revoked: true }, { ...access, to: "Pia Lane", of: "use the kiln", is: "Unrelated" },
    { kind: "owner", by: "Pim Holt", of: "workshop key", is: "Returned to the desk." },
    { kind: "owner", by: "Pim Holt", of: "kiln handle", is: "Hidden", hidden: true }];
  const cases = [
    ["I use the kiln.", /may no longer use the kiln/],
    ["I enter the workshop.", /workshop key belongs to Pim Holt/],
    ["I use the printing press.", /permission to use the printing press/],
    ["I use my bicycle.", null],
    ["During opening hours I ask for the kiln.", /may no longer use the kiln/],
  ];
  for (const order of [cases.slice(0, 4), cases.slice(1).reverse()]) {
    const plans = order.map(([text], i) => ({ id: "plan" + i, text }));
    const make = facts => buildPlansRequest(normalizePerson({ ...mara, plans, facts }), { from: "2001-02-03" }).userMessage;
    const message = make([...facts, { ...access, of: "use the loom during opening hours" }]);
    const rows = message.split("\n");
    const current = line => line.startsWith("[Current fact for plan ");
    assert.equal(rows.filter(line => !current(line)).join("\n"), make([]));
    for (const [i, [text, expected]] of order.entries()) {
      const index = rows.findIndex(line => line.includes(text));
      assert.ok(index >= 0);
      const selected = rows.filter(line => line.startsWith("[Current fact for plan " + (i + 1) + "]"));
      assert.equal(selected.length, expected ? 1 : 0);
      if (expected) {
        assert.equal(rows[index + 1], selected[0]);
        assert.match(selected[0], expected);
      }
    }
    assert.doesNotMatch(message, /Unrelated|Hidden/);
  }
});

test("permission needs an actual grant on the page or in the cited talk", () => {
  const evidence = "Pim granted Mara permission to draw here.";
  const row = { kind: "permission", of: "draw here", source: "on the pages", by: "Pim Holt", to: mara.name,
    is: "In the morning.", intent: "permission granted", evidence };
  const pages = [{ date: "2001-02-05", text: evidence }];
  const read = changes => readFacts({ lasting: [{ ...row, ...changes }] }, mara, { pages }).fresh;
  assert.equal(read({}).length, 1);
  assert.equal(read({ of: "permission to draw here" })[0].of, "draw here");
  assert.deepEqual(readFacts({ fact1: { access: "withdrawn", now: "it is otherwise now" } }, mara, {
    touched: [{ ...row, id: "pass" }],
  }).old, { pass: { gone: true } });
  for (const changes of [{ evidence: "" }, { evidence: "May I draw here?" }, { to: row.by },
    { evidence: "The door stands open." }, { intent: "request, refusal or invitation" }]) {
    assert.deepEqual(read(changes), []);
  }
  const talks = [{ speaker: row.by, listener: mara.name, text: evidence, declined: true }];
  assert.deepEqual(readFacts({ lasting: [{ ...row, source: "T1 (Pim Holt to Mara Lund)" }] }, mara, { talks }).fresh, []);
});

test("a command or a one-off return cannot grant continuing access, even when quoted exactly", () => {
  const read = (evidence, talk, language = "English") => {
    const row = { kind: "permission", of: "stay in the workshop", by: "Pim Holt", to: mara.name,
      intent: "permission granted", evidence, is: "Pim's workshop.", source: talk ? "T1 (Pim Holt to Mara Lund)" : "on the pages" };
    const source = talk ? { talks: [{ speaker: row.by, listener: row.to, text: evidence }] }
      : { pages: [{ ...first, text: "“" + evidence + ",” says Pim Holt." }] };
    return readFacts({ lasting: [row] }, mara, { ...source, language }).fresh;
  };
  for (const talk of [false, true]) {
    for (const evidence of ["Stay here", "Wait outside", "Stay by the access gate", "Please fetch the spare key", "You can have it back after it leaves",
      "You may not stay in the workshop", "You have no permission to stay", "You can stay just this once"]) {
      assert.deepEqual(read(evidence, talk), [], evidence);
    }
    for (const evidence of ["You may stay in the workshop", "You have my permission to stay here",
      "Stay in the workshop whenever you like", "You’re welcome to stay until June", "You have access to the workshop"]) {
      assert.equal(read(evidence, talk).length, 1, evidence);
    }
    assert.equal(read("Tu peux rester ici", talk, "French").length, 1);
  }
});

test("a prize belongs to the recipient even when the giver is named as the actor", () => {
  const row = { kind: "owner", source: "on the pages", by: "Pim Holt", owner: mara.name, to: mara.name,
    of: "toolbox", is: "The competition prize." };
  const read = owner => readFacts({ lasting: [{ ...row, owner }] }, mara).fresh;
  assert.equal(read(mara.name)[0].by, mara.name);
  assert.equal(read(mara.name)[0].to, "");
  assert.deepEqual(read(""), []);
});

test("ownership needs evidence from the acquisition, not a later loan or a duplicate holder note", () => {
  const evidence = "Mara bought the blue suitcase for the journey.";
  const pages = [{ date: "2001-04-02", title: "Market day", text: evidence + " She lends it to Pim. He packs it." }];
  const row = { kind: "owner", intent: "bought or won", evidence, source: "on the pages",
    owner: mara.name, to: "Pim Holt", of: "blue suitcase", is: "On loan to Pim Holt." };
  const read = replace => readFacts({ lasting: [{ ...row, ...replace }] }, mara, { pages }).fresh;
  assert.equal(read({})[0].by, mara.name);
  assert.deepEqual(read({ evidence: "Pim bought the suitcase." }), []);
  assert.deepEqual(read({ intent: "possession only", evidence: "He packs it.", owner: "Pim Holt" }), []);
  const talks = [{ speaker: "Pim Holt", listener: mara.name, text: "Good morning." }];
  const cited = { ...row, source: "T1 (Pim Holt to Mara Lund)" };
  const across = evidence => readFacts({ lasting: [{ ...cited, evidence }] }, mara, { pages, talks }).fresh;
  assert.deepEqual(across(evidence), read({}));
  assert.deepEqual(across("Nobody bought it."), []);
  const later = { ...row, intent: "possession only", evidence: "He packs it.", is: "Pim packs it.", owner: "Pim Holt" };
  assert.deepEqual(readFacts({ lasting: [row, later], thing1: { thing: "Pim's blue suitcase", is: later.is },
    thing2: { thing: "blue suitcase", is: "One buckle is broken." } }, mara, { pages }).fresh.map(fact => fact.is),
  [row.is, "One buckle is broken."]);
  const previous = normalizePerson({ ...mara, facts: [{ of: "Pim Holt’s sketches", is: "Framed in the hall." }] });
  const result = readFacts({ lasting: [row],
    thing1: { thing: "Pim Holt's blue suitcase", is: row.is },
    life1: { who: "Pim Holt", is: "Away for a month." } }, previous, { pages });
  const next = withFacts(previous, result, { round: 2, date: pages[0].date });
  assert.deepEqual(next.facts.map(one => [one.of, one.is]), [
    ["Pim Holt’s sketches", "Framed in the hall."], ["blue suitcase", row.is], ["Pim Holt", "Away for a month."],
  ]);
});

test("an item's purchase survives a full list of promises and its later loan has no second owner note", () => {
  const evidence = "You bought the bicycle on credit.";
  const pages = [{ date: "2001-03-01", text: evidence }, { date: "2001-03-02", text: "Pim borrows the bicycle." }];
  const thing1 = { thing: "bicycle", intent: "bought or won", evidence, owner: mara.name, borrower: "Pim Holt", is: "Pim Holt has it." };
  const read = one => readFacts({ thing1: { ...thing1, ...one },
    lasting: Array.from({ length: 5 }, (_, i) => ({ kind: "name", of: "Club " + i, source: "on the pages", is: "A group." })),
  }, mara, { pages }).fresh;
  assert.equal(read({}).length, 6);
  assert.deepEqual(read({}).at(-1), { kind: "owner", by: mara.name, of: "bicycle", to: "Pim Holt", is: "Pim Holt has it." });
  for (const bad of [{ thing: "violin" }, { intent: "possession only" }, { evidence: "Pim wins the bicycle." }, { owner: "" }]) {
    assert.ok(!read(bad).some(fact => fact.kind === "owner"));
  }
});

test("property evidence can omit a speech tag but cannot join two sentences or invent a sale", () => {
  const pages = [{ date: "2009-05-01", text: "“This is,” she says, “my bicycle.” “Tomorrow!” he calls. “No hurry.” A bicycle she bought yesterday stands outside." }];
  const owner = evidence => readFacts({ thing1: { thing: "bicycle", owner: mara.name, intent: "known owner",
    evidence, is: "In the shed." } }, mara, { pages }).fresh.some(row => row.kind === "owner");
  assert.ok(owner("This is, my bicycle."));
  assert.ok(owner("the bicycle she bought yesterday"));
  assert.ok(!owner("Tomorrow! No hurry."));
  assert.ok(!owner("This is, my purchase."));
});

test("finding another person's property neither confers title nor saves an unsupported location", () => {
  const thing1 = { thing: "brass bell", intent: "known owner", owner: "Pim Holt", borrower: mara.name,
    evidence: "I found your bell", is: "Mara Lund has it under a trunk." };
  const pages = [{ ...first, text: "“I found your bell,” says Pim Holt. The bell rolls under a trunk." },
    { ...second, text: "You put the bell in your bag." }];
  const read = (text, evidence) => readFacts({ thing1: { ...thing1, evidence } },
    mara, { pages: [{ ...first, text }] }).fresh;
  assert.deepEqual(readFacts({ thing1 }, mara, { pages }).fresh, []);
  assert.deepEqual(read("Pim Holt finds a brass bell.", "Pim Holt finds a brass bell"), []);
  assert.deepEqual(read("Pim owns the keys. You carry a bell.", "Pim owns the keys"), []);
  assert.deepEqual(read("Is that Pim's brass bell?", "Pim's brass bell"), []);
  const previous = { id: "b", kind: "owner", of: thing1.thing, by: mara.name, is: "In her shop." };
  const transfer = { now: "it is otherwise now", did: "Pim Holt finds the brass bell", owner: "Pim Holt", is: "Pim Holt finds the brass bell" };
  assert.deepEqual(readFacts({ fact1: transfer }, mara, { pages: [{ ...first, text: transfer.did }], touched: [previous] }).old, {});
});

test("the player's words in a scene have a speaker even when the scene title mentions a different owner", () => {
  const evidence = "Here is your blue bicycle.";
  const pages = [{ ...first, title: "Pim gives Mara a bicycle", lines: [
    { me: true, who: mara.name, says: evidence }, { who: "Pim Holt", says: "Thank you." },
  ] }];
  const thing = { thing: "blue bicycle", intent: "known owner", evidence, is: "Needs a repair." };
  const read = (owner, overrides) => readFacts({ thing1: { ...thing, owner, ...overrides } }, mara, { pages }).fresh.map(fact => fact.by);
  assert.deepEqual(read(mara.name), []);
  assert.deepEqual(read("Pim Holt"), ["Pim Holt"]);
  assert.deepEqual(read(mara.name, { evidence: pages[0].title, intent: "permanent gift" }), []);
});

test("possessives in a conversation belong to the right party", () => {
  const read = (evidence, owner) => {
    const talks = [{ speaker: "Pim Holt", listener: mara.name, text: evidence }];
    const thing1 = { thing: "blue bicycle", intent: "known owner", owner, evidence, is: "Needs a repair." };
    return readFacts({ thing1 }, mara, { talks }).fresh.map(fact => fact.by);
  };
  assert.deepEqual(read("I found your blue bicycle.", "Pim Holt"), []);
  assert.deepEqual(read("I found your blue bicycle.", mara.name), [mara.name]);
  assert.deepEqual(read("That is my blue bicycle.", mara.name), []);
  assert.deepEqual(read("That is my blue bicycle.", "Pim Holt"), ["Pim Holt"]);
  assert.deepEqual(read("You found Pim Holt's blue bicycle.", "Pim Holt"), ["Pim Holt"]);
});

test("an ownership quote and item stay together in the original language", () => {
  const evidence = "Mara a acheté le vélo rouge.";
  const thing = { thing: "vélo rouge", intent: "bought or won", owner: mara.name, evidence, is: "Elle le garde." };
  const read = item => readFacts({ thing1: { ...thing, thing: item } }, mara,
    { pages: [{ ...first, text: evidence + " Pim a perdu sa valise." }], language: "French" }).fresh.map(fact => fact.by);
  assert.deepEqual(read("vélo rouge"), [mara.name]);
  assert.deepEqual(read("valise"), []);
});

test("receiving a gift differs from lending, a borrowed prop or an offer to lend", () => {
  const owner = "Pim Holt";
  const read = (evidence, intent, by, talks = []) => {
    const thing1 = { thing: "field guide", evidence, intent, owner: by, is: "A field guide." };
    return readFacts({ thing1 }, mara, { talks, pages: talks.length ? [] : [{ ...first, text: evidence }] }).fresh;
  };
  const present = "I've brought you a field guide.";
  assert.equal(read(present, "permanent gift", mara.name,
    [{ speaker: mara.name, listener: owner, text: present }])[0].by, owner);
  assert.equal(read("Mara gives the field guide to Pim Holt.", "permanent gift", mara.name)[0].by, owner);
  assert.equal(read("Pim gives you a field guide.", "permanent gift", owner)[0].by, mara.name);
  assert.equal(read("You borrowed the field guide from Pim.", "loan to be returned", owner)[0].by, owner);
  for (const [evidence, intent, by] of [
    ["She places the field guide in your hand.", "permanent gift", owner],
    ["He hands you a field guide.", "loan to be returned", owner],
    ["He slides a field guide across the table to you.", "permanent gift", owner],
    ["You borrowed the field guide from the library.", "loan to be returned", mara.name],
    ["You can borrow the field guide.", "loan to be returned", owner],
    ["The field guide you borrowed from Pim", "loan to be returned", owner],
    ["Pim's field guide.", "known owner", mara.name],
    ["Pim will give you the field guide.", "permanent gift", mara.name],
    ["Pim bought the field guide.", "bought or won", mara.name],
    ["You pull your field guide from your bag.", "known owner", mara.name],
  ]) assert.deepEqual(read(evidence, intent, by), [], evidence);
  const holder = { ...mara, archive: [{ name: "Ana Holt" }] };
  const titled = (evidence, person) => readFacts({
    thing1: { thing: "field guide", evidence, intent: "known owner", owner, is: "On the table." },
  }, person, { pages: [{ ...first, text: evidence }] }).fresh;
  assert.deepEqual(titled("Holt's field guide is on the table.", holder), []);
  assert.equal(titled("Pim Holt's field guide is on the table.", holder)[0].by, owner);
  assert.equal(titled("Holt's field guide is on the table.", mara)[0].by, owner);
});

test("an observed return closes an older loan despite an unchanged verdict and a later passing pose", () => {
  const owner = "Pim Holt";
  const borrowed = { id: "k", kind: "owner", of: "small brass ruler", by: owner, to: mara.name, is: "Mara keeps it on loan." };
  const person = normalizePerson({ ...mara, facts: [borrowed] });
  const page = { ...second, text: "You put the small brass ruler on the desk. Holt walks over, taking the ruler back without a word. You slide the ruler into your pocket." };
  const found = readFacts({ fact1: { now: "it is still so", is: borrowed.is } }, person, { pages: [page], touched: person.facts });
  const updated = reload(withFacts(person, found, second));
  const [item] = updated.facts;
  assert.deepEqual([item.by, item.to, item.is], [owner, "", "Holt walks over, taking the ruler back without a word."]);
  assert.deepEqual(item.origin, { page: page.id, date: page.date });
  assert.equal(item.previous.to, mara.name);
  assert.doesNotMatch(factLines(updated).join(" "), /pocket|on loan/);
  const read = (text, other = person) => readFacts({}, other, { pages: [{ ...page, text }] }).old;
  assert.ok(read("You hand the small brass ruler back to Pim.").k);
  assert.ok(read("Pim puts his small brass ruler away.").k);
  for (const line of ["Pim might take the ruler back.", "Holt takes the watch back.", "Holt never takes the ruler back.",
    "Holt watches Rob taking the ruler back.", "Pim takes the ruler back?", "Rob takes the ruler back.",
    "“Pim takes the ruler back,” says Ana.", "You try to return the ruler to Pim."]) {
    assert.deepEqual(read("You hold the small brass ruler. " + line), {}, line);
  }
  assert.deepEqual(read(page.text, { ...person, archive: [{ name: "Ines Holt" }] }), {});
  assert.deepEqual(read(page.text, { ...person, facts: [borrowed, { ...borrowed, id: "k2", of: "wooden ruler" }] }), {});
  assert.deepEqual(readFacts({}, person, { pages: [{ ...page, private: true }] }).old, {});
});

test("loss leaves title intact and a later recovery supersedes it on the actual day", () => {
  const item = { id: "c", kind: "owner", of: "silver compass", by: mara.name, is: "In the pack." };
  const player = normalizePerson({ ...mara, facts: [item] });
  const loss = { ...first, text: "You lost the silver compass." };
  const recovered = { ...second, text: "You recover the silver compass." };
  const verdict = { fact1: { now: "it is used up, over, or matters to nobody any more", did: loss.text } };
  const apply = pages => reload(withFacts(player, readFacts(verdict, player, { pages, touched: player.facts }), second)).facts[0];
  assert.deepEqual([apply([loss]).by, apply([loss]).is], [mara.name, loss.text]);
  assert.equal(apply([recovered, loss]).is, recovered.text);
  assert.equal(apply([loss, { ...recovered, text: "Pim hopes you recover the silver compass." }]).is, loss.text);
  assert.equal(apply([loss, { ...recovered, text: "You find the brass compass." }]).is, loss.text);
  const clipped = { fact1: { ...verdict.fact1, did: "sold the silver compass" } };
  const denial = { ...first, text: "You haven't sold the silver compass." };
  assert.deepEqual(readFacts(clipped, player, { pages: [denial], touched: player.facts }).old, {});
  const sold = { ...first, text: "You sold the silver compass." };
  assert.equal(readFacts(clipped, player, { pages: [sold], touched: player.facts }).old.c.gone, true);
});

test("an injury belongs to the patient and only a later matching recovery clears it", () => {
  const who = "Pim Holt";
  const text = "You see Pim with a broken wrist.";
  const read = target => readFacts({ life1: { who: target, evidence: text, is: "A broken wrist." } }, mara, { pages: [{ ...first, text }] });
  assert.equal(read(who).fresh[0].of, who);
  assert.deepEqual(read(mara.name).fresh, []);
  const player = reload(withFacts(mara, read(who), first));
  const injury = player.facts.find(one => one.of === who);
  const report = (words, options = {}) => {
    const talk = { me: false, date: second.date, text: words, ...options };
    const person = normalizePerson({ ...player, people: [{ ...player.people[0], talk: [talk] }] });
    return readFacts({}, person, { talks: [{ speaker: who, listener: player.name, ...talk }] }).old[injury.id];
  };
  const correction = "I... I don't have a broken wrist. My arm is a bit sore.";
  assert.equal(report(correction).gone, true);
  assert.equal(report("My wrist has healed.").gone, true);
  assert.equal(report(correction, { private: true }), undefined);
  assert.equal(report(correction, { declined: true }), undefined);
  assert.equal(report(correction, { date: "2000-12-31" }), undefined);
  for (const words of ["I'm fine.", "My leg has healed.", "My wrist has not healed.", "My wrist hasn't healed.",
    "My sister's wrist has healed.", "Has my wrist healed?", "I hope my wrist heals."]) {
    assert.equal(report(words), undefined, words);
  }
  const later = { ...second, text: "Pim's wrist has healed." };
  const found = readFacts({}, player, { pages: [later] });
  const after = reload(withFacts(player, found, second));
  assert.deepEqual(after.facts, mara.facts);
  const sameRound = message => readFacts({ life1: { who, evidence: text, is: "A broken wrist." } }, mara,
    { pages: [{ ...second, text: message }, { ...first, text }] }).fresh;
  assert.deepEqual(sameRound(later.text), []);
  for (const message of ["Pim checks Ana's healed wrist.", "Pim's wrist hasn't healed.",
    "Pim's wrist has healed. Pim has another broken wrist."]) {
    assert.equal(sameRound(message).length, 1, message);
  }
});

test("permission for a single borrowing and a one-off appointment are not standing facts", () => {
  for (const [kind, of, evidence] of [
    ["permission", "borrow the manual", "You can borrow it again, but bring it back by Tuesday."],
    ["permission", "borrow the manual", "You can borrow the manual for an hour."],
    ["promise", "be there on the steps", "I will be there."],
    ["promise", "meet on the porch", "We'll meet on the porch."],
    ["promise", "help fix his motor before lunch", "I'll help you."],
  ]) {
    const row = { kind, of, source: "on the pages", by: mara.name, to: "Pim Holt", evidence,
      intent: kind === "permission" ? "permission granted" : "the speaker commits", is: "Today." };
    assert.deepEqual(readFacts({ lasting: [row] }, mara, { pages: [{ ...first, text: evidence }] }).fresh, [], evidence);
    if (kind === "permission") {
      const clipped = { ...row, evidence: "You can borrow" };
      assert.deepEqual(readFacts({ lasting: [clipped] }, mara, { pages: [{ ...first, text: evidence }] }).fresh, [], evidence);
    }
  }
});

test("momentary handling cannot become lasting custody through a possession note", () => {
  const text = "A glass ball rolls away and Pim Holt picks it up. He is holding a crumpled card in his hand.";
  const read = (thing, evidence, is) => readFacts({
    thing1: { thing, evidence, is, owner: "Pim Holt", intent: "possession only", duration: "still worth knowing next month" },
  }, mara, { pages: [{ ...first, text }] }).fresh;
  assert.deepEqual(read("glass ball", "Pim Holt picks it up", "Pim Holt keeps the glass ball."), []);
  assert.deepEqual(read("glass ball", text.split(".")[0], "Pim Holt has the glass ball."), []);
  assert.deepEqual(read("crumpled card", "holding a crumpled card", "Pim Holt keeps the crumpled card."), []);
  assert.deepEqual(read("crumpled card", "The crumpled card is torn.", "Torn."), []);
});

test("a true account of a pose ends with the scene but keeping something for someone lasts", () => {
  const read = (evidence, is = evidence, intent = "possession only") => {
    const thing1 = { thing: "iron key", evidence, is, intent, owner: mara.name, duration: "still worth knowing next month" };
    return readFacts({ thing1 }, mara, { pages: [{ ...first, text: evidence }] }).fresh;
  };
  assert.deepEqual(read("You hold the iron key in your palm", "Mara Lund holds the iron key in her palm"), []);
  for (const text of ["Pim Holt picks up the iron key.", "Pim Holt grips the iron key.",
    "The iron key is in your hand.", "You are holding the iron key."]) {
    assert.deepEqual(read(text), [], text);
  }
  for (const text of ["Pim Holt holds the iron key for safekeeping.", "Pim Holt holds the iron key until June.",
    "Pim Holt holds the iron key in trust.", "You store the iron key in your desk.", "Pim Holt repairs the iron key."]) {
    assert.equal(read(text).length, 1, text);
  }
  assert.equal(read("You bought the iron key.", "For the safe.", "bought or won")[0].by, mara.name);
});

test("a supported condition survives independently of ownership and the reader's language", () => {
  const read = (thing, text, is, language = "English") => {
    const thing1 = { thing, evidence: text, is, owner: "", intent: "possession only" };
    const page = { ...first, text };
    return reload(withFacts(mara, readFacts({ thing1 }, mara, { pages: [page], language }), page)).facts.find(fact => fact.of === thing);
  };
  for (const [item, source, state, language] of [
    ["glass ball", "The glass ball is cracked.", "Cracked."],
    ["blue bicycle", "Pim Holt stores the blue bicycle in the shed.", "In the shed."],
    ["silver watch", "You repaired the silver watch.", "Mara Lund repaired the silver watch."],
    ["carte", "La carte est déchirée.", "Déchirée.", "French"],
  ]) {
    const fact = read(item, source, state, language);
    assert.equal(fact.of, item);
    assert.equal(fact.kind, undefined);
    assert.deepEqual(fact.origin, { page: first.id, date: first.date });
  }
});

test("a return can make an old location note redundant without dropping news of damage", () => {
  const owner = { kind: "owner", of: "coat", by: mara.name, is: "At home" };
  const person = normalizePerson({ ...mara, facts: [owner, { of: "the coat", is: "In storage" }, { of: "coat", is: "Stained" }] });
  const old = Object.fromEntries(person.facts.slice(0, 2).map(one => [one.id, { is: "At the cleaners" }]));
  const next = withFacts(person, { old }, { round: 2, date: "2001-06-09" });
  assert.deepEqual(next.facts.map(one => one.is).sort(), ["At the cleaners", "Stained"]);
  assert.ok(next.facts.some(one => one.kind === "owner" && one.by === mara.name));
});

test("the last holder is the one remembered when a loan is returned in the same round", () => {
  const row = { kind: "owner", source: "on the pages", of: "silver pen", by: "Pim Holt", to: mara.name, is: mara.name };
  const found = readFacts({ lasting: [row, { ...row, is: "Pim Holt" }] }, mara);
  assert.deepEqual(found.fresh, [{ kind: "owner", of: "silver pen", by: "Pim Holt", to: "", is: "Pim Holt" }]);
  const wrong = readFacts({ lasting: [row, { ...row, by: mara.name }] }, mara);
  assert.equal(wrong.fresh[0].by, "Pim Holt");
});

test("returning a loan clears the borrower even when the owner stays the same", () => {
  const by = "Pim Holt", of = "ink pen";
  const borrowed = normalizePerson({ ...mara, facts: [{ kind: "owner", by, to: mara.name, of, is: "Mara has it." }] });
  const update = borrower => {
    const fact1 = { now: "it is otherwise now", owner: by, borrower, is: "In the drawer." };
    const found = readFacts({ fact1 }, borrowed, { touched: borrowed.facts });
    return withFacts(borrowed, found, { round: 2, date: "2001-02-05" }).facts[0];
  };
  for (const value of ["", undefined, "nobody", by]) assert.equal(update(value).to, "");
  assert.equal(update("").by, by);
  assert.equal(update("Eli Lane").to, "Eli Lane");
});

test("a second mention by the borrower cannot override a known owner", () => {
  const person = normalizePerson({ ...mara, facts: [{ kind: "owner", of: "Mara's compass", by: "Mara Lund", is: "In the drawer." }] });
  const row = { kind: "owner", of: "the compass", by: "Pim Holt", source: "on the pages", is: "In Pim's pocket." };
  const found = readFacts({ lasting: [row], thing1: { thing: "the compass", is: "Pim borrowed it." } }, person);
  const next = withFacts(person, found, { round: 3, date: "2001-02-19" });
  assert.deepEqual(next.facts.filter((one) => one.kind === "owner").map((one) => one.by), ["Mara Lund"]);
  assert.match(factLines(next).join(" "), /Pim borrowed/);
});

test("named places and groups, ownership and custody last separately from passing states", () => {
  const date = "2001-02-05";
  const passing = { duration: "passing or empty", is: "at rest" };
  const found = readFacts({
    thing1: { ...passing, thing: "her arms" }, life1: { ...passing, who: "Pim Holt" },
    thing2: { thing: "the compass", duration: "still worth knowing next month", is: "Pim Holt has borrowed it." },
    lasting: [
      { kind: "owner", source: "on the pages", by: "Mara Lund", to: "Pim Holt", of: "the compass", is: "Lent to Pim Holt." },
      { kind: "name", source: "on the pages", by: "Mara Lund", to: "Pim Holt", of: "North", is: "Their club" },
      { kind: "name", source: "on the pages", by: "Pim Holt", of: "Ax", is: "The workroom" },
    ],
  }, mara);
  assert.equal(found.fresh.length, 4);
  const next = normalizePerson(withFacts(mara, found, { round: 5, date }));
  const lines = factLines(next);
  assert.match(lines.join(" "), /the compass belongs to Mara Lund.*North: Their club.*Ax: The workroom.*the compass: Pim Holt has borrowed it/);
  assert.doesNotMatch(lines.join(" "), /at rest/);
  const touched = next.facts.filter((one) => one.kind === "owner");
  const transfer = { now: "it is otherwise now", owner: "Pim Holt", is: "A gift from Mara Lund." };
  const changed = readFacts({ fact1: transfer }, next, { touched });
  const after = withFacts(next, changed, { round: 6, date: "2001-02-06" });
  assert.ok(factLines(after).includes("the compass belongs to Pim Holt. A gift from Mara Lund."));
  assert.ok(!factLines(after).some((line) => line.includes("belongs to Mara Lund")));
});

test("whoever writes has it before them", () => {
  const { systemPrompt } = buildIdeasRequest(mara, [{ date: "2001-02-06", hour: "in the morning", goes: "x" }], { settled: ["the ladder: back with Pim"] });
  assert.match(systemPrompt, /\[So it is[^\]]*\]\n- the ladder: back with Pim/);
});

test("a day is that day", () => {
  assert.equal(rightDays("It has a date on it: Friday, 19 October.", "1991-10-19"), "It has a date on it: Saturday, 19 October.");
  assert.equal(rightDays("Come on Wednesday 1 January.", "2025-12-29"), "Come on Thursday 1 January.");
  assert.equal(rightDays("“Back in my office by Tuesday noon,” he says. “Not by Friday.”", "1991-10-15"), "“Back in my office by next Tuesday noon,” he says. “Not by Friday.”");
  const [page] = readPages("# 1. The Note\nYou unfold the paper behind the shelf, and it has a date on it: Friday, 19 October. “That is today,” you say to the owl, who does not think much of it and goes on eating your sleeve.", [{ date: "1991-10-19" }]);
  assert.match(page.text, /Saturday, 19 October/);
});

test("a family far away is in nobody's kitchen", () => {
  const laid = (more) => layDays({ ...mara, skills: [], people: [{ name: "Ida Lund", is: "her mother", feels: 80, ...more }] }, [], { count: 12, from: "2001-02-01", days: 6 }).map((event) => event.goes).filter((goes) => /family/.test(goes));
  assert.ok(laid({}).every((goes) => /^Somebody of your family is in it/.test(goes)) && laid({}).length > 0);
  assert.ok(laid({ far: true }).every((goes) => /nobody of them is there, and you are not at home/.test(goes)) && laid({ far: true }).length > 0);
});

test("who is somewhere else does not stand behind the chair", () => {
  const there = "The wings click. Sophie, who has been standing behind you for three minutes, claps her hands. “You are a genius,” she says.";
  assert.deepEqual(thereWrongly(there, ["Sophie Whitmore", "Thomas Whitmore"]), ["Sophie Whitmore"]);
  assert.deepEqual(thereWrongly("“It flies,” says Sophie, and claps.", ["Sophie Whitmore"]), ["Sophie Whitmore"]);
  assert.deepEqual(thereWrongly("The letter is from Sophie. “It flies,” says Sophie in it.", ["Sophie Whitmore"]), []);
  assert.deepEqual(thereWrongly(there, []), []);
  const away = ["Eleanor Whitmore"];
  assert.deepEqual(thereWrongly("A trunk is spread over the floor, and Eleanor Whitmore searches the common room rug.", away), away);
  assert.deepEqual(thereWrongly("Eleanor Whitmore is not looking for a book, but she finds your notes on the kitchen table.", away), away);
  assert.deepEqual(thereWrongly("The phone rings. “Come on Sunday,” says Eleanor, and she hangs up.", away), []);
  assert.deepEqual(thereWrongly("“That is Eleanor's scarf,” says Ron.", away), []);
  const [marked, sure, other] = withAwayMarked([{ happens: "Eleanor wants her thimble." }, { of: "o1", happens: "Eleanor writes." }, { happens: "Ron wants his card." }], away);
  assert.match(marked.happens, /thimble\. \(Eleanor Whitmore is far away[^)]*only in a letter/);
  assert.deepEqual([sure.happens, other.happens], ["Eleanor writes.", "Ron wants his card."]);
});

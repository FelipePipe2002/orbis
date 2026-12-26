/*! Open Historia — what is settled in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personFacts.test.js
//
// The list of what is so (runtime/facts.js), held against the last pages. (What code sees
// of a page by itself: personSlips.js.)
import { asAgreed, factText, sameFact } from "../../runtime/facts.js";
import { pageTold } from "../../runtime/person.js";
import { toYou } from "./personChain.js";
import { wordsOf } from "./personThreads.js";
import { COMPACT_FORM, dayName, inLanguage, pick, record, text, whole, words } from "./personRequest.js";

export const PERSON_FACTS_TASK = "personFacts";
const NOBODY = "nobody";
const list = (value) => (Array.isArray(value) ? value : []);
const THINGS_ASKED = 5;
const LIVES_ASKED = 2;
const NOW = Object.freeze({ so: "it is still so", other: "it is otherwise now", gone: "it is used up, over, or matters to nobody any more" });
const nothing = (said) => /^\W*(?:nothing|none|nobody|no thing|n\/a|no more|no change)\b/i.test(said) || !said.trim();
const LASTS = "still worth knowing next month";
const duration = pick(["passing or empty", LASTS], "A pose, a mood, an ordinary bodily state, or what someone is doing this moment passes. Only record lasting changes.");

// Talks have no diary page. Keep the two sides on each line so an “I”
// cannot quietly turn into the player when the other person said it.
export const factTalks = (person, date) => [...person.people, ...list(person.archive)].flatMap((other) => {
  const lines = other.talk.filter((line) => line.date === date);
  return lines.some((line) => line.me) ? lines.map((line) => ({
    speaker: line.me ? person.name : other.name, listener: line.me ? other.name : person.name, text: line.text, date,
    ...(line.declined ? { declined: true } : {}),
  })) : [];
}).slice(-32);
const speakerAt = (talks) => talks.map((line, i) => `T${i + 1} (${line.speaker} to ${line.listener})`);
const narrative = "on the pages";
const lasting = (one) => one?.duration === undefined || one.duration === LASTS;

// The same sentence that prompted a refusal once became the player's
// promise to do the favour they were asking for. Require evidence from
// the person undertaking it. Check the whole sentence, so a question
// cannot become an undertaking by quoting only a few words of it.
const quoteText = (value) => text(value, 2600).normalize("NFKC").replace(/’/g, "'").toLowerCase();
const committed = /\b(?:i|we)(?:'ll| (?:will|shall)| (?:promise|swear|undertake|pledge|agree)(?: you)? to)\s+/;
const narrated = /\b(?:promised|promises|agreed|agrees|undertook) to\s+/;
const declined = /\b(?:will not|shall not|won't|can't|cannot|don't|do not|never|refus(?:e|ed|es)|declin(?:e|ed|es)|if|unless)\b/i;
// Sharing an object does not establish an action. If somebody says
// "I'll ask the porter to lend a cart", the speaker promises to ask.
// Lending the cart is the porter's decision. Keep a following request
// out of the undertaking even when both occur in a single sentence.
const undertakes = (sentence, verb, quote, inTalk) => {
  if (!verb || declined.test(sentence)) return false;
  return sentence.split(/[,;:—]|\b(?:but|please)\b/).some((clause) => {
    const commitment = committed.exec(clause) ?? (!inTalk && narrated.exec(clause));
    if (!commitment) return false;
    const action = clause.slice(commitment.index + commitment[0].length).trim();
    return action.split(/\band\s+/).some((part) => {
      const first = part.replace(/^(?:also|still|personally|definitely|gladly|certainly)\s+/, "").match(/^\p{L}+/u)?.[0];
      return first === verb && (!quote || quote.includes(verb));
    });
  });
};
const promiseSource = (row, line, pages, language) => {
  if (line?.declined || (row.intent && row.intent !== "the speaker commits")) return null;
  const quote = quoteText(row.evidence);
  // Older readers supplied only a talk-line id. A narrative claim must
  // always identify its source in the actual pages being read.
  if (!quote && (!line || row.evidence !== undefined)) return null;
  const verb = quoteText(row.of).replace(/^to\s+/, "").match(/^\p{L}+/u)?.[0];
  const english = !language || /^en(?:glish|[-_].*)?$/i.test(language);
  const records = line ? [line] : pages.map((page) => ({ text: pageTold(page, 2400), date: page.date }));
  return records.find((record) => quoteText(record.text).match(/[^.!?。！？]+[.!?。！？]*/gu)?.some((sentence) => {
    if ((quote && !sentence.includes(quote)) || /[?？]/.test(sentence)) return false;
    if (!english) return quote && row.intent === "the speaker commits";
    return undertakes(sentence, verb, quote, Boolean(line));
  }));
};

// Those the last pages may have changed: the thing or the one it is about is named in them. (Asked of all each time, it was a page of "still so".)
export const factsTouched = (person, pages) => { const told = new Set(wordsOf(pages.map((page) => `${page.title} ${pageTold(page, 2400)}`).join(" "))); return list(person.facts).filter((one) => { const of = wordsOf(one.of); return of.length > 0 && of.filter((word) => told.has(word)).length >= Math.min(2, of.length); }); };
// `pages`: what was lived since. `only`: "old" or "new", as with the threads (personThreads.js). (Asked for "what is settled", in sentences, it
// gave only promises and appointments. Keep the facts behind them distinct from what the calendar has to do.)
export const buildFactsRequest = (person, pages, { touched = [], date = "", language = "", only = "", talks = [] } = {}) => ({
  tool: { name: "submit_facts", description: "What is so after these pages.", schema: record({
    ...(only === "new" ? {} : Object.fromEntries(touched.map((one, index) => [`fact${index + 1}`, record({
      did: words(4, 160, `What the pages say about this: ${factText(asAgreed(person, one))}. "Nothing" where they do not touch it.`),
      now: pick(Object.values(NOW), "What that makes of it."),
      ...(one.kind === "owner" ? { owner: words(0, 60, "Full name of the owner now. A loan changes possession only. Empty if ownership is unclear.") } : {}),
      is: words(4, 150, "How it is at the end of them: who has it, where it is, in what state. Or, of somebody, what is so of them."),
    })]))),
    ...(only === "old" ? {} : {
      lasting: { type: "array", minItems: 0, maxItems: 5, description: "New or changed lasting facts only. No guesses or passing states. Keep exact names given to objects, groups, clubs and places. A request is not a promise. Borrowing does not transfer ownership.", items: record({
        kind: pick(["name", "promise", "owner"]),
        source: pick([narrative, ...speakerAt(talks)], "Where established. For a promise in a talk, choose the line where the speaker personally commits."),
        intent: pick(["other", "request, refusal or invitation", "the speaker commits"], "Classify the source line itself. Only a definite undertaking by the speaker can be a promise."),
        evidence: words(0, 180, "For a promise quote the exact short clause where that speaker undertakes the action, including the subject, in the original language. Empty for other facts."),
        by: words(0, 60, "Full name of the person giving the name, making the promise or owning the item. The speaker is I. Empty if unknown."),
        to: words(0, 60, "Full name of the person promised something, sharing the name or borrowing the item. Empty if unknown."),
        of: words(1, 70, "The exact given name, the promised action beginning with the speaker's own verb from the evidence, or the item owned."),
        is: words(1, 160, "What bears the name, when the promise is due, or who has the item now. Use full names. Leave out temporary details."),
      }) },
      ...Object.fromEntries(Array.from({ length: THINGS_ASKED }, (_, index) => [`thing${index + 1}`, record({
        thing: words(3, 60, `${index ? "Another" : "A"} particular thing of these pages that was given, lent, taken, found, lost, broken, mended or made, and that somebody could speak of next month. First what ${person.name} has, hides or set out to do something with. The thing alone, in two to six words, with whose it is. "Nothing" where there is ${index ? "no more" : "none"}. No food that was eaten, no paper of the day.`),
        duration, is: words(4, 150, "At the very end of the pages: who has it or where it is, and in what state."),
      })])),
      ...Object.fromEntries(Array.from({ length: LIVES_ASKED }, (_, index) => [`life${index + 1}`, record({
        who: pick([NOBODY, ...person.people.filter((one) => !one.animal).map((one) => one.name), person.name], "Of whom something is so since these pages that was not so before, and that will last: an illness, a debt and to whom, work or a home that is lost or found, a falling out, something they have found out. Mostly nobody."),
        duration, is: words(4, 150, "What is so of them now, in one plain sentence. No plan, no promise, no mood."),
      })])),
    }),
  }) },
  systemPrompt: [`You keep the facts of a life game, so that nobody tells them wrongly later. In narration "you" is ${person.name}. In dialogue "I" is the speaker and "you" the listener. Write full names, including ${person.name}, instead of pronouns. Never turn a request, refusal, declined invitation or passing state into a fact. Appointments already have a calendar. Leave them out of promises. A loan changes who holds a thing, never its owner. It is ${dayName(date)}.`, person.people.length ? `[The people]\n${person.people.map((one) => `- ${one.name}, ${one.is}`).join("\n")}` : "", COMPACT_FORM, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `${only !== "new" && touched.length ? `[So it was]\n${touched.map((one, index) => `${index + 1}. ${factText(asAgreed(person, one))}`).join("\n")}\n\n` : ""}${talks.length ? `[Talk before these pages]\n${speakerAt(talks).map((label, i) => `${label}: ${talks[i].text}${talks[i].declined ? " [Declined or undecided. No promise.]" : ""}`).join("\n")}\n\n` : ""}[What was lived since]\n${pages.map((page) => `${dayName(page.date)}. ${page.title}\n${pageTold(page, 2400)}`).join("\n\n")}\n\n${only === "old" ? "How is each of these now?" : "What names, promises, ownership and lasting changes have been established?"}`,
});
export const readFacts = (answer, person, { touched = [], talks = [], pages = [], language = "" } = {}) => {
  if (!answer || typeof answer !== "object") return null;
  const toPlayer = (told) => toYou(told.replace(/\bthe player\b/gi, person.name), person);
  const old = Object.fromEntries(touched.flatMap((one, index) => {
    const said = answer[`fact${index + 1}`];
    const is = one.kind ? whole(said?.is ?? "", 150) : toPlayer(whole(said?.is ?? "", 150));
    if (one.kind === "owner" && said?.now === NOW.other) {
      const by = text(said.owner, 60);
      // A free-text update alone can contradict the owner in the heading.
      if (nothing(by) || nothing(is)) return [];
      return [[one.id, { by, to: by === one.by ? one.to : "", is }]];
    }
    return !said || said.now === NOW.so ? [] : [[one.id, said.now === NOW.gone ? { gone: true } : nothing(is) ? {} : { is }]];
  }));
  const fresh = [];
  const add = (of, is, detail = {}) => {
    if (nothing(of) || nothing(is) || /^(?:no change|unknown)/i.test(is)) return;
    const fact = { of, is, ...detail };
    if (asAgreed(person, fact) !== fact) return;
    const there = list(person.facts).find((one) => sameFact(one, fact));
    // A fresh mention by the borrower must not undo a recorded transfer.
    // The explicit "owner now" update above controls a change of title.
    if (there && fact.kind === "owner" && (old[there.id] || fact.by !== there.by)) return;
    if (there) old[there.id] = { is, ...detail };
    else if (!fresh.some((one) => sameFact(one, fact))) fresh.push(fact);
  };
  for (const row of list(answer.lasting)) {
    if (!["name", "promise", "owner"].includes(row?.kind)) continue;
    const line = talks[speakerAt(talks).indexOf(row.source)];
    if (row.source !== narrative && !line) continue;
    const promise = row.kind === "promise";
    const source = promise && promiseSource(row, line, pages, language);
    if (promise && !source) continue;
    const by = promise && line ? line.speaker : text(row.by, 60);
    const to = promise && line ? line.listener : text(row.to, 60);
    if ((promise && (!to || by === to)) || (row.kind !== "name" && !by)) continue;
    add(text(row.of, 70), text(row.is, 160), { kind: row.kind, by, to, ...(source?.date ? { saidOn: source.date } : {}) });
  }
  for (let index = 1; index <= THINGS_ASKED; index += 1) {
    const one = answer[`thing${index}`];
    if (one && lasting(one)) add(toPlayer(text(one.thing, 60)).replace(/[.\s]+$/, "").replace(/^You (?=\S)/, "Your "), toPlayer(whole(one.is ?? "", 150)));
  }
  for (let index = 1; index <= LIVES_ASKED; index += 1) {
    const one = answer[`life${index}`];
    if (one && lasting(one) && one.who !== NOBODY && (one.who === person.name || !/^you\b/i.test(toPlayer(text(one.is))))) add(one.who === person.name ? "You" : text(one.who, 60), toPlayer(whole(one.is ?? "", 150)));
  }
  return { old, fresh };
};

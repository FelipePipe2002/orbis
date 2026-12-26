/*! Open Historia — what is settled in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personFacts.test.js
//
// The list of what is so (runtime/facts.js), held against the last pages. (What code sees
// of a page by itself: personSlips.js.)
import { sameOf } from "../../runtime/facts.js";
import { pageTold } from "../../runtime/person.js";
import { toYou } from "./personChain.js";
import { wordsOf } from "./personThreads.js";
import { dayName, inLanguage, pick, record, text, whole, words } from "./personRequest.js";

export const PERSON_FACTS_TASK = "personFacts";
const NOBODY = "nobody";
const list = (value) => (Array.isArray(value) ? value : []);
const THINGS_ASKED = 5;
const LIVES_ASKED = 2;
const NOW = Object.freeze({ so: "it is still so", other: "it is otherwise now", gone: "it is used up, over, or matters to nobody any more" });
const nothing = (said) => /^\W*(?:nothing|none|nobody|no thing|n\/a|no more|no change)\b/i.test(said) || said.length < 4;

// Those the last pages may have changed: the thing or the one it is about is named in them. (Asked of all each time, it was a page of "still so".)
export const factsTouched = (person, pages) => { const told = new Set(wordsOf(pages.map((page) => `${page.title} ${pageTold(page, 2400)}`).join(" "))); return list(person.facts).filter((one) => { const of = wordsOf(one.of); return of.length > 0 && of.filter((word) => told.has(word)).length >= Math.min(2, of.length); }); };
// `pages`: what was lived since. `only`: "old" or "new", as with the threads (personThreads.js). (Asked for "what is settled", in sentences, it
// gave promises and appointments, which are threads. Asked which thing, and who has it, it gives things.)
export const buildFactsRequest = (person, pages, { touched = [], date = "", language = "", only = "" } = {}) => ({
  tool: { name: "submit_facts", description: "What is so after these pages.", schema: record({
    ...(only === "new" ? {} : Object.fromEntries(touched.map((one, index) => [`fact${index + 1}`, record({
      did: words(4, 160, `What the pages say about this: ${one.of}. "Nothing" where they do not touch it.`),
      now: pick(Object.values(NOW), "What that makes of it."),
      is: words(4, 150, "How it is at the end of them: who has it, where it is, in what state. Or, of somebody, what is so of them."),
    })]))),
    ...(only === "old" ? {} : {
      ...Object.fromEntries(Array.from({ length: THINGS_ASKED }, (_, index) => [`thing${index + 1}`, record({
        thing: words(3, 60, `${index ? "Another" : "A"} particular thing of these pages that was given, lent, taken, found, lost, broken, mended or made, and that somebody could speak of next month. First what ${person.name} has, hides or set out to do something with. The thing alone, in two to six words, with whose it is. "Nothing" where there is ${index ? "no more" : "none"}. No food that was eaten, no paper of the day.`),
        is: words(4, 150, "At the very end of the pages: who has it or where it is, and in what state."),
      })])),
      ...Object.fromEntries(Array.from({ length: LIVES_ASKED }, (_, index) => [`life${index + 1}`, record({
        who: pick([NOBODY, ...person.people.filter((one) => !one.animal).map((one) => one.name), person.name], "Of whom something is so since these pages that was not so before, and that will last: an illness, a debt and to whom, work or a home that is lost or found, a falling out, something they have found out. Mostly nobody."),
        is: words(4, 150, "What is so of them now, in one plain sentence. No plan, no promise, no mood."),
      })])),
    }),
  }) },
  systemPrompt: [`You keep the facts of a life game, so that nobody tells them wrongly later. The player is ${person.name}: "you" on the pages, and "you" in all you write, by whatever name others call them there. It is ${dayName(date)}.`, person.people.length ? `[The people]\n${person.people.map((one) => `- ${one.name}, ${one.is}`).join("\n")}` : "", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `${only !== "new" && touched.length ? `[So it was]\n${touched.map((one, index) => `${index + 1}. ${one.of}: ${one.is}`).join("\n")}\n\n` : ""}[What was lived since]\n${pages.map((page) => `${dayName(page.date)}. ${page.title}\n${pageTold(page, 1200)}`).join("\n\n")}\n\n${only === "old" ? "How is each of these now?" : "Which things have changed hands or state, and of whom is something new so?"}`,
});
export const readFacts = (answer, person, { touched = [] } = {}) => {
  if (!answer || typeof answer !== "object") return null;
  const toPlayer = (told) => toYou(told.replace(/\bthe player\b/gi, person.name), person);
  const old = Object.fromEntries(touched.flatMap((one, index) => {
    const said = answer[`fact${index + 1}`];
    const is = toPlayer(whole(said?.is ?? "", 150));
    return !said || said.now === NOW.so ? [] : [[one.id, said.now === NOW.gone ? { gone: true } : nothing(is) ? {} : { is }]];
  }));
  const fresh = [];
  const add = (of, is) => {
    if (nothing(of) || nothing(is) || /^(?:no change|unknown)/i.test(is)) return;
    const there = list(person.facts).find((one) => sameOf(one.of, of));
    if (there) old[there.id] = { is };
    else if (!fresh.some((one) => sameOf(one.of, of))) fresh.push({ of, is });
  };
  for (let index = 1; index <= THINGS_ASKED; index += 1) add(toPlayer(text(answer[`thing${index}`]?.thing, 60)).replace(/[.\s]+$/, "").replace(/^You (?=\S)/, "Your "), toPlayer(whole(answer[`thing${index}`]?.is ?? "", 150)));
  for (let index = 1; index <= LIVES_ASKED; index += 1) { const one = answer[`life${index}`]; if (one && one.who !== NOBODY && (one.who === person.name || !/^you\b/i.test(toPlayer(text(one.is))))) add(one.who === person.name ? "You" : text(one.who, 60), toPlayer(whole(one.is ?? "", 150))); }
  return { old, fresh };
};

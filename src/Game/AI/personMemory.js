/*! Open Historia — a life that is not forgotten © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personMemory.test.js
//
// The diary was kept for half a year and then lost, everybody remembered six
// things, and the model was told the last few titles: after a year a father
// would not have known of the day his son found work ("do we have compressions
// for previous rounds?", a player, 2026-12-24). So:
//
// - Every page is kept. Those of the months gone by are gathered into a chapter
//   (runtime/person.js chapterDue): the few that mattered, a line each, for the
//   player to read and the model to know. Many chapters become one, in time. (Told as a story, a van somebody had been lent the money
//   for was the borrowed van, and the end came first; and all of it in one
//   sentence had a father's crushed fingers as "a brother's hand".)
// - Of what somebody would forget, the few things they never will are chosen by
//   the model and stay word for word (siftDue).
// - And the page that has to do with what is said or set out to do is looked for
//   by what it means (pagesAbout, vectorReader.js).

import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { pageTold, splitWords, wasThere } from "../../runtime/person.js";
import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_CHAPTER_TASK = "personChapter";
export const PERSON_SIFT_TASK = "personSift";

const list = (value) => (Array.isArray(value) ? value : []);
const NONE = "none";
const WENT = Object.freeze({ done: "it came off", part: "in part", going: "under way", refused: "turned down", impossible: "it could not be" });
const saidOf = (entry) => (entry.plan ? splitWords(entry.plan).filter(({ kind }) => kind !== "note").map((part) => part.text).join(" ") : "");
const pageLine = (entry, most) => `${entry.date}${entry.who ? `, with ${entry.who}` : ""}: ${entry.title}. ${entry.plan ? `(Set out to: ${text(saidOf(entry), 140)}; ${WENT[entry.went] ?? "under way"}.) ` : ""}${pageTold(entry, most)}`;

// ---- Chapters -------------------------------------------------------------------------------------------

const LINES_ASKED = 5;
const ERA_LINES = 7;
const headed = () => ({
  title: words(6, 60, "The title of this part in a novel: concrete, a thing or a turn from it. Without the word \"chapter\"."),
});
export const buildChapterRequest = (person, pages, { country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_chapter", description: "What will be remembered of these pages.", schema: record({
    // (Page by page: told to retell twenty, it told the first six and mixed them up.)
    ...Object.fromEntries(Array.from({ length: LINES_ASKED }, (_, at) => [`thing${at + 1}`, record({
      page: pick(at < 2 ? pages.map((_page, index) => `${index + 1}`) : [NONE, ...pages.map((_page, index) => `${index + 1}`)], ["The number of the page that changed most in this life: work, love, a home, a loss, a break, a deed.", "Another page that will still be spoken of in years.", "Another one, of another month.", "One more of that weight. None, where the rest is everyday.", "One more. None, where the rest is everyday."][at]),
      line: words(20, 210, `That page in one sentence, in the past tense: who did what to whom, as it is written there. Everybody by name, ${person.name} too.`),
    })])),
    ...headed(),
  }) },
  systemPrompt: [`You keep the biography of ${person.name}, out of the pages of a diary. Tea, weather and errands are forgotten; what changed something is kept.`, worldLine({ country, date, rules }), person.chapters?.length ? `[Kept already]\n${person.chapters.slice(-3).map((chapter) => `- ${chapter.lines.map((line) => line.text).join(" ")}`).join("\n")}` : "", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[The pages]\n${pages.map((entry, index) => `${index + 1}. ${pageLine(entry, 260)}`).join("\n")}`,
});
// Many chapters as one: the lines that stay, as they are.
export const buildEraRequest = (person, chapters, { country = "", date = "", rules = "", language = "" } = {}) => {
  const lines = chapters.flatMap((chapter) => chapter.lines);
  return {
    tool: { name: "submit_chapter", description: "What stays of these years.", schema: record({
      ...Object.fromEntries(Array.from({ length: ERA_LINES }, (_, at) => [`keep${at + 1}`, pick([NONE, ...lines.map((_line, index) => `${index + 1}`)], at ? "Another that stays." : "The number of the line without which this life cannot be understood.")])),
      ...headed(),
    }) },
    systemPrompt: [`You keep the biography of ${person.name}, and shorten its beginning: which lines stay.`, worldLine({ country, date, rules }), inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: lines.map((line, index) => `${index + 1}. ${line.date}: ${line.text}`).join("\n"),
  };
};
const headOf = (answer) => ({ title: whole(answer?.title, 60, 80).replace(/^["“”']+|["“”'.]+$/g, "") });
const inOrder = (numbers) => [...new Set(numbers)].filter((at) => at >= 1).sort((a, b) => a - b);
// The page a line tells of: the one it shares most words with. (The number it gave was now and then a neighbour's, and a loan of
// August stood in October.)
const wordsOf = (value) => new Set(text(value, 2000).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3));
const pageOf = (line, pages, named) => {
  const said = wordsOf(line);
  const shared = (entry) => [...wordsOf(pageLine(entry, 400))].filter((word) => said.has(word)).length;
  const best = pages.reduce((at, entry, index) => (shared(entry) > shared(pages[at]) ? index : at), named);
  return best + 1;
};
// { title, lines: [{ date, text }] }, or null.
export const readChapter = (answer, pages) => {
  const things = Array.from({ length: LINES_ASKED }, (_, at) => answer?.[`thing${at + 1}`]).filter((one) => pages[Number(one?.page) - 1] && text(one.line)).map((one) => ({ line: one.line, page: pageOf(one.line, pages, Number(one.page) - 1) }));
  const lines = inOrder(things.map((one) => one.page)).map((page) => ({ date: pages[page - 1].date, text: whole(things.find((one) => one.page === page).line, 210, 240) }));
  const head = headOf(answer);
  return lines.length && head.title ? { ...head, lines } : null;
};
export const readEra = (answer, chapters) => {
  const all = chapters.flatMap((chapter) => chapter.lines);
  const lines = inOrder(Array.from({ length: ERA_LINES }, (_, at) => Number(answer?.[`keep${at + 1}`]))).map((at) => all[at - 1]).filter(Boolean);
  const head = headOf(answer);
  return lines.length && head.title ? { ...head, lines } : null;
};

// ---- What somebody never forgets ---------------------------------------------------------------------------

// Each by itself: asked for the numbers of the great ones, it kept a cup of tea and forgot a loan.
const WEIGHTS = Object.freeze({
  "a good thing for life: help in need, a great gift, a day that changed everything": [2, 1], "a bad thing for life: a betrayal, a great hurt, a debt or a word never kept": [2, -1],
  "a good thing they still remember after years: a favour, a loan, a first day, a feast": [1, 1], "a bad thing they still remember after years: a quarrel, a refusal, a slight": [1, -1], "everyday, gone by next month: a visit, a chat, the weather": [0, 0],
});
// Of what is only remembered for years, no more than two at a time.
const LASTING_KEPT = 4;
const YEARS_KEPT = 2;
const pool = (one) => [...list(one.lasting), ...list(one.older)];
export const buildSiftRequest = (person, ones, { country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_memories", description: "What each of them remembers, and for how long.", schema: record(Object.fromEntries(ones.map((one, index) => [`person${index + 1}`, record(Object.fromEntries(pool(one).map((entry, at) => [
    `line${at + 1}`, pick(Object.keys(WEIGHTS), text(entry.text, 70)),
  ])), `${one.name}, ${one.is}`)]))) },
  systemPrompt: [`People forget most of what was, and some things never. You say of each thing how long those around ${person.name} carry it with them, as something between them and ${person.name}. A thing that was done for somebody, given, lent, promised, begun or broken is not everyday.`, worldLine({ country, date, rules }), inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: ones.map((one, index) => `[person${index + 1}. ${one.name}, ${one.is}.${one.manner ? ` ${one.manner}` : ""}]\n${pool(one).map((entry, at) => `line${at + 1}. ${entry.date}: ${entry.text}`).join("\n")}`).join("\n\n"),
});
// [{ who, lasting: [{ date, text, life? }], after: 1 | 0 | -1 }]: `after`, what the new ones for life have left between them.
export const readSift = (answer, ones) => ones.map((one, index) => {
  const said = answer?.[`person${index + 1}`];
  if (!said) return null;
  const weighed = pool(one).map((entry, at) => { const [weight, sign] = WEIGHTS[said[`line${at + 1}`]] ?? [0, 0]; return { entry, at, weight, sign, fresh: at >= list(one.lasting).length }; }).filter(({ weight }) => weight);
  const newest = weighed.filter(({ entry, at }) => !weighed.some((other) => other.at > at && other.entry.text === entry.text)).reverse();
  const kept = [...newest.filter(({ weight }) => weight > 1), ...newest.filter(({ weight }) => weight === 1).slice(0, YEARS_KEPT)].slice(0, LASTING_KEPT).sort((a, b) => a.at - b.at);
  return { who: one.name, lasting: kept.map(({ entry, weight }) => ({ date: entry.date, text: entry.text, ...(weight > 1 ? { life: true } : {}) })), after: Math.sign(kept.filter(({ weight, fresh }) => weight > 1 && fresh).reduce((all, { sign }) => all + sign, 0)) };
}).filter(Boolean);

// ---- The page it has to do with ------------------------------------------------------------------------------

export const PAGES_ASKED = "Given what somebody says or sets out to do, find the pages of a diary it has to do with";
// (Whole: read to 320 letters, a page was not found by anything that stood further down in it, and came back without it. Of five
// questions about the end of a page none found it among sixty; read whole, all five did, first of all, 2026-12-24.)
const PAGE_READ = 900;
// The pages that may come back, as they are read: [{ id, text, told }]. `who`: only those lived with them. `skip`: the ids told anyway.
// "days" covers both the old general summaries and actual scenes in the chain.
// Only the latter record who was there, by the people named or the lines they spoke.
const canRecall = (entry) => ["opening", "plan", "people", "heard", "story"].includes(entry.kind)
  || (entry.kind === "days" && (entry.you || entry.lines?.length)) || (entry.kind === "next" && entry.lines?.length);
export const pagesAbout = (person, { who = "", skip = new Set(), date = "" } = {}) => person.diary.filter((entry) => canRecall(entry)
  && (!isGameDate(date) || !isGameDate(entry.date) || compareGameDates(entry.date, date) <= 0) && (!who || wasThere(entry, who, person)) && !skip.has(entry.id)).map((page) => {
  // A witness knows the scene, not what the player typed to start it.
  const entry = who && page.plan ? { ...page, plan: "" } : page;
  const other = person.people.find((one) => one.name === entry.who);
  return { id: entry.id, text: `${other ? `${other.name}, ${other.is}. ` : ""}${entry.plan ? `${text(saidOf(entry), 160)}. ` : ""}${entry.title}. ${pageTold(entry, PAGE_READ)}`, told: `${pageLine(entry, PAGE_READ)}${entry.turned && !entry.lines?.length ? ` ${entry.turned}` : ""}` };
});

// The last pages a plan or a talk is about, by the words they share: { id, told }, the nearest first. (What was older is found by what it
// means; these were known by their headlines alone. "I show Hermione Snape's note" was judged by somebody who had not read what it said, and
// she spoke of another one.)
const WORDS_OF_ALL = /^(?:about|after|again|because|before|could|every|friend|from|have|into|just|like|make|more|myself|over|show|some|something|take|tell|that|them|then|there|they|this|together|want|what|when|where|whether|which|while|will|with|would|write|your|alone|should)$/;
const stemsOf = (value, but) => new Set(String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3 && !WORDS_OF_ALL.test(word) && !but.has(word)).map((word) => word.slice(0, 5)));
export const pagesTouched = (person, about, { last = 14, most = 2, least = 2 } = {}) => {
  const but = new Set(person.name.toLowerCase().split(/\s+/));
  const asked = stemsOf(about, but);
  return person.diary.filter((entry) => entry.kind !== "money" && entry.kind !== "start").slice(-last).map((entry, at) => {
    const told = pageTold(entry, 900);
    const shared = stemsOf(`${entry.title} ${told}`, but);
    return { id: entry.id, at, count: [...asked].filter((word) => shared.has(word)).length, told: `${entry.date}: ${entry.title}. ${told}` };
  }).filter((page) => page.count >= least).sort((one, other) => other.count - one.count || other.at - one.at).slice(0, most).map(({ id, told }) => ({ id, told }));
};

// The embedding service may be absent, or a recent illustration may
// outrank the resolution. Match the player's question against the same
// witness-filtered pages and keep their actual endings in the selection.
export function witnessRecall(person, who, question, pages, ranked, most = 3) {
  if (!who || !pages.length) return ranked;
  const ignore = new Set((person.name + " " + who + " happened remember actually please yesterday today tell what where when which").toLowerCase().split(/\s+/u));
  const words = stemsOf(question, ignore);
  if (words.size < 2) return ranked;
  const direct = pages.map((page, index) => {
    const body = stemsOf(page.told, ignore);
    const score = [...words].filter(word => body.has(word)).length;
    return { page, index, score };
  }).filter(one => one.score >= 2).sort((a, b) => b.score - a.score || b.index - a.index).slice(0, 2);
  const matched = direct.map(one => one.page);
  return [...matched, ...ranked.filter(page => !matched.some(one => one.id === page.id))].slice(0, most);
}

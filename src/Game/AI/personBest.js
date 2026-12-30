/*! Open Historia — the best of several tries, and an editor for the plot © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personBest.test.js
//
// "I could even wait 5 minutes if that improves the quality of the events, characters, talks" (a player, 2026-12-25). What more time buys was
// tried on one week of one life. Asked three times, the same person answers flatly twice and once so that one remembers it: "They sell those
// little almond tarts you used to love. I picked up a box for you." Which one that is, the model knows when it gives marks; asked for its choice,
// it took the one about the traffic. And an editor who read finished pages wrote good notes, all of them about the plot, and struck out what was
// settled; so he reads the plot, before a page is written.
// For a model on the player's own computer (gameplay.js isAnsweredLocally): elsewhere every try is a request that is paid for.
import { feelingWord } from "../../runtime/person.js";
import { rightMeetingTime } from "./pageIntent.js";
import { styleDirection, styleOf } from "../../runtime/storyStyle.js";
import { animalGuide } from "./animalIdentity.js";
import { factsTold } from "./personChain.js";
import { thereWrongly } from "./personSlips.js";
import { COMPACT_FORM, inLanguage, readPair, text, worldLine } from "./personRequest.js";

export const PERSON_BEST_TASK = "personBest";
export const PERSON_EDITOR_TASK = "personEditor";
export const TRIES = Object.freeze({ talk: 3, scene: 2, page: 3 });
const list = (value) => (Array.isArray(value) ? value : []);

// ---- Marks ------------------------------------------------------------------------------------------------

const MARKS = Object.freeze({
  talk: {
    answers: "it takes up what was said. Talking past a major disclosure, ignoring vulnerability or acting on private knowledge earns 1 in every field",
    own_voice: "nobody else would say it so",
    between_them: "something passes between the two, tender, funny or sharp",
    gives: "it brings something particular the other did not have before: a memory, a thing, news, a question, an offer. Weather, traffic and being busy give nothing",
  },
  recall: {
    supported: "the past matches the dated record or the speaker admits uncertainty. A claim to have seen an incident missing from the record earns 1 in every field, however vivid",
    answers: "it addresses each part of the latest question and gets current details right",
    perspective: "each deed, object, remark or promise belongs to the right person. The speaker distinguishes what they witnessed from what they heard",
    own_voice: "it sounds like this person speaking naturally to this listener",
  },
  page: {
    holds: "nothing in it goes against its note or what was before, nobody is where they cannot be or knows what they were not told",
    wants: "somebody wants something of somebody, and one sees it by what they do and say",
    line: "there is a sentence in it one would tell a friend",
    told: "it is told as it happens, in plain words, and does not only sum up or repeat its note",
  },
});
const numbered = (count, flip) => { const all = Array.from({ length: count }, (_, index) => index); return flip ? all.reverse() : all; };
// `kind`: "talk" (a scene, too), "recall" with evidence or "page"; `about`: what one has to know; `flip`: the last first. (Whatever comes first gets better marks: it is
// asked both ways round.)
export const buildMarksRequest = (kind, all, { about = "", flip = false } = {}) => {
  const marks = MARKS[kind], names = Object.keys(marks);
  const properties = Object.fromEntries(all.map((_, index) => [`try${index + 1}`, { type: "object", additionalProperties: false, required: names, properties: Object.fromEntries(names.map((name) => [name, { type: "integer", minimum: 1, maximum: 10 }])) }]));
  return {
    tool: { name: "submit_marks", description: "The marks.", schema: { type: "object", additionalProperties: false, required: Object.keys(properties), properties } },
    systemPrompt: `You give marks to several tries at the same passage of a story, from 1 to 10, and use the whole scale. ${names.map((name) => `${name}: ${marks[name]}.`).join(" ")}\n${COMPACT_FORM}`,
    userMessage: `${about}\n\n${numbered(all.length, flip).map((index, at) => `try${at + 1}: ${text(all[index], 1600)}`).join("\n\n")}\n\nThe marks:`,
  };
};
// The sum of each one's marks, in the order of `all`; null where the answer has none.
export const readMarks = (answer, count, { flip = false } = {}) => {
  const sums = Array(count).fill(null);
  numbered(count, flip).forEach((index, at) => {
    const given = Object.values(answer?.[`try${at + 1}`] ?? {}).map(Number).filter((mark) => mark >= 1 && mark <= 10);
    if (given.length) sums[index] = given.reduce((all, mark) => all + mark, 0);
  });
  return sums.some((sum) => sum === null) ? null : sums;
};
// How plainly a page is told, which its marks do not know: they liked the longer and the more ornate one, and in five days the smells, eyes and
// shadows had doubled and half the talk was gone. So it is counted: what is described for its own sake against it, what people say for it.
// (Only in English, whose ornaments are listed; elsewhere the talk alone.)
const ORNAMENT = /\b(?:smell\w*|scent|air|silence|shadows?|eyes?|breath\w*|voice|heavy|glint\w*|gleam\w*|whisper\w*|trembl\w*|flicker\w*|dust|cold|echo\w*|gaze|sharp\w*|softly|slowly|slightly|quietly|suddenly)\b|\blike (?:a|an|the)\b/gi;
const wordsIn = (told) => String(told).split(/\s+/).filter(Boolean).length;
const spokenWords = (told) => wordsIn([...String(told).matchAll(/["“][^"”]*["”]/g)].map(([one]) => one).join(" "));
export const plainness = (told) => {
  const words = Math.max(1, wordsIn(told));
  const spoken = spokenWords(told) / words;
  return Math.min(0.35, spoken) * 40 - ((String(told).match(ORNAMENT) ?? []).length / words) * 600;
};
// How much of a page is its note, word for word ("comes to you of their own accord, in the middle of something else"): runs of five words that
// stand in both, against all of its words.
const runsOf = (told) => { const words = String(told).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []; return words.slice(4).map((_, index) => words.slice(index, index + 5).join(" ")); };
export const copied = (told, note) => { const runs = runsOf(told), there = new Set(runsOf(note)); return runs.length ? runs.filter((run) => there.has(run)).length / runs.length : 0; };
// Use the same adjustment to accept a draft and to rank the fallbacks.
// Eight points is one fifth dialogue on a page with no style penalties.
const pageStyle = (told, note) => plainness(told) - copied(told, note) * 60;
// Routine pages may share an activity and venue. What people say should
// not be a recurring introduction or a line lifted from an earlier visit.
const simpleLine = value => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const spokenLines = text => [...String(text ?? "").matchAll(/["“]([^"”]+)["”]/gu)].map(match => simpleLine(match[1]));
const variedMeeting = (meeting, pages) => {
  if (!meeting) return () => true;
  const previous = pages.slice(-6).flatMap(page => spokenLines(page.text));
  const name = simpleLine(meeting);
  const announces = line => name && wordsIn(name) > 1 && (" " + line + " ").includes(" " + name + " ");
  const announced = previous.some(announces);
  return page => !spokenLines(page.text).some(line => (announced && announces(line))
    || (wordsIn(line) >= 5 && previous.includes(line)));
};
// The local writer sends one page at a time. readPages has already checked
// shape, opening, repetition and speech. Apply the hard checks and the same
// style measures used by bestOf before spending another request on a page.
export const firstGoodPage = async (ask, { pages, elsewhere, note = "", meeting = "", part, reread, quiet = false } = {}) => {
  const seen = new Set(pages.map((page) => page.title.trim().toLowerCase()));
  const fresh = (page) => page.title.trim() && !seen.has(page.title.trim().toLowerCase());
  const present = (page) => !thereWrongly(page.text, elsewhere).length;
  const varied = variedMeeting(meeting, pages);
  const onTime = page => rightMeetingTime(page, meeting, part);
  // Only send the correction to the next writer. A rejected draft can
  // contain inventions or words that were never the player’s to say.
  const absent = "Someone away appeared in person. Keep them out of the scene.";
  const correction = (page) => {
    if (!page) return "Start over with one numbered headline and one complete paragraph. Vary the length of the sentences and leave the player’s next answer open.";
    const fix = [];
    if (!fresh(page)) fix.push("The headline was missing or used before. Name a new detail of this event.");
    if (!present(page)) fix.push(absent);
    if (!varied(page)) fix.push("This repeats an earlier conversation. Skip the group name and let someone react to a specific change in today's activity.");
    if (!onTime(page)) fix.push("The date or time drifted. Keep to the scheduled hour and omit weekdays from the headline.");
    const overlap = copied(page.text, note);
    const style = pageStyle(page.text, note);
    if (overlap > 0.05 || (overlap && style < 8)) fix.push("Phrases repeated the note. Keep the facts and names, but rewrite the sentences in fresh words.");
    if (!quiet && style < 8) {
      if (spokenWords(page.text) < 0.2 * Math.max(1, wordsIn(page.text))) fix.push("Too little dialogue. If someone else can speak here, let them make a specific offer or request in double quotes.");
      if (page.text.match(ORNAMENT)) fix.push("Description crowded out action. Replace atmosphere, comparisons and descriptions of faces or voices with what people do.");
    }
    return fix.join(" ");
  };
  const passes = (page) => fresh(page) && present(page) && varied(page) && onTime(page)
    && copied(page.text, note) <= 0.05 && (quiet || pageStyle(page.text, note) >= 8);
  const read = [];
  let feedback = "";
  for (let i = 0; i < TRIES.page; i += 1) {
    const [page] = await ask(false, feedback);
    if (page && passes(page)) return [page];
    feedback = correction(page);
    if (page) read.push(page);
  }
  // Give every draft the same second read. Only style may relax.
  // A clipped but playable early draft can beat a later one that copied
  // the outline or never gave the visitor a chance to speak.
  const usable = page => Boolean(page?.title?.trim() && present(page) && onTime(page));
  const recovered = reread?.() || [];
  const pool = [...read, ...recovered].filter(usable)
    .filter((page, index, all) => all.findIndex(other => page.text === other.text && page.title === other.title) === index);
  const score = page => pageStyle(page.text, note);
  const clean = pool.filter(passes).sort((a, b) => score(b) - score(a));
  if (clean.length) return [clean[0]];
  if (recovered.length) feedback = correction(recovered.at(-1));
  if (read.length && !pool.length) {
    const reason = read.some(present) ? "Use the exact day and time of this event." : absent;
    pool.push(...(await ask(false, reason)).filter(usable));
  }
  if (!read.length && !pool.some(page => fresh(page) && varied(page))) {
    for (let i = 0; i < TRIES.page - 1; i += 1) {
      const [next] = await ask(true, feedback);
      if (usable(next)) {
        if (passes(next)) return [next];
        pool.push(next);
        break;
      }
      feedback = correction(next);
    }
  }
  const finalists = [varied, fresh].reduce((all, check) => {
    const preferred = all.filter(check);
    return preferred.length ? preferred : all;
  }, pool);
  // The normal editor can compare several strict readings. A recovery
  // should not require new judging requests just to rank old drafts.
  if (finalists.some(page => !read.includes(page))) finalists.sort((a, b) => score(b) - score(a));
  return read.length > 1 ? finalists : finalists.slice(0, 1);
};

// Avoid paying to rediscover the same copied opening. The writer knows
// which page we need, and the short instruction follows the plot notes.
export const forOnePage = (request, { meeting, where, hour, number, attempt = 0, feedback = "", language = "", quiet = false } = {}) => ({
  ...request, userMessage: [request.userMessage,
    "Use a short, unused headline and one paragraph of about 130 words. Open with a concrete action. Keep names exact and retell the facts without copying phrases from the note.",
    quiet ? "Only you and the named animals are here. Write five to seven sentences of physical action and reaction. No invented voices, bystanders, quoted dialogue or answers for the player. Begin after the action in the note, without copying it." : "When other people can speak here, aim for 45 to 55 spoken words across two to four lines in double quotes. Give a specific request a reply or a visible consequence. Leave the player’s answer open. Make clear where everyone is and who holds each thing at the end.",
    meeting ? `This meeting takes place ${hour || "at the agreed time"}.${where ? ` The current venue is ${where}. Keep the action there, even if they used to meet elsewhere.` : ""} The group's title “${meeting}” is background only. Skip introductions and announcements of the title or schedule. Start with the activity already under way. Let the conversation turn on something different this time. Keep weekdays out of the headline.` : "",
    number ? `Start the headline line with "# ${number}. " followed by the headline itself.` : "",
    attempt ? "Use a different opening and headline. Keep the same events." : "",
    attempt > 1 ? "Begin with what changes hands or what someone needs. End on an action or a line of speech." : "Use plain verbs. Skip scenery, comparisons, facial expressions, sounds of voices and adverbs of manner.",
    feedback,
    inLanguage(language) ? `Write the headline, narration and every line of dialogue entirely in ${text(language, 40)}. Use the natural second person in that language. Translate notes and earlier passages silently. Keep proper names unchanged.` : "",
  ].filter(Boolean).join("\n"),
});

// The best of `all` (strings), by marks given both ways round. `ask`: (request) => answer. The first where no marks come. (`note`: what a page
// was to tell, and not to say over again.)
export const bestOf = async (kind, all, { about = "", note = "", ask }) => {
  if (all.length < 2) return 0;
  const mark = async (flip) => readMarks(await ask(buildMarksRequest(kind, all, { about, flip })), all.length, { flip });
  const given = (await readPair(mark(false), mark(true))).filter(Boolean);
  if (!given.length) return 0;
  const total = all.map((told, index) => given.reduce((sum, sums) => sum + sums[index], 0) / given.length + (kind === "page" ? pageStyle(told, note) : 0));
  return total.indexOf(Math.max(...total));
};

// ---- The editor of the plot ---------------------------------------------------------------------------------

// `events`: as they were thought up (personChain.js readIdeas).
export const buildEditorRequest = (person, events, { settled = [], loose = [], before = [], others = [], country = "", from = "", facts = "", rules = "", language = "" } = {}) => ({
  systemPrompt: [
    "You are the story editor of a life game that is told in pages, and have the plot of its next days on your desk. You are strict and practical, and know what makes somebody turn a page: people who want something of each other.",
    // (He asked for a blood oath behind a door, and for a letter from a small sister that foretold something dreadful.)
    "The story stays what it is, as light and as dark as its world. An ordinary life has no conspiracies, no curses and no signs; its suspense is whether somebody comes, says it, pays it back, finds out. In a world with secrets there may be one, and it stays small." + (styleOf(person) ? "" : " At least half of it is warm or funny."),
    styleDirection(person), animalGuide(person, others, events),
    worldLine({ person, country, date: from, facts, rules }),
    person.people.length ? `[The people]\n${person.people.map((one) => `- ${one.name}, ${one.is}: ${feelingWord(one.feels)}.${one.portrait ? ` ${text(one.portrait, 200)}` : ""}`).join("\n")}` : "",
    list(before).length ? `[What was before]\n${before.map((page) => `- ${page.date}, ${page.title}: ${text(page.text, 480)}`).join("\n")}` : "",
    factsTold(settled),
    list(loose).length ? `[Still open]\n${loose.map((one) => `- ${text(one, 340)}`).join("\n")}` : "",
    inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `[The plot of the next days. "You" is the player, ${person.name}]\n${events.map((event, index) => `${index + 1}. ${event.date}, ${event.hour}.${event.of ? ` (Certain, and it stays as it is: ${text(event.told, 420)})` : event.ordinary ? ` (An hour of their ordinary week, and it stays that hour: ${text(event.ordinary, 300)})` : ""} ${event.happens}`).join("\n\n")}\n\nGo through it. For each: is somebody where they cannot be, does somebody know what they were not told, is it a thing that has been already, would these people do it, does anybody really want anything, is it only a repetition, is it the first thing one would think of? Then as a whole: does what was open move on, does one thing lead to the next, ${styleOf(person) ? "does it carry the chosen tone and leave a moment that matters?" : "is there one moment to laugh and one that matters?"} Return only one numbered line per event, at most 30 words each. Give one specific fix to what is weak, saying who does what with the people and things already there. Keep what is certain. For a good event simply write “Good”. No introduction or recap.`,
});
// What he says, in his own words; "" where it is about nothing. (Given a form, "Weak: … Instead: …", he wrote one sentence six times over:
// "forcing you to trade the knight", "forcing you to trade a laugh".)
export const readEditor = (answer) => { const said = String(answer ?? "").replace(/\r|\*/g, "").trim(); return said.length > 200 ? said.slice(0, 6000) : ""; };
// The request for the plot (personChain.js buildIdeasRequest), asked once more with what he says.
export const withNotes = (request, events, notes) => ({ ...request, userMessage: `${request.userMessage}\n\n[A first draft]\n${events.map((event, index) => `${index + 1}. ${event.happens}`).join("\n")}\n\n[What the story editor says to it]\n${notes}\n\nRevise in the same numbered form. Apply only suggestions compatible with the established cast and events. Keep the original wherever an edit would change an identity, species, speaking ability or settled fact.` });

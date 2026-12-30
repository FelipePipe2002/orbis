/*! Open Historia — what follows on a page, and what is unusual about somebody © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personNext.test.js
//
// Two things a player missed after the Sorting (2026-12-24). "I want to see what happens after he is selected, maybe celebration or a
// new student in their house": one more page, which begins where another one ends (buildNextRequest). And "no intrigue in him entering
// Hogwarts on second year when everyone gets in on first year": nobody had told those who write that this is odd. What is, there and
// for somebody like them, is asked once, and again when their work or what is set down of them changes (buildOddRequest).
import { sceneSpeakers, respondingContact } from "./sceneSpeakers.js";
import { progressGuide, refusal, stalledExchange, reopenedSearch } from "./sceneProgress.js";
import { sceneAdvice, headlineProblem } from "./sceneChecks.js";
import { asPublic, loreTold, privateIdentity } from "../../runtime/lore.js";
import { oddTold } from "../../runtime/lifeOdd.js";
import { FEELS, publicProfile } from "../../runtime/person.js";
import { fitsScene, introduction, namedLines, reactionsTo, sceneLore } from "./personPresence.js";
import { freshOptions, openingChoice, playerSpeaker, spokenKey } from "./firstChoice.js";
import { couldField, readCould } from "./personDeeds.js";
import { characterResults, dayName, inLanguage, linesOf, pick, record, spoken, text, words, worldLine } from "./personRequest.js";
import { sceneSoFar } from "./personScene.js";

export const PERSON_ODD_TASK = "personOdd";
export const PERSON_NEXT_TASK = "personNext";
const NOBODY = "nobody in particular";
const LIKE_OTHERS = "like the others";
const NOT_USUAL = "not usual: people look twice";
const UNHEARD_OF = "unheard of: everybody talks of it";

export const buildOddRequest = (person, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const hidden = (person.lore ?? []).filter((one) => one.known !== "all");
  return {
    tool: { name: "submit_unusual", description: "What people there notice.", schema: record({
      // (Asked for a list of what is odd, it was his wand and that he listens; asked for by the fields alone, his looks. So it is one
      // question, about one thing, and what is usual there comes first.)
      others: words(20, 240, "How nearly everybody else came to be there: at what age, in which year or season, with whom. Nothing about the person asked about."),
      this_one: words(20, 240, `How and when ${name} came there, and at what age, by what is written above. Nothing is made up: whoever was always there was always there.`),
      compared: pick([LIKE_OTHERS, NOT_USUAL, UNHEARD_OF], "The second beside the first."),
      what: words(0, 170, `The difference, in one plain sentence about ${name}. Empty if there is none.`),
      talk: words(0, 230, "What people there ask each other and suppose because of that difference, and who does not like it. One or two sentences. Empty if there is none."),
    }) },
    systemPrompt: [`You know the customs of the place a life-simulation game is played in, and what would make people there look twice.`, worldLine({ person, country, date, facts, rules }), inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: [
      `[${name}] ${[person.age ? `${person.age} years old.` : "", person.work ? `${person.work}.` : "", person.term?.lives ? `Lives: ${person.term.lives}.` : person.lives ? `Home: ${person.lives}.` : ""].filter(Boolean).join(" ")}\n${publicProfile(person)}`.trim(),
      hidden.length || person.trueName ? `[Hidden, and never in your answer] ${[person.trueName ? "the real name" : "", ...hidden.map((one) => text(one.title, 80))].filter(Boolean).join("; ")}` : "",
      `How do nearly all the others there come to be where ${name} is, in that school or that work: at what age, when, with whom? How did ${name}? Compare only that: no looks, no character, no habits, no talents. Most people came like the others, and whoever was born there, or of whom nothing else is written, did.`,
    ].filter(Boolean).join("\n\n"),
  };
};
export const readOdd = (answer, person) => {
  const last = String(person.trueName ?? "").split(/\s+/).at(-1).toLowerCase();
  const one = { what: text(answer?.what, 180), talk: text(answer?.talk, 240) };
  if (![NOT_USUAL, UNHEARD_OF].includes(answer?.compared) || one.what.length < 10 || one.talk.length < 10) return [];
  return last.length > 2 && !person.name.toLowerCase().includes(last) && `${one.what} ${one.talk}`.toLowerCase().includes(last) ? [] : [one];
};

// `there`: those of the scenario's own who can be near; `after`: titles of pages that come later already; `wish`: what the player wants to see.
export const buildNextRequest = (person, entry, { wish = "", there = [], away = [], after = [], lore = [], life, storyNow, profile = life, country = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const known = person.people.filter((one) => !one.far);
  // A wish for a follow-up is a direction to the narrator, never a public disclosure.
  const publicLore = sceneLore(lore.filter(one => one.known === "all"), life, entry, wish);
  const results = characterResults(person, profile);
  // The lead-in is history. When a search has ended, putting the chase
  // beside the question again can restart it even after the catch.
  const outcome = entry.turned && /\b(?:caught|catching|retrieved|recovered|found|rescued)\b/iu.test(entry.turned);
  const scene = outcome ? (entry.lines || []).filter(line => line.me).slice(-1).map(line => line.says).join("") : sceneSoFar(person, entry);
  return {
    tool: { name: "submit_next", description: "What happens next.", schema: record({
      // With tracked fields, put the event itself first. A result written
      // only in the private planning summary would never reach the diary.
      ...(results ? { opens: words(60, 320, "Start the new event in visible narration. Say exactly what you achieve in this event, including your own counts if applicable. No previous totals.") }
        : { settled: words(12, 260, `What stands since the end of that page, as a plain fact: what was decided, said or done, and where ${name} is now.`) }),
      minds: { type: "array", minItems: 1, maxItems: 4, description: "Who can witness this or hear about it now, and what each does as a result. Keep the actual company, even a single person.", items: record({ who: words(2, 60, "Who: a name, or a few people by what they are there."), does: words(8, 140, "What they do about it, as it is seen.") }) },
      title: words(8, 90, "A headline for this page."),
      ...(!results ? { opens: words(60, 320, "How it begins, right after the last line of that page: one or two sentences with what is seen and heard in the place.") } : {}),
      talk: { type: "array", minItems: 2, maxItems: 8, description: `What is said by those present. Let their last exchange matter. ${name} has said nothing beyond what is already on the page.`, items: record({
        who: words(1, 40, `Who speaks: a name, or what they are there. Never ${name}.`), does: words(0, 120, "What they do with it, as it is seen, in ten words at most. Empty most of the time."), says: words(4, 260, "Their very words, without quotation marks."),
      }) },
      closes: words(20, 260, `The last thing that is seen before ${name} would have to say or do something.`),
      who: pick([NOBODY, ...known.map((one) => one.name)], "Whom it is mostly with."), feels: pick(Object.keys(FEELS), `How that person feels about ${name} after it.`),
      ask: words(0, 200, `The question somebody has put to ${name} and that waits now, only the words they say. Else empty.`),
      ...couldField(name, language),
    }) },
    systemPrompt: asPublic(person, [
      results && results + " Put any completed result in opens, the first visible paragraph, using you for the player. Do not leave it only in background notes or another character’s speech.",
      `In whatever is told and is not said by somebody, ${name} is "you", in the present tense. You write the pages of a life-simulation game as scenes: people talking as people talk there, each in their own way, with few plain lines between and small true details. A player is ${name} and wants to see what comes right after a page they have just read. What that page decided is so and has its consequences now: people who care about it show it, for good or ill.`, worldLine({ person, entry, country, date: entry.date, facts, rules }), sceneAdvice(life, person, entry.date, wish || entry.text, [], storyNow, entry),
      [`[${name}]`, person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}.` : "", (person.sheet ?? []).map((line) => `${line.key}: ${line.value}.`).join(" "), publicProfile(person), privateIdentity(person)].filter(Boolean).join(" "), oddTold(person, entry.date),
      publicLore.length ? `[Of the story behind ${name}, in the player's words: it is true]\n${loreTold(publicLore).join("\n")}` : "",
      known.length ? `[People ${name} knows; each is there only if they can be]\n${known.map((one) => `- ${one.name}, ${one.is}${one.animal ? ", an animal, which does not speak" : ""}.${one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""}${one.voice?.way ? ` Speaks ${text(one.voice.way, 110)}.` : ""}${one.note ? ` ${text(one.note, 260)}` : ""}`).join("\n")}` : "",
      there.length ? `[Others who can be near, and whom ${name} does not know yet: they stand under their full name]\n${there.map((one) => `- ${one.name}, ${one.is}. ${text(one.manner, 140)}${one.says ? ` Speaks ${text(one.says, 110)}.` : ""}${one.note ? ` ${text(one.note, 260)}` : ""}`).join("\n")}` : "",
      away.length ? `${away.join(", ")} ${away.length > 1 ? "are" : "is"} somewhere else at this hour: not there, not seen and not heard.` : "",
      reactionsTo(person), progressGuide(entry), openingChoice(entry),
      `Never what ${name} feels, thinks, answers or decides: that is the player's. Nobody says again what the page has, and nobody knows what is hidden.`, inLanguage(language),
    ].filter(Boolean).join("\n\n")),
    userMessage: asPublic(person, `[The page, ${dayName(entry.date)}: ${text(entry.title, 140)}]\n${scene}${entry.turned ? `\n(So it ended: ${text(entry.turned, 680)})\nContinue after this result. It supersedes earlier uncertainty on the page. Do not undo it or replay the attempt.` : ""}${after.length ? `\n\n[Later, and written already: nothing here goes against it or tells it]\n${after.map((title) => `- ${text(title, 90)}`).join("\n")}` : ""}${wish ? `\n\nWhat the player wants to see now, and it is so: ${text(wish, 300)}` : ""}${entry.turned ? `\n\nStart with a visible consequence of the recorded result. If someone caught or recovered something, open by showing it in their hands or explicitly report that they caught it. Show how anyone asking about the outcome learns it. Label speakers with their exact names. Show a handover before changing who holds an object. The search, contest or decision that ended is over.` : ""}\n\nWhat happens next?`),
  };
};

// The page, or null: { title, lines, who, feels, ask, could }.
export const readNext = (answer, person, entry, context = {}) => {
  if (answer?.title && headlineProblem(context.life, entry, answer.title, context.storyNow)) return null;
  const visible = (value) => asPublic(person, value);
  const before = new Set((entry.lines ?? []).map((line) => visible(line.says).toLowerCase()));
  const key = line => [line.who, spokenKey(line)].join("|").toLowerCase();
  const spokenBefore = new Set((entry.lines ?? []).filter(line => line.who && !line.me && spokenKey(line).length >= 18).map(key));
  const draft = linesOf(answer).map(({ who, says }) => ({ who: visible(who), says: visible(says) }))
    .filter(line => !playerSpeaker(person, line.who));
  // Two lines were requested. If one restates the previous exchange, keep
  // the genuinely new response instead of throwing the whole event away.
  const visibleLines = sceneSpeakers(person, entry, draft, context);
  if (!visibleLines || stalledExchange(entry, visibleLines)) return null;
  const lines = visibleLines.filter(line => line.who ? refusal(spokenKey(line)) || !spokenBefore.has(key(line)) : !before.has(line.says.toLowerCase()));
  if (!text(answer?.title) || draft.filter(line => line.who).length < 2 || !lines.some(line => line.who)
    || reopenedSearch(entry, lines, context.wish) || !fitsScene(lines, person, entry, context)) return null;
  const introduced = introduction(person, lines, { ...context, entry });
  const who = respondingContact(person, entry, lines, visible(answer.who), context);
  return {
    title: visible(text(answer.title, 140)), lines: namedLines(lines, introduced), ...(introduced ? { introduced } : {}),
    who,
    feels: who && answer.feels in FEELS ? answer.feels : "the same",
    ask: visible(spoken(answer.ask)), could: freshOptions(readCould(answer.could).map(visible), { ...entry, lines: [...(entry.lines ?? []), ...lines] }),
  };
};

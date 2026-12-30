/*! Open Historia — a scenario's hidden story, as it comes to one life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personStory.test.js
//
// The story is the author's, and its days are the game's to keep
// (runtime/lifeWorld.js). A model is asked for three things only: what the
// player's doings have made of the points still to come (buildTouchedRequest, buildInsteadRequest),
// how one ended that was theirs to act in (buildSettleRequest), and the small
// news of the week (buildPaperRequest). Whoever tells a page is given what can be
// seen there and never what lies behind it, so nothing is given away.

import { challengeGuide, challengeProblem } from "../../runtime/storyChallenge.js";
import { afterOutcome, outcomeGuide, outcomeProblem, outcomeRecord, outcomeSecret, revisitProblem, selectedResult } from "../../runtime/storyOutcomes.js";
import { conditionGuide, conditionProblem } from "../../runtime/storyConditions.js";
import { pageTold, splitWords, WENT } from "../../runtime/person.js";
import { AS_WRITTEN, changesTold } from "../../runtime/lifeWorld.js";
import { addGameDays } from "../../runtime/gameDates.js";
import { singleHeadline } from "../../runtime/diaryTitles.js";
import { dayName, inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";
import { animalSpeech, silentNames } from "./personAnimals.js";
import { checkedRecap } from "./sceneRecaps.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";

export const STORY_TOUCHED_TASK = "storyTouched";
export const STORY_INSTEAD_TASK = "storyInstead";
export const STORY_SETTLES_TASK = "storySettles";
export const STORY_PAPER_TASK = "storyPaper";

const list = (value) => (Array.isArray(value) ? value : []);
const saidOf = (entry, kinds = null) => (entry.plan ? splitWords(entry.plan).filter((part) => !kinds || kinds(part.kind)).map((part) => part.text).join(" ") : "");
// (What the player has settled between braces has happened, whatever the page made of it.)
const settledIn = (entry) => saidOf(entry, (kind) => kind === "note");
const pageOf = (entry) => `- ${entry.date}: ${entry.title}. ${entry.plan ? `(Set out to: ${text(saidOf(entry), 200)}; ${entry.hangs ? "outcome pending" : entry.went}.) ` : ""}${pageTold(entry, 420)}${entry.turned ? ` ${entry.turned}` : ""}`;
const fold = (value) => String(value ?? "").trim().toLowerCase();
const NOTHING = /^(?:nothing|none|no\b)/i;

// ---- What their doings change --------------------------------------------------------------------------------

// A point rests on plain facts (its `needs`), and those alone are held against what was done: is this now untrue, and by which
// words? Nothing is said of what is to come. (Shown the story, the 9B took what was written for what had happened: feeding a rat undid
// two years of it, 2026-12-24.) Only where a fact has fallen is asked what comes of the point.
const SILENT = "the report does not touch it";
const TRUE = "it is still true after that";
const UNTRUE = "it is not true any more after that";
// `report`: [text], what has been done or has come otherwise.
export const buildTouchedRequest = (report, facts, { language = "" } = {}) => ({
  tool: { name: "submit_check", description: "Which of the statements are untrue now.", schema: record(Object.fromEntries(facts.map((fact, index) => [`fact${index + 1}`, record({
    // (Asked what the report says of it, it gave the statement back; asked for its opposite, it looks.)
    against: words(4, 160, `The strongest evidence against "${text(fact, 160)}": what was done and what is true now. "Nothing" if the report leaves it true, confirms it or does not touch it.`),
    now: pick([SILENT, TRUE, UNTRUE], `"${text(fact, 160)}": how it is on the last day of the report. Whoever has given a thing away does not have it any more; whoever is bound, dead or gone is not free.`),
    words: words(0, 160, "Only when untrue now, copy the exact clause proving the change, in the original language. Include the affected person's name as written. Another person's actions or a passing mention are insufficient. Else empty."),
  })]))) },
  systemPrompt: ["You hold statements against a report. Before the report, all of them were true. A statement is untrue now only if the report says in plain words that something has happened which makes it so. What somebody hopes, plans, asks, fears or believes makes nothing untrue; nor does what might come of it later; nor what the report does not speak of. Most reports make no statement untrue.", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[The report]\n${report.join("\n")}\n\n[The statements]\n${facts.map((fact, index) => `fact${index + 1}. ${text(fact, 160)}.`).join("\n")}`,
});
// (The words have to be the report's own: asked to copy them, it now and then gave the statement back.)
const passage = value => fold(value).normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
// The report can cover many people. An invitation to stay somewhere
// with a friend cannot change that friend's address. Match the subject
// on the quoted passage itself. Prefer a full name to an overlapping
// surname or nickname, and never resolve a shared nickname by cast order.
const namedIn = (body, cast) => {
  const hits = [];
  const source = " " + body + " ";
  for (const one of cast) for (const raw of [one.name, ...list(one.aliases)]) {
    const name = passage(raw);
    if (!name) continue;
    const mark = unspaced.test(name) ? name : " " + name + " ";
    for (let at = source.indexOf(mark); at >= 0; at = source.indexOf(mark, at + 1)) {
      const start = at + (mark === name ? 0 : 1);
      hits.push({ one, start, end: start + name.length });
    }
  }
  return hits.filter(hit => !hits.some(other => other.start <= hit.start && other.end >= hit.end && (other.start < hit.start || other.end > hit.end)))
    .sort((a, b) => a.start - b.start);
};
const shared = (hit, all) => all.some(other => other.one !== hit.one && other.start === hit.start && other.end === hit.end);
const aboutSubject = (statement, quote, life) => {
  const cast = Object.values(life?.cast ?? {});
  const people = namedIn(statement, cast);
  if (!people.length) return true;
  const [subject] = people;
  if (shared(subject, people)) return false;
  const cited = namedIn(quote, cast);
  return cited.some(hit => hit.one === subject.one && !shared(hit, cited));
};
const isCopied = (said, report, fact, life) => {
  const quote = passage(said);
  const statement = passage(fact);
  if (!quote || (" " + statement + " ").includes(" " + quote + " ") || !aboutSubject(statement, quote, life)) return false;
  return report.some(page => unspaced.test(quote)
    ? quote.length >= 3 && passage(page).includes(quote)
    : quote.includes(" ") && (" " + passage(page) + " ").includes(" " + quote + " "));
};
// "Against" is a consideration, not a verdict. A report confirming an
// appointment was once sent on as evidence of dismissal despite a TRUE
// verdict. Keep the affirmative verdict and require the actual quotation.
export const readTouchedFacts = (answer, facts, report, life) => facts.flatMap((fact, index) => {
  const one = answer?.[`fact${index + 1}`];
  const said = one?.now === UNTRUE && text(one.words, 200);
  return said && isCopied(said, report, fact, life) ? [{ fact, words: said }] : [];
});
// A page they have stepped into is told by its end: by its first seven hundred letters, a girl had a diary burnt, and the story went on
// with it, stolen.
const PLAYED_READ = 2400;
const isPlayed = (entry) => list(entry?.lines).some((line) => line.me);
const playedTold = (entry) => {
  const said = list(entry.lines).map((line) => (line.who ? `${line.who}: "${line.says}"` : line.says)).join(" ").replace(/\s+/g, " ").trim();
  return `${entry.title}. ${said.length > PLAYED_READ + 300 ? `${said.slice(0, 300)} … ${said.slice(-PLAYED_READ)}` : said}`;
};
export const reportOf = (pages, name) => pages.map((entry) => `- ${entry.date}: ${entry.title}. ${entry.plan ? `${name} set out to (in ${name}'s own words): "${text(saidOf(entry, (kind) => kind !== "note"), 240)}". It is ${entry.hangs ? "still undecided" : entry.went === "part" ? "done in part" : entry.went === "done" ? "done" : "not done"}. ` : ""}${settledIn(entry) ? `This has really happened: ${text(settledIn(entry), 300)}. ` : ""}${isPlayed(entry) ? playedTold(entry) : pageTold(entry, 700)}${entry.turned ? ` ${entry.turned}` : ""}`);

// One of them once more, by itself, and by the ways it could have come to an end, in the author's own words (`undone`): which of
// them has happened? (Asked whether a statement can still be so, the 9B had a man in the Highlands be dead; asked for all the ways
// in one sentence with "or" between them, it said yes to a rat that had been fed.)
const NONE = "none of these";
const waysToFall = (fact, undone = []) => {
  const ways = [undone].flat().map(way => text(way, 140)).filter(Boolean);
  return ways.length ? ways : ["it is no longer so that " + text(fact, 140)];
};
// `report`: all that was done. (By the words it had found alone, which were now and then only half a sentence, it missed some.)
export const buildFallenRequest = ({ fact, words: said, undone = [], report = [] }, { language = "" } = {}) => {
  return {
    tool: { name: "submit_answer", description: "What has happened.", schema: record({
      happened: words(0, 200, "Copy the exact clause in the report proving the statement false now. Include the affected person's name. Use its original language. Leave empty for a change affecting someone else or no proof. Do not copy an answer choice."),
      which: pick([NONE, ...waysToFall(fact, undone)], "Only a change proved by the quote. Choose none if the statement is confirmed, the change is merely planned or the report does not prove it."),
    }) },
    systemPrompt: ["You are given what was done, and are asked whether one of a few things has come about by it. Mostly none has.", inLanguage(language)].filter(Boolean).join(" "),
    userMessage: `[What was done]\n${report.length ? report.join("\n") : said}\n\n[Statement to check]\n${text(fact, 160)}`,
  };
};
// Repeating an answer option twice is no evidence that it occurred.
export const isFallen = (answer, { fact, words: said, report = [], undone, life } = {}) =>
  Boolean(fact) && answer?.which !== NONE && waysToFall(fact, undone).includes(answer?.which)
  && isCopied(answer.happened, report.length ? report : [said], fact, life);

// Who was to die in it: whether they do, where it goes otherwise.
const DIES = "dies in it all the same";
const LIVES = "lives";
const askDying = (point) => Object.fromEntries(list(point.dead).slice(0, 9).map((name, index) => [`dies${index + 1}`, pick([LIVES, DIES], `${name}, as it goes now.`)]));
const readDying = (answer, point) => list(point.dead).slice(0, 9).filter((name, index) => answer?.[`dies${index + 1}`] === DIES);

// Whether it can still happen, by cause and effect and by nothing else. (Asked beside the page of that day, both models took the page over:
// the cursed book was destroyed, and two pupils were petrified by it all the same. By itself it is right, and is asked twice: what lost its footing comes only where both say so.)
// (Free to say that what is lost had no part in it, it said so three times in four: a beast crept through the pipes, and that it had been
// let out by the book was two steps back. That it rests on this is the author's word, and is told as that.)
const CANNOT = "it does not happen: what brought it about is lost, and nobody else does it";
const OTHERWISE = "it happens all the same: somebody else brings it about, or the same one by other means";
// `before`: the points it follows on, which now and then hold the cause: what crept through the pipes was let out in the one before.
export const buildStillRequest = (point, fallen, { before = [], language = "" } = {}) => ({
  tool: { name: "submit_still", description: "Whether it can still happen.", schema: record({
    happens: words(4, 120, "What happens on that day by what was written, in a few words: who does what to whom."),
    by: words(3, 160, "Who or what brings that about, and by what means: the person or thing without which it does not happen. Not who suffers it, finds it or stops it."),
    now: words(3, 160, "What has become of that person, that thing and those means, by what is no longer so."),
    stead: words(0, 120, "Who else is there who wants the same and has another way to bring it about on that day, by name and by what means. Empty if nobody."),
    can: pick([CANNOT, OTHERWISE], "What follows from that for that day."),
  }) },
  systemPrompt: ["You keep the hidden story of a world in which a player lives. Something that was written to come has lost what it rested on. You say whether it can still happen. Go by cause and effect alone: without its cause, it does not happen.", inLanguage(language)].filter(Boolean).join(" "),
  userMessage: `${before.length ? `[What it follows on]\n${before.map((one) => `- ${one.date}, ${text(one.title, 90)}: ${text(one.truth, 420)}`).join("\n")}\n\n` : ""}[It was written for ${point.date}: ${text(point.title, 120)}]\n${text(point.truth, 700)}\n\n[But this has happened before that day]\n${fallen.map((one) => `- ${one.words}. So it is no longer true that: ${text(one.fact, 160)}. Whoever wrote the story says that it rests on this.`).join("\n")}\n\nWho or what brings it about, what has become of that, and can it still happen?`,
});
export const canStill = (answer) => answer?.can === OTHERWISE;
// The page of that day, mended, where it can. (Asked what comes instead, the 9B dreamt; given the page of that day to mend, it mends.)
export const buildInsteadRequest = (point, fallen, { storyNow = null, country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_instead", description: "What comes of it now.", schema: record({
    by: words(3, 120, "Whom or what it comes about by now, out of what is there."),
    seen: words(20, 620, "The page of that day, mended. Take it over word for word, and change only what cannot be so any more: whoever is gone or without a thing is not on it, or stands there without it."),
    ...(point.opens ? { opens: words(0, 260, "Its last lines, mended in the same way.") } : {}),
    how: words(10, 220, "What happened on that day, in one plain sentence in the past tense with names."),
    ...askDying(point),
  }) },
  systemPrompt: [
    "You keep the hidden story of a world in which a player lives. Something that was written to come has lost a part of what it rested on, and comes all the same, a little otherwise. Whoever is dead, caught, sent away or without the thing they needed cannot do it.", worldLine({ country, date, rules }), changesTold(storyNow) ? `[What is otherwise already than it was written]\n${changesTold(storyNow)}` : "", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `[It was written for ${point.date}: ${text(point.title, 120)}]\n${text(point.truth, 700)}\n\n[The page of that day, as one there would see it]\n${text(point.seen, 700)}${point.opens ? `\n\n[Its last lines]\n${text(point.opens, 300)}` : ""}\n\n[No longer so]\n${fallen.map((one) => `- ${text(one.fact, 160)}. For: ${one.words}`).join("\n")}`,
});
// { points: [{ id, standing, how, seen, opens }], changes: [text] }; `answer` null: it does not come.
export const readInstead = (answer, point, fallen) => {
  const seen = whole(answer?.seen, 620, 700);
  const so = text(fallen[0]?.fact, 160).replace(/^The /, "the ").replace(/^Nobody /, "nobody ");
  return { points: [seen ? { id: point.id, standing: "changed", how: whole(answer.how, 220, 260) || seen, seen, opens: point.opens ? whole(answer.opens, 260, 300) : "", dead: readDying(answer, point) } : { id: point.id, standing: "off" }], changes: [`"${text(point.title, 100)}" ${seen ? "will come otherwise" : "will not come"}: it is no longer so that ${so}.`] };
};

// ---- How it ended -----------------------------------------------------------------------------------------------

const AS_MEANT = AS_WRITTEN;
const DIFFERENT = "otherwise, by what was done";
const PLAN_RESULTS = ["done", "done in part", "turned down"];
const alternatives = point => list(point.otherwise).map(way => text(way, 140)).filter(Boolean);
const writtenEnding = point => text(point.now?.how && point.now.how !== AS_MEANT ? point.now.how : point.truth, 900);
// Older events have only private prose. The keeper can judge its meaning
// in the same request, without turning that prose into a public prompt.
const needsVerdict = (point, fallen) => !point.outcomes?.length && !fallen.length && Boolean(writtenEnding(point))
  && (!point.now?.how || point.now.how === AS_MEANT);

// Two different narrators handle an ending. Neither the keeper's private
// outline nor a generated recap is evidence of the player's own words.
// Check the original exchange, including the last action after it closed.
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const speech = /\b(?:said|says?|saying|told|tell(?:s|ing)?|call(?:s|ed|ing)?|report(?:s|ed|ing)?|ask(?:s|ed|ing)?|warn(?:s|ed|ing)?|shout(?:s|ed|ing)?|accus(?:e[ds]?|ing)|nam(?:e[ds]?|ing)|reveal(?:s|ed|ing)?|announc(?:e[ds]?|ing)|admit(?:s|ted|ting)?|repl(?:y|ies|ied|ying)|whisper(?:s|ed|ing)?)\b/iu;
const tokensOf = value => " " + passage(value) + " ";
const namedWords = value => value.match(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{M}]{2,}/gu) ?? [];
// An author can settle an object's fate in private. Never print that
// information to fix a contradiction. Match the same full noun phrase in
// an explicit result, leaving questions, intentions and other items alone.
const states = value => {
  const found = new Map();
  const claims = /\b(?:the|an?)\s+([\p{L}-]+(?:\s+[\p{L}-]+){0,3}?)\s+(?:is|was|remains?|remained|has been|had been)\s+(?:still |finally |completely )?(destroyed|demolished|incinerated|intact|undamaged|hidden|preserved|safe|recovered|retrieved|missing|lost|gone)\b/giu;
  for (const clause of String(value ?? "").split(/[.!;,]\s*/u)) {
    if (/[?“”"]/u.test(clause) || /\b(?:if|unless|whether|until|before|thought|believed|feared|claimed)\b/iu.test(clause)) continue;
    const active = /\b(?:destroys?|destroyed|demolished|demolishes|incinerates?|incinerated) the ([\p{L}-]+(?: [\p{L}-]+){0,3}?)\s*$/iu.exec(clause);
    if (active && !/\b(?:never|not|to|could|would|might|should|will|can|must|have|had)\s*$/iu.test(clause.slice(0, active.index))) found.set(passage(active[1]), "destroyed");
    for (const [, name, state] of clause.matchAll(claims)) {
      const status = /^(destroyed|demolished|incinerated)$/iu.test(state) ? "destroyed"
        : /^(missing|lost|gone)$/iu.test(state) ? "lost" : /^(recovered|retrieved)$/iu.test(state) ? "found" : "intact";
      found.set(passage(name), status);
    }
  }
  return found;
};
const conflicts = (expected, sentence) => {
  if (!expected.size) return false;
  for (const [name, status] of states(sentence)) {
    const end = expected.get(name);
    if (end === "destroyed" && ["intact", "found"].includes(status) || status === "destroyed" && ["intact", "found"].includes(end)
      || end === "found" && status === "lost" || status === "found" && end === "lost") return true;
  }
  return false;
};

// Follow an explicit recovery even where the writer used the pronoun
// "it". Limit that inference to the object in the same or preceding
// sentence. A witness's disputed account is not a new narrator fact.
const recovered = value => {
  const items = new Set();
  let subject = "";
  for (const sentence of String(value || "").split(/[.!?]\s+|\n/u)) {
    const mentions = [...sentence.matchAll(/\b(?:the|his|her|their|your|a|an|[\p{L}]+[’']s) ([\p{L}-]+(?: [\p{L}-]+){0,2}?)(?= (?:is|was|has|had|into|in|on|to|and|from|at|but)\b|[.,!?]|$)/giu)];
    const object = mentions.at(-1);
    if (!/\b(?:if|unless|thought|thinks?|claims?|believes?|says?|feared|according to|hopes?|tries|never|not|might|could|before|until)\b|[?“”"]/iu.test(sentence)) {
      const taken = /\b(?:catch(?:es)?|caught|retrieves?|retrieved|recovers?|recovered|finds?|found|rescues?|rescued|gets? back|got back)\s+(?:it\b|(?:the|his|her|their|your|[\p{L}]+[’']s) ([\p{L}-]+(?: [\p{L}-]+){0,2}?)(?= (?:in|at|on|by|from|and|to|after|before|with)\b|[.,!?]|$))/iu.exec(sentence);
      if (taken && !/\b(?:to|will|can|must|would|should|didn't)\s*$/iu.test(sentence.slice(0, taken.index))) {
        const prior = mentions.filter(match => match.index < taken.index);
        const named = prior.find(match => /^ (?:is|remains) (?:still )?(?:gone|missing|lost)\b/iu.test(sentence.slice(match.index + match[0].length))) ?? prior.at(-1);
        const result = passage(taken[1] || named?.[1] || subject);
        if (result) items.add(result);
      }
    }
    subject = object ? object[1] : "";
  }
  return items;
};
export function contradictsEnding(outcome, narration) {
  if (!narration || !/\b(?:gone|missing|lost|destroyed|demolished|incinerated|intact|undamaged|hidden|preserved|safe|found|retrieved|recovered|caught)\b/iu.test(narration)) return false;
  const expected = states(outcome);
  for (const name of recovered(outcome)) if (!expected.has(name)) expected.set(name, "found");
  for (const sentence of narration.split(/(?<=[.!?])\s+|\n/u)) {
    if (/\b(?:once|earlier|used to be|again|this time|at first|from (?:the|your|his|her|their|its)|until|according to|thinks?|believes?|says?|appears?|seems?)\b/iu.test(sentence)) continue;
    if (conflicts(expected, sentence)) return true;
    for (const name of recovered(sentence)) {
      if (states(sentence).get(name) === "lost" || expected.get(name) === "destroyed") return true;
    }
  }
  return false;
}

export const endingReader = (person, page, { follow, point, approved = "", outcome = approved, life } = {}) => {
  const expected = states(outcome);
  const mute = silentNames(person, Object.values(life?.cast ?? {}), page);
  const lines = list(page?.lines).filter(publicRecord);
  const player = [person?.name, ...lines.filter(line => line.me).map(line => line.says), page?.plan, follow?.text];
  const mine = player.map(value => tokensOf(splitWords(value).filter(part => part.kind !== "note").map(part => part.text).join(" ")));
  const others = lines.filter(line => !line.me && line.who)
    .flatMap(line => splitWords(line.says).filter(part => part.kind === "says").map(part => tokensOf(part.text)));
  const visible = tokensOf([point?.opens, point?.seen, page?.text, ...lines.filter(line => !line.me).flatMap(line => [line.who, line.says]), ...mine, approved].join(" "));
  const actor = ["i", "you", passage(person?.name), passage(person?.name).split(" ")[0]].filter(Boolean);
  const unknown = name => !visible.includes(tokensOf(name));
  const hidden = point ? namedWords(writtenEnding(point)).filter(unknown).map(tokensOf) : [];
  const safe = sentence => {
    if (animalSpeech(sentence, mute)) return false;
    if (!person || !page) return true;
    const quotes = [];
    const prose = sentence.replace(/[“"][^”"]+[”"]|(?<!\p{L})['‘](?:[^'’]|['’](?=\p{L}))+['’](?!\p{L})/gu, quote => {
      quotes.push(tokensOf(quote));
      return " ";
    });
    const words = passage(prose);
    const verb = speech.exec(prose);
    if (!verb || /\b(?:was|is|were|are|been|being|be|got)\s*$/iu.test(prose.slice(0, verb.index))) return true;
    // A verbatim remark assigned to a different named speaker is not
    // evidence of a second conversation. Leave ambiguous first names be.
    if (quotes.length === 1 && quotes[0].trim().includes(" ")) {
      const tag = passage(prose.slice(0, verb.index).trim() || prose.slice(verb.index + verb[0].length));
      const speakers = lines.filter(line => line.who && !line.me && [passage(line.who), passage(line.who).split(" ")[0]].includes(tag));
      const owns = line => tokensOf(line.says).includes(quotes[0]);
      if (speakers.length && !speakers.some(owns) && lines.some(line => line.who && owns(line))) return false;
    }
    if (!actor.some(name => words.startsWith(name + " "))) return true;
    if (quotes.some(quote => !mine.some(line => line.includes(quote)))) return false;
    const claim = prose.slice(verb.index + verb[0].length).split(/[,;]/u)[0];
    // Someone becomes a named culprit. Even a name that later appears
    // in the newspaper cannot be inserted into an earlier warning.
    if (namedWords(claim).some(name => unknown(name) && (!point || hidden.includes(tokensOf(name))))) return false;
    // A compound phrase spoken only by the other party can be repeated
    // by the narrator, but not assigned to the player as an insult.
    for (const [, pair] of claim.matchAll(/(?=(?<!\p{L})(\p{L}{4,}[ -]\p{Ll}{4,})(?!\p{L}))/gu)) {
      const phrase = tokensOf(pair);
      if (others.some(line => line.includes(phrase)) && !mine.some(line => line.includes(phrase))) return false;
    }
    return true;
  };
  return (value, titleFor = "") => {
    value = checkedRecap(value, person, follow ? { ...page, lines: [...lines, { me: true, says: follow.text }] } : page);
    if (titleFor && hidden.some(name => tokensOf(value).includes(name) && !tokensOf(titleFor).includes(name))) return "";
    // A temporary loss followed by a recovery in the same account is fine.
    const wrongEnd = conflicts(expected, value);
    return Array.from(sentences.segment(value), ({ segment }) => {
      if (!safe(segment)) return "";
      if (!wrongEnd || !conflicts(expected, segment)) return segment;
      const lead = segment.split(/,\s+(?:while|but|and|yet)\s+/iu)[0];
      return lead !== segment && !conflicts(expected, lead) ? lead + ". " : "";
    }).join("").trim();
  };
};
// What a page itself settles of the sheet: the one of its `of` that is named most after the player stepped in, the last of them where
// it is a tie. (Read by the model, a boy whom three people had welcomed to Hufflepuff was a Slytherin.) Where they left it alone, it is
// as it was meant.
export const settledOn = (settles, page) => {
  if (!settles?.of?.length) return "";
  const lines = list(page?.lines);
  const first = lines.findIndex((line) => line.me);
  if (first < 0) return settles.meant;
  const said = lines.slice(first).filter((line) => !line.me).map((line) => line.says).join(" ").toLowerCase();
  const counted = settles.of.map((one) => ({ one, times: said.split(one.toLowerCase()).length - 1, last: said.lastIndexOf(one.toLowerCase()) })).filter((entry) => entry.times).sort((a, b) => b.times - a.times || b.last - a.last);
  return counted[0]?.one ?? "";
};
// A paused scene is not, by itself, an alternative ending. Only offer a
// choice that readSettled can carry into the next chapter.
const fixedEnding = (point, fallen) => !fallen.length && !list(point.dead).length && !list(point.otherwise).length && Boolean(writtenEnding(point));
const damaged = /\b(?:broken|faulty|cracked|damaged|defective|jammed) ([\p{L}-]+(?: [\p{L}-]+){0,2}?)(?=[.,;!?]|$| (?:and|but|that|which|causes?|when|while|as|is|was|at|in|on|to|backfires?|misfires?|fails?)\b)/iu;
// Ask the keeper again only when an explicit failure of damaged
// equipment has disappeared. Never use the private text as a fallback.
export function missingConsequence(point, settled, page) {
  if (!point || !settled || !fixedEnding(point, []) || !publicRecord(page) || settled.changes?.length) return false;
  const end = writtenEnding(point);
  const item = damaged.exec(end)?.[1];
  if (!item || !/\b(?:wrong end|backfir\w*|misfir\w*|fails?|breaks?|breaks? down|snaps?|explod\w*|jams?|hurts?|injur\w*)\b/iu.test(end)
    || /\b(?:secretly|unseen|elsewhere|unbeknownst|unknown to|out of sight|in private)\b/iu.test(end)) return false;
  const visible = [settled.told, ...(!list(page.lines).length ? [page.text] : page.lines.filter(line => publicRecord(line) && !line.who && !line.me).map(line => line.says))].map(value => publicText(value)).join(" ");
  return !tokensOf(visible).includes(tokensOf(item)) || !/\b(?:wrong|backfir\w*|misfir\w*|fails?|breaks?|broke|snaps?|explod\w*|jams?|hurts?|injur\w*|strikes?|hits?|burn\w*|instead|sick)\b/iu.test(visible);
}
const conclusion = (point, fallen) => {
  if (fallen.length) return `[Earlier ending, before the changes above]\n${writtenEnding(point)}\n\nFind an ending consistent with the changes. Never restore what the player has already undone.`;
  if (fixedEnding(point, fallen)) return `[Fixed final outcome. Private background included]\n${writtenEnding(point)}\n\nStart after the last played action. A setback changes how they get there. If someone reported a contrary first impression, show what changed afterwards so the result can happen. Finish with the actual result and its lasting visible consequence. Omit anything unseen or secret.`;
  return `[As it is written. Final result to reach unless impossible]\n${writtenEnding(point)}\n\nBridge from the last played action to this result. What happened next, through the very end?`;
};
// A final exchange can close the dialogue before the scenario ends.
// Only an explicitly immediate, in-person response to somebody still in
// that exchange belongs to the ending. Other plans keep their normal turn.
export const atSceneEnd = (page, plans, date) => {
  if (!page?.over || page.date !== date || !page.turned || page.hangs || !isPlayed(page)) return null;
  const speakers = list(page.lines).slice(-6).filter(line => !line.me && line.who && !line.secret).map(line => passage(line.who));
  const plan = list(plans)[0];
  if (!plan || plan.day || plan.approach || plan.pursuit || /[{}]/u.test(plan.text)) return null;
  const action = fold(plan.text);
  if (!/^right (?:there|here) (?:beside|with|next to|in front of|by) /u.test(action)) return null;
  const opening = passage(action.split(/[,.:!]/u)[0]);
  if (!speakers.some(name => name && opening.split(" ").includes(name.split(" ")[0]))) return null;
  return plan;
};

// The last exchange can close on a different setback than the one in
// the outline. Preserve that state when bridging to the end of the event.
const afterExchange = page => isPlayed(page) && text(page.turned, 400)
  ? `\n\n[Where the played exchange actually ended]\n${text(page.turned, 400)}\nBegin here. Show how this immediate situation is resolved before any later result. Do not restart the event, repeat earlier stages or undo the exchange to match the outline. If an injured or trapped person must act again, first account for their rescue or recovery.`
  : "";
// `settles`: { key, of, meant, is? }: what it settles of what is set down of them (lifeWorld.js); `is`, where that is known.
// `fallen`: what of the story ahead is no longer so by this very page: [{ fact, words }].
export const buildSettleRequest = (person, point, page, { follow = null, settles = null, fallen = [], storyNow = null, country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_end", description: "How it ended.", schema: record({
    did: words(4, 220, `Only what ${person.name} actually did or said on the page or in their final attempt. Keep the original speaker and the limits of their knowledge. "Nothing" if they did not act.`),
    ...(settles?.of?.length && !settles.is ? { settled: pick(settles.of, `${settles.key}: what it comes to for ${person.name}, by who they are and what they said there.`) } : {}),
    ...(follow ? { went: pick(PLAN_RESULTS, `Judge this last attempt by ${person.name} in the current scene. It can fail. ${text(follow.text, 300)}`) }
      : page?.hangs ? { went: pick(PLAN_RESULTS, `Judge only ${person.name}'s own plan, independently of the story outcome. What did they achieve by their actual actions? Choose turned down for no success. Plan: ${text(saidOf(page, kind => kind !== "note"), 300)}`) } : {}),
    // Put the actual result, not the phrase "as written", directly before
    // the continuation. A chase still underway on the last line otherwise
    // became a permanent loss even when the author had specified a catch.
    ...(list(point.otherwise).length ? {
      turned: pick([fallen.length ? NONE : writtenEnding(point) || NONE, ...alternatives(point)], "Private final result. Choose the first unless established actions require an alternative. A delay, a different route or an unfinished attempt does not rule out the first result."),
    } : {}),
    ...(list(point.dead).length ? {
      ended: pick([AS_MEANT, DIFFERENT], "As written unless established events rule it out. Keep what already happened and continue beyond it. Not yet does not mean never."),
      ...askDying(point),
      differs: words(0, 260, "Only where it ended otherwise: what is so now that was not to be, in one or two sentences with names, for the keeper of the story. Else empty."),
    } : {}),
    // (It told the page over again, and broke off before the end: a girl drank cat hair, and nobody read what became of her.)
    title: words(8, 90, "A headline about a visible consequence. No private identities or hidden causes."),
    told: follow
      ? words(60, 500, "In three short sentences: the immediate result of the player's last attempt, how the affected people recovered or were helped, then the final result they could see or learn of. No recap, secrets or later celebrations.")
      : fixedEnding(point, fallen)
      ? words(40, 360, `Tell the fixed result in two or three complete sentences in the past tense. Show who did what and what changed afterwards. Only what ${person.name} saw or was told. No hidden causes, recap or new choices for ${person.name}.`)
      : words(80, 620, `Continue AFTER the last line through the selected final result. Show how it came about and what finally became of the people and things involved, including the visible result of the plan. Keep every observable consequence. Three to five sentences in the past tense. Only what ${person.name} saw or was told. Leave hidden causes and unseen facts out. Give ${person.name} no new decisions, actions or dialogue.`),
    ...(needsVerdict(point, fallen) ? {
      verdict: pick(["confirmed", "changed", "unverified"], "Compare the actual final result with the outline, including the right person. Confirm only if the intended outcome actually happens. A search, a denial, a different person's experience or a partial result is insufficient. Changed requires an established action that rules out the intended outcome. Otherwise unverified."),
      proof: words(0, 260, "Confirmed: copy an exact clause from told proving the result, including who experienced it. If it happened entirely out of sight write 'unseen'. Changed: copy the decisive completed action from the earlier page's narration. For unverified leave empty. Never quote the private outline."),
    } : {}),
  }) },
  systemPrompt: [`You keep the hidden story of a world in which a player lives as ${person.name}, and say how one part of it ended.`,
    damaged.test(writtenEnding(point)) && !fallen.length ? "Keep damaged equipment damaged until an actual repair. Show the visible consequences of using it, including exactly who was affected. Never reveal a hidden cause." : "",
    `The outline and its alternatives are private. For did, title and told, respect what ${person.name} could observe. Someone else's words stay theirs. Never give the player extra dialogue, a name they did not give in a warning or an accusation they did not make. If the final outcome happened elsewhere, tell only the immediate visible consequence. Omit a hidden result entirely. Do not replace it with an earlier or contradictory state. Preserve each creature's identity and ability to speak.`,
    worldLine({ person, entry: page, country, date, rules }), changesTold(storyNow) ? `[What is otherwise already than it was written]\n${changesTold(storyNow)}` : "", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[${point.date}. ${text(point.title, 120)}. Where it stood when it was ${person.name}'s to act]\n${text(String(point.opens ?? "").replaceAll("{name}", person.name), 400)}${settles?.is ? `\n\n[It is settled]\n${settles.key} of ${person.name}: ${settles.is}` : ""}${fallen.length ? `\n\n[By the page this is no longer so, and what was written of it does not come]\n${fallen.map((one) => `- ${text(one.fact, 160)}. For: ${one.words}`).join("\n")}` : ""}\n\n[The page: it has really happened, and holds where what is written goes against it]\n${page ? (isPlayed(page) ? `- ${page.date}: ${playedTold(page)}` : pageOf(page)) : "Nothing is written of it."}\n\n${conclusion(point, fallen)}${afterExchange(page)}${follow ? `\n\n[Final attempt, while still here, before the ending]\n${person.name}: ${text(follow.text, 300)}\nResolve this attempt first, once. Include its visible outcome in the ending. Skip the stages already played. End with the result of the incident itself, leaving later scheduled events for their own dates. Allow no other choices on the player's behalf.` : ""}`,
});
// { told, how, settled?, went?, dead: [name], changes }, or null.
export const readSettled = (answer, point, { settles = null, fallen = [], person, page, follow, life, earned = false } = {}) => {
  if (!answer?.told) return null;
  // (Said by it to have ended otherwise, a death that was written was "otherwise" too, in other words, and compared again it was no
  // surer: it is otherwise where somebody lives or dies who was not to, or where one of the author's own turns has come about.)
  const dead = readDying(answer, point);
  const turned = alternatives(point).find(way => way === answer.turned && way !== NONE && way !== writtenEnding(point));
  const deathChanged = dead.length !== list(point.dead).slice(0, 9).length;
  const differs = turned || (answer.ended === DIFFERENT && deathChanged ? whole(answer.differs, 260, 300) : "");
  const visible = endingReader(person, page, { point, follow, life, outcome: differs || (earned || fallen.length ? "" : writtenEnding(point)) });
  const told = visible(whole(publicText(answer.told), 620, 680));
  if (!told) return null;
  const plan = PLAN_RESULTS.includes(answer.went) ? { went: WENT[answer.went] } : {};
  const did = visible(whole(publicText(answer.did), 220, 260));
  const title = visible(text(publicText(answer.title), 90), told);
  return { told, ...plan, ...(title ? { title } : {}), ...(did.length > 12 && !NOTHING.test(did) ? { did } : {}), ...(settles?.is || settles?.of?.includes(answer.settled) ? { settled: settles.is || answer.settled } : {}), how: differs || (fallen.length ? whole(told, 300) : AS_MEANT), dead: differs && answer.ended === DIFFERENT ? dead : list(point.dead), changes: differs && !NOTHING.test(differs) ? [`"${text(point.title, 100)}": ${differs}`] : [] };
};

// An alternative can save just one member of a group. A death elsewhere
// in the same sentence does not make every named participant a casualty.
function diesIn(result, name) {
  const words = " " + passage(result) + " ", who = " " + passage(name) + " ";
  return ["dies", "died", "is dead", "was dead", "is killed", "was killed"].some(verb => words.includes(who + verb + " "))
    || ["kills", "killed"].some(verb => words.includes(" " + verb + who));
}

// A free-form ending needs its own evidence. A model can copy the private
// outline into a proof, so verify against the filtered public words and
// never append that proof to the diary. Earlier player lines are proposals.
function proofIn(value, proof) {
  if (!proof || !passage(proof)) return false;
  for (const { segment } of sentences.segment(publicText(value))) {
    const at = segment.indexOf(proof);
    if (at < 0 || /[?？]|\b(?:if|unless|would|could|might|plans?|tries|tried|attempts?|wants?|hopes?|pretends?|look(?:s|ed|ing)? for|search(?:es|ed|ing)? for|any sign of)\b/iu.test(segment)) continue;
    // A clipped quotation must not turn "did not see" into "see".
    const before = segment.slice(0, at).split(/[,;]|\b(?:but|yet)\b/iu).at(-1);
    if (!/\b(?:never|not|cannot|without|failed to)\b|n['’]t\b/iu.test(before)) return true;
  }
  return false;
}
function changeOnPage(page, proof) {
  if (!publicRecord(page)) return false;
  const facts = [page.text, ...list(page.lines).filter(line => publicRecord(line) && !line.me && (!line.who || line.who === "-")).map(line => line.says)];
  return facts.some(value => proofIn(publicText(value).replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " "), proof));
}

// A second request is reserved for a missing or contradictory result.
// A rejected draft must never select its own branch or create witnesses.
export async function settleStory(ask, person, point, page, context) {
  const { fallen = [], follow, storyNow, settles, life } = context;
  const evidence = { person, page, fallen, storyNow, ending: true };
  const result = selectedResult(point, evidence);
  const previous = storyNow?.points?.[point.id] || point.now;
  const changed = previous?.how && previous.how !== AS_WRITTEN;
  const prior = changed && !outcomeSecret(life || { story: [point] }, previous.how) ? publicText(previous.how) : "";
  const target = point.outcomes?.length ? { ...point, now: null, truth: result || prior, otherwise: [], dead: [] }
    : previous ? { ...point, now: previous } : point;
  const request = buildSettleRequest(person, target, page, context);
  const guide = [challengeGuide(point), outcomeGuide(point, evidence), conditionGuide(life, storyNow, point.date)].filter(Boolean).join("\n");
  const verify = needsVerdict(target, fallen);
  let feedback = "", backup = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const answer = await ask({ ...request, userMessage: [request.userMessage, guide, feedback].filter(Boolean).join("\n\n") });
    const proof = verify ? text(answer?.proof, 260) : "";
    const earned = proof && answer.verdict === "changed" && !outcomeSecret(life, proof) && changeOnPage(page, proof);
    const draft = readSettled(answer, target, { settles, fallen, person, page, follow, life, earned });
    if (!draft || (follow && !draft.went)) {
      feedback = "Show a complete visible ending and resolve the final attempt without revealing private causes.";
      continue;
    }
    const words = [draft.title, draft.did, draft.told].filter(Boolean).join("\n");
    let record = outcomeRecord(point, draft.told, evidence);
    const checking = verify && !draft.changes.length;
    if (checking) {
      if (earned) {
        draft.how = whole(draft.told, 300);
        draft.changes = [draft.how];
        draft.dead = list(point.dead).filter(name => diesIn(draft.told, name));
        record = { observation: "observed", witnessed: proof };
      } else if (answer.verdict === "confirmed" && proof === "unseen") record = { observation: "missed" };
      else if (answer.verdict === "confirmed" && proofIn(draft.told, proof)) record = { observation: "observed", witnessed: proof };
      else record = { observation: "unresolved" };
    }
    const after = afterOutcome(storyNow, point, { how: draft.how, ...record });
    feedback = challengeProblem(point, page, draft.told) || challengeProblem(point, page, [draft.title, draft.did].filter(Boolean).join("\n"))
      || outcomeProblem(point, draft.told, evidence)
      || outcomeProblem(point, words, { ...evidence, ending: false })
      || revisitProblem(life, storyNow, words, point.seen, point.date)
      || conditionProblem(life, after, point.date, words, "", { happening: point.id })
      || (!checking && record.observation === "unresolved" ? "The ending needs a confirmed public result." : "")
      || (!fallen.length && !draft.changes.length && contradictsEnding(writtenEnding(target), words)
        ? "Keep the final state of the object consistent with the outcome." : "");
    if (feedback) continue;
    if (record.outcome) {
      const expected = record.how === AS_WRITTEN;
      draft.how = record.how;
      draft.changes = expected ? [] : [record.how];
      draft.dead = list(point.dead).filter(name => expected || diesIn(record.how, name));
    } else if (changed && !draft.changes.length) {
      // The keeper already replaced this event because its prerequisites
      // fell. It need not match any of the author's named alternatives.
      draft.how = prior || draft.told;
      draft.changes = [draft.how];
      draft.dead = list(previous.dead);
    } else if (record.observation === "unresolved") {
      // Consume a readable scene even if the second attempt cannot
      // establish the outcome. No dependent facts, deaths or rewards.
      backup ??= { ...draft, settled: settles?.is, how: "", changes: [], dead: [], record };
      feedback = "Continue beyond the last setback. Establish the actual result for the intended person, and quote the visible result exactly in proof. If it remains uncertain, mark it unverified. Leave hidden facts out.";
      continue;
    }
    backup = { ...draft, record };
    if (fallen.length || !missingConsequence(target, draft, page)) break;
    feedback = "Show what happened when the damaged item was used, including the visible effect on the right person. Keep private causes hidden.";
  }
  return backup;
}

// ---- The paper ------------------------------------------------------------------------------------------------------

// What each is about and where it was are the dice's (`roll`: (of) => 0..1): shown what had been printed, so that it would be
// something else, the 9B printed that again.
const ITEMS = 3;
const FRONT = Object.freeze(["people", "trade", "sport", "the law", "the weather"]);
const drawn = (all, roll, of) => { const left = [...all]; return Array.from({ length: ITEMS }, (_, index) => left.splice(Math.floor(roll(`${of}${index}`) * left.length), 1)[0] ?? all[0]); };
export const buildPaperRequest = (life, { from = "", days = 7, facts = "", rules = "", roll = () => 0.5, language = "" } = {}) => {
  const about = drawn(list(life.paper?.kinds).length ? life.paper.kinds : FRONT, roll, "about");
  const where = list(life.paper?.places).length ? drawn(life.paper.places, roll, "where") : [];
  return ({
  tool: { name: "submit_paper", description: `The small news of ${text(life.paper?.name, 60)}.`, schema: record(Object.fromEntries(about.map((kind, index) => [`item${index + 1}`, record({
    about: pick([kind]), ...(where[index] ? { where: pick([where[index]]) } : {}),
    day: { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)) },
    title: words(12, 90, "The headline: who, and what happened."), text: words(90, 420, "The story under it, two or three sentences, with names nobody has heard yet and one detail that makes one smile."),
  })]))) },
  systemPrompt: [`You write the small news of ${text(life.paper?.name, 60)}. ${text(life.paper?.about, 700)}`, worldLine({ date: from, facts, rules }), "Something that happened, was sold, won, lost, opened, broken or decided, and is over by the next week. Nobody famous, nothing about a war, a crime that is not solved, a prophecy or a secret, and no hint that anything greater is behind it.", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `The days ${dayName(addGameDays(from, 1))} to ${dayName(addGameDays(from, Math.max(1, Math.round(days))))}. ${about.map((kind, index) => `item${index + 1}: ${kind}${where[index] ? `, ${where[index]}` : ""}.`).join(" ")}`,
  });
};
// (`life.paper.never`: words that have no place in small news. The owner of a house nobody can find had a quarrel over sunflowers.)
export const readPaper = (answer, { from = "", days = 7, never = [], told = [] } = {}) => Array.from({ length: ITEMS }, (_, index) => answer?.[`item${index + 1}`])
  .filter(one => text(one?.title) && text(one?.text) && !list(never).some(word => `${one.title} ${one.text}`.toLowerCase().includes(String(word).toLowerCase())))
  .map(one => ({ ...one, title: singleHeadline(text(one.title, 110).replace(/[.\s]+$/, "")) }))
  .filter((one, index, all) => !told.some(title => fold(singleHeadline(title)) === fold(one.title)) && all.findIndex(row => fold(row.title) === fold(one.title)) === index)
  .map(one => ({
  date: addGameDays(from, Math.max(1, Math.min(Math.round(days) || 1, Number(one.day) || 1))), title: text(one.title, 110).replace(/[.\s]+$/, ""), description: whole(one.text, 420, 460).replace(/([.!?])[,;]+$/, "$1"), importance: "minor", kind: "world",
}));
// What the papers or the talk say of a point, as an event of the log.
export function publicEvent(point, life) {
  const description = publicRecord(point) && publicText(point.public);
  const title = text(publicText(point.headline || point.title), 120);
  return description && title && !outcomeSecret(life?.story ? life : { story: [point] }, title + "\n" + description)
    ? { id: "story-" + point.id, date: point.date, title, description,
    importance: point.great ? "major" : "minor", notable: point.great === true, kind: "world" } : null;
}

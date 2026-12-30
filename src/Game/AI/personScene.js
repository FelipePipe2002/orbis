/*! Open Historia — stepping into what happens to the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personScene.test.js
//
// "The events that happen, i cant react to those or interrupt" (a player,
// 2026-12-23). A page of the diary can be stepped into: the player says or does
// something, those who are there answer, and after a few turns it has ended
// another way than it was told, or not. What is changed by it is written back
// to that page (runtime/person.js withSceneBeat).

import { checkedRecap } from "./sceneRecaps.js";
import { immediateDanger } from "../../runtime/storyChallenge.js";
import { sceneAdvice, sceneProblem, eventPoint } from "./sceneChecks.js";
import { animalSpeech, silentNames } from "./personAnimals.js";
import { talkSetting } from "./personContact.js";
import { SECRETS_KEPT, asPublic, knowsTrueName, loreTold, nameTold, privateIdentity, saysTrueName } from "../../runtime/lore.js";
import { describeSkills } from "../../runtime/skills.js";
import { publicText } from "../../runtime/recordVisibility.js";
import { newConcern } from "../../runtime/lifeConcerns.js";
import { oddTold } from "../../runtime/lifeOdd.js";
import { FEELS, HURTS, NEW_PAY, feelingWord, inTheirWords, splitWords, sumNamed, wordsAsRead } from "../../runtime/person.js";
import { couldField, readCould } from "./personDeeds.js";
import { learntField } from "./personLore.js";
import { quotedIn } from "./recordEvidence.js";
import { endingReader } from "./personStory.js";
import { privateDiscovery } from "../../runtime/storyAudience.js";
import { actsHere, fitsScene, introduction, reactionsTo, sceneCast, sceneLore } from "./personPresence.js";
import { respondingContact, sceneSpeakers } from "./sceneSpeakers.js";
import { progressGuide, refusal } from "./sceneProgress.js";
import { characterResults, concernField, inLanguage, linesOf, matchWinner, pick, record, spoken, text, whole, words, worldLine } from "./personRequest.js";

const contest = (person, entry) => entry?.hangs && entry.match && person.standings?.find(cup => cup.id === entry.match.id);
const result = answer => ["side", "other"].includes(answer?.winner) ? { winner: answer.winner } : {};
const visibleChange = entry => entry.match
  ? "Give the score, the lead or the time left in this match."
  : "Describe one visible change in the situation, such as where someone is or what they hold.";

export const PERSON_SCENE_TASK = "personScene";
// After so many turns of the player's a scene comes to its end.
export const SCENE_MOST = 7;
// What hangs in the balance is decided sooner.
const HANGS_MOST = 4;
// And a great moment has room: a troll was beaten by a friend, in the very line in which she had come in.
const STORY_MOST = 9;
const STORY_LEAST = 4;
// (Told how it would have ended by itself, it ended so whatever was done: a race was lost by a dive and by a clever turn alike.)
const COMES_OFF = Object.freeze({ with: "comes off, and wins them ground", even: "comes off in part: it wins them something, and has its price", against: "does not come off as they meant it: it costs them ground, though not everything" });
const fold = (value) => String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const inEnglish = language => !language || /^en(?:glish|[-_].*)?$/i.test(language);
const NOBODY = "nobody they know";
const NEWCOMER = "somebody who comes in now";
const ENDS = Object.freeze({ on: "it goes on", well: "it ends well for them", part: "it ends with a part of what they wanted", ill: "it ends badly for them" });

const STAYS = "yes, somebody is still there, or has just come";
const ALONE = "no, the last one has gone, or they have gone away from them";

// The director needs the intended outcome while the event is playing.
// Once settled, the page records what was witnessed. Reusing the private
// explanation here gave bystanders the answer to an unsolved mystery.
export const sceneOutcome = (point, storyNow) => {
  if (!point) return "";
  const record = storyNow?.points?.[point.id];
  if (record?.standing === "off" || record?.standing === "done") return "";
  return record?.how || (privateDiscovery(point) ? "" : point.truth) || "";
};

// Only speech can be overheard. A direction to the narrator, or an action
// such as remembering a name, does not say it to everybody in the room.
export const spokenByPlayer = (value) => splitWords(value).filter((part) => part.kind === "says").map((part) => part.text).join(" ");
const publicPage = (person, entry, how) => asPublic(person, `[The page: ${text(entry.title, 140)}]\n${sceneSoFar(person, entry, how)}`);

// (`again`: it has said what stands there already; it is not shown the last lines of the others then, only how things stand.)
export const buildSceneRequest = (person, entry, said, { again = false, luck = "even", behind = "", setup = "", story = null, others = [], absent = [], played = "", lore = [], life, storyNow, profile = life, country = "", facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  // The dialogue writer and the consequences pass have different jobs.
  // A newcomer in an isolated life must not receive the private history
  // as material for their lines. The referee still needs the complete record.
  const privateStart = !played && person.setupFacts?.isolated;
  const relevant = sceneLore(privateStart ? lore.filter(one => one.known === "all") : lore, life, entry, said);
  const context = !privateStart && setup && sceneLore(setup.split("\n").map(line => ({ text: line })), life, entry, said).map(line => line.text).join("\n");
  // (Free to, the 9B ended every second scene badly: only bad luck does.)
  const beats = (entry.lines ?? []).filter((line) => line.me).length;
  const last = beats + 1 >= (entry.hangs ? HANGS_MOST : story ? STORY_MOST : SCENE_MOST);
  // (Nothing is settled by the first word: a job came of one sentence.)
  const first = beats === 0;
  // (`story`: { along, near }, a great moment of the scenario's, those who go through it with them, and all who are in it. It has a few turns at least.)
  const early = story && beats < STORY_LEAST;
  const along = (story?.along ?? []).filter((who) => !absent.includes(who));
  const known = person.people.map((one) => one.name);
  // The reviewer's list must not turn a nearby acquaintance into the
  // anonymous person who answered. Use the labels actually sent for review.
  const responding = played ? [...new Set(played.split("\n").map(line => {
    const [, who, says] = /^([^:]{1,60}):\s*(.+)$/u.exec(line) || [];
    return respondingContact(person, entry, [{ who, says }], who, { life });
  }).filter(Boolean))] : known;
  // (Given "the clerk" as an example of a name, the 9B had a clerk in every kitchen, who said the player's lines.)
  // (A flatmate met a minute ago: "Julian isn't here, so don't wait for him." Who lives in another town is not spoken of by those who do not know them.)
  const elsewhere = one => absent.includes(one.name) || ((one.away || one.far) && !actsHere(entry, one));
  const here = [...new Set([...whoIsHere(person, entry, said, life, storyNow), ...(story?.near ?? [])])].filter((who) => !absent.includes(who));
  // (Of a page that was told, and not played, nobody knows who may speak: "a boy with a long nose" stood on it, and could not answer.)
  const unheard = !(entry.lines ?? []).some((line) => line.who && !line.me);
  const speaker = unheard ? words(1, 40, `Who speaks: one of those there, by the same words, or "${NEWCOMER}". "-" for a line of what happens. Never ${name}${absent.length ? `, nor anybody who is somewhere else: ${absent.slice(0, 8).join(", ")}` : ""}.`)
    : pick([...here, NEWCOMER, "-"], "Who speaks. \"-\" for a line of what happens. Whoever comes in is no one the player knows already.");
  const voice = isSaid(said) && !entry.alone && (unheard || here.length > 0);
  const sum = sumNamed(said, person.money.unit);
  const note = splitWords(said).some(({ kind }) => kind === "note");
  return {
    tool: { name: "submit_scene", description: "What happens now.", schema: record({
      // Check the actual draft before attributing consequences to it.
      ...(played && isSaid(said) && !entry.alone ? {
        disclosure: words(0, 180, "If the player just disclosed serious harm, loss, abandonment or prolonged isolation, quote that part of their speech. Otherwise empty. Never use private history."),
        response: words(0, 240, "For that disclosure only, quote the listener's practical response from the new lines. A relevant question, an offer, or a reasoned refusal counts. Merely repeating what they heard, resuming an unrelated errand or a sympathetic gesture does not count. Empty if ignored."),
      } : {}),
      // (Asked beside the answer who gives it, a deputy headmistress answered for the hat a girl was talking to.)
      // (`played`: that is told already, in plain words: buildPlayRequest.)
      ...(voice && !played ? { spoken_to: words(1, 40, `Whom or what ${name} has just spoken to. If it is not said, it is whoever or whatever spoke to ${name} or asked ${name} something last, at the end of the page: also a voice, an animal that talks or a thing that does. By the name the page has for them.${here.length ? ` (Those who stand there and are watching: ${here.join(", ")}.)` : ""} Never ${name}${absent.length ? `, nor anybody who is somewhere else: ${absent.slice(0, 8).join(", ")}` : ""}.`) } : {}),
      // (Told that nobody holds them back, his friends held him back: where it has moved to is asked before anybody speaks.)
      ...(story && !played ? {
        doubts: words(0, 120, "What somebody there has against it, in a few words. Empty if nobody has."),
      } : {}),
      // (A girl flew a race for her friend, low along the stands, and read: "You lost." How it went is told before anybody speaks of it. Asked
      // where they are now, it said what the player had just written: "Nell is on the floor, under the seats, looking for the toad.")
      ...(played ? {} : { comes: words(0, 460, `What comes of what ${name} has just done, in two or three sentences, as it is seen: one thing after the other, what gets in the way, and how far it brings them.${story ? " It has been done, doubts or no doubts: whoever runs has run, and is where they were running to; what is seen there closes it." : ""} The words of ${name} are not said over again. Nobody speaks in it. Empty if ${name} has only said something.`) }),
      ...(unheard ? { there: { type: "array", minItems: 1, maxItems: 5, description: `Who is there with ${name} now, by the page and nobody else: whoever ${name} has just spoken to first. A name, where the page gives it; else what one would call them there: "the boy opposite".`, items: words(2, 40, "A name, or what they are there.") } } : {}),
      // (Asked what they would pay for such an evening, eight guests looked for the dishwasher.)
      ...(played ? {} : { answer: words(0, 200, `What those who are there answer to what ${name} has just said, asked or done, in one line: the plain answer, yes or no, how much. Empty only if it calls for none.`) }),
      // (Asked for among the lines of the scene, "I promise, Nell" was told as what happens, and her father stayed silent.)
      ...(voice && !played ? { reply: record({ does: words(0, 150, "What they do with it, in ten words at most. Empty most of the time."), says: words(2, 300, `What the one spoken to says to it, in their very words and without quotation marks. If they would rather not answer, what they say instead.`),
        // (Whoever sat beside them at a lesson stayed "a girl with a scarf", however often they met.)
        name: words(0, 50, `Their own first name and family name, if they say it here and ${name} has not known it. Else empty.`) }) } : {}),
      ...(played ? {} : { scene: { type: "array", minItems: voice ? 0 : 1, maxItems: !unheard && here.length === 1 ? 3 : 4, description: `${story ? "It plays there, where they are now, with what is met there. " : ""}${voice ? "What the others say and do after that, in the order it goes, and what follows from it." : "What the others say and do now, in the order it goes: that answer first, in their own words, then what follows from it."} Only who has something new to say or do; whoever has not, stays out of it. Nothing that was said or done before. Never a word or a deed of ${name}.`, items: record({
        who: speaker, does: words(0, 150, "What they do with it, as it is seen by others: \"looks at the screen\". In ten words at most. Empty most of the time."), says: words(4, 300, "Only the words that leave their mouth, without quotation marks; or, for \"-\", one or two sentences of what happens."),
      }) } }),
      // (She had gone, and shut the door behind her, and the player was still asked what they say: "how do I stop it?", 2026-12-24.)
      ...(entry.hangs && !played ? { stand: words(4, 140, `${visibleChange(entry)} Show the effect of what ${name} did.`) } : {}),
      left: pick([STAYS, ALONE], `Whether anybody at all, with a name or without one, is still there with ${name} after the last of these lines.`),
      ...matchWinner(contest(person, entry)),
      stands: pick(first || early ? [ENDS.on] : [...(last ? [] : [ENDS.on]), ENDS.well, ENDS.part, ...(luck === "against" || (last && entry.hangs && luck !== "with") ? [ENDS.ill] : [])], `How it stands after that for ${name}. Keep going through an open question, offer or decision. End only on a clear resolution or an actual parting. An intention to leave is not a departure.`),
      // Ask what actually happened before asking how serious it was. A
      // fall in progress was charged again with every subsequent reply.
      injury: words(0, 220, `Quote one exact clause from NEW narration or a visible action showing a NEW physical injury to ${name} ("you"). Include both who and what injury. Empty for danger, an impact without stated harm, a warning, an old wound or harm to someone else.`),
      ...(!inEnglish(language) ? { injured: pick(["nobody", "somebody else", name], "Whose body is newly injured in that exact clause?") } : {}),
      hurt: pick(Object.keys(HURTS), `Severity of that new injury to ${name} only. Choose nothing without a supporting quote.`),
      changed: words(0, 220, "What now matters in this exchange. Retain names learned, discoveries, promises, refusals and open decisions. Keep each statement with its speaker. Use their latest response. A demand for a consequence does not mean it happened."),
      concern: person.trouble ? words(0, 180, `The player's current concern is “${text(person.trouble, 340)}”. Return "unchanged" unless this exchange explicitly changes it. Return "resolved" only if settled. If it changed but remains open, give just the new concern in a short sentence. Never infer the player's feelings or decisions.`) : concernField("the new visible narration in this exchange"),
      ...learntField(person, "somebody there", `What somebody there has just been told, or found out, of what ${name} keeps hidden: who, and what, in one sentence. Ordinary things of ${name} are not hidden.`),
      who: pick([NOBODY, ...responding], "Whom it is mostly with. Choose nobody for an unnamed speaker, even if their job resembles a friend's."), feels: pick(Object.keys(FEELS), `How that person feels about ${name} now.`),
      ...(first ? {} : { new_work: words(0, 130, `Only if one of these very lines tells ${name} in so many words that the work is theirs: the work, in one line. An interest, a test or a promise is none. Else empty.`), pay: pick(Object.keys(NEW_PAY), "The pay for it, beside what is usual in the country.") }),
      ...(sum ? { money: pick(["nothing changes hands", `${name} pays it`, `${name} is given it`], "The sum just named.") } : {}),
      wants: words(0, 160, `What that person wants of ${name} from now on, if it is something else. Else empty.`),
      ...(last ? {} : couldField(name, language)),
      ask: words(0, 200, `The question that is left for ${name} to answer now, only the words they say. Else empty.`),
    }) },
    systemPrompt: [
      characterResults(person, profile),
      sceneAdvice(life, person, entry.date, [entry.text, said].join(" "), [], storyNow, entry),
      progressGuide(entry),
      talkSetting(person, null, { entry, date: entry.date, life, storyNow }).guide,
      `Tell this moment from inside the scene. In narration and summaries give only what happens in the world. Never announce a pause, a turn, controls or a wait for player input. In whatever is told and is not said by somebody, ${name} is "you", in the present tense. A player is ${name} and has stepped into what the diary told; you are everybody else, and the place. Only those are here who were on the page already, or who come in now with a reason.`, worldLine({ person, entry, country, date: entry.date, facts, rules }),
      [`[${name}]`, person.age ? `${person.age} years old.` : "", privateStart ? person.seems : person.work ? `Work: ${person.work}` : "", privateStart ? "" : inTheirWords(person), nameTold(person)].filter(Boolean).join(" "),
      relevant.length ? `[Of the story behind ${name}, in the player's words: it is true]\n${loreTold(relevant).join("\n")}\n${SECRETS_KEPT}` : "",
      privateIdentity(person),
      context ? `[For the narrator only. Respect these facts. Nobody learns them from this note, or acts on what they cannot know.]\n${text(context, 2000)}` : "",
      oddTold(person, entry.date),
      // (Given how it ends, the 9B ended it with the first word: a troll was beaten before it had come in.)
      behind ? `[For you alone: what is really so, and how it would go by itself. Nobody says or shows it who would not. Nothing of it that the page does not tell has happened yet${last ? "" : `: it comes one step at a time, never the end of it at once, and ${name} is in the middle of it`}]\n${text(behind, 1500)}` : "",
      // (With his friends told to be people, a boy who shouted that they had to go was held on his chair until the exam was over.)
      story ? `This is a great moment. It moves with every line ${name} says or does: where they run, the scene runs with them, to the next place if they go there. If they go the way it would go by itself, whoever goes with them there comes along now, with a word of doubt at most; nobody holds them back, sends them to somebody else or asks them to wait. If they go another way, ${story.fixed ? "follow their own actions and their consequences while preserving the established world event" : "it goes that way, and has its price"}.${last ? "" : ` This is one step of it, some seconds: one thing happens, with what it does to those who are there, leaving ${name} room to act. The others start something, help, fail or get in the way; what decides it they do not do, and ${early ? "it is far from over" : `it is only over by what ${name} does`}.`}` : "",
      entry.hangs ? `This hangs in the balance, and ${name} is in the middle of it. Every line ${name} says or does moves it. What they do now ${COMES_OFF[luck] ?? COMES_OFF.even}; a clever idea that fits the place and what they can do makes more of it than that, a reckless one less. The others in it do not wait: they act, too.${last ? " Now it is decided: by how it stood, and by this." : " It is not over yet."}` : "",
      describeSkills(person.skills).join("\n"),
      known.length ? `[People ${name} knows, and who know ${name}]\n${person.people.filter((one) => !elsewhere(one)).map((one) => `- ${one.name}, ${one.is}${one.animal ? ", an animal, which does not speak" : ""}: ${feelingWord(one.feels)}.${one.portrait && here.includes(one.name) ? ` ${text(one.portrait, 380)}` : one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""}${one.voice?.way ? ` Speaks ${text(one.voice.way, 170).replace(/[.\s]*$/, ".")}` : ""}${one.note ? ` ${text(one.note, 640)}` : ""} Wants: ${one.wants || "nothing in particular"}${one.name === entry.who && describeSkills(one.skills).length ? ` Good or bad at: ${describeSkills(one.skills).map((line) => line.slice(2)).join(" ")}` : ""}`).join("\n")}` : "",
      // (Not told who they were, a boy on his own first evening thanked her for the match of last year.)
      others.length ? `[Others who are there; ${name} has only just met them, if at all]\n${others.map((one) => `- ${one.name}, ${one.is}. ${text([one.manner, one.says ? `Speaks ${one.says}.` : "", one.about].filter(Boolean).join(" "), 740)}`).join("\n")}` : "",
      `The player's actions in square brackets have really happened. Others see only what is visible to them. Whoever was shown something has seen it, whoever was given something has it. Nobody asks again for what they were given, or says again what was said. What ${name} can do is true and shows. A good answer moves people, a clumsy one costs; they are neither walls nor servants. It is a matter of seconds, or of a minute: nothing leaves, ends or is over in that time without ${name}, unless what they do makes it so. The page was how it would have gone without this: now it can go another way.`,
      reactionsTo(person),
      known.length && `Acquaintances present on this page: ${here.filter(who => known.includes(who)).join(", ") || "none established"}. Other acquaintances are background only.`,
      "Keep an unnamed person's existing description both in narration and as their speaker label until someone actually identifies them. A similar job, manner or appearance is not identification.",
      story?.fixed && behind && "The event described in the private story must remain possible. Continue towards it from the last visible action. The player can choose their own part, succeed or fail, and help others. Other people still carry out their own roles. A warning, a question or watching cannot replace their actions, cause an unrelated injury or reverse the result. In immediate danger let responsible adults try to protect those at risk. Leave hidden causes hidden.",
      last ? "Complete this exchange with a concrete consequence. Leave future choices to the player." : "A new discovery deserves a response before anyone leaves. A question or offer leaves room for the player to reply.",
      note ? "What the player says is so, is so." : "", inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `${publicPage(person, entry, again ? "brief" : "scene")}\n\n${wordsAsRead(said, name)}${story && !first && along.length ? `\n[${along.join(", ")} ${along.length > 1 ? "are" : "is"} in it with ${name}, whatever ${name} does now. What they had against it has been said, and nobody says it again.]` : ""}\n\n${played ? `[And then this has happened, and nothing else]\n${played}\n\nHow does it stand after these lines, and by these lines alone?` : "What happens now?"}`,
  };
};

// The same scene in plain words, before anything is asked about it: what comes of it, and who says and does what. (Asked for in fifteen
// fields, everybody there spoke once in each turn, in the order of the list, and each with the saying they were known by.) `request`: what
// buildSceneRequest gives for it.
export const buildPlayRequest = (person, entry, { systemPrompt, userMessage }, { focus = "" } = {}) => ({
  systemPrompt: `${systemPrompt}\n\nMost people meet kindness with some of their own, a joke with a joke and a question with an answer. Whoever is moved shows it by a thing they do. Whoever has only just met ${person.name} knows of them what stands on the page and no more: not their family, not their friends, not where they come from, until it is said there; what they do not know they ask, if they care. People say who they are when somebody new does.`,
  userMessage: `${userMessage}\n\nTell it in plain lines and nothing else. First, only if ${person.name} has done something, or something happens by itself: one paragraph of one to three sentences of what comes of it, told to "you", without a word of speech: who and what moves, in plain words and with a dry eye; nothing of the air, the smell, the light, the silence or what anybody feels. Then one to four lines of what the others do and say, each on a line of its own, as in:\nName: *puts the cup down* Their words.\nThe deed only where there is one, in at most eight words. Whoever was spoken to answers first, and really answers: to what was said, asked or brought to them, in one to three whole sentences as people talk, with something of their own in it (a question back, an offer, a thing that happened to them), not in fragments. Often one or two people are enough; whoever has nothing new stays silent. Nobody says a phrase or shows a habit of theirs that stands on the page already. No word and no deed of ${person.name}.${focus ? ` Put other errands on hold for this reply. The listener must address what they just heard: “${text(focus, 180)}”. What specific help, question or refusal follows from it?` : ""}${person.age > 0 && person.age < 18 ? ` Remember that ${person.name} is ${person.age}. If they just revealed danger, loss or isolation, make that the point of this reply. Give them a specific question, an offer of practical help, or a clear reason why the listener cannot help. Leave space for an answer.` : ""}${entry.hangs ? ` Last, one plain line. ${visibleChange(entry)}` : ""}`,
});
// { comes, scene: [{ who, does, says }], stand? } for readScene.
// A draft can announce a pause before describing what actually happened.
// Remove that cue before the second pass sees it. Leave speech, match
// stoppages and pauses with an in-world cause alone.
const sceneProse = (value, entry) => String(value ?? "").trim().split(/(?<=[.!?…])\s+/u).map(sentence => {
  const pause = /^\[?(?:the )?(game|scene|simulation) (?:pauses|(?:(?:is|has been) )?(?:now )?paused)\b\]?/iu.exec(sentence);
  if (!pause) return sentence;
  const rest = sentence.slice(pause[0].length).trim();
  if (/^[,.:—-]?\s*(?:awaiting|waiting for|for) (?:the )?(?:player(?:['’]s)?|user|your) (?:next )?(?:input|move|action|decision|response|choice)\b/iu.test(rest)) return "";
  if (entry?.match && fold(pause[1]) === "game") return sentence;
  if (!rest || /^[.!?…]+$/u.test(rest)) return "";
  if (!/^[,;:—-]/u.test(rest)) return sentence;
  return rest.replace(/^[,;:—-]\s*(\p{L})/u, (_, first) => first.toUpperCase());
}).filter(Boolean).join(" ");

// (A caretaker was given the player's own line: "I won't tell. I only want to know how you do it.")
const letters = (value) => fold(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const readPlay = (answer, person, entry, { said = "", near = [], absent = [], life, mute = silentNames(person, Object.values(life?.cast ?? {}), entry), storyNow } = {}) => {
  if (animalSpeech(answer, mute)) return null;
  const mine = ` ${letters(said)} `;
  const lines = String(answer ?? "").replace(/\r/g, "").split("\n").map((line) => line.replace(/^[\s>#-]+/, "").replace(/\*\*/g, "").trim()).filter(Boolean);
  const scene = [];
  for (const line of lines) {
    const [, who, rest] = /^(\p{Lu}[^:*“"”.!?]{0,48}):\s*(.+)$/u.exec(line) ?? [];
    if (!who || /^narrat(?:or|ion)$/iu.test(who)) {
      const says = sceneProse(rest ?? line, entry);
      if (says) scene.push({ who: "-", does: "", says });
      continue;
    }
    if (fold(who) === fold(person.name) || fold(who) === fold(person.trueName) || fold(who) === "you") continue;
    const [, does = "", says = ""] = /^(?:\*([^*]{2,160})\*)?\s*(.*)$/s.exec(rest) ?? [];
    const words = says.replace(/["“”]/g, "").replace(/^[\s….]+$/, "").trim();
    if (words && letters(words).length > 11 && mine.includes(` ${letters(words)} `)) continue;
    if (words || does) scene.push(words ? { who, does, says: words } : { who, does: "", says: `*${does}*` });
  }
  const comes = scene[0]?.who === "-" ? scene.shift().says : "";
  const stand = entry?.hangs && scene.length > 1 && scene.at(-1).who === "-" ? scene.pop().says : "";
  // Rank and review exactly the lines that will reach the diary. Otherwise
  // an invisible answer can still change a friendship or end the exchange.
  const visible = visibleExchange({ comes, scene: scene.slice(0, 6), stand }, person, said, entry, { near, absent, life, storyNow, mute, draftReply: Boolean(said) });
  if (!visible) return null;
  return {
    comes: visible.comes,
    scene: visible.scene.map(({ who, says }) => {
      const deed = who && /^\*([^*]+)\* (.+)$/su.exec(says);
      return { who: who || "-", does: deed?.[1] || "", says: deed?.[2] || says };
    }),
    ...(visible.stand ? { stand: visible.stand } : {}),
  };
};

// How what hung in the balance ended, where the player acted in it and then let it go its way.
export const PERSON_END_TASK = "personEnd";
export const buildEndRequest = (person, entry, { profile, played = true, hidden = false, country = "", facts = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_end", description: "How it ended.", schema: record({
    ...matchWinner(contest(person, entry)),
    did: words(4, 220, `What ${person.name} did in it that counted, by the page.`),
    stands: pick([ENDS.well, ENDS.part, ENDS.ill], "How it ended, by how it stood last and by what they did."),
    told: words(20, 260, `That end in one or two sentences, as people there would tell it the next day: the result, and what ${person.name} had to do with it.`),
    // (Told in those words, a lost game was a report: "you, lacking experience, makes a reckless move".)
    page: words(90, 480, hidden && !played
      ? `Continue in the present tense, addressing ${person.name} as "you". Write the visible consequences of the settled ending. No recap or invented dialogue. Keep each speaker's own words.`
      : `The same as the page a player reads: to ${person.name} as "you", in the present tense, in three to five plain sentences that go on from where the page stopped, with something somebody says between quotation marks.`),
  }) },
  systemPrompt: [characterResults(person, profile), hidden && !played
    ? `The outcome is already decided. Retell it for ${person.name}. Preserve the sequence and final visible consequences, even if the earlier scene stopped mid-action. Give the player no new actions or words. Leave hidden causes and unseen facts out.`
    : `You decide how a scene of a life-simulation game ended. A player is ${person.name}, acted in it, and has let it go its way from there.`, asPublic(person, worldLine({ person, entry, country, date: entry.date, facts, rules })), privateIdentity(person), inLanguage(language)].filter(Boolean).join("\n\n"),
  // The running summary can reverse speaker and listener. A decided
  // ending already has both the verbatim exchange and the final result.
  userMessage: `${publicPage(person, hidden && !played ? { ...entry, now: "" } : entry)}\n\n${played ? `Without ${person.name} it would have ended so: ${asPublic(person, text(entry.hangs?.comes, 300))}` : `${person.name} did nothing more in it, and it ended so and not otherwise: ${asPublic(person, text(entry.hangs?.comes, hidden ? 680 : 500))}${hidden ? ` (What ${person.name} cannot have seen or heard from where they stood, who was behind it and what was told to others, is left out of the page.)` : ""}`}\n\n${hidden && !played ? "Tell this ending without changing its result." : "How did it end?"}`,
});
export const readEnd = (answer, person = null, { entry, hidden, life, outcome } = {}) => {
  const went = { [ENDS.well]: "done", [ENDS.part]: "part", [ENDS.ill]: "refused" }[answer?.stands];
  if (!went || text(answer.told).length <= 10) return null;
  const review = words => hidden || !entry ? words : checkedRecap(words, person, entry);
  const told = review(asPublic(person, text(answer.told, 300)));
  const page = text(answer.page).length > 60 ? review(asPublic(person, whole(answer.page, 480, 520))) : "";
  if (!told) return null;
  if (sceneProblem(life, person, entry, [told, page].join(" "), { focus: entry?.text })) return null;
  if (hidden && entry) {
    // A bad rewrite is optional. Keep the previously settled text in
    // full rather than lose the outcome to an invented exchange.
    const visible = endingReader(person, entry, { approved: entry.hangs?.comes, life, outcome: outcome || entry.hangs?.comes });
    if (visible(told) !== told || visible(page) !== page) return null;
  } else if (animalSpeech([told, page].join("\n"), silentNames(person, Object.values(life?.cast ?? {}), entry))) return null;
  return { ...result(answer), went, told, ...(page ? { page } : {}) };
};

// Those a page has: who it is about, who has spoken on it, and whom the player calls in.
const calledIn = (one, said) => {
  const first = fold(one.name).split(" ")[0];
  return splitWords(said).some(part => {
    const words = fold(part.text);
    if (part.kind === "says") return words === first || [",", "!", "?", ":"].some(mark => words.startsWith(first + mark));
    return ["call", "calls", "invite", "invites", "turn to", "turns to"].some(verb => (" " + words + " ").includes(" " + verb + " " + first + " "));
  });
};
const whoIsHere = (person, entry, said, life, storyNow) => {
  const own = person.name.toLowerCase();
  const called = (person.people || []).filter(one => !one.away && !one.far && calledIn(one, said)).map(one => one.name);
  // (And whoever is seen there without having said a word yet: "Fred leans against the door frame".)
  // A saved acquaintance may predate their aliases or have been met by
  // full name. A shorter name on the page still identifies the same witness.
  const present = new Set((entry ? sceneCast(life, entry, entry.date, storyNow) : []).map(one => fold(one.name)));
  const near = (person.people || []).filter(one => actsHere(entry, one) || present.has(fold(one.name))).map(one => one.name);
  const all = [entry?.who, ...(entry?.lines ?? []).filter((line) => !line.me).map((line) => line.who), ...near, ...called].map((who) => text(who, 40)).filter((who) => who && who.toLowerCase() !== own && who !== NEWCOMER);
  return all.filter((who, index) => all.findIndex((other) => other.toLowerCase() === who.toLowerCase()) === index);
};

// Knowing the name is not permission to tell an audience. Include silent
// witnesses and newcomers, not the whole cast of the person's life.
const sceneWords = (person, entry, said, lines, near, absent) => {
  if (!person.trueName || saysTrueName(person, spokenByPlayer(said))) return (words) => words;
  const gone = new Set(absent.map(fold));
  const audience = [...whoIsHere(person, entry, spokenByPlayer(said)), ...near, ...lines.map((line) => line.who)]
    .filter((name) => name && name !== "-" && !gone.has(fold(name)) && fold(name) !== fold(person.name));
  const privateTalk = audience.length > 0 && audience.every((name) => {
    const exact = person.people.find((other) => fold(other.name) === fold(name));
    if (exact) return knowsTrueName(person, exact);
    const matches = person.people.filter((other) => fold(other.name).split(" ").includes(fold(name)));
    return matches.length < 2 && knowsTrueName(person, matches[0] ?? { name });
  });
  return (words, who) => privateTalk && who && who !== "-" ? words : asPublic(person, words);
};

// The lines of the others since the player's own last one, but for the first and the last of them, which is what they answer to: shown them
// all, the 9B and the 35B gave them back as what happens next, every one, until nothing new was left. "brief": none of them at all.
const saidLast = (lines, how) => { if (!how) return []; const mine = lines.map((line) => Boolean(line.me)).lastIndexOf(true); const theirs = mine < 0 ? [] : lines.slice(mine + 1).filter((line) => line.who); return how === "brief" ? theirs : theirs.slice(1, -1); };
// Preserve the opening paragraph once even in a long exchange. Take
// complete recent lines so a speaker is never separated from their words.
export const sceneSoFar = (person, entry, how = "") => {
  if (!entry.lines?.length) return text(entry.text, 1400);
  const omit = new Set(saidLast(entry.lines, how));
  const lines = entry.lines.filter(line => !omit.has(line));
  if (entry.now) lines.push({ says: `[What stands between them now: ${entry.now}]` });
  const recent = [];
  let left = 8000;
  for (const line of lines.slice(-28).reverse()) {
    const said = line.me ? wordsAsRead(line.says, person.name) : line.who ? `${line.who}: ${line.says}` : line.says;
    if (said.length > left) break;
    recent.unshift(said);
    left -= said.length + 1;
  }
  if (recent.length < lines.length && entry.text && lines[0]?.says === entry.text) recent.unshift(text(entry.text, 1400));
  return recent.join("\n");
};

// In short or broken speech a model can miss the disclosure altogether.
// Give explicit danger or prolonged isolation priority from the first
// draft. The separate semantic check below also works in other languages.
export const urgentWords = (person, said) => {
  const words = spokenByPlayer(said);
  if (/\b(?:i(?:'m| am) (?:hurt|in danger|starving|lost)|i (?:need help|can(?:not|'t) breathe)|(?:nobody|no one) (?:looked|came|searched|cares) for me)\b/iu.test(words)) return words;
  if (person.age > 0 && person.age < 18 && /\b(?:alone|abandoned|no (?:other )?(?:people|humans?|adults?)|by myself)\b/iu.test(words)
      && /\b(?:weeks?|months?|years?|since|lost|missing|died|gone)\b/iu.test(words)) return words;
  return "";
};

// A retry has to answer what was actually said. The summary pass may
// invent an answer that nobody gave, or quote the narrator's private facts.
export const missedDisclosure = (answer, said, play, focus = "") => {
  const excerpt = text(answer?.disclosure, 180);
  const disclosure = quotedIn(excerpt, spokenByPlayer(said)) ? excerpt : focus;
  if (!disclosure) return "";
  return play.scene.some(line => line.who !== "-" && quotedIn(answer.response, line.says)) ? "" : disclosure;
};

// { lines, ends: "" | "well" | "part" | "ill", changed, who, feels, work, pay, money, sum, ask }, or null.
// `voice`: somebody was spoken to, and says something. (A girl asked her father for a promise, and he picked up his cap.)
export const isSaid = (said) => splitWords(said).some(({ kind, text: words }) => kind === "says" && /\p{L}{2}/u.test(words));
// Somebody they have come to know by name there: { name, is, was }, or null.
const introducedIn = (answer, person, lines) => {
  const was = text(answer?.spoken_to, 60);
  const name = text(answer?.reply?.name, 60).replace(/[.\s]+$/, "");
  if (person.trueName && fold(person.trueName) === fold(name)) return null;
  if (!/^\p{Lu}[\p{L}'’-]+(?: \p{L}[\p{L}.'’-]*){0,3}$/u.test(name) || fold(name) === fold(person.name)) return null;
  const named = lines.some(line => fold(line.who) === fold(was) && fold(line.says.replace(/\*[^*]*\*/gu, "").split(/[.!?,;…]/u)[0]) === fold(name));
  return named ? { name, is: was && fold(was) !== fold(name) ? was.replace(/^The /, "the ").replace(/^A /, "a ") : "somebody they have met", ...(was ? { was } : {}) } : null;
};
// (Told that a bear does not speak, she growled, and then said “Danger is not food. He stays.” What it does stands, and the words do not.)
const inDeeds = (line) => { const deeds = splitWords(line.says).filter(({ kind }) => kind === "does").map((part) => `*${part.text}*`).join(" "); return deeds ? [{ ...line, says: deeds }] : []; };
// "You see her break her leg" and "you break your leg" name the same
// people and injury. Check which body actually receives it. In particular,
// a broken object (including the player's equipment) is not an injury.
const bodyPart = /\byour (?:(?:left|right|upper|lower|little|index|middle|ring|bare) )*(?:head|skull|scalp|face|forehead|brow|cheek|eye|nose|ear|mouth|lip|tooth|teeth|tongue|jaw|chin|neck|throat|shoulder|collarbone|chest|rib|lung|back|spine|side|flank|abdomen|stomach|hip|pelvis|arm|forearm|elbow|wrist|hand|palm|knuckle|thumb|finger|leg|thigh|knee|shin|calf|ankle|foot|feet|heel|toe|bone|muscle|tendon|skin|flesh|body|wing|paw|tail)s?\b/g;
const bodilyHarm = /\b(?:(?:break|sprain|twist|burn|scald|tear|shatter|crack)(?:s|ed|ing)?|(?:fractur|dislocat|slic|scrap|graz|bruis|pierc|bit)(?:es?|ed|ing)|(?:scratch|slash)(?:es|ed|ing)?|cut(?:s|ting)?|split(?:s|ting)?|stab(?:s|bed|bing)?|broke|tore|bit|burnt) (?:deep )?(?:(?:through|across|into|on) )?@/;
const hitsPlayer = (quote, person) => {
  let line = " " + letters(quote) + " ";
  const name = letters(person.name);
  const first = name.split(" ")[0];
  const shared = person.people.some(one => letters(one.name).split(" ")[0] === first);
  for (const alias of shared ? [name] : [name, first]) {
    if (alias) line = line.replaceAll(" " + alias + " s ", " your ").replaceAll(" " + alias + " ", " you ");
  }
  line = line.replace(bodyPart, "@");
  return bodilyHarm.test(line)
    || /@ (?:breaks|snaps|fractures|splits open|starts to bleed|begins to bleed|is (?:broken|fractured|severed|crushed|cut open) by)\b/.test(line)
    || /\b(?:wounds|injures|stabs|shoots|bites|slashes|scratches|burns|bruises|poisons) you\b|\bknocks? you (?:out cold|unconscious)\b/.test(line)
    || /\byou (?:(?:are|re|get|is) (?:badly |seriously )?(?:stabbed|shot|bitten|burned|burnt|cut|slashed|scratched|wounded|poisoned|knocked unconscious|injured by)|(?:begin|start) (?:to bleed|bleeding)|(?:injure|cut|burn|hurt) yourself)\b/.test(line)
    || /\byou (?:suffer|sustain|receive|take)(?:s|ed)? (?:a |an )?(?:(?:deep|bad|severe|minor|nasty|small|fresh) )?(?:injury|wound|fracture|sprain|concussion|bruise|cut|scratch|burn|broken|shrapnel)s?\b/.test(line);
};
// A verdict may quote a warning, a rejected draft, an earlier turn or
// even its own summary. Only new narration and performed deeds count.
const newInjury = (answer, person, entry, fresh, language) => {
  if (!(HURTS[answer.hurt] > 0)) return "";
  const quote = text(answer.injury, 220);
  if (!quote || [entry?.text, ...(entry?.lines ?? []).map(line => line.says)].some(old => old && quotedIn(quote, old))) return "";
  const english = inEnglish(language);
  if (english ? !hitsPlayer(quote, person) : answer.injured !== person.name) return "";
  const visible = fresh.flatMap(line => line.who
    ? splitWords(line.says).filter(part => part.kind === "does").map(part => part.text)
    : [line.says]);
  for (const line of visible) {
    const narration = publicText(line).replace(/“[^”]*”?|"[^"]*"?|«[^»]*»?/gu, "");
    for (const sentence of narration.match(/[^.!?。！？]+[.!?。！？]*/gu) ?? []) {
      if (!quotedIn(quote, sentence) || /[?？]/.test(sentence)) continue;
      // A fragment of "you could have broken your neck" isn't proof.
      if (english && /\b(?:not|never|no|without|nearly|almost|barely missed|would|could|might|may|will|if|unless|risk|imagine|remember|already|still|earlier|old wound|previous|yesterday|last night)\b|n['’]t\b/i.test(sentence)) continue;
      if (english && /\b(?:shot at|cut off|snaps back|cuts? your \w+ free|(?:wounds|burns|bruises|scratches) you (?:see|treat|clean|tend|carry|have))\b/i.test(sentence)) continue;
      return quote;
    }
  }
  return "";
};
// A demand in the dialogue ("I want him dismissed!") became a verdict
// against the speaker in the recap. Keep the demand and any independently
// confirmed result. Other parts of the exchange can stand on their own.
const sceneRecap = (changed, said, lines, mute) => {
  const requests = new Set();
  const evidence = fold([said, ...lines.map(line => line.says)].join("\n"))
    .replace(/\b(?:want|demand|request)(?:s|ed)? (?:\p{L}+ ){1,4}?(\p{L}{3,}ed)\b/gu, (_, result) => {
      requests.add(result);
      return "";
    });
  const pending = [...requests].filter(word => !letters(evidence).split(" ").includes(word));
  if (!pending.length && !mute.length) return changed;
  const kept = changed.split(/(?<=[.!?])\s+/u).filter(part => {
    if (animalSpeech(part, mute)) return false;
    if (!pending.length || /\b(?:not|never|nobody|no|want(?:s|ed)?|demand(?:s|ed)?|request(?:s|ed)?)\b/iu.test(part)) return true;
    const state = /\b(?:is|was|are|were|gets?|got|been)\s+(.+)/iu.exec(part);
    return !state || !letters(state[1]).split(" ").some(word => pending.includes(word));
  }).join(" ");
  if (kept || !changed) return kept;
  // A disputed summary need not erase the visible ending. The actual
  // exchange remains on the page, including each speaker's own words.
  return lines.findLast(line => !line.who && !animalSpeech(line.says, mute))?.says || "";
};
function visibleExchange(answer, person, said, entry, { voice = false, draftReply = false, absent = [], near = [], life, storyNow, mute = silentNames(person, Object.values(life?.cast ?? {}), entry) } = {}) {
  // (Not the player's own words, nor those of people they know who are not there.)
  const here = [...whoIsHere(person, entry, said, life, storyNow), ...near].map(fold);
  // (Nor what is told in the first person, which is the player's voice again: "I have work here that cannot wait.")
  const speechless = new Set(mute.map(fold));
  // (What it does names it now and then where the field did not: "The Sorting Hat speaks to the entire hall", under the headmaster's name.)
  const does = /^(The(?: \p{Lu}[\p{L}'’]*)+)(?= \p{Ll})/u.exec(text(answer?.reply?.does, 150))?.[1] ?? "";
  if (does && !fold(answer.spoken_to).includes(fold(does.split(" ").at(-1)))) answer = { ...answer, spoken_to: does };
  const draft = linesOf(answer?.reply ? { ...answer, scene: [{ who: text(answer.spoken_to, 40).replace(/^the\b/, "The"), ...answer.reply }, ...(answer.scene ?? [])] } : answer)
    .map(line => line.who ? line : { ...line, says: sceneProse(line.says, entry) })
    .filter(line => line.says)
    .filter(({ who, says }) => who || !/^I\b/.test(says))
    .flatMap(line => speechless.has(fold(line.who)) ? inDeeds(line) : [line])
    .filter(({ who }) => fold(who) !== fold(person.name));
  const exchange = sceneSpeakers(person, entry, [
    { who: "", says: sceneProse(whole(answer?.comes, 460, 540), entry) },
    ...draft,
    { who: "", says: sceneProse(whole(answer?.stand, 140, 200), entry) },
  ], { life, storyNow, here: said ? here : undefined, near, absent, said });
  if (!exchange) return null;
  const lines = exchange.slice(1, -1);
  // (Nor what the page already has, word for word, nor the player's words given back.)
  const bare = (line) => splitWords(line.says).filter(({ kind }) => kind === "says").map((part) => part.text.toLowerCase()).join(" ") || line.says.toLowerCase();
  // Without a player turn the plain-text parser can also read an existing
  // exchange. A submitted reply, by contrast, may not replay the page.
  const prior = said ? (entry?.lines ?? []).filter(line => !line.me) : [];
  const own = bare({ says: said });
  const before = new Set([...prior.filter(line => !line.who).map(bare), own]);
  const speaker = line => fold(respondingContact(person, entry, [line], line.who, { life }) || line.who);
  // (Nor the same line twice: a teacher gave his answer, and gave it again.)
  const heard = sceneWords(person, entry, said, lines, [...near, ...here], absent);
  const protectedLines = lines.filter((line) => !person.trueName || fold(line.who) !== fold(person.trueName))
    .map((line) => ({ who: line.who === NEWCOMER ? "A newcomer" : line.who, says: heard(line.says, line.who) }));
  const fresh = protectedLines.filter((line, index) => {
    const words = bare(line);
    if (words === own || protectedLines.slice(0, index).some(other => bare(other) === words && speaker(other) === speaker(line))) return false;
    if (!line.who) return !before.has(words);
    if (refusal(words) && splitWords(line.says).some(part => part.kind === "says")) return true;
    return !prior.some(other => other.who && bare(other) === words && speaker(other) === speaker(line));
  });
  // (What the page has told already is not told again, sentence for sentence.)
  const page = fold([entry?.text, ...(entry?.lines ?? []).filter((line) => !line.who).map((line) => line.says)].filter(Boolean).join(" "));
  for (const line of fresh) if (!line.who) line.says = line.says.split(/(?<=[.!?…])\s+/).filter((sentence) => sentence.length < 24 || !page.includes(fold(sentence).replace(/[.!?…\s]+$/, ""))).join(" ");
  fresh.splice(0, fresh.length, ...fresh.filter((line) => line.says));
  if (!fresh.length || (voice && !fresh.some((line) => line.who))) return null;
  const first = protectedLines.find(line => line.who);
  if (first && (voice || isSaid(said) && (draftReply || answer.stands && answer.stands !== ENDS.on))
      && !fresh.some(line => line.who === first.who)) return null;
  // (What came of it is told first, so that the next line begins there.)
  const then = heard(exchange[0].says);
  // (And not what stands there already, or what the player has just written, said over again.)
  const told = fold(`${entry?.text ?? ""} ${(entry?.lines ?? []).map((line) => line.says).join(" ")} ${said}`);
  const things = fold(then).split(/[^\p{L}]+/u).filter((word) => word.length > 4 && !fold(person.name).includes(word));
  // A short answer can reuse both people and objects. In “the examiner
  // takes the sheet” the transfer itself is the one new fact.
  const reaction = first && fold(then).startsWith(fold(first.who) + " ") && !told.includes(fold(then).replace(/[.!?…]+$/u, ""));
  const comes = then && !before.has(then.toLowerCase()) && (reaction || things.filter((word) => !told.includes(word.slice(0, 5))).length >= things.length / 2) ? then : "";
  const last = heard(exchange.at(-1).says);
  const stand = !last || before.has(last.toLowerCase()) ? "" : /[.!?…]$/.test(last) ? last : `${last}.`;
  const all = [...(comes ? [{ who: "", says: comes }] : []), ...fresh, ...(stand ? [{ who: "", says: stand }] : [])];
  if (!fitsScene(all, person, entry, { life, storyNow, near, absent, said })) return null;
  return { scene: fresh, comes, stand, all, heard, mute };
}
export const readScene = (answer, person, said, entry = null, context = {}) => {
  const { life, storyNow, language = "" } = context;
  const visible = visibleExchange(answer, person, said, entry, context);
  if (!visible) return null;
  const { all: fresh, heard, mute } = visible;
  const danger = (context.story || entry?.id?.startsWith("story-")) && immediateDanger(eventPoint(life, entry), fresh);
  const ends = danger ? "on" : Object.keys(ENDS).find((key) => ENDS[key] === answer.stands) ?? "on";
  const sum = sumNamed(said, person.money.unit);
  const injury = newInjury(answer, person, entry, fresh, language);
  const introduced = introduction(person, fresh, { life, storyNow, entry, reply: introducedIn(answer, person, fresh) });
  const contact = respondingContact(person, entry, fresh, answer.who, context);
  const who = contact || introduced?.name || "";
  const misplaced = !contact && answer.who && answer.who !== NOBODY && answer.who !== who;
  if (misplaced && ends !== "on" && isSaid(said)) return null;
  if (misplaced) answer = { ...answer, feels: "the same", wants: "", learnt: "", ask: "", changed: fresh.findLast(line => !line.who)?.says || "" };
  const proposed = heard(text(answer.concern, 180)).trim();
  const concern = person.trouble ? proposed : newConcern(proposed, { lines: fresh });
  if (person.trueName) answer = {
    ...answer,
    changed: heard(answer.changed), wants: heard(answer.wants), ask: heard(answer.ask), new_work: heard(answer.new_work),
    learnt: heard(answer.learnt) === answer.learnt ? answer.learnt : "",
  };
  return {
    ...(concern && !/^(?:unchanged|none|n\/a)[.]?$/i.test(concern) ? { concern: /^resolved[.]?$/i.test(concern) ? "resolved" : concern } : {}),
    ...(introduced ? { introduced } : {}), ...(entry?.match && ends !== "on" ? result(answer) : {}), lines: fresh, ends: ends === "on" ? "" : ends, ...(ends === "on" && answer.left === ALONE ? { alone: true } : {}), changed: text(sceneRecap(checkedRecap(sceneProse(answer.changed, entry), person, { lines: [{ me: true, who: person.name, says: said }, ...fresh] }), said, fresh, mute), 260), ...(injury ? { hurt: answer.hurt, injury } : {}), who, feels: who && answer.feels in FEELS ? answer.feels : "the same",
    ...(text(answer.new_work).length > 7 && ["well", "part"].includes(ends) ? { work: text(answer.new_work, 160), pay: answer.pay } : {}), sum, ...(sum && /pays it$/.test(answer.money ?? "") ? { money: "gives" } : sum && /given it$/.test(answer.money ?? "") ? { money: "gets" } : {}),
    ...(text(answer.learnt).length > 7 ? { learnt: text(answer.learnt, 240) } : {}), wants: who ? text(answer.wants, 200) : "", ask: ends === "on" ? spoken(answer.ask) : "", ...(ends === "on" ? { could: readCould(answer.could).map((choice) => asPublic(person, choice)) } : {}),
  };
};

/*! Open Historia — talking with somebody the player's person knows © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personTalk.test.js
//
// One request for each thing said: what goes through the other's head, whether
// they agree, the words, and what is settled by them. They are told what they
// can know and no more: their own part in this life, what anybody sees of it,
// and what the papers write. How the others feel, and what the player's person
// did without them, is left out, so that nobody lets slip what they never heard
// ("a teacher knew of a pupil's secret plan", 2026-12-23).
//
// What a talk leaves behind is worked out in runtime/person.js (withTalk).

import { contradictsHandoff, rememberedItems } from "./itemHandoffs.js";
import { deliveredNotes } from "./signedNotes.js";
import { talkRecap } from "./sceneRecaps.js";
import { studyConflict, teacherAdvice, wrongLessonDate } from "./lessonScenes.js";
import { ANIMAL_TURN, animalTurn } from "./personAnimals.js";
import { previousTalk, talkFacts, talkTiming } from "./personDeadlines.js";
import { pagesTouched } from "./personMemory.js";
import { meetingKey, meetingTold, meetingsWith, namedMeeting, weekdayAt, WEEKDAYS } from "../../runtime/week.js";
import { PARTS } from "../../runtime/lifeClock.js";
import { invitationVenue, pendingInvitation } from "../../runtime/invitations.js";
import { publicRecord, publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { talkSetting, wrongInvitation } from "./personContact.js";
import { conditionGuide, conditionHistory, conditionProblem } from "../../runtime/storyConditions.js";
import { discoveryFor } from "../../runtime/storyAudience.js";
import { outcomeSecret, revisitProblem } from "../../runtime/storyOutcomes.js";
import { fitsCastSpeech } from "./castSpeech.js";
import { asCalled, asPublic, confidences, isFamily, knowsTrueName, loreTold } from "../../runtime/lore.js";
import { FEELS, NEW_PAY, REPLY_LENGTH, addressFor, healthWord, lastingTold, pageTold, pricesTold, splitWords, sumNamed, timesTold, toTell, voiceTold, wasThere, wordsAsRead } from "../../runtime/person.js";
import { isLost } from "../../runtime/lifeWorld.js";
import { addGameDays, compareGameDates } from "../../runtime/gameDates.js";
import { todayForTalk } from "./personDates.js";
import { describeSkills } from "../../runtime/skills.js";
import { learntField } from "./personLore.js";
import { dayName, inLanguage, pick, publishedByDay, record, text, words, worldLine } from "./personRequest.js";
import { sceneLocation } from "./personSetting.js";
import { reactionsTo } from "./personPresence.js";

export const PERSON_TALK_TASK = "personTalk";
export const PERSON_LINES_TASK = "personLines";

export const TALK_CONTEXT_LINES = 24;
const DAYS_AHEAD = 10;
const NO_DAY = "no day was named";
const OFFER = Object.freeze({
  none: "no definite proposal or acceptance from the player",
  proposed: "the player proposed a specific time",
  accepted: "the player accepted a time offered earlier",
});
const ANSWERS = Object.freeze(["was not asked for anything", "says yes", "says yes on a condition", "will think about it", "says no"]);
// What a talk has settled, asked by itself: "Saturday is fine" was a yes with a
// condition to the 9B, and the meeting was lost (2026-12-23).
const SETTLED = Object.freeze({
  nothing: "nothing is settled yet", day: "they will meet or do something on a day both named", deed: "one of them will do or bring something",
  weekly: "they agree to meet every week or change their weekly meeting", end: "they agree to end a weekly meeting",
});
// How warm somebody is, by what they feel: without it a wife haggled over a gift.
const WARMTH = [[15, "You would rather not talk to them at all."], [35, "You are short with them, and give nothing away."], [55, "You are fair and a little careful, as with anybody."], [75, "You like them and are glad to help where it costs you little."], [101, "You love them: you listen first, you give without counting, and you are honest even when it hurts."]];

// So many of the last pages with somebody are before them when they talk.
export const PAGES_LATELY = 3;
const loreShared = (person, one, shared) => [
  // (Only what was written down as seen by strangers: what the player wrote of themselves is theirs.)
  person.seems && !isFamily(one) ? `As people see ${person.name}: ${person.seems}` : "",
  knowsTrueName(person, one) ? `You know that the real name of ${person.name} is ${person.trueName}. Before others you say ${person.name}.` : "",
  shared.length ? `[What you know of the story behind ${person.name}]\n${shared.map((passage) => `- ${passage.known === "all" ? "" : passage.quiet ? `(a secret: ${passage.from || "somebody"} told you of it, and ${person.name} does not know that you know) ` : "(a secret you share) "}${passage.text}`).join("\n")}\n${shared.some((passage) => passage.known !== "all") ? `A secret you speak of with ${person.name} alone, plainly, as somebody who was there or was told.` : ""}` : "",
].filter(Boolean).join("\n");
const list = (value) => (Array.isArray(value) ? value : []);

// Build this before looking up older pages, so the drafts, reminders,
// vote and final reading all have the same evidence. Never write this
// view back over the player's complete diary.
export function conversationView(person, who, { life, storyNow, date } = {}) {
  const allowed = entry => publicRecord(entry) && (!date || !entry.date || compareGameDates(entry.date, date) <= 0);
  const contact = person.people.find(one => one.name === who);
  if (!contact) return person;
  const { diary, ...speaker } = conditionHistory(life, storyNow, date, { ...contact, diary: list(person.diary) });
  speaker.talk = list(speaker.talk).filter(allowed);
  if (!allowed(speaker.moment)) delete speaker.moment;
  return {
    ...person, people: person.people.map(one => one === contact ? speaker : one),
    diary: diary.filter(entry => allowed(entry) && list(entry.lines).every(publicRecord)
      && !list(entry.unanswered).some(name => name.toLowerCase() === who.toLowerCase())),
  };
}
const daysAhead = (date) => new Map(Array.from({ length: DAYS_AHEAD }, (_, index) => addGameDays(date, index)).filter(Boolean).map((day, index) => [index === 0 ? `today, ${dayName(day)}` : dayName(day), day]));

// What this one knows of the other: what they lived through together, and what anybody sees.
// Old pages can contain the narrator's private knowledge. A recollection
// only includes the name this particular speaker knows.
const rememberedBy = (person, one, words) => knowsTrueName(person, one) ? words : asPublic(person, words);
// Keep the speakers attached when a page paraphrases an old conversation.
// Consult only this contact's existing log, outside the current chat window.
// Do this after retrieval so that other conversations never enter the index.
export const scenesForTalk = (person, who, found) => {
  const one = person.people.find(entry => entry.name === who);
  if (!one || one.animal || !found.length) return [];
  const past = one.talk.slice(0, -TALK_CONTEXT_LINES);
  const used = new Set();
  return found.map(page => {
    const day = person.diary.find(entry => entry.id === page.id)?.date;
    if (!day || used.has(day)) return page.told;
    used.add(day);
    const lines = past.filter(line => visibleRecord(line) && line.date === day).flatMap(line => {
      const spoken = splitWords(line.text).filter(part => part.kind === "says").map(part => part.text).join(" ");
      if (!spoken || spoken.length > 240) return [];
      const [by, to] = line.me ? [person.name, who] : [who, person.name];
      return [`${by} told ${to}: “${spoken}”`];
    }).slice(-4);
    return lines.length ? [page.told, `[Their actual words on ${day}]`, ...lines].join("\n") : page.told;
  });
};

// These pages passed the diary's witness check. The writer and both
// rankings must see the same account, with the same names redacted.
export const sharedScene = (person, one, recalled) => {
  if (!one || one.animal || !recalled?.length) return "";
  return [
    `[Past scenes shared by ${person.name} and ${one.name}. In the narration “you” means ${person.name}. In quoted speech “I” belongs to the speaker.]`,
    ...recalled.map(page => `- Comes back to ${one.name} now, from long ago: ${rememberedBy(person, one, page)}`),
    "Keep each event on its date. Later corrections and current arrangements still stand.",
  ].join("\n");
};
// (`recalled`: the older pages lived with them that what is said now has to do with, personMemory.js.)
// Use the same recent pages for writing and judging. A conversation
// about an incident is not proof that the speaker witnessed it.
export const recentScenes = (person, one, date, most = PAGES_LATELY) => {
  if (!one || one.animal) return "";
  const pages = person.diary.filter(entry => (entry.text || entry.lines) &&
    (!date || !entry.date || compareGameDates(entry.date, date) <= 0) && wasThere(entry, one.name, person)).slice(-most);
  if (!pages.length) return "";
  return [
    `[Recent scenes with ${one.name}, oldest first. In the narration “you” means ${person.name}.]`,
    ...pages.map((entry, index) => `- ${entry.date}: ${rememberedBy(person, one, pageTold(entry, index === pages.length - 1 ? 1200 : 700))}`),
  ].join("\n");
};

// One alternative gets the dated evidence beside the latest question.
// The player's own words and the saved conversation stay unchanged.
export const withSceneReminder = (request, scene) => {
  if (!scene || !request.turns.at(-1)?.me) return request;
  const last = request.turns.at(-1);
  const reminder = `${scene}\n[Only if asked about the past, answer from the relevant scene above. State what actually happened there. If the detail is missing, say you do not know. Do not invent another incident.]\n`;
  return { ...request, turns: [...request.turns.slice(0, -1), { ...last, text: reminder + last.text }] };
};

// A time named by a speaker is still an offer until the other person
// agrees. Keep the original date even when they answer on a later day.
const arrangements = (person, one, date) => {
  const describe = item => asPublic(person, [
    item.day && dayName(item.day), item.part, item.time, item.where, item.others && "with " + item.others, item.text,
  ].filter(Boolean).map(value => publicText(value)).join(" · "));
  const pending = pendingInvitation(person, one.name, date);
  const agreed = person.agreed.filter(item => visibleRecord(item) && !item.broken && item.who === one.name
    && (!date || ((!item.day || compareGameDates(item.day, date) >= 0) && (!item.date || compareGameDates(item.date, date) <= 0))));
  return [
    ...agreed.map(item => "- Agreed with " + one.name + ": " + describe(item)),
    pending && "- Invitation from " + one.name + " awaiting the player's answer: " + describe(pending),
    (pending || agreed.length) && "Keep the original time, venue and company. Answer the latest question directly. A reminder is not a new invitation. Never accept for someone else.",
  ].filter(Boolean).join("\n");
};

const whatTheyKnow = (person, one, recalled = [], date = "", recent = true) => [
  `[What ${one.name} knows of ${person.name}]`,
  [person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", person.term ? `Term address: ${person.term.lives || person.term.town}` : person.lives ? `Home: ${person.lives}` : "", healthWord(person.health) === "well" ? "" : `Looks ${healthWord(person.health)}.`].filter(Boolean).join(" "),
  // (What anybody sees of them: what they have hardly begun to learn, nobody.)
  ...describeSkills(person.skills.map((skill) => ({ ...skill, practice: "", talent: "" })), { least: 30 }),
  one.lasting?.length ? `- Never forgotten: ${lastingTold(one)}` : "",
  visibleRecord(one.moment) ? `- Between you and ${person.name} on ${one.moment.date} (the page calls ${person.name} "you"): ${one.moment.kind}. ${rememberedBy(person, one, one.moment.text)}` : "",
  sharedScene(person, one, recalled),
  ...rememberedItems(person, one, date),
  deliveredNotes(person, one.name, date),
  recent ? recentScenes(person, one, date) : "",
  ...talkFacts(person, one, date).map((line) => `- In ${person.name}’s notes (“you” means ${person.name}): ${line}`),
  arrangements(person, one, date),
  ...meetingsWith(person, one.name).map((hour) => `- Current agreement (supersedes older plans): ${meetingTold(hour)}`),
].filter(Boolean).join("\n");

// Day by day: without its date, "let us go to the firm right now" of a week ago was the last thing said, and a
// mother asked how she was went on from there.
const conversation = (person, one, said = "", date = "") => {
  const lines = one.talk.slice(-TALK_CONTEXT_LINES).filter(visibleRecord);
  const told = (line) => (line.me ? wordsAsRead(line.text, person.name) : `${one.name}: ${text(line.text, 500)}`);
  const before = lines.filter((line) => date && line.date && line.date !== date);
  const now = [...lines.filter((line) => !before.includes(line)).map(told), ...(said ? [wordsAsRead(said, person.name)] : [])];
  if (!before.length) return now.join("\n");
  const days = [...new Set(before.map((line) => line.date))].slice(-2);
  return `${days.map((day) => `[They talked on ${dayName(day)}. That is over. Keep unfinished promises. An old deadline does not renew itself.]\n${before.filter((line) => line.date === day).slice(-4).map(told).join("\n")}`).join("\n\n")}\n\n[Now, ${dayName(date)}, they meet again]\n${now.join("\n")}`;
};

// Headlines alone can miss a just-published change, especially when the
// speaker has been away. Read only public copy that reached this game's
// event log, never the private outcome or the rest of the preset calendar.
export const publishedForTalk = (person, who, { life, date, storyNow, events } = {}) => {
  if (!life || !date) return "";
  const since = addGameDays(date, -6);
  const printed = new Set(list(life.story).filter(publicRecord).map(point => text(publicText(point.public), 4096)).filter(Boolean));
  const reports = publishedByDay(events, date, storyNow).filter(event => publicRecord(event) && event.source === "scenario"
    && compareGameDates(event.date, since) >= 0 && printed.has(text(publicText(event.description), 4096))
    && !outcomeSecret(life, event.description)).slice(-2);
  if (!reports.length) return "";
  const one = { name: who };
  const back = isLost(life, person, one, addGameDays(date, -1), storyNow) && !isLost(life, person, one, date, storyNow);
  return [
    back ? `Today is the first day ${who} is available again after an absence. Do not invent an ordinary day or claim to have seen what happened while away.` : "",
    "Recent public announcements. Answer personally in two or three short sentences. Where relevant, use one concrete fact. Do not recite a bulletin, claim you witnessed it, or introduce later headlines or events from outside this game.",
    ...reports.map(event => `- ${event.date}: ${text(publicText(event.description), 480)}`),
  ].filter(Boolean).join("\n");
};

// The papers are laid before somebody only where the talk is about what they write: with the headlines of the
// day in his hand, a landlord explained the rent by a Chinese blockade.
const spokenOf = (papers, one, said) => {
  const spoken = new Set(`${one.talk.filter((line) => line.me).slice(-2).map((line) => line.text).join(" ")} ${said}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3));
  return /\b(?:news|papers?|headlines?)\b/i.test(said) ? papers.slice(-3) : papers.filter((title) => title.toLowerCase().split(/[^\p{L}\p{N}]+/u).some((word) => word.length > 3 && spoken.has(word))).slice(-3);
};
const TAKEN = Object.freeze({ none: "nobody offered them work, or it is they who have work to give", open: "it was offered, and they have asked about it or not said yes", yes: "they have said yes to it in their own words, instead of the work they have", beside: "they have said yes to it in their own words, beside the work they have" });
const WANTS = Object.freeze({ same: "it is still what they wanted before", other: "they have had it, or it has come to nothing: they want something else now" });

// What the speaker can share. Telling a speaker to withhold a private
// price still gave away both the supplier and an approximate amount.
const ownLife = (person, one, reveals) => {
  const news = (one.own ?? []).filter(entry => visibleRecord(entry) && !reveals(entry.text)).slice(-3);
  const shared = [...person.people, ...list(person.archive)].filter(visibleRecord).flatMap(other =>
    list(other.own).filter(entry => visibleRecord(entry) && visibleRecord(entry.together) && entry.together.with === one.name && !reveals(entry.together.text)))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(-3);
  if (!news.length && !shared.length) return "";
  return [
    `[Your own life, apart from ${person.name}]`, visibleRecord(one.matter) && one.matter.text && !reveals(one.matter.text) ? `What it is about: ${one.matter.text}` : "",
    ...news.map(entry => `- ${entry.date}: ${entry.text} (${entry.known ? `${person.name} knows` : `${person.name} does not know yet: tell it when there is room for it`})`),
    ...shared.map(entry => `- ${entry.date}: ${entry.together.text} (you took part in this, tell your side when asked)`),
  ].filter(Boolean).join("\n");
};
const inConfidence = personal => [
  "Keep other people's confidences, even with someone you love. You can say you gave your word without naming anyone, hinting at the trouble or repeating it in a denial. Speak freely about what they gave you permission to share.",
  personal ? `[What you know and keep to yourself. Do not say it or hint at it, even if asked.]\n${personal}` : "",
].filter(Boolean).join("\n");
const TOLD_NOTHING = "nothing of it";
const SHOWN = Object.freeze({ no: "no, not a word of it", yes: "yes, in these very words" });

export const buildTalkRequest = (person, who, said, { life, storyNow, country = "", date = "", facts = "", rules = "", language = "", papers = [], published = "", recalled = [], note = "", keeps = "", letters = "", shared = [], replied = "" } = {}) => {
  person = conversationView(person, who, { life, storyNow, date });
  const one = person.people.find(entry => entry.name === who);
  const { remote, guide, letters: mail } = talkSetting(person, one, { life, date, storyNow, letters });
  if (one.animal) return {
    tool: { name: "submit_reply", description: "The animal’s reaction.", schema: record({
      ...(replied ? {} : { says: words(3, 242, ANIMAL_TURN) }),
      feels: pick(Object.keys(FEELS), "How much more or less at ease is the animal with this person now?"),
      remembers: words(0, 160, "Only an action or sensation the animal experienced. No words, intentions or plans."),
    }) },
    systemPrompt: [one.name + ", " + one.is + ", is an animal. " + (replied ? "Read only the behaviour shown." : ANIMAL_TURN), remote ? "" : sceneLocation(person), inLanguage(language)].filter(Boolean).join("\n"),
    userMessage: person.name + ": " + wordsAsRead(said, person.name) + (replied ? "\n" + who + ": " + replied : ""),
  };
  const days = daysAhead(date);
  const meetings = meetingsWith(person, who);
  const named = talkedSum(person, one, said);
  const news = spokenOf(papers, one, said);
  const { personal } = confidences(person, who);
  const { reveals } = confidences(person, who, keeps, "", { said, published });
  const untold = toTell(one).filter(entry => !reveals(entry.text));
  return {
    tool: {
      name: "submit_reply", description: `What ${one.name} answers.`,
      schema: record({
        // (Told to explain, a landlord said three times that he would once his offer was accepted: the answer comes first, by itself.)
        ...(replied ? {} : {
        asked: words(0, 140, `What ${person.name} has just asked or not understood, in a few words. Empty if nothing.`),
        fact: words(0, 260, `The plain answer to that, as ${one.name} knows it, with its details: what it is, where, when, how much by the prices above. Settled now where nothing is written. Empty only if nothing was asked.`),
        thinks: words(10, 220, `What goes through the head of ${one.name}, in one sentence. Nobody hears it.`),
        }),
        answer: pick(ANSWERS, `What ${one.name} makes of what was just asked or offered.`),
        ...(replied ? {} : { says: words(8, REPLY_LENGTH, `The words of ${one.name}, as people talk: one to four sentences, "I" and "you", no quotation marks. Whatever was asked is answered in them, with the fact above, before anything else is said. What ${one.name} does with it, if anything, stands between asterisks: *opens the link and reads*.`) }),
        ...(untold.length ? { told: pick([TOLD_NOTHING, ...untold.map((entry) => entry.text)], `Which of what is new in the life of ${one.name} was told in these very words.`) } : {}),
        feels: pick(Object.keys(FEELS), `How ${one.name} feels about ${person.name} after these last words. Ordinary words, a question and a misunderstanding change nothing.`),
        remembers: words(10, 170, `What ${one.name} will remember of this whole talk, in one sentence.`),
        ...learntField(person, one.name),
        ...(shared.some((passage) => passage.quiet) ? { shows: pick(Object.values(SHOWN), `Whether ${one.name} has let ${person.name} see that they know what they were told behind the back of ${person.name}.`) } : {}),
        // (Written anew after every line, a landlord's wish became that he stop asking.)
        still: pick(Object.values(WANTS), `What ${one.name} wants of ${person.name} in life, apart from how this talk goes.`),
        wants: words(0, 160, `Only if it is something else now: what ${one.name} wants of ${person.name} from now on, in one line. Else empty.`),
        commitment: pick(Object.values(OFFER), `Read ${person.name}'s own last words. Asking when, expressing interest or receiving an invitation in the reply is no agreement to meet.`),
        whenOffered: words(0, 90, `For a one-off date, quote the proposed timing from ${person.name}'s last words or from the earlier offer they now accept. Never from ${one.name}'s new reply. Otherwise empty.`),
        settled: pick(Object.values(SETTLED), "What both agree to NOW. A day is once only. Every week takes precedence over a single day or deed. A clear new weekly day accepted with a qualification still counts. A definite cancellation ends the named meeting. A question, reminder, refusal or undecided proposal alone changes nothing."),
        ...(meetings.length ? { which: pick(["none", ...meetings.map((one) => one.meeting)], "Which existing weekly agreement changes or ends? None for a new one.") } : {}),
        meeting: words(0, 80, "Copy the chosen title of a weekly meeting exactly. Leave the venue and time in their own fields. A move keeps the title unless they explicitly rename it. For an unnamed meeting use a short activity. Otherwise empty."),
        activity: words(0, 120, "What they do at that weekly meeting and any exact hour agreed. Leave out its name, weekday and place. Empty if unchanged or unspecified."),
        weekday: pick(["none", ...WEEKDAYS], "The NEW weekday of a weekly meeting. Otherwise none."),
        part: pick(["none", ...PARTS], "Time of the weekly meeting if stated."),
        where: words(0, 90, "The physical venue of the weekly meeting. Never put the name of the event here. Empty if unspecified or unchanged."),
        others: words(0, 100, `Who else attends besides ${person.name} and ${who}. Empty unless named.`),
        agreed: words(0, 180, `That, in one sentence, with names and not "we": who does what, or where they meet. Empty when nothing is settled.`),
        work: pick(Object.values(TAKEN), `Whether ${one.name} has offered work to ${person.name}, and what ${person.name} has said to it.`),
        new_work: words(0, 130, `Only if ${one.name} has now given ${person.name} work, or found it for them, for certain: the work, in one line. Else empty.`), pay: pick(Object.keys(NEW_PAY), "The pay for it, beside what is usual in the country."),
        day: pick([NO_DAY, ...days.keys()], "Which date, for a one-time agreement only."),
        ...(named ? { money: pick(["nothing changes hands now", `${person.name} hands it to ${one.name} now`, `${one.name} hands it to ${person.name} now`], "The sum of money they speak of.") } : {}),
      }),
    },
    systemPrompt: [
      `You are ${one.name} in a life-simulation game, talking with ${person.name}. To ${person.name} you are: ${one.is}. A player speaks for ${person.name}; you are yourself.${one.manner ? ` How you are: ${one.manner.replace(/[.\s]*$/, ".")} It shows in every answer, also with those you like.` : ""}${voiceTold(one, person.name)}`,
      worldLine({ person, remote, country, date, facts, rules }), reactionsTo(person),
      discoveryFor(person, who, { life, storyNow, date, published, said }).guide,
      conditionGuide(life, storyNow, date, said, who), teacherAdvice(life, person, date, said, who), guide, mail ? "Keep the exchange in short letters, " + text(mail, 80) + "." : "",
      note ? `[Who you are]\n${note}` : "",
      inConfidence(personal),
      WARMTH.find(([most]) => one.feels < most)[1],
      whatTheyKnow(person, one, recalled, date), talkTiming(person, one, date), todayForTalk(person, one, { life, date }),
      // (`shared`: the passages of the story behind them that this one knows, runtime/lore.js. Of others that there are any, nothing.)
      loreShared(person, one, shared),
      // (Said first of all, a mother answered what she was cooking with the work he should go to.)
      one.wants ? `At the back of your mind, where "him", "her" and "them" are ${person.name}: ${one.wants} You have a day of your own beside it, and come to it in your own way when the talk does, never in these words and not in answer to something else.` : "",
      ownLife(person, one, reveals),
      timesTold(person) ? `[What everybody there lives with, you too]\n${timesTold(person)}\nYou know it as one knows the weather: from your own shopping, work and street. It comes up where it touches what is spoken of or what you do today, with a thing you have seen yourself, and not in every answer.` : "",
      describeSkills(one.skills).length ? `[What you are good at, and bad at]\n${describeSkills(one.skills).join("\n")}` : "",
      news.length ? `[In the papers]\n${news.map((title) => `- ${text(title, 140)}`).join("\n")}` : "",
      published,
      `[What things cost here]\n${pricesTold(person.money)}`,
      remote ? "Only information actually communicated reaches you." : `What stands in square brackets has really happened, here and before your eyes: what you were shown you have seen, opened and read with all it holds, what you were given you have. Say what you make of it. Never ask again for what you were given, and do not doubt it for the sake of doubting. What ${person.name} says of their work and skills is true, and shows in what you see.`,
      `Answer what was just said, as this one person would, with your own humour and temper. Say yes to what you would say yes to and no to what you would not; be hurt, tease, change the subject or end the talk as it comes. Small things are given freely; what is dear is not given only because it is asked. Of ${person.name} you know only what is written here. Of your own home, work, offers and plans you know everything: asked about them, tell it plainly, and where nothing is written, settle an ordinary detail yourself (what, where, when, how much, by the prices above) and stay with it. Whoever does not understand is not refusing: explain it in other words. Do not say again what was said already, and do not talk of prices and hard times unless ${person.name} does.`,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `${conversation(person, one, said, date)}\n\n(In the last line "I" is ${person.name} and "you" is ${one.name}.) ${replied ? `And this is what ${one.name} has answered:\n${one.name}: ${replied}\n\nWhat has been said and settled by these last words, and by nothing else?` : `What does ${one.name} answer?`}`,
  };
};

// What they say, by itself and in plain words, as in any talk: the turns are the talk so far. What it settles is read from it afterwards
// (buildTalkRequest `said`). (Asked for in a form between "what goes through their head" and "which work was offered", a flatmate who had
// been cooked a dinner said: "It was acceptable.")
export const buildSaidRequest = (person, who, said, { life, storyNow, country = "", date = "", facts = "", rules = "", language = "", papers = [], published = "", recalled = [], note = "", keeps = "", letters = "", shared = [], roll = 0.5 } = {}) => {
  person = conversationView(person, who, { life, storyNow, date });
  const one = person.people.find(entry => entry.name === who);
  const { remote, guide, letters: mail } = talkSetting(person, one, { life, date, storyNow, letters });
  if (one.animal) return {
    systemPrompt: [`This is a life game: a player speaks for ${person.name}. You are an animal: you cannot speak. As ${one.name}, ${one.is}, react to the latest action or sound.`,
      one.manner, remote ? "" : sceneLocation(person), ANIMAL_TURN, inLanguage(language)].filter(Boolean).join("\n"),
    turns: [...one.talk.slice(-4).filter(line => line.me || animalTurn(line.text)).map(line => ({ me: line.me, text: line.text })),
      { me: true, text: wordsAsRead(said, person.name) }],
  };
  const { personal } = confidences(person, who);
  const { reveals } = confidences(person, who, keeps, "", { said, published });
  const call = addressFor(one, person.name);
  const news = spokenOf(papers, one, said);
  // Identify a question about somebody else's recent scene without
  // supplying its title, participants or contents to the speaker.
  const related = pagesTouched(person, said);
  const absent = related.length && !related.some(page =>
    person.diary.some(entry => entry.id === page.id && wasThere(entry, who, person)));
  const lines = one.talk.slice(-TALK_CONTEXT_LINES).filter(visibleRecord);
  const today = todayForTalk(person, one, { life, date });
  const earlier = previousTalk(lines, one, person.name, date);
  const turns = earlier ? [{ me: true, text: earlier }] : [];
  let lastDate = earlier ? lines.find((line) => line.date && line.date !== date)?.date : "";
  for (const line of lines) {
    if (earlier && line.date && line.date !== date) continue;
    const prefix = line.date && line.date !== lastDate && (lastDate || line.date !== date)
      ? `[${line.date === date ? "Today, " : ""}${dayName(line.date)}] ` : "";
    turns.push({ me: line.me, text: prefix + (line.me ? wordsAsRead(line.text, person.name) : asPlayed(line.text)) });
    lastDate = line.date;
  }
  return {
    systemPrompt: [
      `You are ${one.name}, and are talking with ${person.name}, whom you call "${call}". To them you are: ${one.is}. This is a life game: a player speaks for ${person.name}, and you are yourself, a whole person with a day of your own.`,
      one.portrait || one.manner ? `[Who you are]\n${one.portrait || one.manner}` : "", note ? `[And in these days]\n${note}` : "",
      one.voice?.way ? `You talk so: ${one.voice.way}` : "",
      worldLine({ person, remote, country, date, facts, rules }), reactionsTo(person),
      discoveryFor(person, who, { life, storyNow, date, published, said }).guide,
      conditionGuide(life, storyNow, date, said, who), teacherAdvice(life, person, date, said, who), guide, mail ? "Keep the exchange in short letters, " + text(mail, 80) + "." : remote && one.away ? "You live in another town. Use the phone or another means of communication available here." : "",
      inConfidence(personal),
      WARMTH.find(([most]) => one.feels < most)[1], visibleRecord(one.why) && one.why.text && !reveals(one.why.text) ? `Lately: ${one.why.text}` : "",
      whatTheyKnow(person, one, [], date, false), talkTiming(person, one, date), loreShared(person, one, shared),
      one.wants ? `At the back of your mind, where "him", "her" and "them" are ${person.name}: ${one.wants} You do not say it in these words.` : "",
      ownLife(person, one, reveals),
      // (With it before them every time, everybody spoke of prices in every second line.)
      timesTold(person) && roll < 0.15 ? `[What everybody there lives with, you too: as one knows the weather]\n${timesTold(person, { signs: 1 })}` : "",
      news.length ? `[In the papers]\n${news.map((title) => `- ${text(title, 140)}`).join("\n")}` : "",
      `Prices, if it comes to them: ${pricesTold(person.money)}`,
      `Talk as people talk who know each other: two to five short sentences. First answer what was said, each thing of it, as one who was there where you were. Then give them something they did not have before, in your own way: what has just happened to you, what you think of somebody you both know, a small thing you remember of them, a tease, a plan with a day, a question back. “I'm fine” or “It is good” is never all you say to somebody you like. Be hurt, stubborn or silent where you would be. Never sum up, never lecture, never speak of hard times, money or the city in general. Not everything you are shows in every answer: a habit of yours comes up now and then, and is no answer. ${remote ? "Give only the words you communicate. No physical gestures or things handed across." : `What you do is between asterisks and short: *hands you the salt*. All the rest is only what leaves your mouth, as in a play: you do not tell of yourself, and there is no “I say”, “I pause” or “I lean forward”. What stands in brackets in what ${person.name} says has really happened before your eyes.`} You can choose small details of your own routine. When asked what happened, say only what you saw or were told here. If you have no evidence, say you don’t know and offer to find out. Never invent a visit, a witness, a cause or a date to fill a gap. Do not speak for ${person.name}, and use no quotation marks.`,
      recentScenes(person, one, date),
      sharedScene(person, one, recalled),
      published,
      "If asked what you personally saw, use a concrete detail from a scene you took part in. For the last time, use the latest such scene in that place. Never turn gossip, an old claim or your knowledge of the setting into an eyewitness account. If none fits, admit you are unsure.",
      recalled.length ? `When asked about the past, answer each part from the matching scene before adding anything. Use the actual names and details. Speak as ${who}: “I” for what ${who} did or promised, “you” for what ${person.name} did or promised. Keep each promise with its maker. If a detail is missing, say you cannot remember it.` : "",
      absent ? "You were not there with the player for that. Unless your own notes above give you first-hand knowledge, you have none. Say so briefly. You can offer to ask. Give no invented observations or details." : "",
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    turns: [...turns, { me: true, text: `${today ? `${today}\n` : ""}${date && lastDate && lastDate !== date ? `[Today, ${dayName(date)}] ` : ""}${wordsAsRead(said, person.name)}` }],
  };
};
// (Its words between quotation marks all the same, now and then: between asterisks is what is done, and the rest is said.)
// Told as a novel tells it, by an "I" who says and leans forward: it is asked for once more (gameplay.js), and `PLAY` says what was wrong.
const TOLD = /(?:^|[.,!?…”"*]\s*)I (?:say|said|reply|replied|ask|asked|answer|add|pause|paused|lean|leaned|look up|sigh|sighed|smile|smiled|nod|nodded|tap|tapped|laugh|laughed|push|pushed|adjust|adjusted)(?=\s*[,.:;]|\s+(?:my|the|with|forward|back|softly|quietly|slowly|before)\b)/;
export const isNovel = (answer) => { const said = String(answer ?? ""); return TOLD.test(said) || (said.match(/["“”]/g) ?? []).length > 3 || (/^\s*\*[^*]{90,}\*/.test(said)); };
export const PLAY = "Only what leaves your mouth, as an actor speaks it, with at most one short deed between asterisks. No quotation marks, no “I say”.";
// (Now and then as a novel tells it: I laughed until I cried. "Badly? You spun so fast …" Then what stands outside the marks is what is done.)
// (Or the other way round, what is said between the asterisks and the telling outside: *Filch is a nuisance,* I say, my voice tight. Then the
// telling goes.)
const turnedRound = (answer) => {
  const parts = answer.split("*");
  const [outside, inside] = [parts.filter((_, index) => index % 2 === 0).join(" "), parts.filter((_, index) => index % 2)];
  return parts.length > 2 && inside.join("").length > 40 && /\bI \p{Ll}+/u.test(outside) && TOLD.test(outside.replace(/“[^”]*”|"[^"]*"/gu, "")) && !/^\s*(?:\p{Ll})/u.test(inside.find((part) => part.trim()) ?? "")
    ? inside.map((part) => part.trim().replace(/,$/, ".")).filter(Boolean).join(" ") : "";
};
const asPlayed = (answer) => turnedRound(answer) || (/[*]/.test(answer) || (answer.match(/["“”]/g) ?? []).length < 3 ? answer : answer.split(/["“”]/).map((part, index) => (index % 2 || !part.trim() ? part : /\p{L}/u.test(part) ? ` *${part.trim()}* ` : part)).join("").replace(/\s+/g, " ").trim());
export const readSaid = (answer, person, who, date = "") => {
  const one = person?.people?.find(one => one.name === who);
  if (one?.animal) return animalTurn(answer);
  const words = plain(asPlayed(String(answer ?? "")).replace(/\*I (?=\p{Ll})/gu, "*").replace(/^\s*\[[^\]]{3,40}\]\s*/, "").replace(/(^|\*\s*)["“]|["”](?=\s*(?:\*|$))/g, "$1"), who);
  return one && contradictsHandoff(person, one, date, words) ? "" : words;
};

// The sum the last words are about: the one just named, else the one the other named before.
export const talkedSum = (person, one, said) => sumNamed(said, person.money.unit) || sumNamed([...list(one?.talk)].reverse().find((line) => !line.me)?.text ?? "", person.money.unit);

const completeReply = (line) => {
  if (line.length <= REPLY_LENGTH) return line;
  const head = line.slice(0, REPLY_LENGTH);
  const last = head.match(/^.*[.!?…。！？؟।](?:["”»*])?(?=\s|$)/u)?.[0];
  if (last && last.length >= REPLY_LENGTH / 2) return last;
  return head.replace(/\s+\S*$/u, "").replace(/[\uD800-\uDBFF]$/u, "").trimEnd();
};
const plain = (value, name) => completeReply(text(value, Infinity).replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*`, "i"), "").replace(/^["“”«]+|["“”»]+$/g, "").trim());

// Sometimes a qualified acceptance is followed by an empty calendar
// form. Check only the two lines they actually exchanged. An alternative
// time or a choice of days still needs the other person's answer.
const TOGETHER = "keeps that day and time, even if something else is required";
// Whether the player has just given up a weekly meeting: their own words say so, and nobody has to agree to it. Asked before the other has
// answered, and of nothing else. (Read off the whole talk, it went by the answer: "I don't remember agreeing to cancel", said a flatmate, and
// the game night stood in the calendar for good.)
const GIVES_UP = "gives it up for good and will not come any more";
const MEANS = Object.freeze([GIVES_UP, "cannot come one time only", "wants another day, hour or place for it", "asks or wonders about it, and nothing is decided", "speaks of something else"]);
export const buildStopsRequest = (person, who, said, { language = "" } = {}) => {
  const meetings = meetingsWith(person, who);
  return meetings.length ? {
    tool: { name: "submit_stops", description: "What the speaker means.", schema: record({
      about: pick(["none of them", ...meetings.map((one) => one.meeting)], "Which of the weekly meetings the words are about, also where it is not named."),
      means: pick(MEANS, `What ${person.name} says of it in these words, taken as they stand.`),
    }) },
    systemPrompt: [`${person.name} says something to ${who}. They have this every week:\n${meetings.map((one) => `- ${meetingTold(one)}`).join("\n")}`, inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: `${person.name}: ${said}`,
  } : null;
};
export const readStops = (answer, person, who) => (answer?.means === GIVES_UP ? meetingsWith(person, who).find((one) => one.meeting === answer.about)?.meeting ?? "" : "");
export const stopsTold = (person, meeting) => (meeting ? `[It has just happened]\nWith these last words ${person.name} has given up “${meeting}”, for good, and it is over. That is for ${person.name} to say. You may be hurt, relieved, or make a joke of it; you do not say that it goes on.` : "");

export const checkQualifiedWeek = async (answer, request, { person, who, said, replied, language }, ask) => {
  if (answer?.answer !== "says yes on a condition") return answer;
  // A single date with a name and a weekly weekday but no actual
  // calendar date uses the explicit weekly fields. A real date wins.
  const conflict = answer.settled === SETTLED.day && answer.meeting && WEEKDAYS.includes(answer.weekday)
    && answer.day === NO_DAY;
  if (conflict) return { ...answer, settled: SETTLED.weekly };
  if (answer.settled !== SETTLED.nothing) return answer;
  const fields = request.tool.schema.properties;
  const hours = meetingsWith(person, who);
  const result = await ask({
    tool: { name: "check_week", description: "Did they settle on a weekly meeting?", schema: record({
      proposed: words(0, 120, "Quote the proposed weekly day and time from the first speaker, or leave empty."),
      weekday: pick(["none", ...WEEKDAYS], "Which day of the week does the first speaker propose? None unless weekly."),
      accepted: words(0, 160, "Quote the reply on availability exactly, including a condition or different time if any."),
      decision: pick(["no weekly proposal, refusal, reminder or no decision", "asks for a different day or time", TOGETHER], "Compare the proposed schedule with the reply. A condition unrelated to scheduling leaves the proposed time intact."),
      ...Object.fromEntries(["which", "meeting", "part", "where", "activity", "others"].filter((key) => fields[key]).map((key) => [key, fields[key]])),
    }) },
    systemPrompt: [
      "Read the first speaker’s proposal and the reply. Decide whether the time itself was accepted, even conditionally. For example, ‘Saturday works if you bring a guest’ keeps Saturday. ‘Could we make it later?’ is a counteroffer. Record only what they really said, never infer a meeting from a reminder or from a single date.",
      ...hours.map(meetingTold), inLanguage(language),
    ].filter(Boolean).join("\n"),
    userMessage: person.name + ": " + said + "\n" + who + ": " + replied,
  });
  // Use the first complete quoted statement. A later fragment may be
  // cut off at the field limit. A vague “then” can refer to a different
  // time, so the two cited phrases must share an actual word or number.
  const quote = text(result?.accepted, 160).split(/(?<=[.!?。！？])\s/u)[0];
  const terms = (line) => text(line, 160).toLowerCase().match(/\p{L}{3,}|\p{N}+/gu) ?? [];
  const proposed = new Set(terms(result?.proposed));
  if (result?.decision !== TOGETHER || !WEEKDAYS.includes(result.weekday)
    || !text(result.proposed, 120) || !said.includes(text(result.proposed, 120))
    || !terms(quote).some((word) => proposed.has(word))
    || !quote || !replied.includes(quote) || !(result.meeting || (result.which && result.which !== "none"))) return answer;
  return { ...answer, settled: SETTLED.weekly, which: result.which, meeting: result.meeting, weekday: result.weekday,
    part: result.part, where: result.where, activity: result.activity, others: result.others };
};

// Compare the actual saved arrangements. A yes can be lost to a missing
// weekday or an unknown meeting even when the model filled in the form.
export const logUnchangedYes = (answer, who, before, after, log) => {
  if (!after || !["says yes", "says yes on a condition"].includes(answer?.answer)) return;
  const arrangements = (person) => JSON.stringify([
    meetingsWith(person, who).map((hour) => JSON.stringify(hour)).sort(),
    person.agreed.filter((entry) => entry.who === who).map(({ day, text }) => JSON.stringify([day, text])).sort(),
  ]);
  if (arrangements(before) === arrangements(after)) log("turn", "A yes left the arrangements unchanged.", {
    who, answer: answer.answer, settled: answer.settled, which: answer.which, weekday: answer.weekday,
  });
};

// Keep the old 600-character comparison for replies that older games
// saved only in part. A different tail alone cannot make one fresh.
const speechWords = new Intl.Segmenter(undefined, { granularity: "word" });
const speechKey = (words) => text(words, 600).normalize("NFKC").toLowerCase().replace(/[\s\p{P}]+/gu, " ").trim();
export const repeatedAnswer = (other, words) => {
  const key = speechKey(words);
  if (!key) return false;
  const replies = list(other?.talk).filter(line => !line.me);
  if (replies.some(line => speechKey(line.text) === key)) return true;
  // A new greeting and a different last sentence can hide the same story.
  // Compare long runs of words only, in this contact's recent speech.
  const length = 14;

  const runs = (value) => {
    const tokens = [...speechWords.segment(value)].filter(part => part.isWordLike).map(part => part.segment);
    return tokens.slice(length - 1).map((_, i) => tokens.slice(i, i + length).join(" "));
  };
  const told = new Set(runs(key));
  return told.size > 0 && replies.slice(-24).some(line => runs(speechKey(line.text)).some(run => told.has(run)));
};
export const freshAnswers = (person, who, said, drafts, context = {}) => {
  const other = person.people.find((entry) => entry.name === who);
  const seen = new Set();
  return drafts.filter((draft) => {
    if (!draft) return false;
    const words = readTalk({ says: draft }, person, who, said, context)?.says;
    if (!words || repeatedAnswer(other, words)) return false;
    const key = speechKey(words);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// The reply cannot accept an invitation on the player's behalf. A time
// first offered in this reply can be accepted on the following exchange.
const timeOffered = (answer, one, said, date) => {
  const words = value => text(value, 800).toLowerCase().replace(/’/g, "'").replace(/[“”"]/g, "");
  const quote = words(answer.whenOffered);
  if (!quote) return false;
  const named = WEEKDAYS.filter(day => quote.split(/[^\p{L}]+/u).includes(day.toLowerCase()));
  const chosen = daysAhead(date).get(answer.day);
  if (named.length && (!chosen || !named.includes(WEEKDAYS[weekdayAt(chosen)]))) return false;
  if (answer.commitment === OFFER.proposed) return words(said).includes(quote);
  const prior = one.talk.at(-1);
  return answer.commitment === OFFER.accepted && prior && !prior.me && !prior.declined && words(prior.text).includes(quote);
};

// A move can mention several names (the person, club and new place).
// Prefer the group the player named over a label invented by the reader.
function meetingChange(answer, person, who, said) {
  const hours = meetingsWith(person, who);
  const title = namedMeeting(said);
  const rename = Boolean(title && /\b(?:rename|instead|from now on)\b/iu.test(said));
  const target = title && !rename ? title : answer.which && answer.which !== "none" ? answer.which : answer.meeting;
  let current = hours.find(hour => meetingKey(hour.meeting) === meetingKey(target));
  if (rename || !title && /\b(?:move|reschedule|switch|instead|change|cancel|end)\b/iu.test(said)) {
    const words = value => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
    const old = words(String(said).replace(/\b(?:rename|move|switch) (.+?) to .+/iu, "$1"));
    const matches = hours.filter(hour => (" " + old + " ").includes(" " + words(hour.meeting).replace(/^the /u, "") + " "));
    if (matches.length === 1) current = matches[0];
    else if (!current && hours.length === 1 && /\b(?:move|rename|reschedule) (?:it|our meeting|the meeting)\b/iu.test(said)) current = hours[0];
  }
  const meeting = title || current?.meeting || text(answer.meeting, 80);
  const which = current?.meeting ?? (!title && answer.which !== "none" ? answer.which : undefined);
  const what = meetingKey(answer.activity) === meetingKey(answer.meeting) ? "" : text(answer.activity, 120);
  return { which, meeting, what, ...(rename ? { rename: true } : {}) };
}

export const readTalk = (answer, person, who, said, { date = "", keeps = "", life, storyNow, letters, published = "" } = {}) => {
  const one = person.people.find((entry) => entry.name === who);
  if (one?.animal && !animalTurn(answer?.says)) return null;
  const told = completeReply(asCalled(person, one, plain(answer?.says, who), [...list(one?.talk).filter((line) => line.me).map((line) => line.text), said].join(" ")));
  const venue = invitationVenue(said);
  if (!one || !told || !fitsCastSpeech(person, who, told, { life, date, storyNow, direct: true, venue, said, published })) return null;
  if (revisitProblem(life, storyNow, told, said, date)) return null;
  if (contradictsHandoff(person, one, date, told, said)) return null;
  if (wrongLessonDate(life, person, date, said, who, told)) return null;
  if (studyConflict(life, person, { date }, told, { focus: said, advice: true, who })) return null;
  if (wrongInvitation(told, talkSetting(person, one, { life, date, storyNow, letters }))) return null;
  const { reveals: confidential } = confidences(person, who, keeps, venue, { said, published });
  const reveals = (...details) => confidential(...details) || details.some(value => value &&
    discoveryFor(person, who, { life, storyNow, date, published, said }, value).reveals);
  // asCalled already decided which name this speaker is allowed to use.
  if (confidential(asPublic(person, told))) return null;
  const says = told;
  if (one.animal) return { says, sum: 0, feels: answer.feels in FEELS ? answer.feels : "the same",
    remembers: reveals(answer.remembers) ? "" : text(answer.remembers, 160) };
  // (A deed somebody sets as their condition is not agreed on until the other has said yes to it.)
  const refused = answer.answer === "says no" || answer.answer === "will think about it";
  const legacy = answer.commitment === undefined && answer.whenOffered === undefined;
  const settled = (answer.settled === SETTLED.day && !refused && (legacy || timeOffered(answer, one, said, date)))
    || (answer.settled === SETTLED.deed && answer.answer === "says yes");
  // A rejected date can also be asserted in the reader's summary. Keep
  // the actual conversation and the old memory instead in that case.
  const unsupported = answer.settled === SETTLED.day && !refused && !settled;
  const yes = answer.answer === "says yes";
  const conditional = answer.answer === "says yes on a condition";
  // A reminder is not a change. Resolve names against this speaker's own
  // agreements, so two people can have identically named meetings.
  const change = meetingChange(answer, person, who, said);
  const { which } = change;
  const stopped = answer.stops ? meetingsWith(person, who).find((hour) => hour.meeting === answer.stops)?.meeting : "";
  const weekly = !stopped && answer.settled === SETTLED.weekly && (yes || (conditional && WEEKDAYS.includes(answer.weekday)));
  const ending = stopped || (answer.settled === SETTLED.end && which && (yes || conditional));
  const named = talkedSum(person, one, said);
  return {
    // (Work somebody only speaks of is not given yet.)
    ...(!reveals(answer.new_work) && text(answer.new_work).length > 7 && [TAKEN.yes, TAKEN.beside].includes(answer.work) && !refused ? { work: text(answer.new_work, 160), pay: answer.pay, ...(answer.work === TAKEN.beside ? { beside: true } : {}) } : {}),
    ...(!reveals(answer.told) && toTell(one).some((entry) => entry.text === answer.told) ? { told: answer.told } : {}),
    ...(!reveals(answer.learnt) && text(answer.learnt).length > 7 ? { learnt: text(answer.learnt, 240) } : {}), ...(answer.shows === SHOWN.yes ? { shows: true } : {}),
    ...(refused ? { declined: true } : {}),
    says, feels: answer.feels in FEELS ? answer.feels : "the same", remembers: unsupported || reveals(answer.remembers) || conditionProblem(life, storyNow, date, answer.remembers, who) || revisitProblem(life, storyNow, answer.remembers, said, date) ? "" : talkRecap(text(answer.remembers, 180), person, one, said, says, date), wants: unsupported || reveals(answer.wants) || answer.still === WANTS.same ? "" : text(answer.wants, 200), sum: named,
    ...(settled && !reveals(answer.agreed) && text(answer.agreed, 200).length > 7 ? { agreed: { text: text(answer.agreed, 200), day: daysAhead(date).get(answer.day) ?? "" } } : {}),
    ...(weekly && !reveals(change.meeting, change.what, answer.where, answer.others) ? { meeting: { ...change, weekday: answer.weekday, part: answer.part, where: text(answer.where, 90), others: text(answer.others, 100) } } : {}),
    ...(ending ? { meeting: { which: stopped || which, end: true } } : {}),
    ...(named && !refused && String(answer.money ?? "").startsWith(`${person.name} hands`) ? { money: "gives" } : {}),
    ...(named && !refused && String(answer.money ?? "").startsWith(`${one.name} hands`) ? { money: "gets" } : {}),
  };
};

// ---- What the player could say ------------------------------------------------------------------------

// Three things to say, each another way to go; the player picks one, changes it or writes their own.
export const buildLinesRequest = (person, who, { lore = [], life, storyNow, country = "", date = "", facts = "", rules = "", language = "", letters = "" } = {}) => {
  person = conversationView(person, who, { life, storyNow, date });
  const one = person.people.find(entry => entry.name === who);
  const { remote, guide, letters: mail } = talkSetting(person, one, { life, date, storyNow, letters });
  const line = (description) => words(8, 260, `${description} One or two sentences, as spoken to ${one.name}: "I" and "you".`);
  const answering = one.talk.at(-1) && !one.talk.at(-1).me;
  return {
    tool: { name: "submit_lines", description: "Three things to say.", schema: record(answering
      ? { warm: line("Going along with what was just said, or part of it."), curious: line("Asking for more: why, how, on what terms."), firm: line("Saying no to it, or setting a limit.") }
      : { warm: line("Something for the other: about them, or what they want."), curious: line("A favour or a proposal of their own."), firm: line("Something difficult that should be said.") }) },
    systemPrompt: [`A player lives as ${person.name} in a life-simulation game and is talking with ${one.name}, ${one.is}. Suggest three things ${person.name} could say, which lead different ways.`, worldLine({ person, remote, country, date, facts, rules }), guide, mail && "Write a short letter, " + text(mail, 80) + ".", whatTheyKnow(person, one, [], date), lore.length ? `[Of the story behind ${person.name}]\n${loreTold(lore).join("\n")}\n${person.name} gives away no secret to somebody who does not know it.` : "", person.trouble ? `What weighs on ${person.name}: ${person.trouble}` : "", `${one.name} wants: ${one.wants || "nothing in particular"}`, inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: one.talk.length ? `${conversation(person, one, "", date)}\n\nWhat could ${person.name} say now?` : `Nothing has been said yet. How could ${person.name} begin?`,
  };
};

export const readLines = (answer, person, who, context) => {
  const setting = who && talkSetting(person, person.people.find(one => one.name === who), context);
  return [...new Set(["warm", "curious", "firm"].map(kind => plain(answer?.[kind], person.name))
    .filter(line => line && !wrongInvitation(line, setting)))];
};

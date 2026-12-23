/*! Open Historia — what the news did to the events a scenario has planned, as a model is asked © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/futureEvents.test.js
//
// Two short questions (runtime/futureEvents.js): which of the planned events the news
// touched, mostly none; then, of each that it did, how it stands now. The author's
// need is in plain words, and is judged as such.

import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e5).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const strict = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
export const FUTURE_TASK = "futureEvents";
export const TOUCHED_MOST = 4;
const newsLines = (news, most) => news.map((event, index) => `${index + 1}. ${text(event.date, 20)} ${text(event.title, 160)}${text(event.description) ? `\n${text(event.description, most)}` : ""}`).join("\n");
const secret = "Nobody in the world knows of the plan: it is what would come if nothing got in its way.";

//   news       what happened: [{ date, title, description }]
//   upcoming   runtime/futureEvents.js upcomingEvents
export const buildTouchedRequest = (news, upcoming, { date = "", rules = "" } = {}) => ({
  tool: {
    name: "submit_touched", description: "Which planned events the news touched.",
    schema: strict({
      touched: {
        type: "array", maxItems: TOUCHED_MOST, description: "Every planned event for which something it needs is no longer so, or is so earlier or again because of this news: go through the plan from P1 to the last, since one piece of news can touch several. Empty when there is none, as mostly.",
        items: strict({
          news: { type: "integer", minimum: 1, maximum: news.length, description: "The number of the news." },
          does: { type: "string", minLength: 10, maxLength: 200, description: "Which need it touches, and what it does to it." },
          plan: { type: "string", enum: upcoming.map((_, index) => `P${index + 1}`) },
          both: { type: "string", minLength: 2, maxLength: 60, description: "The one name that stands in the news and in that plan as well: a person, a country, a place, a thing." },
        }),
      },
    }),
  },
  systemPrompt: [
    `You keep the plan of what is to come in an alternate-history game. ${secret}`,
    "You are given the news of a time, and say which planned events it touches: only where the news itself changes something the event needs, somebody it is about, or the thing itself. Talk, rumour, plans and worries change nothing yet. A war, a strike or a crisis touches only what is planned in the countries that are in it: the rest of the world goes on voting and meeting. And an event about the same country or person is not touched for that alone.",
    date ? `Today is ${text(date, 20)}.` : "", text(rules, 400) ? `This world: ${text(rules, 400)}` : "",
    `The plan:\n${upcoming.map((entry, index) => `P${index + 1}. ${text(entry.date, 20)} ${text(entry.title, 140)}${entry.standing === "off" ? " (called off for now)" : ""}\nNeeds: ${text(entry.event.needs, 400)}`).join("\n")}`,
  ].filter(Boolean).join("\n\n"),
  userMessage: newsLines(news, 420),
});
// Whether what the two are said to share is a name the plan has, and no word such as peace: summits were called off for
// wars at the other end of the world. (The news may say Jerusalem where the plan says Israel: that is the model's to know.)
const nameIn = (plan, said) => {
  const words = text(said, 80).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2).map(fold);
  const cased = /\p{Lu}/u.test(plan);
  return text(plan, 1e5).split(/[^\p{L}\p{N}]+/u).some((word) => words.includes(fold(word)) && (!cased || /^\p{Lu}/u.test(word)));
};
// And whether the news and the plan have any name in common: a strike in Buenos Aires was said to touch Brazil's vote.
const namesOf = (said) => new Set(text(said, 1e5).split(/[^\p{L}\p{N}]+/u).filter((word) => /^\p{Lu}/u.test(word) && (word.length > 3 || /\p{N}/u.test(word))).map(fold));
const shareName = (one, other) => { const [mine, theirs] = [namesOf(one), namesOf(other)]; return !mine.size || !theirs.size || [...mine].some((word) => theirs.has(word)); };
// [{ entry, news: [events], does }], each planned event once.
export const readTouched = (answer, news, upcoming) => {
  const found = new Map();
  for (const one of list(answer?.touched)) {
    const entry = upcoming[Number(/^P(\d+)$/.exec(one?.plan ?? "")?.[1]) - 1];
    const event = news[Number(one?.news) - 1];
    if (!entry || !event) continue;
    const plan = `${entry.title}. ${entry.text} ${entry.event.needs}`;
    if (!nameIn(plan, one.both) || !shareName(plan, `${event.title}. ${event.description}`)) continue;
    const known = found.get(entry.event.id) ?? { entry, news: [], does: [] };
    if (!known.news.includes(event)) known.news.push(event);
    known.does.push(text(one.does, 200));
    found.set(entry.event.id, known);
  }
  return [...found.values()].slice(0, TOUCHED_MOST);
};

// Asked in one word how it stands, a small model called a vote brought forward "later".
// So it says whether, when and in what way, and the word is found from those.
const COMES = Object.freeze({ yes: "it still comes", no: "nothing is left that could bring it about", done: "it has happened already" });
const HOLDS = Object.freeze({ all: "all of it still holds", some: "something it needs, or somebody in it, is gone or changed" });
const WAY = Object.freeze({ same: "just as planned", other: "otherwise than planned" });
export const buildStandingRequest = ({ entry, news, does }, { date = "", rules = "" } = {}) => ({
  tool: {
    name: "submit_standing", description: "How the planned event stands now.",
    schema: strict({
      needs: { type: "string", minLength: 10, maxLength: 260, description: "What it needs, thing by thing: what still holds and what does not since the news." },
      holds: { type: "string", enum: Object.values(HOLDS) },
      others: { type: "string", minLength: 5, maxLength: 220, description: "Who wants it to come, and what they can still do for it: another way, another person, another day." },
      comes: { type: "string", enum: Object.values(COMES), description: "Whether it comes at all. If somebody it is about is gone and somebody else takes the place, it still comes, otherwise." },
      day: { type: "string", minLength: 5, maxLength: 12, description: `The day it comes on, as YYYY-MM-DD: ${text(entry.date, 20)} as planned, unless the news itself moves it to another day or it takes longer to bring about now.` },
      way: { type: "string", enum: Object.values(WAY), description: "Otherwise, as soon as a person, a place or the outcome in the plan can no longer be as it is written there." },
      happens: { type: "string", minLength: 20, maxLength: 600, description: "What happens on that day as things stand now, told as the plan tells it, in one to four sentences, without anybody who is dead, caught or gone: who does it in their place, or how it comes about without them. If nothing comes of it: what there is in its place." },
      headline: { type: "string", minLength: 8, maxLength: 120 },
      why: { type: "string", minLength: 10, maxLength: 220, description: "Why, in one sentence." },
    }),
  },
  systemPrompt: [
    `You keep the plan of what is to come in an alternate-history game. ${secret} What the player does can hasten it, hold it up, turn it or prevent it; a small thing does not, and those behind it do not give up at the first setback. What a law or an old custom sets (a vote, a term, a yearly meeting) is held even in bad times and at other wars: it falls through only when the country that holds it cannot, or those who decide it say so.`,
    date ? `Today is ${text(date, 20)}.` : "", text(rules, 600) ? `This world: ${text(rules, 600)}` : "",
    `The planned event${entry.standing === "off" ? " (called off for now, because of what happened before)" : ""}:\n${text(entry.date, 20)} ${text(entry.title, 140)}\n${text(entry.text, 900)}\nIt needs: ${text(entry.event.needs, 500)}`,
  ].filter(Boolean).join("\n\n"),
  userMessage: `The news that touches it:\n${newsLines(news, 700)}${does?.length ? `\n\nWhat it does to it: ${does.map((one) => text(one, 200)).join(" ")}` : ""}`,
});
// What withJudgedEvents takes, or null where nothing changed. `today`: what is on a day still to come has not been.
export const readStanding = (answer, { entry }, today = "") => {
  const said = Object.keys(COMES).find((key) => COMES[key] === answer?.comes);
  if (!said) return null;
  const comes = said === "done" && today && isGameDate(text(answer.day, 20)) && compareGameDates(text(answer.day, 20), today) > 0 && text(answer.day, 20) !== entry.date ? "yes" : said;
  const moved = isGameDate(text(answer.day, 20)) ? compareGameDates(text(answer.day, 20), entry.date) : 0;
  // (It contradicts itself now and then: what is on another day is not off, and what has lost somebody it was
  // about does not come just as planned.)
  const other = (answer.way === WAY.other || answer.holds === HOLDS.some) && comes === "yes" && text(answer.happens).length >= 20;
  const standing = comes === "no" && !moved ? "off" : comes === "done" ? "done" : other ? "changed" : moved < 0 ? "sooner" : moved > 0 ? "later" : "planned";
  if (standing === "planned" && entry.standing === "planned") return null;
  return { id: entry.event.id, standing, ...(moved ? { date: text(answer.day, 20) } : {}), ...(standing === "changed" ? { title: text(answer.headline, 140), text: String(answer.happens).trim() } : {}), why: text(answer.why, 300) };
};
const WORDS = Object.freeze({ planned: "it comes as planned after all", sooner: "it comes sooner", later: "it comes later", changed: "it comes otherwise than planned", off: "it does not come any more", done: "it has happened already" });
// And what the others in the plan hear of it.
export const asNews = (judged, { entry }, date) => ({ date, title: `${text(entry.title, 120)}: ${WORDS[judged.standing]}`, description: judged.why });

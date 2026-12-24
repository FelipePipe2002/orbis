/*! Open Historia — a scenario's hidden story, as it comes to one life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personStory.test.js
//
// The story is the author's, and its days are the game's to keep
// (runtime/lifeWorld.js). A model is asked for three things only: what the
// player's doings have made of the points still to come (buildTouchedRequest),
// how one ended that was theirs to act in (buildSettleRequest), and the small
// news of the week (buildPaperRequest). Whoever tells a page is given what can be
// seen there and never what lies behind it, so nothing is given away.

import { pageTold, splitWords } from "../../runtime/person.js";
import { changesTold } from "../../runtime/lifeWorld.js";
import { addGameDays } from "../../runtime/gameDates.js";
import { dayName, inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const STORY_TOUCHED_TASK = "storyTouched";
export const STORY_SETTLES_TASK = "storySettles";
export const STORY_PAPER_TASK = "storyPaper";

const list = (value) => (Array.isArray(value) ? value : []);
const saidOf = (entry) => (entry.plan ? splitWords(entry.plan).map((part) => part.text).join(" ") : "");
const pageOf = (entry) => `- ${entry.date}: ${entry.title}. ${entry.plan ? `(Set out to: ${text(saidOf(entry), 200)}; ${entry.went}.) ` : ""}${pageTold(entry, 420)}${entry.turned ? ` ${entry.turned}` : ""}`;
const NOTHING = /^(?:nothing|none|no\b)/i;

// ---- What their doings change --------------------------------------------------------------------------------

const STAYS = "it comes as it is written";
const OTHERWISE = "it comes, but otherwise";
const GONE = "it cannot come any more";
export const buildTouchedRequest = (person, pages, ahead, { storyNow = null, country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_story", description: "What has become of what is to come.", schema: record(Object.fromEntries(ahead.map((point, index) => [`point${index + 1}`, record({
    // (The cause first: asked at once how it stands, half of what is to come was off by a chat at breakfast.)
    because: words(4, 150, `What ${person.name} has really done, by the pages, that takes away or changes what this needs: "${text(point.needs, 200)}". "Nothing" where nothing does.`),
    stands: pick([STAYS, OTHERWISE, GONE]),
    how: words(0, 320, "Only where it comes otherwise: what happens on that day instead, by the same people and out of the same wishes, in two sentences. Else empty."),
  })]))) },
  systemPrompt: [
    `You keep the hidden story of a world in which a player lives as ${person.name}. What is to come is written, and comes: everybody in it has their own reasons and goes on with them. It changes only by what somebody has really done to it.`, worldLine({ country, date, rules }),
    changesTold(storyNow) ? `[What is otherwise already than it was written]\n${changesTold(storyNow)}` : "",
    "Friendship, talk, lessons, suspicion and good advice change nothing by themselves. What does: something that was needed is taken, broken, given away, found or made known to somebody who acts on it; somebody who was to act is stopped, warned, hurt or won over; or the player takes a place that was somebody else's.", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `[What ${person.name} has done]\n${pages.map(pageOf).join("\n")}\n\n[What is to come]\n${ahead.map((point, index) => `point${index + 1}. ${point.date}: ${text(point.title, 120)}. ${text(point.truth, 420)}`).join("\n")}`,
});
// { points: [{ id, standing, how }], changes: [text] }
export const readTouched = (answer, ahead) => {
  const points = ahead.flatMap((point, index) => {
    const one = answer?.[`point${index + 1}`];
    if (!one || one.stands === STAYS || NOTHING.test(text(one.because)) || ![OTHERWISE, GONE].includes(one.stands)) return [];
    const how = whole(one.how, 320, 360);
    return one.stands === OTHERWISE && !how ? [] : [{ id: point.id, standing: one.stands === GONE ? "off" : "changed", how: one.stands === GONE ? "" : how, because: whole(one.because, 150, 180), title: point.title }];
  });
  return { points: points.map(({ id, standing, how }) => ({ id, standing, how })), changes: points.map((one) => (one.standing === "off" ? `"${one.title}" will not come: ${one.because}` : `"${one.title}" will come otherwise: ${one.because}`)) };
};

// ---- How it ended -----------------------------------------------------------------------------------------------

const AS_MEANT = "as it was written";
const DIFFERENT = "otherwise, by what was done";
export const buildSettleRequest = (person, point, page, { storyNow = null, country = "", date = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_end", description: "How it ended.", schema: record({
    did: words(4, 220, `What ${person.name} did in it, by the page. "Nothing" if they did not act.`),
    ended: pick([AS_MEANT, DIFFERENT], `As written, unless what ${person.name} did makes that impossible. Where they did nothing, it ends as written, with ${person.name} doing in it what is written of them.`),
    told: words(80, 620, `How it ended, for ${person.name}: three to five sentences in the past tense of what ${person.name} did, saw and was told, up to the end of it. Nothing they could not know, and no hint that there is more to it.`),
    differs: words(0, 260, "Only where it ended otherwise: what is so now that was not to be, in one or two sentences with names, for the keeper of the story. Else empty."),
  }) },
  systemPrompt: [`You keep the hidden story of a world in which a player lives as ${person.name}, and say how one part of it ended.`, worldLine({ country, date, rules }), changesTold(storyNow) ? `[What is otherwise already than it was written]\n${changesTold(storyNow)}` : "", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[As it is written, ${point.date}: ${text(point.title, 120)}]\n${text(point.now?.how || point.truth, 900)}\n\n[Where it stood when it was ${person.name}'s to act]\n${text(point.opens, 400)}\n\n[The page]\n${page ? pageOf(page) : "Nothing is written of it."}`,
});
// { told, how, standing: "done", changes }, or null.
export const readSettled = (answer, point) => {
  const told = whole(answer?.told, 620, 680);
  if (!told) return null;
  const differs = answer.ended === DIFFERENT ? whole(answer.differs, 260, 300) : "";
  return { told, how: differs || AS_MEANT, changes: differs && !NOTHING.test(differs) ? [`"${text(point.title, 100)}": ${differs}`] : [] };
};

// ---- The paper ------------------------------------------------------------------------------------------------------

const ITEMS = 3;
export const buildPaperRequest = (life, { from = "", days = 7, facts = "", rules = "", told = [], language = "" } = {}) => ({
  tool: { name: "submit_paper", description: `The small news of ${text(life.paper?.name, 60)}.`, schema: record(Object.fromEntries(Array.from({ length: ITEMS }, (_, index) => [`item${index + 1}`, record({
    about: pick(list(life.paper?.kinds).length ? life.paper.kinds : ["people", "trade", "sport", "the law", "the weather"], "Each of them another."),
    day: { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)) },
    title: words(12, 90, "The headline: who, and what happened."), text: words(90, 420, "The story under it, two or three sentences, with names nobody has heard yet and a place."),
  })]))) },
  systemPrompt: [`You write the small news of ${text(life.paper?.name, 60)}. ${text(life.paper?.about, 700)}`, worldLine({ date: from, facts, rules }), "Something that happened, was sold, won, lost, opened, broken or decided, and is over by the next week. Nobody famous, nothing about a war, a crime that is not solved, a prophecy or a secret, and no hint that anything greater is behind it.", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `The days ${dayName(addGameDays(from, 1))} to ${dayName(addGameDays(from, Math.max(1, Math.round(days))))}.${told.length ? `\n\n[Printed already]\n${told.slice(-8).map((title) => `- ${text(title, 100)}`).join("\n")}` : ""}`,
});
export const readPaper = (answer, { from = "", days = 7 } = {}) => Array.from({ length: ITEMS }, (_, index) => answer?.[`item${index + 1}`]).filter((one) => text(one?.title) && text(one?.text)).map((one) => ({
  date: addGameDays(from, Math.max(1, Math.min(Math.round(days) || 1, Number(one.day) || 1))), title: text(one.title, 110).replace(/[.\s]+$/, ""), description: whole(one.text, 420, 460), importance: "minor", kind: "world",
}));
// What the papers or the talk say of a point, as an event of the log.
export const publicEvent = (point) => (text(point.public) ? { id: `story-${point.id}`, date: point.date, title: text(point.headline || point.title, 120), description: String(point.public).trim(), importance: point.great ? "major" : "minor", notable: point.great === true, kind: "world" } : null);

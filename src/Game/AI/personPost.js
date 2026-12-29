/*! Open Historia — what comes of a post by the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personPost.test.js
//
// A leader's posts are answered by the next time skip (AI/localRostra.js). One
// of the people is answered at once, by as many as follow them: nobody, a
// mother, or half a country with the press behind it. Who answers is settled
// here; the model says how the post is taken and writes their words. What that
// is in likes and followers: runtime/fame.js.
//
// The same people speak where a deed is talked of beyond those who saw it.

import { seemsOf } from "../../runtime/lore.js";
import { isActiveFeatureEnabled } from "../../runtime/activeFeatures.js";
import { FAME_SAID, LANDS, fameOf, isAtLeast } from "../../runtime/fame.js";
import { describeSkills } from "../../runtime/skills.js";
import { FEELS, meansThem, splitWords, whatTheyAre } from "../../runtime/person.js";
import { inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_POST_TASK = "personPost";

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 400).toLowerCase();

const FAN = { role: "Follower", mind: "who likes them", tones: ["delighted", "proud of them", "joking", "asks them something"] };
const CRITIC = { role: "Follower", mind: "who does not care for them", tones: ["mocking", "annoyed", "doubtful"] };
const TRADE = { role: "Colleague", mind: "of the same trade, neither friend nor enemy", tones: ["respectful", "envious", "gives advice", "joking"] };
const PRESS = { role: "Journalist", mind: "who writes about such people", tones: ["curious", "sober", "sceptical"] };
const STAR = { role: "Celebrity", mind: "as famous as they are", tones: ["warm", "joking", "competitive"] };
const ABROAD = { role: "Follower", mind: "who lives in another country, and says so by the way", tones: ["delighted", "asks them something"] };
const STRANGERS = Object.freeze({ unknown: [], local: [FAN], known: [FAN, CRITIC], famous: [FAN, CRITIC, TRADE, PRESS], star: [FAN, ABROAD, CRITIC, STAR, PRESS] });

// Who answers a post: [{ key, name?, role, mind, known? }]. `roll`, 0 to 1; `spreads`, that it may go
// round; `quoted`, whom they quote ({ name, role, followers }): the great do not answer somebody unknown.
export const repliers = (person, { roll = 0.5, spreads = false, quoted = null } = {}) => {
  const tracked = isActiveFeatureEnabled("followers");
  const rank = tracked ? fameOf(person.followers) : "unknown";
  const slots = [];
  const friends = person.people.filter((one) => one.feels >= 45 && !one.animal).sort((one, other) => other.feels - one.feels);
  const quotedKnown = quoted && person.people.find((one) => fold(one.name) === fold(quoted.name));
  if (quoted && (!tracked || quotedKnown || quoted.followers <= Math.max(3000, person.followers * 30))) slots.push(quotedKnown ? { name: quotedKnown.name, role: quotedKnown.is, mind: "whom they quote", known: true } : { name: quoted.name, role: quoted.role, mind: "whom they quote", tones: ["sharp", "friendly", "joking", "sober"] });
  const shy = { unknown: 0.3, local: 0.45, known: 0.6, famous: 0.8, star: 0.9 }[rank];
  if (friends.length && roll >= shy) {
    const one = friends[Math.floor(((roll - shy) / (1 - shy)) * Math.min(4, friends.length) * 0.999)];
    if (!slots.some((slot) => slot.name === one.name)) slots.push({ name: one.name, role: one.is, mind: "who knows them", known: true });
  }
  if (tracked) slots.push(...(spreads && !isAtLeast(person.followers, "known") ? [FAN, CRITIC, PRESS] : STRANGERS[rank]));
  return slots.map((slot, index) => ({ key: `reply${index + 1}`, ...slot }));
};

// Who speaks of a deed that is `talked` of, those who do so without being asked.
export const talkers = (talked) => ({ "strangers all over their town, for days": [FAN], "the whole country": [PRESS, FAN, CRITIC], "the whole world": [PRESS, FAN, ABROAD, STAR, CRITIC] }[talked] ?? []).map((slot, index) => ({ key: `reply${index + 1}`, ...slot }));

// A post as it is read: what the pictures show, and what is written.
export const postAsRead = (value) => {
  const parts = splitWords(value);
  const shows = parts.filter(({ kind }) => kind === "does").map((part) => part.text.replace(/^(?:a |the )?(?:photo|picture|pic|selfie|video|image)s?\s+(?:of|with|from)\s+/i, "").replace(/^phot\w*\s+of\s+/i, ""));
  return [
    shows.length ? `[With a picture, and it is genuine. It shows: ${shows.join("; ")}]` : "",
    parts.filter(({ kind }) => kind === "says").map((part) => part.text).join(" "),
  ].filter(Boolean).join("\n");
};

const voices = (slots, person, about) => Object.fromEntries(slots.map((slot) => [slot.key, record({
  ...(slot.name ? {} : { first_name: words(2, 24, "As people are called there."), family_name: words(2, 24) }),
  ...(slot.known ? { feels: pick(Object.keys(FEELS), `How ${slot.name} feels about ${person.name} for it. Most posts change nothing.`) } : { tone: pick(slot.tones ?? FAN.tones) }),
  ...(slot.name || ![TRADE.role, PRESS.role, STAR.role].includes(slot.role) ? {} : { known_as: words(3, 50, "What they are, in two to five words.") }),
  text: words(4, 240, `${slot.name ? `${slot.name}, ${slot.role},` : `Somebody ${slot.mind},`} ${about}`),
})]));

// (Told of all their days, a stranger wrote of a visa nobody but he knew was refused.)
const whoTheyAre = (person, slots) => {
  const rank = isActiveFeatureEnabled("followers") ? fameOf(person.followers) : null;
  const known = (rank ? person.diary : []).filter((entry) => entry.followers).slice(-3).map((entry) => text(entry.title, 90));
  return [
    `[${person.name}]`, [person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", seemsOf(person) ? `${person.lore || person.trueName ? "What people take them for" : "In their own words"}: ${text(seemsOf(person), 260)}` : ""].filter(Boolean).join(" "),
    !rank ? "" : rank === "unknown" ? "Hardly anybody knows them but the people around them." : `${person.name} ${FAME_SAID[rank]}.`,
    ...describeSkills(person.skills.filter((skill) => !skill.general).map((skill) => ({ ...skill, practice: "", talent: "" })), { least: 60 }),
    known.length ? `What everybody has heard of them lately: ${known.join("; ")}.` : "",
    ...slots.filter((slot) => slot.known).map((slot) => { const one = person.people.find((other) => other.name === slot.name); return one?.memory.length ? `Only ${one.name} knows, and does not tell it in public: ${one.memory.slice(-2).map((entry) => entry.text).join(" / ")}` : ""; }),
  ].filter(Boolean).join("\n");
};
const HOW = "Each writes in one voice of their own, as people type on a phone: short, sometimes a single line, no hashtags in a row, no advertising talk, and no two the same. Strangers know only what is written here and what the papers write; they talk to the person or about them, not about politics, unless that is what it is about.";

// `poll`: the choices of one. `offer`: whether a brand writes to them now. `paid`: the brand it is for.
export const buildPostRequest = (person, post, slots, { spreads = false, quoted = null, poll = null, offer = false, paid = "", country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const tracked = isActiveFeatureEnabled("followers");
  const said = splitWords(post);
  const notes = said.filter(({ kind }) => kind === "note").map((part) => part.text).join("; ");
  const lands = Object.keys(LANDS).filter((one) => (tracked && spreads) || LANDS[one] !== "spread");
  return {
    tool: { name: "submit_reactions", description: "How the post is taken.", schema: record({
      ...(notes ? { so: pick([text(notes, 200)], `This has come true ${meansThem(person.name)}. All that follows agrees with it.`) } : {}),
      lands: pick(lands, `How those take it who see it, beside what else they see that day. Everyday words are passed over; news, wit, beauty, courage and a genuine achievement are liked; boasting, begging and cruelty put people off.`),
      sums_up: words(10, 150, "What people make of it, in one sentence."),
      ...voices(slots, person, `answers the post in public.`),
      ...(poll ? { poll: record(Object.fromEntries(poll.map((choice, index) => [`choice${index + 1}`, { type: "integer", minimum: 0, maximum: 100, description: `Per cent who chose: ${text(choice, 60)}` }]))) } : {}),
      ...(tracked && offer ? { offer: record({ brand: words(2, 40, "A made-up firm that sells something to those who follow them."), wants: words(10, 120, "What they are to show or say in one post, in one line. Not what they get for it.") }) } : {}),
    }) },
    systemPrompt: [
      `Rostra is the social network of a life-simulation game. A player is ${person.name} and has posted something; you are everybody who sees it. Never write for ${person.name}.`, worldLine({ country, date, facts, rules }), whoTheyAre(person, slots), HOW, inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      quoted ? `[Quoting ${quoted.name}, ${quoted.role}: "${text(quoted.text, 260)}"]` : "", `[${person.name} posts${tracked && paid ? `, paid by ${paid}` : ""}]\n${postAsRead(post)}`, poll ? `[A poll: ${poll.join(" / ")}]` : "",
      slots.length ? `[Who answers]\n${slots.map((slot) => `${slot.key}. ${slot.name ? `${slot.name}, ${slot.role}, ${slot.mind}` : `Somebody ${slot.mind}`}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
  };
};

export const buildTalkedRequest = (person, deed, slots, { country = "", date = "", facts = "", rules = "", language = "" } = {}) => ({
  tool: { name: "submit_posts", description: "What people post about it.", schema: record(voices(slots, person, `posts about what ${person.name} did, and names them.`)) },
  systemPrompt: [`Rostra is the social network of a life-simulation game. A player is ${person.name}, who has done something people talk about; you are the people who do. Never write for ${person.name}.`, worldLine({ country, date, facts, rules }), whoTheyAre(person, slots), HOW, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[What happened]\n${text(deed, 700)}\n\n[Who posts]\n${slots.map((slot) => `${slot.key}. Somebody ${slot.mind}`).join("\n")}`,
});

const NOBODYS = /^(?:unknown|anonymous|somebody|someone|user)\b/i;
export const readVoices = (answer, slots, person) => {
  const said = new Set();
  return slots.flatMap((slot) => {
    const one = answer?.[slot.key];
    const author = slot.name ?? `${text(one?.first_name, 24)} ${text(one?.family_name, 24)}`.trim();
    // (Asterisks stay: a picture answered with a picture.)
    const body = whole(one?.text, 240, 280).replace(/^["“”«]+|["“”»]+$/g, "").trim();
    if (!body || !author.replace(/\s/g, "") || NOBODYS.test(author) || fold(author) === fold(person.name) || said.has(fold(body))) return [];
    said.add(fold(body));
    return [{ author, role: text(one?.known_as, 60) || (slot.known ? whatTheyAre({ is: slot.role }) : slot.role), text: body, ...(slot.known ? { known: true, feels: one?.feels in FEELS ? one.feels : "the same" } : {}) }];
  });
};

// { lands, sumsUp, replies, shares, offer }, or null.
export const readPost = (answer, slots, person, { poll = null } = {}) => {
  const result = LANDS[answer?.lands];
  const lands = result === "spread" && !isActiveFeatureEnabled("followers") ? "many" : result;
  if (!lands) return null;
  return {
    lands, sumsUp: whole(answer.sums_up, 150, 200), replies: readVoices(answer, slots, person),
    ...(poll ? { shares: poll.map((_, index) => Number(answer.poll?.[`choice${index + 1}`]) || 0) } : {}),
    ...(isActiveFeatureEnabled("followers") && text(answer.offer?.brand, 50) && text(answer.offer?.wants) ? { offer: { who: text(answer.offer.brand, 50), wants: text(answer.offer.wants, 160) } } : {}),
  };
};
// What a post comes to that nobody has to be asked about: words of somebody unknown, whom no one answers.
export const passedOver = (roll) => ({ lands: roll < 0.55 ? "none" : "some", sumsUp: "", replies: list([]) });

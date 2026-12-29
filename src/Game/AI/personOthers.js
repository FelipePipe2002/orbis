/*! Open Historia — the lives of the people around the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personOthers.test.js
//
// "Other characters does not advance in their life … make it feel that the world
// is real and things advance if you do nothing" (a player, 2026-12-24). Those they
// know only ever moved when they came to the player, and stood still in between.
// So each has a matter of their own that has nothing to do with the player and
// moves on once a week. They write of it, tell it when they next talk, put it on
// Rostra or keep it to themselves.
//
// Asked week by week what comes next, the 9B told the week before again. So a
// matter is laid out once, when it begins, from its first step to a good and a
// bad end; the dice say who moves and which end it is (runtime/person.js
// whoMoves). From then on the model is asked only for their words about the step
// whose turn it is, where they write of it: told a second time, a step came out
// thinner. Each life is asked about by itself: in one answer, the first one's
// generator stood in every house. What it leaves behind: withOwnLives.

import { diffGameDays } from "../../runtime/gameDates.js";
import { isActiveFeatureEnabled } from "../../runtime/activeFeatures.js";
import { countsOf, followersOfRole } from "../../runtime/fame.js";
import { AREAS, YOUNG_AREAS, hash, newsCanTravel, voiceTold, wasThere, whatTheyAre } from "../../runtime/person.js";
import { confidences, saysTrueName } from "../../runtime/lore.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { describeSkills } from "../../runtime/skills.js";
import { dayName, inLanguage, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_MATTER_TASK = "personMatter";
export const PERSON_NEWSOF_TASK = "personNewsOf";

const list = (value) => (Array.isArray(value) ? value : []);
const oneOf = (person, name) => person.people.find((other) => other.name === name);

// A joint matter is still planned and advanced once. A cast member can
// meet only people present in the scenario. Elsewhere use a prior scene
// together, so two strangers are not paired just for knowing the player.
export const matterPeers = (person, move, { stays = false, around = [] } = {}) => {
  if (move.hides || !["circle", "quarrel"].includes(move.area)) return [];
  const owner = oneOf(person, move.who);
  if (!visibleRecord(owner) || owner.far) return [];
  const together = stays ? [] : list(person.diary).slice(-40).filter(page => wasThere(page, move.who, person));
  return person.people.filter(other => visibleRecord(other) && other.name !== move.who && !other.far && !other.animal
    && (stays ? around.some(candidate => candidate.name === other.name) : together.some(page => wasThere(page, other.name, person))))
    .slice(0, 4).map(other => other.name);
};

const names = value => " " + value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
// Share just the steps both took part in. A monthly skip can include
// another step only the owner saw, even in the same matter.
export const nextStep = (matter, { count = 1, well = true, who } = {}) => {
  const all = [...matter.ahead, well ? matter.well : matter.ill];
  const taken = all.slice(0, Math.max(1, count));
  const shared = who && matter.partner && visibleRecord(matter) && taken.filter(step =>
    names(step).includes(names(who)) && names(step).includes(names(matter.partner))).join(" ");
  return { told: taken.join(" "), ends: taken.length === all.length, ahead: matter.ahead.slice(taken.length),
    ...(shared ? { together: { with: matter.partner, text: shared } } : {}) };
};

// ---- What begins in a life ----------------------------------------------------------------------------
//
// The player's person is not named there at all: told of a man over a bakery with a cat and a rent to pay, the 9B gave
// his mother a sick cat, his boss a bakery's debt and his friend the rent; told his name, it had him lend the money.

// (Left to itself, it called a Mateo into every house.)
const LETTERS = "ABCDEFGHIJLMNOPRSTV";
const initials = (seed) => { const at = Math.floor(hash(seed) * LETTERS.length); return [0, 5, 11].map((by) => LETTERS[(at + by) % LETTERS.length]); };
const PRIVATE = "held in confidence";
const step = (description) => words(40, 210, `${description} One plain sentence of at most thirty words that begins with whoever does it: who does what, to whom, and what comes of it. Not when: the day is written beside it.`);
export const buildMatterRequest = (person, move, { country = "", facts = "", rules = "", news = [], times = "", stays = false, young = false, around = [], place = "", language = "" } = {}) => {
  const one = oneOf(person, move.who);
  const { name } = one;
  // (`around`: where the scenario has its own people, those who are there: { name, is }. A boy with two friends the world knows was made
  // jealous of a Tobias Eaves nobody had heard of, who called on him in the player's own town. `stays`: one of those people themselves.)
  const peers = matterPeers(person, move, { stays, around });
  if (!stays && peers.length) around = peers.map(name => oneOf(person, name));
  const known = (stays || peers.length > 0) && around.length > 0;
  const lives = stays ? place : person.town;
  const good = describeSkills(list(one.skills).filter((skill) => !skill.general).map((skill) => ({ ...skill, practice: "", talent: "" })), { least: 40 }).slice(0, 2).map((line) => line.replace(/^-\s*/, "")).join("; ");
  return {
    tool: {
      name: "submit_matter", description: `What goes on in the life of ${name}.`,
      schema: record({
        ...(peers.length ? { partner: pick(["none", ...peers], `Who takes part alongside or against ${name}? Only a direct participant, never someone merely mentioned. Use both full names in every step they live through together.`) } : {}),
        matter: words(30, 210, `What it is about, in one plain sentence: who else is in it, ${known ? "one or two of those who are there" : "by a name of their own"}, where it is, and what hangs on it for ${name}.`),
        first: step("What sets it going, on one day."), second: step("What comes of that some weeks later and makes it harder: somebody does something about it."), third: step("What nobody had reckoned with, some weeks after that."),
        well: step(`Then the good end for ${name}: what is there afterwards that was not there before.`), ill: step(`Or the bad end instead: what is gone, and what ${name} does then. ${name} does not die.`),
        share: pick(["may be shared", PRIVATE], "Can the people involved share this? Another person's private trouble or something entrusted to them stays in confidence unless that person gave permission."),
      }),
    },
    systemPrompt: [
      `You keep the record of what goes on in ordinary lives, for a life-simulation game. This one is of ${name}${lives ? `, who lives in or near ${lives}` : ""}.`, worldLine({ country, date: move.date, facts, rules }),
      [`Somebody who has no part in it and does not appear says of ${name}: "This is ${text(one.is, 80).replace(/^(?:his|her|their)\b/i, "my")}."`, one.note ?? "", one.manner ? one.manner.replace(/[.\s]*$/, ".") : "", good ? `Good at: ${good}` : ""].filter(Boolean).join(" "),
      move.touched && times ? `[What everybody there lives with; this comes from it]\n${times}` : move.touched && news.length ? `[In the news there, and it touches ${name}]\n${text(news.at(-1), 140)}` : "",
      // (Asked "as a good novelist would", it wrote of light, rain and silence, and nothing happened.)
      // (Of his own house, the player would have heard: his mother had been given two small children.)
      known ? `[Who is there. Being listed together does not establish a friendship or a family tie. Unless a past connection is given, let them get to know each other through what happens now.]\n${around.map((other) => `- ${other.name}, ${other.is}`).join("\n")}` : "",
      known ? "The others in it are one or two of those, as they are known. It is what comes to people who live, eat and work side by side: neither a trifle nor a wonder, and it could be told in a letter. Every step is another event, which changes how things stand. Only what is done and said: no weather, no light, no silence, no feelings. No sums of money." : "Everybody else in it has a name nobody has heard yet, and is no nearer kin than a cousin. It is what comes to somebody of that age, trade and temper in that place: neither a trifle nor a wonder, and it could be told in a letter. Every step is another event, which changes how things stand. Only what is done and said: no weather, no light, no silence, no feelings. No sums of money.", stays ? `It is something small beside the great things of this world: at its end ${name} is still where ${name} belongs, at the same school or work, with the same family and the same friends, and no secret of this world has been touched.` : "", inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `Something begins for ${name}. It is about ${(young ? YOUNG_AREAS : AREAS)[move.area]}. ${known ? "Nobody new is in it. It is a thing of everyday life: nothing hidden, stolen, dangerous or forbidden, and nobody hands over anything that has to do with the great things of this world." : `The others in it are called by a whole first name, or first name and family name, as people have there; their first names begin with ${initials(`${name}:${move.date}`).join(", ")}.`}`,
  };
};

const LATER = /^(?:(?:about|some|a few|several|many|a|one|two|three|four|five|six) )?(?:days?|weeks?|months?) (?:later|after(?: that)?|afterwards)\s*,?\s*/i;
const sentence = (value) => { const said = whole(value, 210, 240).replace(LATER, "").replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()); return !said || /[.!?…"”]$/.test(said) ? said : `${said}.`; };
export const readMatter = (answer, move, peers = []) => {
  const laid = Object.fromEntries(["matter", "first", "second", "third", "well", "ill"].map((key) => [key, sentence(answer?.[key])]));
  const secret = move.hides || answer?.share === PRIVATE || !visibleRecord(answer);
  const partner = !secret && peers.includes(answer?.partner) ? answer.partner : "";
  return Object.values(laid).every(Boolean) ? { area: move.area, text: laid.matter, ahead: [laid.first, laid.second, laid.third], well: laid.well, ill: laid.ill, steps: 0, ...(secret ? { secret: true } : {}), ...(partner ? { partner } : {}) } : null;
};

// ---- What they say of it -------------------------------------------------------------------------------

// `move`, with the `matter` it belongs to. A step that nobody hears of needs no words.
const speaks = move => {
  const allowed = newsCanTravel(move);
  return { tells: allowed && move.tells === true, posts: allowed && move.posts === true && isActiveFeatureEnabled("socialMedia") };
};
export const needsWords = (move) => Object.values(speaks(move)).some(Boolean);
export const buildNewsOfRequest = (person, move, { country = "", rules = "", language = "", keeps = "" } = {}) => {
  const one = oneOf(person, move.who);
  if (!needsWords(move) || !visibleRecord(one) || confidences(person, move.who, keeps).reveals(move.matter.text, nextStep(move.matter, move).told)) return null;
  const { tells, posts } = speaks(move);
  return {
    tool: {
      name: "submit_words", description: `What ${one.name} writes.`,
      schema: record({
        ...(tells ? {
          detail: words(8, 110, "One small thing about it that nobody else would mention: something you saw, held, heard or had to put up with."),
          message: words(20, 300, `Your message to ${person.name}, on the phone or in a letter, whichever people there use, ${one.feels < 60 ? "as to somebody you are not close to" : "as to somebody dear"}: what has happened to you, with that small thing in it, and only the people free to be named. ${one.voice ? `Written ${one.voice.way}.` : ""} "I" and "you". Three sentences at most, no summary and no thanks at the end. You ask for nothing.`),
          title: words(6, 60, `What ${person.name} would call this message, in a few plain words: "Tom has sold the boat". Never as a newspaper would.`),
        } : {}),
        ...(posts ? { post: words(8, 200, "What you put on Rostra, the social network, about it: as people type, one or two lines, no hashtags.") } : {}),
      }),
    },
    systemPrompt: [
      `You are ${one.name} in a life-simulation game. ${person.name}${person.term ? `, who is at ${person.term.town} now,` : person.town ? ` of ${person.town}` : ""} calls you "${one.is}".${one.manner ? ` How you are: ${one.manner.replace(/[.\s]*$/, ".")} It shows in how you write.` : ""}${voiceTold(one, person.name)}`, worldLine({ country, date: move.date, rules }),
      "Write only your own news. Never describe someone else’s private trouble, name the person who confided in you or hint at their situation, even in a title or post. You may acknowledge a promise without telling what it concerns.",
      "You tell only what has happened by now, in plain words, as people write. Nobody writes of their own gestures or of how they stand and look. No sums of money.", inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `Today, ${dayName(move.date)}, this has happened to you, ${one.name}, and none of it to ${person.name}: ${nextStep(move.matter, move).told}\n\n(What it belongs to: ${move.matter.text})`,
  };
};

// What the days bring in that life: { who, date, matter, text, title, secret, message, post }. `answer`, null where nobody was asked.
export const readLife = (answer, move, person, { keeps = "" } = {}) => {
  const next = nextStep(move.matter, move);
  const { reveals } = confidences(person, move.who, keeps);
  const secret = !newsCanTravel(move) || (person && !visibleRecord(oneOf(person, move.who)))
    || reveals(move.matter.text, next.told);
  const { tells, posts } = speaks(move);
  const quoted = (key, asked) => whole(answer?.[key], asked).replace(/^["“”«]+|["“”»]+$/g, "").trim();
  const message = tells && !secret && !reveals(answer?.message) ? quoted("message", 300) : "";
  return {
    who: move.who, date: move.date, matter: next.ends ? { area: move.matter.area } : { ...move.matter, ahead: next.ahead, steps: move.matter.steps + 1, ...(secret ? { secret: true } : {}) },
    text: next.told, secret, message,
    title: message && !reveals(answer?.title, message) ? text(answer?.title, 90).replace(/[.\s]+$/, "") : "",
    post: posts && !secret && !saysTrueName(person, answer?.post) && !reveals(answer?.post) ? quoted("post", 200) : "",
    ...(!secret && next.together ? { together: next.together } : {}),
  };
};

// What they put on Rostra, as posts others have written (runtime/socialFeed.js withTalkOf): read by those who follow them.
export const postsOf = (person, lives, to) => list(lives).filter((one) => newsCanTravel(one) && one.post && !saysTrueName(person, one.post) && !confidences(person, one.who).reveals(one.post) && (diffGameDays(one.date, to) ?? 0) >= 0).map((one) => {
  const role = whatTheyAre(oneOf(person, one.who));
  const followers = isActiveFeatureEnabled("followers") ? followersOfRole(role, hash(one.who)) : person.people.length;
  const { gain: _gain, ...reach } = countsOf({ followers, lands: "many", roll: hash(`${one.who}:${one.date}`), other: hash(`${one.date}:${one.who}`) });
  return { author: one.who, role, text: one.post, date: one.date, reach };
});

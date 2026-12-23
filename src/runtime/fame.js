/*! Open Historia — how known somebody is, and how far their words carry © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/fame.test.js
//
// "If i'm no one then no one will interact with my tweet, but if i'm a renown
// actor then i will see responses, reactions, and events could change that" (a
// player, 2026-12-23). The AI says in words how a post is taken and how far a
// deed is talked of; what that is in likes and followers is worked out here.
//
// Import-free: runtime/person.js, AI/personPost.js and the screen read it.

const within = (value, low, high) => Math.max(low, Math.min(high, value));
// Two figures that mean something: 183,412 people is 183,000.
const round2 = (value) => { const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1)) - 2); return Math.round(value / size) * size; };

// How known somebody is as their life begins, and so how many follow them.
export const KNOWN = Object.freeze({
  "only to the people around them": [40, 260], "in their town or their trade": [1200, 9000], "in the whole country": [90000, 900000], "in many countries": [1500000, 9000000], "all over the world": [15000000, 80000000],
});
export const followersFrom = (known, roll = 0.5) => { const [low, high] = KNOWN[known] ?? KNOWN["only to the people around them"]; return round2(low * (high / low) ** within(roll, 0, 1)); };

const RANKS = [[700, "unknown"], [15000, "local"], [400000, "known"], [6000000, "famous"], [Infinity, "star"]];
export const FAME = Object.freeze(RANKS.map(([, rank]) => rank));
export const fameOf = (followers) => RANKS.find(([most]) => (Number(followers) || 0) < most)[1];
export const isAtLeast = (followers, rank) => FAME.indexOf(fameOf(followers)) >= FAME.indexOf(rank);
// As the AI is told: in words, for a small model copies figures wrong.
export const FAME_SAID = Object.freeze({
  unknown: "", local: "has a name in their town and trade, and some thousands who follow them on Rostra, the social network",
  known: "is known in the country: many recognise the name, and very many follow them on Rostra, the social network", famous: "is famous: strangers stop them in the street, and the papers write about them", star: "is a star known all over the world, followed by millions",
});

// ---- A post ---------------------------------------------------------------------------------

export const LANDS = Object.freeze({ "nobody takes notice": "none", "some like it": "some", "many like it": "many", "it puts people off": "bad", "everybody passes it on": "spread" });
const LIKED = Object.freeze({ none: 0.15, some: 1, many: 3, bad: 1.2, spread: 9 });
const SPREAD_CHANCE = Object.freeze({ unknown: 0.03, local: 0.07, known: 0.14, famous: 0.22, star: 0.28 });
// Whether a post can go round at all: for most people it never does.
export const canSpread = (followers, roll) => roll < SPREAD_CHANCE[fameOf(followers)];

// What a post comes to: { seen, likes, reposts, replies, gain }. `roll` and `other`, 0 to 1.
export const countsOf = ({ followers = 0, lands = "some", roll = 0.5, other = 0.5 } = {}) => {
  // (Of a few hundred, a tenth look; of fifty million, one in two hundred presses a heart.)
  const rate = 0.02 * (1 + followers / 300) ** -0.12;
  const spill = lands === "spread" ? 2500 + 24000 * roll : 0;
  const likes = Math.round(followers * rate * LIKED[lands] * (0.6 + 0.9 * roll) + spill);
  const seen = Math.round(Math.max(likes * (8 + 5 * other), followers * (0.12 + 0.2 * other)));
  const gain = lands === "bad" ? -Math.round(followers * (0.004 + 0.02 * other)) : Math.round(likes * ({ some: 0.02, many: 0.06, spread: 0.2 }[lands] ?? 0));
  return { seen, likes, reposts: Math.round(likes * (0.05 + 0.1 * other)), replies: Math.round(likes * (lands === "bad" ? 0.2 : 0.03) * (0.6 + other)), gain };
};

// ---- What they do ----------------------------------------------------------------------------

// How far a deed is talked of, and what that brings: more to who had little.
export const TALKED = Object.freeze({
  "nobody but those who were there": null, "strangers all over their town, for days": [0.05, 90], "the whole country": [0.2, 14000], "the whole world": [0.5, 400000],
});
export const gainedBy = (followers, talked, roll = 0.5) => {
  const by = TALKED[talked];
  return by ? round2((by[1] + (followers * by[0]) / (1 + followers / 2500000)) * (0.6 + 0.8 * roll)) : 0;
};

// ---- Others ----------------------------------------------------------------------------------

const HIGH = /\b(?:president|prime minister|premier|chancellor|king|queen|emperor|empress|pope|supreme leader|head of state)\b/i;
const OFFICE = /\b(?:leader of|minister|secretary|senator|governor|general|ambassador|mayor|parliament|party)\b/i;
const STAGE = /\b(?:singer|actor|actress|footballer|comedian|champion|boxer|star|celebrity)\b/i;
const PRESS = /\b(?:journalist|reporter|columnist|radio|television|editor|influencer|writer)\b/i;
// About how many follow somebody else who posts, by what they are. `roll`, theirs, always the same.
export const followersOfRole = (role, roll = 0.5) => {
  const [low, high] = HIGH.test(role) ? [1500000, 30000000] : STAGE.test(role) ? [120000, 6000000] : OFFICE.test(role) ? [60000, 1800000] : PRESS.test(role) ? [9000, 400000] : [90, 5000];
  return round2(low * (high / low) ** within(roll, 0, 1));
};

// ---- Paid posts --------------------------------------------------------------------------------

export const OFFER_DAYS = 9;
export const OFFER_EVERY = 12;
// What a brand pays somebody for one post, in the money of who is asked: `usual`, an average month's wage there.
export const offerSum = (followers, usual) => round2(usual * Math.max(0.1, (followers / 90000) ** 0.8));

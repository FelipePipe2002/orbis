/*! Open Historia — how other governments act of their own accord, asked of a small model © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localCourts.test.js
//
// runtime/courts.js keeps what each government wants, remembers and hides, and
// settles who acts in a turn and how: writes, acts in the open, begins something
// in secret, takes a stand on the player's war. This asks for the substance of
// it, one record for each, so that none can be left out. It is asked while the
// skip itself is being written (gameplay.js startLocalEvents), from what
// happened up to now; what comes of it are events of the period like any other,
// so what they change is read from them like any other's. Import-free but for
// the kinds of secrets there are.

import { FEELS, PLAN_KINDS } from "../../runtime/courts.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
// What ran into its length limit ends with its last whole sentence.
const whole = (value, max) => {
  const said = text(value, max);
  if (said.length < max - 3 || /[.!?…"”'’)]$/.test(said)) return said;
  const end = Math.max(said.lastIndexOf(". "), said.lastIndexOf("! "), said.lastIndexOf("? "));
  return end > max / 3 ? said.slice(0, end + 1) : said;
};
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e6).toLowerCase();
const same = (one, other) => fold(one) === fold(other);
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });

// A number alone told a small model little: at 75 the United States sent a fleet
// against its closest partner of the south (2026-12-23).
const standingOf = (score) => { const at = Number(score) || 0; return at <= -60 ? "enemies" : at <= -25 ? "at odds" : at < 15 ? "cool" : at < 45 ? "on decent terms" : at < 70 ? "friends" : "close friends"; };

export const LOCAL_COURTS_TASK = "localCourts";

// What a government can do about the player's war, and whether it makes news.
export const STANCES = Object.freeze({
  "stays out of it": false, "condemns the attack and recalls its ambassador": true, "puts sanctions on": true, "offers to mediate": true,
  "takes in refugees and asks for help": true, "sends weapons to the other side in secret": false, "sides with": true,
});
const LASTS = Object.freeze({ "two months": 60, "four months": 120, "half a year": 180 });
const SECRET_WORDS = Object.freeze({
  arming: "building up its army", treaty: "negotiating a treaty nobody knows of", meddling: "paying the opponents of a government", weapons: "sending weapons to somebody", pressure: "preparing an embargo, a tariff or a run on a currency", claim: "preparing to claim land",
});

// What a secret has come to on the day it ends: the deed, settled here and asked
// for in its parts, since a small model asked for "the outcome" as one story only
// tells the plan a second time. (They are asked in the fields, not told in the
// message: what it is told it copies.)
const DEEDS = Object.freeze({
  arming: "Which new forces it shows, how many, and where it sends them.",
  treaty: "Who signs the treaty and where, what it is called, and what its first clause does from that day.",
  meddling: "What those it paid do against their own government that day, and which paper or witness shows who paid them.",
  weapons: "Which weapons are seen in use, by whom and where, and what shows who sent them.",
  pressure: "Which measure comes into force that day, how hard it is, and which trade it hits.",
  claim: "Which land it claims, on what grounds and what its forces do. Name both countries. A claim alone is not an invasion.",
});

// `guests`: [{ name, move, first, war?, wants, fears, sees, memory, relation,
// figures, news, orders, plan }], runtime/courts.js planCourts with what is known
// of each. `finished`: [{ country, plan }] secrets that now bear fruit.
export const buildLocalCourtsRequest = (guests, { player = "", finished = [], countries = [], days = 30, from = "", to = "", war = "", language = "", rules = "" } = {}) => {
  const others = (name) => [...new Set([player, ...countries])].filter((other) => text(other) && !same(other, name));
  const story = (whose) => ({
    day: { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)), description: "The day of the period it happens on." },
    title: words(12, 110, `The headline a newspaper sets over it: ${whose} with a verb after it, what was done, and to whom.`),
    description: words(140, 800, "The story under it, three to five sentences: who decided it, what exactly is done, to whom, and what it already changed."),
  });
  const moveOf = (guest) => {
    switch (guest.move) {
      case "letter": return { letter: words(80, 600, `What its leader writes to ${text(player, 60)}: one concrete proposal with its price, what it offers and what it wants for it, or a demand with what follows if it is refused. In the leader's own voice.`), subject: words(6, 80, "What the letter is about, as a title.") };
      case "open": return { ...story(guest.name) };
      case "secret": return {
        secret: { type: "string", enum: Object.values(SECRET_WORDS) }, against: { type: "string", enum: others(guest.name), description: "Whom it is about: with whom, or against whom." },
        plan: words(40, 240, "What exactly it does that nobody is to know, in one or two sentences: who runs it, where, with what."), lasts: { type: "string", enum: Object.keys(LASTS), description: "Until it bears fruit." },
      };
      case "stance": return { stance: { type: "string", enum: Object.keys(STANCES), description: "What it does about the war. Neighbours seldom stay out." }, whom: { type: "string", enum: others(guest.name).filter((name) => list(guest.sides).some((side) => same(side, name))), description: "Whom it sides with, sanctions or arms." }, ...story(guest.name) };
      default: return {};
    }
  };
  return {
    tool: {
      name: "submit_governments", description: "What each government thinks and does.",
      schema: record({
        ...Object.fromEntries(guests.map((guest, index) => [`country${index + 1}`, record({
          ...(guest.first ? { wants: words(15, 180, "What this government wants most in the next years, that others must give or could take: land, a market, a port, prestige, a rival brought low."), fears: words(15, 180, "What it fears most.") } : {}),
          remembers: words(0, 170, `One thing ${text(player, 60)} did lately that it will not forget, good or bad, by what is written here. Not what it remembers already: empty when there is nothing new.`),
          feels: { type: "string", enum: Object.keys(FEELS), description: `How it feels about ${text(player, 60)} after that.` },
          sees: words(20, 200, `How its leader speaks of ${text(player, 60)} among friends, in one sentence.`),
          ...moveOf(guest),
        }, text(guest.name, 80))])),
        ...Object.fromEntries(finished.map(({ country, plan }, index) => [`outcome${index + 1}`, record({
          ...(plan.kind === "claim" && plan.against && !same(plan.against, player) ? {
            crossing: { type: "boolean", description: "True only for an actual invasion across a shared land border, never a threat, mobilisation or dispute. The deed must say it happens." },
          } : {}),
          day: story(country).day, deed: words(80, 340, `${DEEDS[plan.kind]} It is done, not prepared. Two sentences.`),
          answer: words(50, 240, `What ${plan.against && !same(plan.against, player) ? `${text(plan.against, 60)} does` : "the neighbours, the markets or the streets do"} about it the same week. One sentence.`),
          changed: words(40, 220, "What is different from now on, for whom. One sentence."),
          title: story(country).title,
        }, `What came of the secret of ${text(country, 60)}.`)])),
      }),
    },
    systemPrompt: [
      "You are the governments of other countries in an alternate-history strategy game. Each looks after itself: it has aims of its own, bargains, remembers slights and favours, and is as ready to be a nuisance as a friend. None exists to please the player.",
      `The player governs ${text(player, 80)}. Decide nothing for ${text(player, 80)}. What a government does, it can do itself, today; it fits its size and its means, and it serves what it wants. It also fits how the two stand: a close friend bargains hard or disappoints, and does not send its fleet; an enemy does no favours; and one who turns has a reason that is written here. Not a statement, a summit or a call for dialogue.`,
      "People by their office unless a name is given. A secret is something it would deny. Each government's private pressures guide only its own decisions. Keep them and all undiscovered plans out of public news and letters. Weigh other countries' past dealings separately from relations with the player.",
      finished.length ? "Use only existing treaties and allies named in these notes. Respect start and expiry dates in both the headline and the account." : "",
      war ? `[The war]\n${text(war, 600)}` : "",
      `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
      text(rules, 500) ? `This world: ${text(rules, 500)}` : "",
      language && fold(language) !== "english" ? `Write in ${text(language, 40)}. Country names stay as they are in the lists.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      ...guests.map((guest, index) => [
        `[country${index + 1}: ${text(guest.name, 80)}] ${({ letter: "It writes to the player's government.", open: "It does something everybody sees.", secret: "It begins something in secret.", stance: "It takes a stand on the war.", none: "It watches." })[guest.move]}`,
        text(guest.figures, 420), `Its relations with ${text(player, 60)}: ${standingOf(guest.relation)} (${guest.relation} on a scale from -100 to 100).`,
        list(guest.belongs).length ? `It is a member of: ${guest.belongs.map((name) => text(name, 80)).join(", ")}` : "",
        ...list(guest.pressure).map((line) => `Private domestic pressure: ${text(line, 160)}`),
        ...list(guest.dealings).map((entry) => `With ${text(entry.other, 80)} (${text(entry.date, 20)}): ${text(entry.text, 150)}`),
        guest.wants ? `It wants: ${text(guest.wants, 200)}` : "", guest.fears ? `It fears: ${text(guest.fears, 200)}` : "",
        list(guest.memory).length ? `It has not forgotten, and needs no telling again: ${list(guest.memory).slice(-3).map((entry) => text(entry.text, 170)).join("; ")}` : "",
        guest.plan ? `In secret it is already ${SECRET_WORDS[guest.plan.kind]}: ${text(guest.plan.text, 240)}` : "",
        list(guest.news).length ? `Lately:\n${guest.news.slice(0, 4).map((line) => `- ${text(line, 220)}`).join("\n")}` : "",
        list(guest.orders).length ? `The player's government has just ordered: ${guest.orders.slice(0, 2).map((line) => text(line, 200)).join("; ")}` : "",
      ].filter(Boolean).join("\n")),
      ...finished.map(({ country, plan }, index) => [
        `[outcome${index + 1}: ${text(country, 80)}] Its plan comes to its end this period, in the open.`,
        plan.against ? `Concerns: ${text(plan.against, 60)}` : "", `The plan was: ${text(plan.text, 260)}`,
        plan.known ? `${text(player, 60)} had found out beforehand.` : "",
      ].filter(Boolean).join("\n")),
    ].join("\n\n"),
  };
};

// { events, outreach, minds }: the news as events of the period, the letters as
// the skip's own answer has them (diplomaticOutreach), and what is kept of each
// mind (runtime/courts.js withCourtsTurn). `dateOf(day)`, `addDays(date, days)`.
export const readLocalCourts = (answer, guests, { player = "", finished = [], from = "", dateOf = () => "", addDays = () => "", toldBefore = () => false } = {}) => {
  const events = [];
  const outreach = [];
  const news = (said, country, extra = {}) => {
    // (Asked for "Colombia, by its name, and what it did", that is what the headline was.)
    const title = /by its name|what it did|with a verb/i.test(said?.title ?? "") ? text(text(said?.description, 400).split(/(?<=[.!?])\s/)[0].replace(/\.$/, ""), 110) : text(said?.title, 110);
    const description = whole(said?.description, 800);
    if (!title || !description || toldBefore(title) || events.some((event) => same(event.title, title))) return;
    events.push({ date: dateOf(Number(said.day) || 1), title, description, importance: "minor", kind: "world", tags: ["Diplomacy"], places: [`country: ${text(country, 60)}`], impacts: {}, ...extra });
  };
  // One government's aims or memories given to another word for word are nobody's.
  const taken = new Set(guests.flatMap((guest) => [guest.wants, guest.fears, ...list(guest.memory).map((entry) => entry?.text)]).map(fold).filter(Boolean));
  const fresh = (value, max) => {
    const said = text(value, max);
    const key = fold(said);
    if (!key || [...taken].some((other) => other.includes(key.slice(0, 60)) || key.includes(other.slice(0, 60)))) return "";
    taken.add(key);
    return said;
  };
  const minds = guests.flatMap((guest, index) => {
    const said = answer?.[`country${index + 1}`];
    if (!text(said?.sees) && !text(said?.wants)) return [];
    const mind = { name: guest.name, wants: fresh(said.wants, 200), fears: fresh(said.fears, 200), sees: text(said.sees, 240), remembers: fresh(said.remembers, 200), feels: said.feels };
    if (guest.move === "letter" && text(said.letter).length >= 40) {
      outreach.push({ title: text(said.subject, 80) || `A letter from ${text(guest.name, 60)}`, countries: [guest.name], speaker: guest.name, openingMessage: whole(said.letter, 600), to: "", linkedEventId: "" });
      mind.wrote = true;
    }
    if (guest.move === "open") news(said, guest.name);
    if (guest.move === "secret") {
      const kind = Object.keys(SECRET_WORDS).find((key) => SECRET_WORDS[key] === said.secret);
      if (Object.hasOwn(PLAN_KINDS, kind ?? "") && text(said.plan).length >= 20) mind.plan = { kind, text: text(said.plan, 260), against: text(said.against, 80), endsBy: addDays(from, LASTS[said.lasts] ?? 120) };
    }
    if (guest.move === "stance" && guest.war && said.stance in STANCES) {
      mind.stance = { warId: guest.war.id, what: ["puts sanctions on", "sides with"].includes(said.stance) ? `${said.stance} ${text(said.whom, 60)}` : said.stance };
      // (`sanctions`: whom they are on, for what they cost it.)
      if (STANCES[said.stance]) news(said, guest.name, said.stance === "puts sanctions on" ? { sanctions: text(said.whom, 60) } : {});
      else if (said.stance.includes("in secret")) mind.plan = { kind: "weapons", text: text(said.description, 260), against: player, endsBy: addDays(from, 90) };
    }
    return [mind];
  });
  const outcomes = [];
  finished.forEach(({ country, plan }, index) => {
    const said = answer?.[`outcome${index + 1}`];
    if (!text(said?.deed)) return;
    const first = events.length;
    news({ ...said, description: [whole(said?.deed, 340), whole(said?.answer, 240), whole(said?.changed, 220)].filter(Boolean).join(" ") }, country, { importance: "major" });
    const event = events[first];
    if (event) {
      const crossing = plan.kind === "claim" && said.crossing === true && plan.against && !same(plan.against, player);
      outcomes.push({ country, plan, title: event.title, date: event.date, ...(crossing ? { crossing: true } : {}) });
    }
  });
  return { events, outreach, minds, outcomes };
};

// A secret that was found, as the player's own government reads of it.
export const foundEvents = (found, { player = "", dateOf = () => "" } = {}) => found.map(({ country, plan, by }) => ({
  date: dateOf(by === "rumour" ? 0.8 : 0.6), importance: "major", kind: "world", tags: ["Intelligence"], places: [`country: ${text(country, 60)}`], impacts: {}, playerRelated: true,
  title: `${by === "rumour" ? "Rumour" : "Secret report"}: ${text(country, 60)} is ${SECRET_WORDS[plan.kind]}`,
  description: `${by === "agent" ? `The agent of ${text(player, 60)} in ${text(country, 60)} has reported home.` : by === "inquiry" ? `The inquiry ordered by the government of ${text(player, 60)} has brought something to light.` : `Word has got out that ${text(country, 60)} would rather have kept to itself.`} ${text(plan.text, 260)} ${plan.against ? `It concerns ${text(plan.against, 60)}. ` : ""}It has not come to fruition yet, and ${text(country, 60)} does not know that it is known.`,
}));

// What an agent's own report rests on, where its country is hiding something.
export const secretsFor = (jobs, running) => jobs.flatMap((job) => running.filter((entry) => same(entry.country, job?.name))
  .map(({ plan }) => `${text(job.key, 40)}: in truth the government of ${text(job.name, 60)} is ${SECRET_WORDS[plan.kind]}: ${text(plan.text, 260)} Its private exchanges touch on it, guardedly and without saying it outright.`));

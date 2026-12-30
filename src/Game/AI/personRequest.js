/*! Open Historia — one person's days, as a small model is asked for them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personRequest.test.js
//
// Asked in one go for a week of Carlos Gomez, electrician, the 9B had a nuclear
// plant hire him the day he applied, and had him accept. Asked first what each
// plan depends on, how long such a thing takes and what others answer, and only
// then for the story of it, the application was "under way, an interview next
// week" (2026-12-23). So a period is three small questions: judge the plans,
// see which of the news reaches this person at all, tell it. What the player's
// person says, feels or decides beyond their plans is never asked for.
//
// Who they are and what the answers do to them: runtime/person.js. Import-free
// but for that and the calendar.

import { checkedPlan, headlineProblem, sceneProblem, sceneDays } from "./sceneChecks.js";
import { characterProfile } from "../../runtime/characterEditor.js";
import { canReceiveMail } from "../../runtime/castProfile.js";
import { castNamed, castOf, companionIdentity, isLost } from "../../runtime/lifeWorld.js";
import { additiveEnabled, fieldDefault, fieldValue, fieldsOf, profileRows, sheetValues, statsOf, MAX_VALUE, writableFields } from "../../runtime/lifeProfile.js";
import { asCalled, isFamily, knowsNothing } from "../../runtime/lore.js";
import { factsForPlan } from "../../runtime/facts.js";
import { styleDirection } from "../../runtime/storyStyle.js";
import { sceneSetting } from "./personSetting.js";
import { fitsCastQuotes, fitsCastSpeech } from "./castSpeech.js";
import { practiceLimits } from "./pageLimits.js";
import { conflictsWithRecord } from "./pageDetails.js";
import { absentOnPage, actsHere, byPost } from "./personPresence.js";
import { otherRoute, postalText, receipt } from "./personContact.js";
import { fitsPlan, planDates } from "./personDates.js";
import { couldField, readCould } from "./personDeeds.js";
import { learntField } from "./personLore.js";
import { CALLED_UP, FEELS, HOME_COSTS, MOVE_WORDS, NEW_PAY, PAY, SAVINGS, SIZES, TOUCHES, WENT, atStake, canPay, describePerson, meansThem, moneyText, planFor, pricesTold, sizeOf, splitWords, sumNamed, timesTold } from "../../runtime/person.js";
import { meetingNow } from "./scheduledAppointments.js";
import { isActiveFeatureEnabled } from "../../runtime/activeFeatures.js";
import { KNOWN, TALKED } from "../../runtime/fame.js";
import { enrollmentDecision, normalizeSetupFacts } from "../../runtime/lifeSetup.js";
import { addGameDays, diffGameDays, formatGameDateReadable, isGameDate } from "../../runtime/gameDates.js";

// Two independent local reads of the same material. Wait for both even on
// failure so that a fallback or a retry never races an outstanding request.
export const readPair = async (first, second) => {
  const both = await Promise.allSettled([first, second]);
  const failed = both.find((one) => one.status === "rejected");
  if (failed) throw failed.reason;
  return both.map((one) => one.value);
};

// New and existing entries have separate forms. No new request is needed
// for an empty set of existing entries. Preserve the previous merge order.
export const readChanges = async (ask, hasOld) => {
  if (!hasOld) return ask("new");
  const [old, fresh] = await readPair(ask("old"), ask("new"));
  return { ...old, ...fresh };
};

const ALONE = "they can do it alone";
// What can still go either way in one moment, by what they do then: "you see that we are losing, step in and write things that the
// player do, and that changes the events after it too" (a player, 2026-12-24).
// (A plan with somebody who is not in it, and no word of it, has a page of its own: a visit to a teacher on the morning of a feast was told on
// the page of the feast.)
const isElsewhere = (plan, point, known) => {
  if (differentVenue(plan, point)) return true;
  const said = fold(plan.text);
  const names = (all) => all.flatMap((name) => String(name).toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((word) => word.length > 3);
  const has = (all) => names(all).some((word) => said.includes(word.slice(0, 7)));
  return has(known.map((one) => one.name)) && !has([point.title ?? "", point.where ?? "", ...(point.who ?? [])]);
};
const AT_NONE = "none of these";
const attendTold = (point) => `${dayName(point.date)}: ${text(point.title, 80)}${point.where ? ` (${text(point.where, 60)})` : ""}`;
// A trip can be the beginning of an event even when the player describes
// what they want to do there instead of calling it by the author's title.
// Match a whole named stop on the route, never a fragment such as "hall".
const eventText = value => String(value ?? "").normalize("NFKC").replace(/[’']/gu, "");
const eventWords = value => eventText(value).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
// Two named clubs, courts or other venues are not interchangeable just
// because the head noun matches. Check the referee's choice as well.
const differentVenue = (plan, point) => {
  const places = [point.title, point.where].map(value => eventWords(value).join(" ").toLowerCase());
  for (const match of eventText(plan.text).matchAll(/\b(?:[Aa]t|[Ii]n|[Dd]uring|[Jj]oin|[Aa]ttend|[Tt]o) (?:the )?(\p{Lu}[\p{L}\p{N}-]+(?: \p{Lu}[\p{L}\p{N}-]+)+)/gu)) {
    const stop = eventWords(match[1]).join(" ").toLowerCase();
    if (!places.some(place => place.includes(stop)) && places.some(place => place.endsWith(" " + stop.split(" ").at(-1)))) return true;
  }
  return false;
};
const namesStop = (plan, point, destinationOnly) => {
  const said = eventText(plan.text);
  return String(point.where ?? "").split(/\s+and\s+|[,;、，&]/iu).some(stop => {
    const words = eventWords(stop.replace(/^\s*the\s+/iu, ""));
    if (words.filter(word => /^[\p{Lu}\p{N}]/u.test(word)).length < 2) return false;
    const name = new RegExp("(?<![\\p{L}\\p{N}])" + words.join("[\\s-]+") + "(?![\\p{L}\\p{N}])", "iu").exec(said);
    if (!name) return false;
    const rest = said.slice(name.index + name[0].length);
    if (/^\s+\p{Lu}/u.test(rest)) return false;
    return !destinationOnly || (!/^\s+(?:to|for)\b/iu.test(rest) && /\b(?:to|towards?|board|bound for|head for)(?: the)?\s+$/iu.test(said.slice(0, name.index)));
  });
};
const declinesVisit = /^\s*(?:I\s+)?(?:skip|avoid|boycott|stay away from)\b|(?:\b(?:refuse to|decline to|not|never|without)|n['’]t) (?:go|attend|watch|join|board)(?:ing)?\b/iu;
const separateVisit = /\b(?:instead|never|no|not|refuse|decline|miss|before|after|away from|rather than|without)\b|n['’]t\b/iu;
const sharesEvent = (plan, point) => {
  const said = new Set(eventWords(plan.text.toLowerCase()));
  const venue = new Set(eventWords(String(point.where ?? "").toLowerCase()));
  const mentions = value => eventWords(String(value ?? "").toLowerCase()).some(word =>
    word.length >= 5 && !/^(?:there|their|where|which|would|other|about|first|every|while|along|among|through|somebody|people)$/u.test(word)
    && !venue.has(word) && said.has(word));
  // A detail from the scene can identify a journey to a named stop, but
  // doesn't make an errand at the same address part of the event.
  const title = mentions(point.title);
  return (title || mentions(point.seen)) && namesStop(plan, point, !title);
};
const NOT_GRAVE = "no";
const GRAVE = "yes, it is a matter of life and death";
// (Days are cut short where the story stops them: a party on the last of October was told on the fifteenth of September.)
const NOW = "in these days";
// Whether the player's own words put it off to a day after these ones: only then is it asked. (Asked of every plan, "I go down to Hagrid's hut"
// waited for a Saturday nobody had spoken of; and of "I help George on Saturday" it was told how that Saturday went, and that it was for
// later. Which day a Saturday is the calendar knows.)
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const FEASTS = /\b(?:christmas|hallowe'?en|easter|new year|summer|winter|spring|autumn|birthday|holidays|january|february|march|april|june|july|august|september|october|november|december|in may|next (?:week|month|year|term|time)|end of (?:term|the year)|\d{1,2}(?:st|nd|rd|th)|\d{1,2}[./-]\d{1,2})\b/i;
export const saysLater = (said, { from = "", days = 1, language = "" } = {}) => {
  if (language && !/^en/i.test(language)) return true;
  const told = String(said ?? "").toLowerCase();
  if (FEASTS.test(told)) return true;
  if (days >= 7) return false;
  const first = new Date(`${from}T00:00:00Z`).getUTCDay();
  const ahead = new Set(Array.from({ length: Math.max(1, Math.round(days)) }, (_, index) => DAY_NAMES[(first + index + 1) % 7]));
  return DAY_NAMES.some((day) => told.includes(day) && !ahead.has(day));
};
const LATER = "only later: it is tied to a day, a feast or an event that comes after the last of these days";
const ITSELF = "it goes by itself";
const TURNS = "it is decided in one moment, by what they do in it";
const STANDS = Object.freeze({ done: "It stands well for {name}, and is not won yet.", "done in part": "It stands even: it can still go either way.", "under way": "It stands even: it can still go either way.", "turned down": "It stands badly for {name}, and is not lost yet.", impossible: "It stands badly for {name}, and is not lost yet." });
const namedSum = (name) => ({ [`${name} pays the money`]: "pays", [`${name} is given the money`]: "receives", "no money changes hands yet": "neither" });
const UP_FRONT = "already paid before the attempt, even if it fails";
const sumsFor = (name, plan) => atStake(plan) && plan.prepaid ? { [UP_FRONT]: "upfront" } : atStake(plan) ? {
  [`${name} pays only if successful`]: "pays",
  [`${name} receives the sum on success`]: "receives",
  "no payment": "neither",
  [UP_FRONT]: "upfront",
} : namedSum(name);

export const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
// What ran into the length it was asked for ends with its last whole word: "Sergio wiped his h".
// (Now and then a small model ends a sentence in another script: "families sell gold to buy菜".)
const oneScript = (value) => { const letters = value.match(/\p{L}/gu)?.length ?? 0; const han = value.match(/\p{Script=Han}/gu)?.length ?? 0; return han && han / letters < 0.1 ? value.replace(/\s*\p{Script=Han}+/gu, "") : value; };
export const whole = (value, asked, max = asked + 40) => {
  const said = oneScript(text(value, max));
  const end = Math.max(...[". ", "! ", "? "].map((stop) => said.lastIndexOf(stop)));
  // (Some break off long before that: "The air was thick with anticipation, and".)
  if (/[.!?…"”'’)*]$/.test(said) || (said.length < asked - 8 && (said.length < 120 || end < said.length * 0.4))) return said;
  // (Better a sentence less than one that breaks off: "places the frayed, patched…". And where it is all one, it ends with its last part.)
  if (end > said.length * 0.4) return said.slice(0, end + 1);
  const part = said.lastIndexOf(", ");
  return part > said.length * 0.6 ? `${said.slice(0, part)}.` : `${said.slice(0, said.lastIndexOf(" ")).replace(/[,;:\s]+$/, "")}…`;
};
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 400).toLowerCase();
// Whitespace in long forms costs generation time on a local model.
export const COMPACT_FORM = "Return compact JSON on one line, with no whitespace outside strings. Keep all required fields.";
export const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
export const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
export const concernField = source => words(0, 180,
  "Usually empty. Only for a new, serious unresolved problem directly affecting the player, copy one complete sentence exactly from " + source + ", punctuation included. No dialogue, speculation, temporary task, routine action or invented feelings. If an earlier concern is still open, leave empty.");
// (Asked for a first try of whatever was planned, it had one of everything: foam was bought three times in four days.)
const ONE_GO = "one go";
const OVER_DAYS = "goes on for days";
export const pick = (values, description) => ({ type: "string", enum: [...values], ...(description ? { description } : {}) });
export const matchWinner = cup => cup ? {
  winner: pick(["neither", "side", "other"], `For ${cup.name}, ${cup.skill} against ${cup.rival}. Only if the contest actually finished, who won? side = player (${cup.side}), other = rival (${cup.other}). Neither for a tie, refusal, delay or no clear result. Do not add up standings.`),
} : {};
export const inLanguage = (language) => (language && fold(language) !== "english" ? `Write every text in ${text(language, 40)}.` : "");

export const PERSON_BORN_TASK = "personBorn";
export const PERSON_PLANS_TASK = "personPlans";
export const PERSON_NEWS_TASK = "personNews";
export const PERSON_STORIES_TASK = "personStories";

const NOBODY = "nobody they know";
const SOMEBODY_NEW = "somebody not named above";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// (13 July 2026 was a Monday.)
export const weekdayOf = (date) => { const days = diffGameDays("2026-07-13", date); return days === null || days === undefined ? "" : WEEKDAYS[((days % 7) + 7) % 7]; };
export const dayName = (date) => [weekdayOf(date), formatGameDateReadable(date, "D MMMM") || date].filter(Boolean).join(" ");

// The days of a period as the model picks them: by name while they are few.
const FEW_DAYS = 14;
export const daysOf = (from, days) => {
  const count = Math.max(1, Math.round(days));
  if (days < 1) return { schema: pick([dayName(from)]), told: `Today is ${dayName(from)}.`, dateOf: () => from };
  const names = new Map(Array.from({ length: Math.min(count, FEW_DAYS) }, (_, index) => addGameDays(from, index + 1)).map((date) => [dayName(date), date]));
  if (count <= FEW_DAYS) return { schema: pick(names.keys()), told: `The days: ${[...names.keys()].join(", ")}.`, dateOf: (name) => names.get(name) ?? addGameDays(from, count) };
  // (By its date: asked for "the day of the period, 1 to 43", what was set for the thirty-first of October was day 31, the twentieth.)
  const short = (date) => formatGameDateReadable(date, "D MMMM") || date;
  const [first, last] = [short(addGameDays(from, 1)), short(addGameDays(from, count))];
  return {
    schema: words(3, 30, `The day of the month and the month: between ${first} and ${last}, when it is most likely, by what the plan says. Not all plans on one day, and the last day only for what is named for it.`),
    told: `The ${count} days from ${dayName(addGameDays(from, 1))} to ${dayName(addGameDays(from, count))}.`,
    dateOf: (day) => {
      const said = fold(day), number = Number(/\d+/.exec(said)?.[0] ?? 0);
      const dates = Array.from({ length: count }, (_, index) => addGameDays(from, index + 1)).filter((date) => number && fold(short(date)).split(" ")[0] === String(number));
      return dates.find((date) => said.includes(fold(short(date)).split(" ").at(-1))) ?? dates[0] ?? addGameDays(from, count);
    },
  };
};

// (Some seven hundred tokens: what a scenario's author has written of its world in five paragraphs.)
const RULES_READ = 3400;
export const worldLine = ({ country = "", date = "", facts = "", rules = "", person, entry, opening, remote }) => {
  const setting = sceneSetting({ person, entry, opening, remote });
  const where = !setting && !remote && country ? `, in ${text(country, 80)}` : "";
  return [
    `It is ${[weekdayOf(date), formatGameDateReadable(date, "D MMMM YYYY") || date].filter(Boolean).join(", ")}${where}.`,
    text(facts, 900), text(rules, RULES_READ) ? `This world: ${text(rules, RULES_READ)}` : "", setting,
  ].filter(Boolean).join(" ");
};

// ---- Somebody is born -------------------------------------------------------------------------

const AT_SCHOOL = "at the school";
const BEEN = "they have been there before";
const COMES_NEW = "they come there for the first time";
const HUMAN = "a human being, or one who speaks as they do";
const CREATURE = "an animal or another creature, which does not speak in words";
const CURRENT_CONTACT = "one individual they know now";
// Keep only facts anchored in the player's own material. The scenario's
// defaults, the generated biography and its acquaintances are not evidence.
const setupSources = person => [person.about, person.loreText, person.opening, person.setupRules].filter(value => typeof value === "string" && value.trim());
const isolatedStart = person => {
  if (typeof person.setupFacts?.isolated === "boolean") return person.setupFacts.isolated;
  const cutOff = /\bI (?:have not|haven't|have never) (?:seen|met|spoken to) (?:another|any other|a single) (?:human(?: being)?|person|soul) (?:since\b|for [\p{L}\d-]+ (?:years|decades)\b)/iu;
  return [person.about, person.opening].some(value => cutOff.test(value));
};
// A named companion in the player's relationship list who is also in the
// opening is not optional. Long biographies sometimes drop a middle name
// from the generated list even when the rest of the family is present.
const companions = person => {
  const friends = new Map();
  const opening = new Set(String(person.opening ?? "").toLowerCase().split(/[^\p{L}\p{N}’'-]+/u));
  for (const line of String(person.loreText ?? "").split(/\r?\n/u)) {
    const group = /^(?:[^:]{1,60},\s*)?(?:family(?: and friends)?|friends|companions|relationships|allies)\s*:\s*(.*)/iu.exec(line);
    if (!group) continue;
    for (const [, name, description] of group[1].matchAll(/(?:^|[.!?]\s+)(\p{Lu}[\p{L}'’-]{1,30}):\s+([^:.!?]+)/gu)) {
      if (opening.has(fold(name)) && !/\b(?:dead|missing|deceased|unknown)\b/iu.test(description)) friends.set(name, description);
    }
  }
  return friends;
};
const literalFields = {
  occupation: "Their current role or occupation, especially any Role rule. No future post or possible schooling.",
  birthplace: "Where they were born.",
  nationality: "Their explicitly stated citizenship, never inferred from birthplace or parents.",
  ancestry: "Parentage or family background, including a statement that it is unknown.",
  appearance: "Visible physical appearance only.",
  language: "A sentence about their language, communication or literacy.",
  trouble: "A current concern or fear.",
};
const quote = what => words(0, 300, what + " Copy the player's exact wording. Empty if not given.");
// Free lists tend to stop after the first couple of details in a long
// biography. Ask separately about each thing that changes the simulation.
const setupQuestions = (person, life) => !setupSources(person).length ? {} : {
  setup: record({
    ...Object.fromEntries(Object.entries(literalFields).map(([key, what]) => [key, quote(what)])),
    isolation: quote("Evidence they live completely cut off from society without commerce, savings or a public following. Empty for a quiet but connected life."),
    inventory: { type: "array", maxItems: 24, items: quote("One possession or group of belongings they start with.") },
    knowledge: { type: "array", maxItems: 8, items: quote("One fact about what they know or have never learned. Keep negations.") },
    ...(life?.stages?.day ? {
      enrollment: pick(["unspecified", "eligible", "scheduled", "attending", "none"], "Do not enroll someone just because they are old enough. Eligible means prospective only. Scheduled means an accepted future place."),
      enrollmentEvidence: quote("The sentence establishing the enrollment status, including any negation."),
      startsOn: quote("A stated YYYY-MM-DD for their first day."),
    } : {}),
    ...Object.fromEntries(list(life?.sheet).map((line, i) => ["unknown" + i, quote("A statement that " + line.key + " is unknown. Otherwise empty.")])),
  }),
};
const readSetup = (answer, person, life) => {
  const normalized = value => typeof value === "string" ? value.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
  const sources = setupSources(person).map(normalized);
  const given = value => {
    const excerpt = normalized(value);
    return excerpt && sources.some(source => source.includes(excerpt)) ? excerpt : "";
  };
  const setup = answer.setup ?? {};
  const facts = Object.fromEntries(Object.keys(literalFields).map(key => [key, given(setup[key])]));
  for (const field of ["inventory", "knowledge"]) facts[field] = list(setup[field]).map(given).filter(Boolean);
  const sheet = list(life?.sheet);
  facts.unknownFields = sheet.filter((line, i) => !line.type && !line.unset && (answer["sheet" + (i + 1)] === "unknown" || given(setup["unknown" + i]).length >= 3)).map(line => line.key);
  // A first-person account of prolonged total isolation can be split
  // across the opening and biography, so no single model quote survives.
  if (given(setup.isolation).length >= 8 || isolatedStart(person)) facts.isolated = true;
  if (life?.stages?.day && given(setup.enrollmentEvidence).length >= 3) {
    facts.enrollment = setup.enrollment;
    facts.startsOn = given(setup.startsOn);
  }
  if (life?.stages?.day && !["attending", "scheduled", "none"].includes(facts.enrollment) &&
    /\b(?:prospective (?:student|pupil)|eligible to (?:attend|enrol|begin))\b/iu.test(person.setupRules)) facts.enrollment = "eligible";
  // An age-based guess must not grant a place in an opt-in school.
  const role = list(life?.roles).find(one => one.says === answer.role || one.id === answer.role);
  if ((role?.prospective || role?.stage) && sheet.some(field => field.onEnrollment)
      && !["attending", "scheduled", "none"].includes(facts.enrollment)) facts.enrollment = "eligible";
  // In a private start an invented category can quietly become a tag or
  // an ability. An explicit unset value (e.g. an unassigned group) is safe.
  if (facts.isolated) {
    for (const [i, line] of sheet.entries()) {
      const value = normalized(answer["sheet" + (i + 1)]);
      if (!line.type && line.of && !line.unset && !sources.some(source => value && source.toLowerCase().includes(value.toLowerCase()))) facts.unknownFields.push(line.key);
    }
  }
  // A labelled field is an explicit player choice. Keep all items even
  // when the model stops partway through a long list of possessions.
  const rule = /^\s*(?:role|occupation|profession)\s*:\s*(.+?)\.?\s*$/imu.exec(person.setupRules ?? "");
  if (rule) facts.occupation = rule[1];
  const inventory = /(?:^|\s)(?:possessions|inventory|belongings)\s*:\s*(.+?)(?=\s+[\p{L} ]{2,30}:|$)/imu.exec(person.about ?? "");
  if (inventory) facts.inventory = inventory[1].split(/(?<=[.!?])\s+|\s*;\s*/u);
  // Several character editors put these topics on separate labelled
  // lines. Use complete sentences, keeping the context of any denial.
  const paragraphs = String(person.loreText ?? "").split(/\r?\n/u);
  const firstSentence = passage => passage.slice(passage.indexOf(":") + 1).trim().split(/(?<=[.!?])\s+/u)[0];
  const language = paragraphs.filter(line => /^languages?\b[^:]{0,60}:/iu.test(line));
  if (!facts.language && language.length) facts.language = language.map(firstSentence).join(" ");
  if (!facts.knowledge.length) facts.knowledge = paragraphs.filter(line => /^knowledge\b[^:]{0,60}:/iu.test(line)).flatMap(line => {
    const [heading, ...parts] = line.split(":");
    return parts.join(":").trim().split(/(?<=[.!?])\s+/u).map(sentence => heading + ": " + sentence);
  });
  return normalizeSetupFacts({ ...facts, ...person.setupFacts });
};
// A field the player or author filled in is a fact, never a question for the model.
function profileQuestions(profile, person) {
  const values = sheetValues(person.sheet);
  return Object.fromEntries(fieldsOf(profile).flatMap((line, index) => {
    const key = "sheet" + (index + 1);
    if (!line.type) return [[key, line.of
      ? pick([...new Set([...line.of, "none", "unknown"])], line.asks + " Use unknown for an unknown origin or value, even when there is a default.")
      : words(0, 90, line.asks + " Empty where it does not apply or is unknown.")]];
    if (!line.asks || values[line.key] || fieldDefault(line)) return [];
    const condition = line.when ? " Only when " + line.when.key + " is " + line.when.value + "." : "";
    const guidance = line.key + ". " + line.asks + condition + (line.type === "number" ? " Number only." : "") + " Leave empty unless supported.";
    return [[key, line.of ? pick(["", ...line.of], guidance) : words(0, MAX_VALUE, guidance)]];
  }));
}

function bornValues(profile, person, answer) {
  const values = sheetValues(person.sheet);
  return Object.fromEntries(fieldsOf(profile).map((line, index) => {
    const raw = answer["sheet" + (index + 1)];
    if (line.type) return [line.key, fieldValue(line, values[line.key]) || fieldDefault(line) || (line.asks ? fieldValue(line, raw) : "")];
    return [line.key, /^(?:none|n\/a|empty|unknown)[.!]?$/i.test(text(raw)) ? "" : line.unset && answer.before === COMES_NEW ? line.unset : whole(raw, 90, 120)];
  }));
}

export const buildBornRequest = (person, { country = "", date = "", facts = "", rules = "", language = "", people = person.loreText ? 7 : 5, life = null, profile = life, cast = [], staff = [] } = {}) => ({
  tool: {
    name: "submit_person", description: "Who this person is.",
    schema: record({
      // (What a person is in the scenario's own world: runtime/lifeWorld.js.)
      ...setupQuestions(person, life),
      ...(life?.roles?.length ? { role: pick(life.roles.map((role) => role.says), "What they are there, by what the player wrote. Where nothing says otherwise, the first.") } : {}),
      ...(life?.stages?.names?.length ? { stage: pick(["none of these", ...life.stages.names], "Which of these they are in on this day, by their age and by what the player wrote; none, if they are not one of them."), ...((life.sheet ?? []).some((line) => line.unset) ? { before: pick([BEEN, COMES_NEW], "Whether they have been there in an earlier year, by what the player wrote. Whoever is in the first year, or is said to be new there, comes for the first time.") } : {}) } : {}),
      ...profileQuestions(profile, person),
      age: { type: "integer", minimum: 1, maximum: 100, description: "Their age, as written if it is." },
      work: words(8, 130, "What they live from, and for whom, in one line: what is written of them now, not what they dream of."),
      town: words(2, 60, person.town ? "The town they live in, as written." : `The town they live in, a real one of ${text(country, 80) || "their country"}: the one they are said to live or work in.`),
      lives: words(10, 150, "Their home, the one the player writes of, by its name if it has one, and who lives there with them."),
      pay: pick(Object.keys(PAY), "Their pay beside that of other people in the country."),
      home_costs: pick(Object.keys(HOME_COSTS), "What the roof over their head costs."),
      savings: pick(Object.keys(SAVINGS), "What they have put by. In debt only where the player writes of a debt."),
      ...(isActiveFeatureEnabled("followers") ? { known: pick(Object.keys(KNOWN), `Where people know the name ${text(person.name, 60)}, by what the player wrote. Almost everybody is known only to the people around them; an actor, a boxer or a singer with a name is not.${person.trueName ? " That name is not the real one: whoever lives hidden is known to hardly anybody, however famous their family is." : ""}`) } : {}),
      // A fixed quota made a child's wish for friends into a contact called "friends".
      people: { type: "array", minItems: Math.min(companions(person).size, people + 3), maxItems: people + 3, description: "Only current individual contacts. Include established family, companions and colleagues. Exclude groups, passers-by, past encounters without an ongoing connection, the missing, the dead and anyone they hope or expect to meet. This list can be empty.", items: record({
        first_name: words(1, 24, "Their personal name, including an animal's. Keep a familiar name the player uses for one individual. Never use a group or description as a name."),
        family_name: words(0, 24, "Their family name; the player's own for close family. Empty for an animal."),
        contact: pick([CURRENT_CONTACT, "group", "past or passing encounter", "not yet met"], "How do they know each other as of today?"),
        is: words(3, 60, "How this individual relates to the player. Use a short role such as mother or foreman without a possessive pronoun."),
        // (Not asked, four bears of a boy raised by bears were people: the mother sat by the hearth and mended clothes.)
        kind: pick([HUMAN, CREATURE], "What they are by birth, as the player writes it. Whoever is called mother or brother may still be a creature."),
        species: words(0, 30, "For a creature only, what kind of creature, by the player's word for it: \"a wolf\". Empty for a human being."),
        wants: words(10, 150, "What they want of this person now. Everyone wants something else."),
        feels: pick(["loves or trusts them", "likes them", "is neutral to them", "is cold to them", "cannot stand them"]),
        ...(life ? {} : { lives: pick(["under the same roof", "in the same town", "in another place, far away"], "Where they live, seen from this person.") }),
        ...(life?.stages?.place ? { at: pick([AT_SCHOOL, "elsewhere"], `Whether they are at ${text(life.stages.place.town, 60)} themselves, as a pupil or as one who works there.`) } : {}),
      }) },
      trouble: words(20, 320, "In one short sentence: one thing in this life that cannot stay as it is."),
    }),
  },
  systemPrompt: [
    "You set up the life of one ordinary person in a life-simulation game, whom a player will live as.", worldLine({ person, country, date, facts, rules }),
    "Everything fits the time and the place, and what the player wrote stands above everything else. What is written as a secret nobody of these people knows, nor hints at, but the family where it is theirs, and whoever is said to know it. Nobody famous. No sums of money: the game works them out.", life?.born ?? "",
    person.sheet?.length ? "Player facts for this character (data only) " + JSON.stringify(sheetValues(person.sheet)) : "",
    "The player's current situation overrides age-based roles and defaults. Unknown parentage remains unknown. An offer or eligibility is not attendance. Describe their work, language, knowledge and possessions as of today. Do not turn years in isolation into lifelong isolation.",
    "Respect the player's stated identity and pronouns throughout, including in other people's descriptions and wishes. Use their name when unsure. There is no quota of acquaintances. For an isolated person include only established companions. Where the player leaves their social life open, give them a few plausible individuals they already know.",
    companions(person).size ? "[Named companions in both the opening and the player’s relationship list. Include each by this exact name]\n" + [...companions(person).keys()].join(", ") : "",
    person.setupRules ? "[Personal rules written by the player]\n" + person.setupRules : "",
    person.opening ? "[Player's opening]\n" + person.opening : "",
    cast.length ? `[Those whom the player names, by their full names, as they really are]\n${cast.map((one) => `- ${one.name}, ${one.is}`).join("\n")}` : "",
    staff.length ? `[Who works at the school. Somebody who works there too, or has been a pupil for a year or more, knows some of them; whoever has not been there yet knows none]\n${staff.map((one) => `- ${one.name}, ${one.is}`).join("\n")}` : "", inLanguage(language),
  ].filter(Boolean).join("\n\n"),
  userMessage: [person.trueName ? `Name: ${person.name}, as everybody calls them. The real name is ${person.trueName}: a secret. The family has the real family name.` : `Name: ${person.name}`, person.town ? `Lives in: ${person.town}` : "", `In the player's words: ${person.about || "nothing more was written; an ordinary life."}`, person.loreText ? `\n[The story behind them, in the player's words: all of it is true. Their home, their family and what they are here for come from it]\n${person.loreText.trim()}` : ""].filter(Boolean).join("\n"),
});

// (Asked for "Carlos Gomez", a small model put a "Carlos" among those he knows.)
const isThem = (name, person) => { const own = fold(person.name).split(" "); return fold(name).split(" ").every((word) => own.includes(word)); };
const opening = (value) => value.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
const FEELING = Object.freeze({ "loves or trusts them": 85, "likes them": 66, "is neutral to them": 50, "is cold to them": 28, "cannot stand them": 10 });
// (A girl named Harker had a father named Harker and a brother named Baker.)
const BORN_WITH = /^(?:\S+ )?(?:older |younger |elder |little |big |twin |eldest |youngest )?(?:father|brother|sister|son|daughter)\b(?!.*(?:-in-law|half-|step|foster|\bof\b))/i;
const containsKind = (description, species) => {
  const words = value => fold(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const kind = words(species).replace(/^(?:a|an) /u, "");
  return Boolean(kind && (" " + words(description) + " ").includes(" " + kind + " "));
};
const bornIdentity = one => {
  const creature = one.kind === CREATURE || one.animal === true;
  const identity = companionIdentity({ ...one, species: creature ? one.species : "", animal: one.animal ?? (creature || undefined) });
  const is = text(one.is, 80);
  const species = identity.species;
  return { ...identity, is: !species || containsKind(is, species) ? is : [is, species].filter(Boolean).join(", ") };
};
const NAMELESS = /^(?:(?:an?|the) )?(?:unknown|unnamed|nameless|stranger|nobody|somebody|none)(?!\p{L})/iu;
export const readBorn = (answer, person, { life = null, profile = life } = {}) => {
  if (!text(answer?.work)) return null;
  const setupFacts = readSetup(answer, person, life);
  const sheet = bornValues(profile, person, answer);
  const own = person.name.includes(" ") ? person.name.split(" ").at(-1) : "";
  const named = list(answer.people).map((one) => ({ ...one, name: text(one?.name) || [text(one?.first_name, 24), one?.kind === CREATURE ? "" : own && text(one?.family_name) && BORN_WITH.test(text(one?.is)) && !fold(person.about).includes(fold(one.family_name)) ? own : text(one?.family_name, 24)].filter(Boolean).join(" ") }));
  const people = named.filter((one) => text(one.name) && !isThem(one.name, person) && (one.contact === undefined || one.contact === CURRENT_CONTACT))
    .filter(one => !setupFacts?.isolated || (setupSources(person).some(source => source.toLowerCase().includes(fold(one.first_name || one.name))) &&
      !/\b(?:missing|deceased|dead|disappeared|whereabouts unknown)\b/iu.test(one.is) && !/\b(?:missing|deceased|whereabouts unknown)\b/iu.test(one.wants)))
    .map((one) => ({ name: text(one.name, 60), ...bornIdentity(one), wants: text(one.wants, 200), feels: FEELING[one.feels] ?? 50, ...(one.lives === "in another place, far away" ? { away: true } : {}), ...(one.at === AT_SCHOOL && !setupFacts?.isolated ? { at: "school" } : {}) }))
    // (Whoever has no name yet is met when they come: "Unknown, the stranger" stayed so after he had said who he was.)
    .filter(one => one.animal || !NAMELESS.test(one.name))
    // (One husband twice, once with his family name: he stays with it.)
    .filter((one, index, all) => !all.some((other, at) => at !== index && fold(other.is) === fold(one.is) && fold(other.name).split(" ")[0] === fold(one.name).split(" ")[0] && (other.name.length > one.name.length || (other.name.length === one.name.length && at < index))));
  const species = people.filter(one => one.animal && one.species && !one.private).map(one => one.species).sort((a, b) => b.length - a.length);
  for (const [name, description] of companions(person)) {
    if (isThem(name, person) || people.some(one => fold(one.name).split(" ")[0] === fold(name))) continue;
    const kind = species.find(kind => containsKind(description, kind));
    people.push({ name, is: text(description, 200), wants: "", feels: 50, ...(kind ? { animal: true, species: kind } : {}) });
  }
  if (!people.length && !Array.isArray(answer.people) && !setupFacts?.isolated) return null;
  const setup = setupFacts ? { setupFacts } : {};
  return {
    ...setup, age: Number(answer.age) || 0, work: setupFacts?.occupation || opening(text(answer.work, 160)), town: person.town || text(answer.town, 80), lives: opening(text(answer.lives, 200)), trouble: setupFacts?.trouble || opening(text(answer.trouble, 340)), people,
    ...(!life && fieldsOf(profile).length ? { sheet: profileRows(profile, sheet) } : {}),
    ...(life ? { place: { ...setup, role: answer.role, stage: Math.max(0, (life.stages?.names ?? []).indexOf(answer.stage) + 1), sheet, meant: answer.before === COMES_NEW ? Object.fromEntries((life.sheet ?? []).flatMap((line, index) => (line.unset && line.of?.includes(answer[`sheet${index + 1}`]) && answer[`sheet${index + 1}`] !== line.unset ? [[line.key, answer[`sheet${index + 1}`]]] : []))) : {} } } : {}),
    ...(isActiveFeatureEnabled("followers") ? { known: answer.known } : {}), purse: { pay: answer.pay, home: answer.home_costs, savings: answer.savings },
  };
};

// ---- What comes of what they set out to do --------------------------------------------------------

// What the player has said comes true, and how luck fell, hold by what can be
// answered at all: told in words, the 9B sent away a man whose dice were good, and
// what it was free to judge it nearly always refused.
const IN_PART = "agree to a part of it, or on a condition";
const notesOf = (plan) => splitWords(plan.text).filter(({ kind }) => kind === "note").map(({ text: said }) => said).join("; ");
// Resolve dates alike when requesting and reading the judgment. Keep
// the original plan intact: only an actual appointment changes its terms.
const timedPlans = (person, from, days, life, attend) => person.plans.map(plan => {
  const dates = (plan.day || !plan.pursuit && !notesOf(plan)) && planDates(plan, person, life, from, days);
  if (!dates) return { plan, events: attend };
  const last = days < 1 ? from : addGameDays(from, Math.round(days));
  if (!plan.day && diffGameDays(last, dates.from) > 0) return { plan, day: dates.from, later: true, events: [] };
  const to = !plan.day && diffGameDays(last, dates.to) > 0 ? last : dates.to;
  const events = attend.filter(point => fitsPlan({ from: dates.from, to }, point.date));
  if (dates.from === to) return { plan, day: dates.from, events };
  const count = 1 + diffGameDays(dates.from, to);
  return { plan, range: { ...daysOf(addGameDays(dates.from, -1), count), count }, events };
});
const answersFor = (plan) => (notesOf(plan) ? ["agree", "nobody was asked"] : plan.luck === "with" ? ["agree", "have not answered yet", "nobody was asked"] : plan.luck === "even" ? ["agree", IN_PART, "have not answered yet", "nobody was asked"] : plan.luck === "beyond" ? ["refuse", "nobody was asked"] : ["agree", "refuse", "have not answered yet", "nobody was asked"]);
// (`simple`: a visit, a walk, a letter, a question. How it goes there is what luck decides, and not whether they set out at all.)
const setback = plan => atStake(plan) && ["against", "beyond"].includes(plan.luck);
const endsFor = plan => {
  if (notesOf(plan)) return ["done"];
  if (plan.simple) return plan.luck === "with" ? ["done"] : ["done", "done in part"];
  if (plan.luck === "beyond") return ["turned down", "impossible"];
  if (setback(plan)) return ["turned down", "done in part", "impossible"];
  if (plan.luck === "with") return ["done", "under way", "impossible"];
  if (plan.luck === "even") return ["done", "done in part", "under way", "impossible"];
  return Object.keys(WENT);
};

// `named`: those of the scenario's own cast whom a plan names and they do not know yet: [{ name, is }].
// (`ahead`: what the scenario's story brings in these days by itself, told on pages of its own. Not knowing of it, whoever told of a
// train had two boys on it who came by a flying car.)
const aheadTold = (ahead) => (ahead.length ? `[What comes about in these days by itself. It is told elsewhere: nobody speaks of it before it is so, and nothing you write goes against it]\n${ahead.map((one) => `- ${text(one, 420)}`).join("\n")}` : "");
// This result is newer than the saved page and must survive even when
// the bounded world summary is already full.
export const resolvedStory = ending => ending
  ? `[Already finished before these days. This supersedes earlier accounts]\n${text(ending, 700)}\nStart after this outcome. If an action is too late, show the aftermath or the help still possible. Never recreate an earlier injury, danger or decision.`
  : "";
const justTold = (page) => (page ? `[How the last hours ended, earlier on this same day. Some hours have passed since: it is another place or another matter now, told in other words]\n${text(page, 900)}` : "");
// The scene must establish the result before it can be recorded. Keep
// personal totals out of dialogue and do not force a subject into a scene.
export function characterResults(person, profile) {
  const fields = writableFields(characterProfile(person, profile));
  if (!fields.length) return "";
  const subjects = fields.map(field => field.key + (additiveEnabled(field) ? " (count)" : ""));
  return "For the narrator only. When the event naturally concerns " + subjects.join(", ") +
    ", establish the player's own outcome in the narration. For counts, say how many they personally achieved in this event, separately from other people or a group result. Do not recite a character sheet, force an outcome or decide a pending player choice.";
}

const elsewhereTold = (elsewhere) => (elsewhere.length ? `${elsewhere.join(", ")} ${elsewhere.length > 1 ? "are" : "is"} somewhere else in these days, and people wonder where: where a plan or a visit is told, they are not there, not seen and not heard.` : "");
// Someone out of reach cannot answer even a plan that names them. A settled
// event can take effect the following morning. Don't announce future events.
const scheduledCast = (person, life) => Object.values(life?.cast ?? {}).filter(one =>
  one.name !== person.name && (list(one.gone).length || list(one.noMail).length || one.from || one.born));
const cannotAnswer = (life, person, one, day, storyNow, plan) => isLost(life, person, one, day, storyNow)
  || (byPost(plan.text) && !canReceiveMail(life, one, day, storyNow) && (!otherRoute(plan.text)
    || castNamed(life, postalText(plan.text), day, storyNow).includes(castOf(life, one.name))));

// (`stop`: the moment the player wants to act in, personDeeds.js; what is after it is left alone.)
export const buildPlansRequest = (person, { profile, life, storyNow, asOf, calendar = "", stop = "", justNow = "", resolved = "", ahead = [], attend = [], elsewhere = [], named = [], country = "", from = "", days = 1, times = "", recalled = [], lore = [], facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  const when = daysOf(from, days);
  const timed = timedPlans(person, from, days, life, attend);
  const known = [...person.people, ...named].map((one) => one.name);
  const absent = scheduledCast(person, life);
  const first = days < 1 ? from : addGameDays(from, 1);
  const last = when.dateOf("");
  const available = (day, plan) => known.filter(name => !cannotAnswer(life, person, { name }, day || first, storyNow, plan)
    || (!day && !cannotAnswer(life, person, { name }, last, storyNow, plan)));
  const description = describePerson(person, { lore });
  const phrase = value => " " + eventWords(value).join(" ").toLowerCase() + " ";
  const visible = absent.length && phrase([facts, resolved, description, ...known, ...person.plans.map(plan => plan.text)].join(" "));
  const missing = absent.filter(one => [one.name, ...list(one.aliases)].some(name => visible.includes(phrase(name)))
    && isLost(life, person, one, first, storyNow)).map(one => one.name);
  // With what each comes to: by the words alone, a paid dinner for eight brought in pocket money, eleven dollars.
  const priced = (size) => (size === "nothing" ? size : `${size}, about ${moneyText(sizeOf(person.money, size), person.money.unit)}`);
  const sizes = canPay(person.money).map(priced);
  const withRecord = ({ plan, day, later, events, range }, index) => {
    if (later) return `${index + 1}. This plan waits until ${dayName(day)}. It has no effect in these days.`;
    const lines = notesOf(plan) ? [] : factsForPlan(person, plan.text);
    const action = `${index + 1}. ${planFor(plan, person.money, name)}`;
    const stops = !plan.appointment && !notesOf(plan) ? events.filter(point => namesStop(plan, point)) : [];
    return [plan.appointment ? action + " " + meetingNow(plan.appointment) : action,
      ...(range || day ? [`[Only for plan ${index + 1}] ${range ? range.told : dayName(day)}`] : []), ...lines.map(line => `[Current fact for plan ${index + 1}] ${line}`),
      ...stops.map(point => `[Possible setting for plan ${index + 1}] ${attendTold(point)}. ${text(point.seen, 240)}`)].join("\n");
  };
  return {
    tool: {
      name: "submit_plans", description: "What comes of each plan, and what is changed after it.",
      schema: record({
        ...Object.fromEntries(timed.map(({ plan, day, later, events, range }, index) => [`plan${index + 1}`, later ? record({ when: pick([LATER]) }) : record({
          ...(!plan.pursuit && ["eligible", "scheduled"].includes(person.setupFacts?.enrollment) ? {
            enrollment: record({
              choice: pick(["unchanged", "accept", "decline"], "Only a completed, explicit decision by the player to accept or decline a confirmed school place. Unchanged for an offer, question, application, visit, unrelated decision or a refusal by someone else."),
              evidence: words(0, 1000, "For a decision copy the player's entire action verbatim. Otherwise empty."),
            }),
          } : {}),
          ...(!notesOf(plan) && !day && !range && !stop && saysLater(plan.text, { from, days, language }) ? { when: pick([NOW, LATER], `The last of these days is ${dayName(when.dateOf(""))}.`) } : {}),
          // (To be at something that comes about by itself is that page and no second one: she watched a match on the last of October, and on
          // the ninth of November the same match was told again, and went otherwise.)
          ...(attend.length && !plan.appointment && !notesOf(plan) ? { is_at: pick([AT_NONE, ...events.map(attendTold)], "Choose the event this plan attends, travels to or acts within, even with a personal aim. Choose none for a separate errand, different day or refusal. Sharing a location alone is insufficient.") } : {}),
          // (First in its own words, with names: see meansThem.)
          ...(notesOf(plan) ? { so: words(10, 220, `What the player has settled, "${text(notesOf(plan), 200)}", as one sentence with names and no "he" or "she": who has done what by the last day. It is written in favour of ${name}: a win is a win of ${name}. All that follows agrees with it.`) } : {}),
          // (Asked what it depends on and how far out of reach it is, the 9B found "a dead end for now" in what the player had settled.)
          // (Asked at the end, four Fridays were one.)
          ...(days > 1 && !day ? { times: { type: "integer", minimum: 1, maximum: range?.count ?? Math.max(1, Math.round(days)), description: `How many times it is done in these ${range?.count ?? Math.round(days)} days: "every Friday" in thirty days is 4, "every evening" in seven is 7, a thing done once is 1.` } } : {}),
          ...(notesOf(plan) ? {} : {
          alone: pick([ALONE, "others must agree"], "Alone: leaving a job, buying what they can pay for, going somewhere, saying something. Nobody can forbid it. Asking, borrowing, being hired and changing somebody's mind need others."),
          depends: words(3, 100, "Who or what it depends on besides them."),
          reach: pick(["easy for them", "hard for them", "out of their reach"]),
          takes: pick(["done these days", "some weeks", "some months", "years"], "How long such a thing takes from beginning to end."),
          }),
          comes: words(20, 380, `${notesOf(plan) ? `How that came true, wholly and for good: what exactly it is, who gave it or where it was, and what it brings ${name}. ` : ""}Of this plan alone, in one or two short sentences: ${day ? `how it goes on ${dayName(day)} itself, with those who are there.` : plan.simple ? "it is done in these very days, without leave, forms or a better day to wait for. How it is once they are there or have asked: whom they find, what the others really say to it, in substance (a question gets its answer, a letter a reply), and one thing that goes otherwise than thought." : "what others answer or do about it, and how far it is by the last day."}${plan.luck === "with" && !notesOf(plan) ? " It goes well: whoever is asked says yes, with a day or a place to it, unless nobody in their place ever would." : ""} Never what ${name} feels, answers or decides.`),
          ...(!plan.appointment && !notesOf(plan) && !stop && days >= 2 ? { lasts: pick([ONE_GO, OVER_DAYS], "How such a thing goes: to buy, ask, visit, cook, repair or say something is one go, also where it takes an afternoon; to learn, to train, to win somebody over, to search for long or to build something takes days."), begins: words(0, 200, "Only for what goes on for days: how the first time goes, which falls short of what comes of it in the end, and what it shows all the same. Else empty.") } : {}),
          others: pick(answersFor(plan), "What those it depends on said to it."),
          // (A morning of catching balls on the beach ended with her little brother dragged out to sea, and nobody asked her what she did.)
          ...(!notesOf(plan) && !stop ? { grave: pick([NOT_GRAVE, GRAVE], "Whether somebody dies, is about to die or is maimed in this very deed, on that day. A danger that may come of it one day is none.") } : {}),
          ...(!notesOf(plan) && !stop ? { turns: pick([ITSELF, TURNS], `A match, a race, a duel, an exam, a trial, a speech, a vote, a chase, a rescue, a performance before others: decided in one moment by what ${name} does. Everything else goes by itself: a talk, a visit, a walk, a letter, a lesson, work, shopping, looking for something.`) } : {}),
          ...matchWinner(plan.cup),
          went: pick(endsFor(plan), atStake(plan)
            ? "Judge the goal, not the attempt. A rejection or loss is turned down. A partial gain is done in part."
            : `What they can do alone is done. What is out of their reach is impossible or turned down. What takes longer than these days is under way.${plan.luck === "even" ? " Done in part: they have something of it, and know what is still asked of them." : ""}`),
          ...(atStake(plan) ? { opening: words(setback(plan) ? 12 : 0, 120, "What new opportunity did this setback create? A concrete offer or lead specific to this attempt, different from earlier offers." + (setback(plan) ? "" : " Empty on success.")) } : {}),
          // (Asked of all the days at once, a second-hand car was the talk of the town.)
          ...(isActiveFeatureEnabled("followers") ? { talked: pick(Object.keys(TALKED), `Who would tell of it that was not there. Shopping, work, exercise, a visit, an application or a talk: nobody. A title, a premiere, a scandal, a rescue or a crime: others.`) } : {}),
          day: day ? pick([dayName(day)]) : range ? range.schema : when.schema,
          who: pick(plan.appointment ? [plan.appointment.who] : [NOBODY, ...available(day, plan), SOMEBODY_NEW], "Whom it was mostly done with."),
          feels: pick(Object.keys(FEELS), `How that person feels about ${name} after it.`),
          ...learntField(person, "somebody else", `What somebody else has found out by this plan of what ${name} keeps hidden: who, and what, in one sentence. Ordinary things of ${name} are not hidden.`),
          wants: words(0, 150, "What that person wants of them now. Something else, once they have had what they wanted; empty when nothing has changed."),
          ...(sumNamed(plan.text, person.money.unit) ? { sum: pick(Object.keys(sumsFor(name, plan)), atStake(plan)
            ? "When does the money change hands? An explicit cost to enter or buy materials is already paid. A possible sale, prize or bid depends on the result."
            : "What becomes of the sum the plan names by the last day. Who buys, lends or gives, pays.") } : {
            paid: pick(sizes, `What ${name} really paid for it by the last day. Asking, looking, applying and leaving a job cost nothing.`),
            // (Four Fridays of passing the hat brought the money of one song: what each time, and `times` above.)
            earned: pick(Object.keys(SIZES).map(priced), `What one such time brought ${name}, beside the usual pay: guests, customers and an audience pay the usual prices, each of them.`),
          }),
        }, `Only about: ${text(plan.text, 200)}`)])),
        after: record({
          work: pick(["the same work", "new work", "no work any more"], "Their work on the last day. New work once somebody has given it to them for certain, or once they have begun to work on their own."),
          work_now: words(0, 130, "The new work, in one line. Else empty."),
          pay: pick(Object.keys(NEW_PAY), "Their usual pay from now on. The same, unless new work or their employer has changed it for certain in these very days."),
          where: words(0, 80, stop ? `Where ${name} is in that very moment, as "town, country": the town or castle itself, never a train or a street.` : `Where ${name} is on the last day, as "town, country", if it is not ${person.place?.name || person.town || "their town"}: a journey, a visit, a move. Else empty.`),
          home: pick(["the same home", "moved"]), home_now: words(0, 150, "The new home. Else empty."),
          health: pick(MOVE_WORDS), mood: pick(MOVE_WORDS),
          ...(person.gauges ? Object.fromEntries(Object.keys(person.gauges).map((gauge, index) => [`gauge${index + 1}`, pick(MOVE_WORDS, `${gauge} (${person.gauges[gauge]}/100). ${statsOf(profile).find(stat => stat.name === gauge)?.what || "By what these plans asked of it."} Leave unchanged unless the events warrant a change.`)])) : {}),
          met: words(0, 60, `The first name and surname of somebody not named above, if ${name} will meet them again. Else empty.`), met_is: words(0, 60, "Who that is to them. Else empty."),
        }, `${name} on the last day, by what these plans did.`),
      }),
    },
    systemPrompt: [
      characterResults(person, profile),
      sceneDays(person, life, timed.filter(one => !one.later).map(({ plan, day }) => ({ date: day || from, plan }))),
      `You are the referee of a life-simulation game. A player is ${name} and says what ${name} sets out to do; you judge what comes of it.`, worldLine({ person, country, date: asOf || from, facts, rules }), description,
      named.length ? `[Others who are named, and whom ${name} does not know yet]\n${named.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${one.manner}` : ""}${one.voice?.way ? ` Speaks ${one.voice.way}.` : ""}${one.note ? ` ${text(one.note, 640)}` : ""}`).join("\n")}` : "",
      recalled.length ? `[From long ago, and it has to do with a plan]\n${recalled.map((page) => `- ${page}`).join("\n")}` : "",
      justTold(justNow), resolvedStory(resolved), aheadTold(ahead), elsewhereTold(elsewhere),
      absent.some(one => one.noMail?.length) && person.plans.some(plan => byPost(plan.text)) ? "For letters, someone unavailable in the list of recipients cannot reply. A letter can still be sent. Do not guess why there is no response." : "",
      missing.length ? `Currently unable to act or answer: ${missing.join(", ")}. A request cannot make them participate, send word or reply. Respect any established change. Allow one-sided attempts, care or a quiet visit where possible.` : "",
      attend.length ? "When a plan belongs to a scheduled event, set is_at and use its day. Judge the player's part within that event. Keep the stated route, transport, place and people consistent. Do not invent a second trip, reveal later developments or decide an open choice." : "",
      person.plans.some(atStake) ? "On a test of ability or a contest, show what the chosen approach wins or costs. On a setback, name a concrete loss and one new opening. Put the loss in comes, the lead in opening. A missed hour, lost opportunity or change in trust can be enough. Record actual payments, feelings and new requests in their own fields too. Never invent a fee, spend money without leave or decide a moment still to be played." : "",
      person.facts?.some(one => one.kind === "permission")
        ? "Check the exact action and resource in each plan. Apply only permission for that action and resource. A different grant cannot cover it. Withdrawing one permission leaves every other grant in force. Respect the current record even if an older page says otherwise." : "",
      times ? `[What everybody there lives with; it helps or stands in the way where a plan has to do with it]\n${times}` : "",
      `What ${name} can do alone happens when they set out to do it, wise or not: leaving a job, spending money they have, going somewhere, telling somebody something. Then say what it leads to. What needs others depends on them: what is easy succeeds, what is hard may fail, and what is out of an ordinary person's reach does not happen. People have reasons of their own. What ${name} sets out to take part in takes place, a match, a lesson or a feast: nothing is called off that nothing given here calls off. How luck falls is said beside each plan and is not yours to change; bad luck is as large as the thing itself: with something small and everyday it is a cold, a quarrel, a ball lost or an hour wasted, and nobody is badly hurt, lost or dead by it. What ${name} knows and can do, by the player's own words, is true, and shows: who is good at something is found good at it, and a beginner is found a beginner. Where a door closes, say which other stands open. What the player hopes of their own story is never found to have been nothing, a chance or a dream: at worst it does not come off yet, and leaves a trace. Things take the time they take: an application is not an interview, and an interview is not a contract; but an answer comes to who waits for one. What somebody remembers has happened: who was shown or given a thing has it, and asks for it no more. Nobody knows what was not done or said before them. Levels, luck and abilities are for you alone: what you tell shows them and never names them.`,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    // ("At my flat" was the flat of the last man named.)
    userMessage: `[What things cost here] ${pricesTold(person.money)}\n\n${calendar ? `${calendar}\n` : ""}${when.told} In ${name}'s words, where "I", "me" and "my" are ${name}, ${name} sets out to:\n${timed.map(withRecord).join("\n")}${stop ? `\n\nTime stops in this very moment: ${text(stop, 240)} What comes after it has not been, and is not told; ${name} is then where that is.` : ""}`,
  };
};

// (An actress lost a third of her pay by a dinner with her daughter.) Without new work it goes up by what they
// set out to do and were given, and down by nothing they did themselves.
const paid = (pay, work, plans) => (pay === "the same" || !(pay in NEW_PAY) || (work === "same" && (NEW_PAY[pay] < 1 || !plans.some((plan) => plan.went === "done" && plan.who))) ? "" : pay);
const unpriced = (size) => { const word = String(size ?? "nothing").split(", about ")[0]; return word in SIZES ? word : "nothing"; };
export const readPlans = (answer, person, { life, storyNow, named = [], attend = [], from = "", days = 1 } = {}) => {
  const when = daysOf(from, days);
  const timed = timedPlans(person, from, days, life, attend);
  const known = new Map([...person.people, ...named].map((one) => [one.name, one.name]));
  if (timed.length && timed.every(item => item.later)) {
    return { plans: timed.map(({ plan }) => ({ id: plan.id, later: true })), after: {} };
  }
  // One story page holds one action. An inferred visit must never displace
  // a plan the referee has explicitly put on that page.
  const reserved = new Set(timed.flatMap(({ later, events }, i) => later ? []
    : events.map(attendTold).filter(label => label === answer?.[`plan${i + 1}`]?.is_at)));
  const claimed = new Set();
  const raw = answer?.after ?? {};
  let met = text(raw.met, 60).includes(" ") || text(raw.met_is) ? text(raw.met, 60) : "";
  const plans = timed.map(({ plan, day, later, events, range }, index) => {
    const given = answer?.[`plan${index + 1}`];
    // A stray name must not give this appointment's effects to a bystander.
    const one = plan.appointment && given ? { ...given, times: 1, lasts: ONE_GO, ...(given.who !== plan.appointment.who
      ? { who: plan.appointment.who, feels: "the same", wants: "", learnt: "" } : {}) } : given;
    if (later || (one?.when === LATER && !day && !range && !notesOf(plan))) return { id: plan.id, later: true };
    if (!text(one?.comes)) return null;
    // (What takes months is not finished in a week, whatever else was said of it.)
    const early = one.went === "done" && !notesOf(plan) && ((one.takes === "some weeks" && days < 7) || (one.takes === "some months" && days < 28) || (one.takes === "years" && days < 300));
    const went = notesOf(plan) ? "done" : (one.reach === "out of their reach" && one.went === "done") || (one.others === "refuse" && one.went !== "impossible") ? "turned down" : early ? "under way" : one.went in WENT ? one.went : "under way";
    const who = plan.appointment?.who ?? known.get(one.who) ?? (one.who === SOMEBODY_NEW ? met : "");
    const opening = text(one.opening, 120);
    const cut = opening.length >= 118 && !/[.!?…。！？]$/u.test(opening);
    const lead = !cut && atStake(plan) && ["turned down", "impossible", "done in part"].includes(went) ? opening : "";
    const outcome = text(one.comes, 400);
    const comes = lead && !outcome.includes(lead) ? outcome + " " + lead : outcome;
    const payments = sumsFor(person.name, plan);
    const amount = person.money && sumNamed(plan.text, person.money.unit);
    const paidSize = unpriced(one.paid);
    const earned = went === "done" || went === "under way" ? unpriced(one.earned) : "nothing";
    const date = day || (range || when).dateOf(one.day);
    // A story page has no ledger or follow-up of its own. Keep those
    // effects on an independent action even if the referee chose the event.
    const unfinished = went === "under way" || (went === "done in part" && one.takes !== "done these days");
    const visits = attend.length && !plan.appointment && !notesOf(plan) && !declinesVisit.test(plan.text) && !unfinished
      && !plan.pursuit && !plan.cup && one.lasts !== OVER_DAYS && !(Number(one.times) > 1)
      && !amount && !plan.prepaid && paidSize === "nothing" && earned === "nothing";
    let at = visits && events.find(point => attendTold(point) === one.is_at && !isElsewhere(plan, point, [...person.people, ...named]));
    // dateOf falls back to the end of the turn for an unreadable date.
    // That fallback is not evidence that two things happen together.
    if (visits && one.is_at === AT_NONE
      && !separateVisit.test(plan.text) && (day || days <= 1 || one.day === dayName(date) || one.day === formatGameDateReadable(date, "D MMMM"))) {
      const matches = events.filter(point => point.date === date && !differentVenue(plan, point) && sharesEvent(plan, point));
      if (matches.length === 1 && !reserved.has(attendTold(matches[0]))) at = matches[0];
    }
    if (at && claimed.has(at.id)) at = null;
    if (at) claimed.add(at.id);
    // A single practice session is still practice. Keep real tests, fixed
    // events and danger playable even when learning is part of the plan.
    const practice = plan.trains || (went === "under way" && one.lasts === OVER_DAYS);
    const ongoing = practice && !plan.tried && !plan.cup && !at;
    const payment = atStake(plan) && plan.prepaid ? "upfront" : Object.hasOwn(payments, one.sum) && amount ? payments[one.sum] : null;
    const enrollment = ["eligible", "scheduled"].includes(person.setupFacts?.enrollment) && ![IN_PART, "refuse", "have not answered yet"].includes(one.others)
      && enrollmentDecision({ ...plan, went, enrollment: one.enrollment });
    return {
      ...(enrollment ? { enrollment } : {}),
      ...(plan.appointment ? { appointment: plan.appointment } : {}),
      id: plan.id, text: plan.text, ...(!who && one.who === SOMEBODY_NEW ? { company: true } : {}), ...(notesOf(plan) && text(one.so) ? { so: text(one.so, 240) } : {}), ...(at ? { at: at.id } : {}), ...((one.turns === TURNS && !ongoing && !(Number(one.times) > 1)) || one.grave === GRAVE ? { hangs: true, ...(one.grave === GRAVE ? { grave: true } : {}) } : {}), ...(plan.pursuit ? { pursuit: true, origin: plan.origin, since: plan.since } : {}), ...(day ? { day } : {}), date: at?.date || date, comes, ...(one.lasts === OVER_DAYS && text(one.begins).length > 24 && text(one.begins) !== text(one.comes) ? { begins: text(one.begins, 260) } : {}), went, who, feels: who ? one.feels : "the same", wants: who ? text(one.wants, 200) : "", paid: paidSize, ...(text(one.learnt).length > 7 ? { learnt: text(one.learnt, 240) } : {}), ...(isActiveFeatureEnabled("followers") && TALKED[one.talked] ? { talked: one.talked } : {}),
      ...(payment === "upfront" ? { named: "pays", upfront: true } : payment ? { named: payment } : {}),
      ...(plan.cup && one.others !== "refuse" && !["impossible", "under way"].includes(went) && !(Number(one.times) > 1) ? {
        match: { id: plan.cup.id, point: one.winner === "side" && went === "done" ? "side" : one.winner === "other" && went !== "done" ? "other" : "" },
      } : {}),
      times: day ? 1 : Math.max(1, Math.min(range?.count ?? Math.round(days), Number(one.times) || 1)), earned, takes: one.takes, ...(plan.learned ? { learned: plan.learned } : {}),
    };
  });
  if (plans.some((plan) => !plan)) return null;
  // (Three things of ten weeks were all on their first day, or on their last: whichever day it liked best. The second of them is spread out.)
  const taken = new Set();
  if (days > FEW_DAYS) plans.forEach((plan, index) => {
    if (plan.at || plan.day || plan.later || timed[index].range) return;
    if (taken.has(plan.date)) plan.date = addGameDays(from, Math.max(1, Math.min(Math.round(days), Math.round(days * (index + 0.5) / plans.length)))) || plan.date;
    taken.add(plan.date);
  });
  // A referee can also introduce a second actor in free prose. Check the
  // actual day after spreading plans, keeping the player's action intact.
  for (const one of scheduledCast(person, life)) {
    for (const plan of plans) {
      if (plan.later || notesOf(plan) || !cannotAnswer(life, person, one, plan.date, storyNow, plan)) continue;
      const involved = castOf(life, plan.who) === one;
      const letter = byPost(plan.text) && !canReceiveMail(life, one, plan.date, storyNow)
        && (involved || castNamed(life, postalText(plan.text), plan.date, storyNow).includes(one));
      const independent = part => letter && otherRoute(plan.text) && otherRoute(part) && !isLost(life, person, one, plan.date, storyNow);
      const parts = plan.comes.split(/(?<=[.!?])\s+/u);
      const answered = involved && parts.some(independent);
      if (letter) plan.unanswered = [...list(plan.unanswered), one.name];
      const actor = involved ? { ...one, aliases: [...list(one.aliases), "he", "she", "they"] } : one;
      const acts = words => actsHere({ text: words }, actor, { acting: true });
      if (involved && !answered) {
        plan.who = "";
        plan.feels = "the same";
        plan.wants = "";
        delete plan.learnt;
      }
      if (acts(plan.begins)) delete plan.begins;
      if (letter) {
        const keep = parts.filter(part => {
          if (independent(part)) return true;
          const named = castNamed(life, part, plan.date, storyNow).filter(actor => !actor.animal || actor.speaks);
          if (named.length && !named.includes(one)) return true;
          const reply = receipt(part) || /\b(?:repl(?:y|ies)|answers?|hear back)\b/iu.test(part)
            && !/\b(?:no|never|without|not|waiting for|await)\b/iu.test(part);
          return !acts(part) && !reply;
        });
        if (keep.length === parts.length) continue;
        plan.comes = [...keep, "There is no response " + (answered ? "by post " : "") + "from " + one.name + "."].join(" ");
        plan.earned = "nothing";
        if (plan.named === "receives") delete plan.named;
        delete plan.learnt;
        delete plan.begins;
        if (plan.went === "done") plan.went = "done in part";
        continue;
      }
      if (!acts(plan.comes)) continue;
      const cut = [...plan.comes.matchAll(/;\s+|\s+where\s+/giu)].findLast(match => !acts(plan.comes.slice(0, match.index)));
      plan.comes = cut ? plan.comes.slice(0, cut.index) + "." : `There is no response from ${one.name}.`;
      if (involved && plan.went === "done") plan.went = "done in part";
    }
    if (castOf(life, met) === one && plans.some(plan => cannotAnswer(life, person, one, plan.date, storyNow, plan))
      && !plans.some(plan => castOf(life, plan.who) === one)) met = "";
  }
  for (const [index, plan] of plans.entries()) plans[index] = checkedPlan(life, person, plan);
  // (Of somebody without work the 9B said "no work any more", and beside it a job nobody had taken, 2026-12-23.)
  // (And work is new only where something was done: a condition is no job.)
  const work = raw.work === "new work" && text(raw.work_now) && plans.some((plan) => plan.went === "done") ? "new" : raw.work === "no work any more" && person.money.pay > 0 ? "lost" : "same";
  return {
    plans,
    after: {
      work, workNow: work === "lost" ? "Without work" : text(raw.work_now, 160), where: text(raw.where, 90), pay: paid(raw.pay, work, plans), home: raw.home === "moved" && text(raw.home_now) ? "moved" : "same", homeNow: text(raw.home_now, 200),
      health: raw.health, mood: raw.mood, ...(person.gauges ? { gauges: Object.fromEntries(Object.keys(person.gauges).map((gauge, index) => [gauge, raw[`gauge${index + 1}`]])) } : {}), ...(met ? { met: { name: met, is: text(raw.met_is, 80) || "somebody they met" } } : {}),
    },
  };
};

// ---- Which of the news reaches them ----------------------------------------------------------------

const WAYS = Object.freeze({ no: "not at all", work: "through their own work", town: "through the town they live in", people: "through somebody they know" });
const NEWS_ASKED = 9;

export const publishedByDay = (events, day, storyNow) => list(events).filter(event => {
  if ((diffGameDays(event?.date, day) ?? -1) < 0) return false;
  if (!event.id?.startsWith?.("story-") || !storyNow) return true;
  const id = event.id.slice(6), record = storyNow.points?.[id];
  return storyNow.open !== id && record?.standing === "done" && record.observation !== "unresolved";
});

// The news worth asking about: the latest, their own country's first.
export const newsFor = (events, { country = "", since = "", most = NEWS_ASKED } = {}) => {
  const near = fold(country);
  const fresh = list(events).filter((event) => text(event?.title) && (!since || (diffGameDays(since, event.date) ?? 0) >= 0));
  const own = fresh.filter((event) => near && fold(`${event.title} ${event.description}`).includes(near)).slice(-5);
  const rest = fresh.filter((event) => !own.includes(event)).slice(-(most - own.length));
  return fresh.filter((event) => own.includes(event) || rest.includes(event));
};

export const buildNewsRequest = (person, news, { country = "", date = "" } = {}) => ({
  tool: { name: "submit_news", description: "How each piece of news reaches this person.", schema: record(Object.fromEntries(news.map((_, index) => [`news${index + 1}`, pick(Object.values(WAYS))]))) },
  systemPrompt: ["A life-simulation game follows one ordinary person while the world goes on.", worldLine({ person, country, date }), describePerson(person, { diary: 0 })].join("\n\n"),
  userMessage: `[The news]\n${news.map((event, index) => `${index + 1}. ${text(event.title, 160)}: ${text(event.description, 160)}`).join("\n")}\n\nFor each, how it would reach ${person.name} if they never read a paper: through their own work, where it is what they, their office or their trade deal with. Most news reaches nobody.`,
});

// Which pages are told and which are scenes: what they did by themselves, what went on for weeks and what an animal
// does is told; a visit or a quarrel is mostly talk. `roll`, 0 to 1.
export const isTold = ({ alone = false, days = 1, visit = false, animal = false } = {}, roll = 0.5) => alone || animal || roll < (visit ? 0.3 : days > 7 ? 0.75 : 0.3);

// Those that do, the nearest first.
export const readNews = (answer, news, { days = 1 } = {}) => {
  const order = [WAYS.work, WAYS.people, WAYS.town];
  return news.map((event, index) => ({ event, way: answer?.[`news${index + 1}`] })).filter(({ way }) => order.includes(way))
    .sort((one, other) => order.indexOf(one.way) - order.indexOf(other.way)).slice(0, days < 10 ? 1 : 2);
};

// ---- What somebody comes with -------------------------------------------------------------------------
//
// Told only what they want, everybody came with the same demand each time, and a
// father nagged for a job that was already his son's (2026-12-23).
export const ABOUT = Object.freeze({
  chance: "a chance for them: an offer, an opening, somebody they should meet", good: "something good: a present, thanks, good news", own: "something in this person's own life, which has nothing to do with them", asks: "a favour this person needs, small or large",
  invites: "an invitation: a meal, a match, an evening, a journey", wants: "what this person wants of them", quarrel: "something that has annoyed this person",
});
// `roll`: 0 to 1. Who likes them comes with good things more often than who does not.
// `last`, what they came with the time before: it is something else now.
export const actAbout = (roll, feels, last = "") => {
  const kinds = feels < 35 ? ["quarrel", "wants", "own", "asks", "wants", "chance"] : feels < 60 ? ["wants", "asks", "own", "chance", "invites", "good", "quarrel"] : ["good", "invites", "own", "chance", "asks", "wants", "good", "invites"];
  const open = kinds.filter((kind) => ABOUT[kind] !== last);
  return ABOUT[open[Math.min(open.length - 1, Math.floor(roll * open.length))]];
};

// Days on which they set out to do nothing are lived all the same ("things advance if you do nothing", a
// player, 2026-12-24): one page of them, from another side of that life each time.
export const TALKED_OF = "where people there shop, eat or drink, and what is talked of there";
const SIDES = Object.freeze([
  "their work: what comes in, who is there, what goes wrong and how it is put right", "the street or the road they live on, and something that is changing there", "an evening at home, with whoever lives there, and something that needs mending",
  TALKED_OF, "a day of rest, as people there spend it", "somebody they have never seen before and will not see again, for a few minutes", "the way to work and back, and what is different on it by the last day",
]);
export const sideOf = (round) => SIDES[(Math.max(0, Math.round(Number(round) || 0)) * 3) % SIDES.length];

// Who may well be on a page of these days without being named for it: at home a father called Thomas was "Arthur", and in the street
// three friends of hers were "a boy with a scar", "a girl with bushy hair" and "a boy with red hair".
const NEAREST = 8;
const nearestOf = (person) => { const near = person.people.filter((one) => !one.far); return [...near.filter(isFamily), ...near.filter((one) => !isFamily(one)).sort((one, other) => other.feels - one.feels)].slice(0, NEAREST).map((one) => one.name); };

// ---- The telling -------------------------------------------------------------------------------------

export const buildStoriesRequest = (person, { life, profile, stop = "", justNow = "", elsewhere = [], plans = [], acts = [], news = [], points = [], ordinary = null, atWar = false, season = "", lore = [], country = "", from = "", days = 1, facts = "", rules = "", language = "" } = {}) => {
  const { name } = person;
  // A scene, not a summary: "they show as summary of what happened, like no conversation" (a player, 2026-12-23).
  // Asked for one list of lines, the 9B put the whole family in one room and let them recite what they want.
  // (`alone`: with nobody there, somebody who had saved some money told herself so three times.)
  // (`visit`: the player's side is left out, and what was written as an answer to it hung in the air: "Great, that means …")
  // (`visit`: somebody comes to them; OWN: it is theirs, among others who talk with each other.)
  const OWN = "own";
  const shape = (about, speaks, alone = false, visit = false) => ({
    opens: words(visit ? 110 : 60, 340, `Where it is and what is seen as it begins, in one or two sentences with a true detail of the place.${season ? ` ${text(season, 60)}` : ""} ${about}`),
    talk: { type: "array", minItems: alone ? 0 : visit === OWN ? 2 : visit ? 1 : 3, maxItems: visit === OWN ? 5 : visit ? 2 : 6, description: `${alone ? "Empty where nobody else is there: nobody talks to themselves. Else: " : ""}What is said, in the order it goes: people answer each other, interrupt, leave things unsaid. Each line says something new.${visit === OWN ? ` ${name} has not said a word yet: no line answers, thanks or agrees with ${name}.` : visit ? ` ${name} has not said a word yet, and will only after the page: it is what whoever comes says before any answer, one thing leading to the next. No line answers, thanks or agrees with ${name}.` : ""}`, items: record({
      who: words(1, 40, `Who speaks: only those who are there. Somebody without a name by what they do there. ${speaks}`), says: words(4, 240, "Their very words, without quotation marks."),
    }) },
    closes: words(visit ? 60 : 20, 260, "What happens at the end of it, that can be seen: what is given, shown, broken off, left open. Not what anybody feels or decides."),
  });
  // Not every page is a talk: "they should not only be a summary of what happens", and the page the player showed
  // for it was a chronicle, one paragraph full of things one can see, with a line of speech where it counts (2026-12-24).
  // (Told to have a line of speech in it, two paragraphs of three had none; asked for by itself before it, the line stood under a page it
  // had nothing to do with. So it is a page in three parts: up to the words, the words, and what they do.)
  const TELLS = "In the present tense, as a good novelist tells a day: things one can see and count, an hour, a number, a tool, a street, a name. What people are like shows in what they do.";
  const chronicle = (about, speaks, alone = false, who = "") => (!alone ? {
    story: words(260, 720, `The first half of the page, four or five sentences. ${TELLS} ${about} ${speaks} Begin in the middle of what is going on, and let something get in its way. Stop before anybody has said a word.`),
    by: who ? pick([who, ELSE], "Who speaks then.") : words(2, 40, `Who speaks then, by name, or by what they do there. Never ${name}.`),
    line: words(6, 200, `What they say to it: their very words, in their own way. It is about what has just been told.`),
    then: words(200, 620, `The second half, three to five sentences: what is done on those words and by whom, something new that comes of it, and how things stand at the end. ${speaks} Its last sentence is something seen or heard, never what it means, what it teaches or how anybody feels.`),
  } : {
    story: words(480, 1250, `One paragraph of six to nine sentences. ${TELLS} ${about} It moves as such an hour does: how it begins, what catches the eye, how it stands at the end. Nothing breaks, attacks or goes wrong but what the facts give. ${speaks} It ends on something seen or said, never on what it means, what it teaches or how anybody feels.`),
  });
  const urgent = (who) => pick(["it can wait", "they stand there and wait for it now"], `Whether ${who || "whoever asks"} stands before ${name} in that very moment and cannot go on without an answer. A letter, an invitation and a favour can wait.`);
  const oneOf = (who) => person.people.find((other) => other.name === who);
  const title = words(8, 90, "A headline from this life, not from a newspaper.");
  const ask = (who, must) => words(must ? 10 : 0, 200, `The question ${who || "somebody"} asks ${name} now: a question that makes sense by itself, only the words they say${must ? "" : "; empty when there is none"}.`);
  const told = [];
  // (Said once for all of them, one story in four was still "in the heat of July" in Tandil.)
  const sky = season ? `, ${text(season, 60).match(/spring|summer|autumn|winter/i)?.[0] ?? ""}`.replace(/, $/, "") : "";
  const lately = person.diary.filter((entry) => !["start", "heard"].includes(entry.kind)).slice(-8);
  const properties = {};
  const hangingMoment = { moment: words(160, 520, `Then the moment it hangs on, in two or three sentences: how it stands, so that anybody can see it (a score, a lead, who has the better of it, how much time is left), what is coming at ${name} in this very second, and who looks to them. It breaks off there: nothing is won, lost or decided, and ${name} has not acted yet.`) };
  for (const [index, plan] of plans.entries()) {
    // (Where time stops the last lines are that moment, asked for by themselves: told only where to end, the page ended on the way there.)
    const ends = stop && index === plans.length - 1;
    // (Somebody nobody knows yet is somebody all the same: whom she had sat down with on the train did not get a word.)
    const alone = !plan.who && !plan.company;
    if (plan.appointment) told.push(`[Appointment for plan${index + 1}] ${meetingNow(plan.appointment)}`);
    if (plan.hangs) {
      const { closes, ...scene } = shape(`It goes by the facts given, from its beginning up to its last moment.`, `${name} says a line at most.`, alone);
      properties[`plan${index + 1}`] = record({ title, ...scene, ...hangingMoment, ...couldField(name, language) });
      told.push(`[plan${index + 1}] ${dayName(plan.date)}${sky}. ${name} set out to (in ${name}'s own words: "I" and "my" are ${name}): ${wordsOnly(plan.pursuit ? plan.origin : plan.text)}\n${plan.grave ? `It becomes a matter of life and death: ${text(plan.comes, 300)} But that has not happened yet: it is about to, and ${name} is there and can still do something.` : STANDS[plan.went].replaceAll("{name}", name)} How it ends is not known, and not told.`);
      continue;
    }
    properties[`plan${index + 1}`] = record({ title, ...(ends ? {
      ...(!alone ? (({ closes, ...scene }) => scene)(shape(`It goes by the facts given, and ends just before that moment. Nothing of what was told already happens again.`, `${name} speaks twice at most, and only to say what the plan is about.`)) : {}),
      ...(!alone ? {} : { story: words(260, 720, `The way there, in four or five sentences, in the present tense, as a good novelist tells it: only what ${name} set out to do, with things one can see and count. It ends just before that moment. Nothing of what was told already happens again.`) }),
      // (Its first sentence stands already: asked for the moment, the page stayed in the compartment and a boy looked in.)
      moment: words(140, 480, `What comes right after the sentence "${momentOf(stop)}": in two or three sentences what is seen, heard and smelled there now, in that place and at that hour, and who is near. It breaks off before ${name} does or says anything.`),
    } : plan.told ? chronicle("It goes by the facts given.", `${name} says nothing in it but what the plan is about.`, alone, plan.who) : shape("It goes by the facts given.", `${name} speaks twice at most, and only to say what the plan is about.`, alone)), ask: ask(plan.who, false), waits: urgent(plan.who), ...(ends ? couldField(name, language) : {}) });
    told.push(`[plan${index + 1}] ${dayName(plan.date)}${sky}. ${plan.pursuit ? "What was begun earlier comes back" : `${name} set out to (in ${name}'s own words: "I" and "my" are ${name})`}: ${wordsOnly(plan.pursuit ? plan.origin : plan.text)}\n${plan.tell ? `So the player wants it told: ${text(plan.tell, 300)}\n` : ""}${ends ? `The page ends in this very moment, and with nothing after it: ${text(stop, 240)}\n` : ""}It is ${plan.went}. ${notesOf(plan) ? `It has come true: ${plan.so || notesOf(plan)} Nobody there takes it back or finds an obstacle. ` : ""}${plan.comes}`);
  }
  for (const [index, act] of acts.entries()) {
    const one = oneOf(act.who);
    properties[`act${index + 1}`] = act.letter ? record({ title, comes: words(20, 160, `How the letter comes, ${text(act.letter, 60)}, into the day of ${name}: one sentence with a small true detail.`), letter: words(160, 700, `The letter itself, word for word, as ${act.who} writes to ${name}: with a greeting, with news of where ${act.who} is, with the reason for writing now, and with a name under it. In their own way of writing.`), ask: ask(act.who, true), feels: pick(Object.keys(FEELS), `How ${act.who} feels about ${name} as they write.`) }) : record({
      // (Told "something good: a present, thanks, good news", a deputy headmistress came to say "Keep up the hard work." What it is comes first.)
      ...(act.because || act.own || act.open ? {} : { thing: words(40, 220, `What exactly it is this time, so that only ${act.who} could come with it: one thing that can be held, shown or counted, where it is from, and what is odd, funny or awkward about it. No praise, and nothing that was there before.`) }),
      title, ...(act.told ? chronicle(`What brings ${act.who} to ${name} on this very day is seen in it, by a thing or a deed.`, `Leave out whatever ${name} would answer, take or promise.`, false, act.who) : shape(`What brings ${act.who} to ${name} on this very day is seen in it, by a thing or a deed.`, `${name} does not speak: that is the player's.`, false, true)), ask: ask(act.who, true), waits: urgent(act.who), wants: words(0, 150, `Empty, unless this has changed for good what ${act.who} wants of ${name} in life, which is: ${text(one?.wants, 120) || "nothing in particular"}. Never what they come for today.`), feels: pick(Object.keys(FEELS), `How ${act.who} feels about ${name} after it.`) });
    told.push(`[act${index + 1}] ${dayName(act.date)}${sky}. ${act.who}, ${one?.is ?? ""}, ${act.because ? `is let down by ${name}. ${act.because}` : act.letter ? `is somewhere else and writes a letter to ${name} of their own accord. This time it is about ${act.about || "what they want"}.${act.open ? ` They asked before and had no answer: "${text(act.open, 200)}"` : ""}` : `comes to ${name} of their own accord${act.at ? ` (${act.at})` : ""}. This time it is about ${act.about || "what they want"}.${act.open ? ` They asked before and had no answer: "${text(act.open, 200)}"` : ""}`}${act.because || /^what this person wants/.test(act.about ?? "") || !act.about ? ` What they want: ${one?.wants || "something of their own"}` : ""}${act.own ? ` It is this, and it is told now: ${act.own}` : ""}${act.times ? ` What goes on there shows in it: ${act.times}` : ""}${act.small ? " It is something small and everyday beside the great things of this world: no secret of it is touched, and nobody hands over anything that has to do with them." : ""}${act.back ? ` Something old between them is touched, by a word or a thing: ${act.back.date} ${act.back.text}` : ""}${one?.manner ? ` How they are: ${one.manner}` : ""}${knowsNothing(person, one)}${one?.animal ? " It is an animal: it does not say a word, and asks nothing." : ""}`);
  }
  for (const [index, piece] of news.entries()) {
    if (piece.time) {
      const { time } = piece;
      properties[`news${index + 1}`] = record({ title, ...chronicle(`How it came into the days of ${name}: first by a small thing, then by another, until nobody could overlook it. It goes by what is seen of it, and by nothing that is announced.`, `${name} says nothing in it, and does nothing but the usual. Nobody of the family moves, sells, leaves or loses anything.`, true), mood: pick(MOVE_WORDS) });
      told.push(`[news${index + 1}] Until ${dayName(piece.date)}${sky}. ${time.level < 2 ? `It is over, or nearly: ${time.name}. What was missing, closed or forbidden is there again, bit by bit.` : `${time.was ? (time.level > time.was ? "It has become worse" : "It has eased, and is not over") : "It has come"}: ${time.name}. ${time.title}. ${time.seen}`} Seen of it: ${time.signs.join(" ")}${time.them ? ` For ${name}: ${time.them}` : ""}`);
      continue;
    }
    properties[`news${index + 1}`] = record({
      does: pick([...Object.keys(TOUCHES), ...(atWar && person.age >= 17 && person.age <= 50 ? [CALLED_UP] : [])], `What it does to ${name} within these days, for one with this work in this town. Most news is nothing but talk; money comes only from somebody who has a reason to pay ${name}.`),
      title, story: words(120, 800, `Three sentences: how ${name} notices it on an ordinary day, ${piece.way}, and how it does just that.`), mood: pick(MOVE_WORDS) });
    told.push(`[news${index + 1}] ${dayName(piece.date)}. In the news: ${text(piece.event.title, 160)}. ${text(piece.event.description, 260)} It reaches ${name} ${piece.way}.`);
  }
  // The scenario's story (AI/personStory.js): only what can be seen of it is given here, and what lies behind it is not.
  for (const [index, point] of points.entries()) {
    const own = point.near === "mine";
    // (Tried out for the team, she read a page about the trials with not a word of her: what they have set out to do there is its heart.)
    const { plan } = point;
    if (plan) {
      const hangs = plan.hangs && !(own && point.opens);
      const about = `It goes by what is given. What ${name} has set out to do there is the heart of it, and the rest goes on around it.`;
      const { closes, ...scene } = shape(about, `${name} speaks twice at most, and only to say what that is about.`);
      properties[`story${index + 1}`] = record({ title, ...(hangs ? { ...scene, ...hangingMoment } : own || point.told === false ? { ...scene, closes } : chronicle(about, `${name} does there what they have set out to do, and nothing else.`, false)), ...(hangs || (own && point.opens) ? couldField(name, language) : {}) });
    } else
    properties[`story${index + 1}`] = record({ title, ...(own || point.told === false ? shape("It goes by what is given, and by nothing beyond it.", own ? `${name} does not speak: that is the player's.` : `Those named, and others who are there. ${name} says nothing.`, false, own && OWN) : chronicle("It goes by what is given, and by nothing beyond it.", `${name} is there, or near, and says nothing in it.`, false)), ...(own && point.opens ? couldField(name, language) : {}) });
    told.push(`[story${index + 1}] ${dayName(point.date)}${sky}. ${point.where ? `At: ${text(point.where, 120)}. ` : ""}${point.joined ? `It happens to ${list(point.who).filter((who) => fold(who) !== fold(name)).slice(0, 4).join(", ")}, and ${name} is there beside them. What is theirs in it stays theirs: what they have found, hold, hear or are asked is not with ${name}. ` : own ? `It happens to ${name}: ` : `${name} is there, or near: `}${text(point.sight, 900)}${plan ? ` ${name} has come with this in mind (in ${name}'s own words: "I" and "my" are ${name}): ${wordsOnly(plan.pursuit ? plan.origin : plan.text)}. ${own && point.opens ? "" : plan.hangs ? `${STANDS[plan.went].replaceAll("{name}", name)} How it ends is not known, and not told.` : plan.comes}` : ""}${point.there?.length ? ` Those who are there, as themselves; in the scene each stands under their full name: ${point.there.map((one) => `${one.name}, ${one.is} (${text(one.manner, 120)}${one.says ? ` Speaks ${text(one.says, 110)}.` : ""}${one.about ? ` ${text(one.about, 170)}` : ""})`).join("; ")}.` : ""}${own && point.opens ? ` It closes exactly here, for ${name}, with nothing decided: ${text(point.opens, 400)}` : ""}`);
  }
  if (ordinary?.interruption) {
    properties.days = record({ title, ...chronicle("The immediate situation continues in the same place. Show what changes there and how people respond.",
      "Leave decisions to the player. No time off, ordinary schedule, invented rescues or changes of location.", true) });
    told.push(`[days] ${dayName(ordinary.date)}. ${ordinary.interruption}`);
  } else if (ordinary) {
    properties.days = record({ thing: words(30, 180, `The one thing in these days that was not as it always is, in ${ordinary.side}. What it is, who is in it, by what one notices it.`), title, ...chronicle(`These days as they went by, not one day alone and not day by day: what is always done is done, and that one thing runs through it, from how it is first noticed to how it stands on the last day.`, `${name} says nothing in it, and does nothing but the usual.`, true) });
    told.push(`[days] ${days <= 1 ? dayName(ordinary.date) : `${dayName(addGameDays(from, 1))} to ${dayName(ordinary.date)}`}${sky}. ${name} set out to do nothing in particular, and life went on: ${person.work}. The page looks at ${ordinary.side}.${ordinary.times ? ` What goes on there shows in it: ${ordinary.times}` : ""}${ordinary.talk?.length ? ` What the town talks of, by the way: ${ordinary.talk.map((line) => text(line, 120)).join(" / ")}` : ""}`);
  }
  return {
    tool: { name: "submit_stories", description: "The days as they were.", schema: record(properties) },
    systemPrompt: [
      characterResults(person, profile),
      sceneDays(person, life, [...plans, ...acts, ...points, ...(ordinary ? [ordinary] : [])]),
      `You write the pages of a life-simulation game. Some are scenes: people talking as people talk there, each in their own way, and few plain lines between with small true details. Others are told, in one flowing paragraph of concrete, unhurried prose. Neither is ever a summary. How people are and what they want is written for you alone: show it in what they do, never repeat the words, and nobody says of themselves what they want in life. A player is ${name}.`, worldLine({ person, country, date: from, facts, rules }), describePerson(person, { lore, diary: 0, asks: false, only: [...plans, ...acts].map((entry) => entry.who).filter(Boolean).concat(points.length || ordinary ? nearestOf(person) : []) }),
      justTold(justNow), elsewhereTold(elsewhere), styleDirection(person),
      timesTold(person) ? `[What everybody there lives with]\n${timesTold(person, { signs: 1 })}\nIt is the ground everything stands on, not the subject: it is seen where it would be in the way, and named only where a page is about it.` : "",
      `Of ${name} tell only what they set out to do. Never what ${name} feels, thinks, answers, accepts, refuses or resolves: that is the player's. Others say and do what the facts give them. Stop where ${name} would have to choose. In each scene are only those it is about, in the place where it happens: an office has clerks, a street has strangers. No sums of money. Each story stands on its own and on its own day: what is told of a later day has not happened yet, and nobody speaks of it. Nobody knows of a plan they had no part in, nobody asks again for what they remember being shown or given, and who wanted something that has come about knows it and comes with something else.`, inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `The days, ${dayName(from)} to ${dayName(addGameDays(from, Math.max(0, Math.round(days))) || from)}${season ? ` (${text(season, 60)} So is the weather in every story.)` : ""}:\n\n${told.join("\n\n")}${lately.length ? `\n\n[Told already: none of it happens or is said again]\n${lately.map((entry) => `- ${text(entry.title, 90)}`).join("\n")}` : ""}`,
  };
};

// What somebody asks, without "Ana asks:" before it and the marks around it;
// nothing where it is no question, which nobody waits for an answer to.
export const spoken = (value) => (!/[?\uFF1F\u061F\u037E]/.test(value ?? "") ? "" : (/^[^"“]{2,60}\b(?:asks|says|wonders)\b[^"“]{0,12}["“](.+)$/i.exec(text(value, 260))?.[1] ?? text(value, 260)).replace(/^[^:?"“']{2,50}\b(?:asks|says|wonders)\s*:\s*/i, "").replace(/^["“”'‘]+|["“”'’]+$/g, "").trim());

const NARRATED = /^(?:[-–—*.]+|narrat\w*|nobody|silence|what happens)?$/i;
// (What they do, put in brackets where it was asked for by itself: "(He nods.) It is good.")
const staged = (value) => value.replace(/^\(([^()]{3,160})\)\s*/, (_, does) => `*${does.replace(/[.\s]+$/, "")}* `).replace(/\s*\(([^()]{3,160})\)$/, (_, does) => ` *${does.replace(/[.\s]+$/, "")}*`).trim();
// (Cut where the schema ends it, a deed stopped in a word: "looks at him with a mixtureof". It ends at the last comma or "and" then.)
// Whether what somebody "says" is told of them: "Malfoy sees the gap closing and pushes his broom harder", between his own quotation marks.
const tellsOfSelf = (who, says) => { const [first] = says.replace(/^(?:Professor|Mr|Mrs|Miss|Ms|Dr|The) /, "").split(/\s+/); return who.split(" ").some((name) => name.length > 2 && name === first.replace(/['’]s$/, "")) && /^\S+(?: \p{Lu}\S+)*(?:['’]s)? \p{Ll}/u.test(says) && !/\b(?:I|I'm|I'll|you|your|my|me|we)\b/i.test(says); };
// (Under their own name it does not say once more who it is: "Harry stops, panting".)
const withoutName = (who, does) => { const rest = does.replace(/^(?:he|she|they|it) (?=\p{Ll})/iu, "").replace(/^(?:(?:The|Professor|Mr\.?|Mrs\.?|Miss) )?(\p{Lu}[\p{L}'’]+)(?: \p{Lu}[\p{L}'’]+)? (?=\p{Ll})/u, (all, name) => (fold(who).includes(fold(name)) ? "" : all)); return /^is |^has /.test(rest) ? does : rest; };
const TALK_ONLY = "nothing but talk";
const DEED_MOST = 150;
const wholeDeed = (does) => (does.length < DEED_MOST - 4 || /[.!?]$/.test(does) ? does : does.replace(/(?:[,;]|\s+and|\s+with|\s+while|\s+as)\s(?:(?!(?:[,;]|\sand|\swith|\swhile|\sas)\s).)*$/i, ""));
// A told page: up to the words, the words, and what is done on them.
const toldInParts = (one) => {
  const by = oneScript(text(one.by, 60)), line = whole(one.line, 240, 300).replace(/^["“”'‘«]+|["“”'’»]+$/g, "").trim();
  const nameless = NARRATED.test(by) || by === ELSE;
  return [{ who: "", says: whole(one.story, 720, 860) }, line && { who: nameless ? "" : by, says: nameless ? `“${line}”` : line }, { who: "", says: whole(one.then, 620, 740) }].filter((part) => part && part.says);
};
export const linesOf = (one) => (one?.story && one?.then ? toldInParts(one) : [one?.opens && { who: "-", says: one.opens }, ...list(one?.scene), ...list(one?.talk), one?.closes && { who: "-", says: one.closes }].filter(Boolean).map((line) => {
  const named = oneScript(text(line?.who, 60));
  const who = NARRATED.test(named) || named === ELSE ? "" : named;
  const does = who ? withoutName(who, wholeDeed(text(line.does, 200)).replace(/[*.\s]+$|^[*\s]+/g, "")) : "";
  const words = whole(line?.says, 240, 320).replace(/^["“”«]+|["“”»]+$/g, "").trim();
  const says = who ? staged(words) : words;
  if (says && tellsOfSelf(who, says)) return { who: "", says };
  return { who, says: says && does ? `*${does}* ${says}` : says };
}).filter((line) => line.says && !(line.who && /^(?:\*[^*]*\* )?(?:none|n\/a|nothing|empty|silence)[.!]*$/i.test(line.says))));
// The lines of those who can have been there: not of others they know, nor, where
// somebody only comes to them (`speaks` false), words put in their own mouth.
// Nor what the player's person says where there is nobody to hear it.
const there = (all, who, person, speaks = true) => {
  if (!person) return all;
  // (By a first name or a surname alone, if it is only one of them: "Snape" said what is the player's to say.)
  const called = (who) => { const said = fold(who); const found = said && !said.includes(" ") ? [person, ...person.people].filter((one) => { const parts = fold(one.name).split(" "); return parts[0] === said || (parts.length > 1 && parts.at(-1) === said); }) : []; return found.length === 1 ? found[0].name : who; };
  const lines = all.map((line) => ({ ...line, who: called(line.who) })).map((line) => (line.who ? { ...line, says: asCalled(person, person.people.find((one) => one.name === line.who) ?? { name: line.who }, line.says) } : line));
  // (Whoever is far away says nothing there: a mother in London answered her son's letter while he wrote it.)
  // (But for whoever has come to them, on a day on which they still could: a captain at breakfast had not a word to say.)
  const near = lines.filter((line) => !line.who || (!speaks && fold(line.who) === fold(who)) || !person.people.some((one) => one.far && fold(one.name) === fold(line.who)));
  const heard = near.some((line) => line.who && fold(line.who) !== fold(person.name));
  return present(near, who, person, speaks && heard);
};
const present = (lines, who, person, speaks) => (person ? lines.filter((line) => !line.who || (fold(line.who) === fold(person.name) ? speaks : fold(line.who) === fold(who) || !person.people.some((one) => fold(one.name) === fold(line.who)))) : lines);
// (Now and then what was asked is given back in place of a headline: "Tuesday 1 September. Michael set out to (in his own words: …")
const titleOf = (one, instead = "") => { const said = text(one?.title, 140); return instead && /\bown words\b|\bset out to\b.*[(:]/i.test(said) ? text(instead, 140) : said; };
const waitsNow = (one) => /^they stand/.test(String(one?.waits ?? "")) && Boolean(spoken(one?.ask));
const wordsOnly = (value) => splitWords(value).filter(({ kind }) => kind !== "note").map(({ text: said }) => said).join(" ");

// The plans, acts and news with their stories; a plan without one keeps the
// referee's own words, the others are left out.
// (A nurse who had brought a present wanted from then on "a present, thanks, good news".)
// (Nor is what the player has written to be done said by them there: "I cannot come home in December, and ask what she wants for Christmas.")
const readsPlan = (line, plan, person) => {
  if (!person || fold(line.who) !== fold(person.name)) return false;
  const bare = (value) => fold(value).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);
  const [said, set] = [bare(line.says), new Set(bare(plan.pursuit ? plan.origin : plan.text))];
  return said.length > 5 && said.filter((word) => set.has(word)).length / said.length > 0.75;
};
const isErrand = (wants) => Object.values(ABOUT).some((about) => fold(wants).length > 3 && fold(about).includes(fold(wants).replace(/[.\s]+$/, "")));
const ELSE = "somebody else who is there";
// A told page with the line that was said in it: at its end, where it was left out of the telling.
const momentOf = (stop) => `${text(stop, 200).replace(/[.\s]+$/, "")}.`;
// Whether what is told there is that moment. (Else it is said first, as it was given; said beside it, it stood there like a stage direction.)
const tellsIt = (moment, stop, person) => { const own = fold(person?.name).split(" "); const said = fold(moment); return fold(stop).split(/[^\p{L}]+/u).filter((word) => word.length > 4 && !own.includes(word)).some((word) => said.includes(word.slice(0, 5))); };
// Played, and then that moment as it is found.
const endsWith = (one, stop, person) => { const moment = whole(one.moment, 480, 540); return { who: "", says: stop && !tellsIt(moment, stop, person) ? `${momentOf(stop)} ${moment}` : moment }; };
const chronicleOf = (one, person, who = "", stop = "") => {
  if (one?.story && one?.then) return "";
  if (one?.moment) { const moment = whole(one.moment, 480, 540); const told = [whole(one.story, 720, 860), stop && !tellsIt(moment, stop, person) ? momentOf(stop) : "", moment].filter(Boolean).join(" "); return person?.trueName ? told.replace(/["“][^"”]*["”]/g, (said) => asCalled(person, { name: who }, said)) : told; }
  const by = text(one?.by, 60);
  // (In a page told of somebody who does not know the real name, it does not stand between quotation marks; in their letter, nowhere.)
  const speaker = person?.trueName ? person.people.find((other) => other.name === (by && by !== ELSE ? by : who)) ?? { name: by } : null;
  const named = (value) => (!speaker ? value : who && !by ? asCalled(person, speaker, value) : value.replace(/["“][^"”]*["”]/g, (said) => asCalled(person, speaker, said)));
  const story = named(whole(one?.story, 1250, 1400));
  const line = (speaker ? asCalled(person, speaker, text(one?.line, 180)) : text(one?.line, 180)).replace(/^["“”'‘«]+|["“”'’»]+$/g, "").trim();
  if (!story || !line || !by || (person && fold(by) === fold(person.name)) || /["“«]/.test(story) || fold(story).includes(fold(line).replace(/[.!?…]+$/, ""))) return story;
  return `${story} "${/[.!?…]$/.test(line) ? line : `${line}.`}"${by === ELSE ? "" : ` — ${by}`}`;
};
// Whether a page says what another one of the same answer says: asked for two visits at once, the 9B now and then gave the second
// visitor the words of the first, and only the name was new.
const saidOn = (page) => (page.lines?.length ? page.lines.filter((line) => line.who).map((line) => line.says) : String(page.story ?? "").split(/(?<=[.!?])\s+/)).map((line) => fold(line).replace(/[^\p{L}\s]/gu, "")).filter((line) => line.length > 24);
export const isEcho = (page, other) => { const [mine, theirs] = [saidOn(page), new Set(saidOn(other))]; return mine.length > 1 && mine.filter((line) => theirs.has(line)).length >= mine.length / 2; };
// What is the player's to decide is not decided on the page: told that nothing is, the Hat called out a House all the same. The page is
// then cut before the line that calls out one of what can be chosen (`leftOpen`), and closes as the scenario has it.
export const callsOut = (point, line) => list(point.leftOpen).some((value) => { const said = text(line.says, 400); return fold(said).includes(fold(value)) && (said.includes(value.toUpperCase()) || new RegExp(`(?:^|[\\s.:"“])${value}\\s*!`, "i").test(said) || (/hat/i.test(line.who) && said.length < 60)); });
const settledEarly = (point, one) => linesOf(one).some((line) => callsOut(point, line));
const untilSettled = (point) => { let over = false; return (line) => { over ||= callsOut(point, line); return !over; }; };
const storiesOf = (answer, { stop = "", plans = [], acts = [], news = [], points = [], ordinary = null }, person) => ({
  plans: plans.map((plan, index) => { const one = answer?.[`plan${index + 1}`]; return { ...plan, title: titleOf(one, wordsOnly(plan.text)), story: one?.opens && one?.moment ? "" : chronicleOf(one, person, "", stop), ask: spoken(one?.ask), waits: waitsNow(one), lines: [...there(linesOf(one), plan.who, person).filter((line) => !readsPlan(line, plan, person)), ...(one?.opens && one?.moment ? [endsWith(one, stop, person)] : [])], ...(one?.could ? { could: readCould(one.could) } : {}) }; }),
  acts: acts.map((act, index) => { const said = answer?.[`act${index + 1}`]; const one = act.letter && text(said?.letter, 800) ? { ...said, story: `${whole(said.comes, 160, 200)} “${whole(said.letter, 700, 780).replace(/^["“”]+|["“”]+$/g, "")}”` } : said; return { ...act, title: titleOf(one, act.who), story: chronicleOf(one, person, act.who), ask: spoken(one?.ask), waits: waitsNow(one), lines: there(linesOf(one), act.who, person, false), wants: isErrand(one?.wants) ? "" : text(one?.wants, 200), feels: one?.feels }; }).filter((act) => act.title && (act.story || act.lines.length)),
  news: news.map((piece, index) => { const one = answer?.[`news${index + 1}`]; return { date: piece.date, title: titleOf(one), story: piece.time ? chronicleOf(one, person) : text(one?.story, 900), does: piece.time ? piece.time.does : one?.does, mood: one?.mood }; }).filter((piece) => piece.title && piece.story)
    // (What is nothing but talk is no page of their days: somebody else's singing cauldron stood between a unicorn and a broken wrist.)
    .filter((piece, index) => news[index]?.time || piece.does !== TALK_ONLY || news[index]?.event?.notable === true),
  ...(points.length ? { story: points.map((point, index) => { const one = answer?.[`story${index + 1}`]; const hangs = Boolean(point.plan?.hangs && one?.moment); return { point, ...(point.plan ? { plan: point.plan, ...(hangs ? { hangs: true } : {}) } : {}), ...(one?.could ? { could: readCould(one.could) } : {}), title: titleOf(one, point.title), story: hangs ? "" : chronicleOf(one, person), lines: (hangs ? [...linesOf(one), endsWith(one, "", person)] : linesOf(one)).filter((line) => line.who.toLowerCase() !== fold(person?.name) || (point.plan && !readsPlan(line, point.plan, person))).map((line) => (line.who && person ? { ...line, says: asCalled(person, person.people.find((other) => other.name === line.who) ?? { name: line.who }, line.says) } : line)).filter(untilSettled(point)).concat(settledEarly(point, one) && text(point.opens) ? [{ who: "", says: text(point.opens, 400) }] : []) }; }).filter((one) => one.title && (one.story || one.lines.length)) } : {}),
  ...(ordinary && text(answer?.days?.story) ? { days: { date: ordinary.date, title: titleOf(answer.days), story: chronicleOf(answer.days, person) } } : {}),
});

// The structured fallback must observe the same dates as the prose writer.
// Keep the judged action or authored event if its embellishment fails.
export const readStories = (answer, options = {}, person = null) => {
  const result = storiesOf(answer, options, person);
  const { life, storyNow } = options;
  const valid = page => {
    const date = page.date || page.point?.date;
    const context = { life, date, storyNow };
    const told = page.point?.sight || page.text;
    const prose = [page.story, ...list(page.lines).filter(line => !line.me && !line.who).map(line => line.says)].filter(Boolean).join(" ");
    if (headlineProblem(life, page, page.title, storyNow, [], person) || sceneProblem(life, person, page, [page.story, ...list(page.lines).filter(line => !line.me).map(line => line.says)].join(" "), { focus: told, lines: page.lines, storyNow })) return false;
    if (isGameDate(date) && practiceLimits(person, { date }, options.plans).blocks(prose)) return false;
    if (conflictsWithRecord(person, { date, text: prose, told }, life)) return false;
    if (!life?.cast) return true;
    return !absentOnPage(person, { date, text: page.story, told, lines: page.lines }, life, storyNow)
      && fitsCastQuotes(person, page.story, context)
      && list(page.lines).every(line => line.me || fitsCastSpeech(person, line.who, line.says, context));
  };
  result.news = result.news.filter(valid);
  result.acts = result.acts.filter(valid);
  if (result.days && !valid(result.days)) delete result.days;
  result.plans = result.plans.map((page, index) => valid(page) ? page : {
    ...options.plans[index], title: wordsOnly(page.text), story: page.comes, lines: [],
  });
  if (result.story) result.story = result.story.map(page => valid(page) ? page : {
    point: page.point, title: page.point.title, story: page.point.sight || page.point.seen, lines: [],
    ...(page.plan ? { plan: page.plan } : {}),
  });
  return result;
};

// ---- Where a town is -----------------------------------------------------------------------------------

export const PERSON_PLACE_TASK = "personPlace";
// For a town the map does not carry. The point is checked against the province it
// is said to lie in, as the map has it (gameplay.js placeOf).
export const buildPlaceRequest = (town, country) => ({
  tool: { name: "submit_place", description: "Where the town is.", schema: record({
    province: words(2, 60, "The state, province or region it lies in, by its usual name."),
    latitude: { type: "number", minimum: -90, maximum: 90, description: "In decimal degrees, south of the equator below zero." }, longitude: { type: "number", minimum: -180, maximum: 180, description: "In decimal degrees, west of Greenwich below zero." },
  }) },
  systemPrompt: "You are an atlas. Answer with the place as it is on Earth.",
  userMessage: `Where is ${text(town, 80)}? It is in ${text(country, 80)}. Respect the stated region or direction.`,
});

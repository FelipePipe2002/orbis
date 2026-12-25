/*! Open Historia — the player's own rules for one game, and the records kept by them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/kept.test.js
//
// "Let the ai know what we want him to remember everytime … like specific rules of the game, because not every game is the same, so
// when we compress, generate events or talk it also takes that into account" (a player, 2026-12-24). They write lines: "keep a list
// of who knows my real name", "never reveal anything of my family", "magic always has a price". Whatever is written for the game is
// told them; and where a line asks for something to be written down, the AI keeps that record (AI/keptRequest.js), and it is told too.
//
//   world.kept   { rules: [{ id, what, sorted, record, secret, now, date }], news: [{ id, date, text }] }
//   what         the rule, in the player's words        record   what is written down for it; "" where it only holds
//   secret       that nobody in the story may see it    now      the record as it stands, of `date`
//   news         what was said and done since the records were last gone through

const list = (value) => (Array.isArray(value) ? value : []);
const clean = (value, max) => String(value ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim().slice(0, max);
const DATE = /^-?\d{1,6}-\d{2}-\d{2}$/;

export const RULES_MOST = 16;
export const RULE_MOST = 400;
export const RECORD_MOST = 1000;
const NEWS_MOST = 40;
const NEWS_EACH = 2600;
let made = 0;
const newId = () => `kept-${Date.now().toString(36)}-${(made += 1).toString(36)}`;

export const normalizeKept = (raw) => {
  const rules = list(raw?.rules).map((one) => {
    const record = clean(one?.record, 160);
    return { id: clean(one?.id, 60), what: clean(one?.what, RULE_MOST), sorted: one?.sorted === true, record, secret: Boolean(record) && one?.secret === true, now: record ? clean(one?.now, RECORD_MOST) : "", date: DATE.test(one?.date) ? one.date : "" };
  }).filter((one) => one.id && one.what).slice(0, RULES_MOST);
  const news = rules.length ? list(raw?.news).map((one) => ({ id: clean(one?.id, 60), date: DATE.test(one?.date) ? one.date : "", text: clean(one?.text, NEWS_EACH) })).filter((one) => one.id && one.text).slice(-NEWS_MOST) : [];
  return { rules, news };
};

// What was typed, a rule to a line; a mark before it ("- ", "1. ") is not part of it.
export const rulesFrom = (written) => String(written ?? "").split(/\r?\n/).map((line) => clean(line.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, ""), RULE_MOST)).filter(Boolean).slice(0, RULES_MOST).map((what) => ({ id: newId(), what, sorted: false }));
export const withRules = (kept, written) => { const now = normalizeKept(kept); const have = new Set(now.rules.map((one) => one.what)); return normalizeKept({ ...now, rules: [...now.rules, ...rulesFrom(written).filter((one) => !have.has(one.what))] }); };
// Written otherwise (it is gone through again, and its record stays until then), or, without words, taken out.
export const withRuleChanged = (kept, id, what) => { const now = normalizeKept(kept); return normalizeKept({ ...now, rules: now.rules.flatMap((one) => (one.id !== id ? [one] : clean(what, RULE_MOST) ? [{ ...one, what, sorted: false }] : [])) }); };
export const withRecordChanged = (kept, id, now, date = "") => { const all = normalizeKept(kept); return normalizeKept({ ...all, rules: all.rules.map((one) => (one.id === id ? { ...one, now, date: date || one.date } : one)) }); };
// One line may be several things: "keep a list of who knows it, and never speak of my family".
export const withRuleSorted = (kept, id, parts, date = "") => { const all = normalizeKept(kept); return normalizeKept({ ...all, rules: all.rules.flatMap((one) => (one.id !== id ? [one] : parts.length ? parts.map((part, index) => ({ ...one, ...part, now: part.now || (index === 0 ? one.now : ""), id: index ? `${one.id}-${index}` : one.id, sorted: true, date })) : [{ ...one, sorted: true }])) }); };

export const recordsOf = (kept) => list(kept?.rules).filter((one) => one.record);
// What was said or done, for the records to be gone through by; nothing where none are kept.
export const withKeptNews = (kept, texts, date = "") => {
  const now = normalizeKept(kept);
  if (!recordsOf(now).length && now.rules.every((one) => one.sorted)) return now;
  return normalizeKept({ ...now, news: [...now.news, ...list(texts).map((text) => ({ id: newId(), date, text })).filter((one) => clean(one.text, 10))] });
};
export const withoutNews = (kept, ids) => { const now = normalizeKept(kept); return normalizeKept({ ...now, news: now.news.filter((one) => !ids.includes(one.id)) }); };

// As it is told to whatever writes for the game. `voice`: whoever is speaking as somebody of the story, who is told no record that
// is a secret there, nor a rule nobody has gone through yet.
export const keptTold = (kept, { voice = false } = {}) => {
  const rules = list(kept?.rules).filter((one) => !voice || (one.sorted && !one.secret));
  if (!rules.length) return "";
  return [
    `[The player's own rules for this game. They go before anything else: whatever is told, judged, answered, remembered or shortened holds to them. They are for you as the one who writes: nobody in the story knows of them or speaks of them]`,
    ...rules.map((one) => `- ${one.what}${one.now ? `\n  Written down for it${one.date ? `, as of ${one.date}` : ""}: ${one.now.replace(/\n/g, "; ")}${one.secret ? " (Nobody in the story knows this but those it is about.)" : ""}` : ""}`),
  ].join("\n");
};

// Which requests are told them: those that tell, judge, remember or shorten. (Not those that only look a place up or count.)
const TELLS = new Set(["jumpForward", "autoJumpForward", "actions", "interactiveCreation", "interactiveExecutor", "interactiveSummary", "eventConsolidator", "gameMaster", "projects", "advisor", "goalProgress", "politicalLandscape",
  "localAgentReports", "localCabinet", "localChain", "localChapters", "localCourts", "localCovertOperations", "localDecision", "localFreshEvents", "localHistory", "localHome", "localPlayerEvents", "localProjects", "localStorylines", "futureEvents",
  "personBorn", "personPortrait", "personIdeas", "personEditor", "personPages", "personDeeds", "personOpening", "personNext", "personEnd", "personJoins", "personChapter", "personSift", "personPlans", "personScene", "personStories", "personWants", "personNextWants", "storyInstead", "storySettles"]);
// Those in which somebody of the story speaks, writes or prints.
const SPEAKS = new Set(["diplomacy", "chatActions", "idleDiplomacy", "diplomaticReply", "diplomaticWording", "newspaper", "localRostra", "rostraFeed", "personTalk", "personLines", "personMatter", "personNewsOf", "personPost", "storyPaper"]);
export const withKeptRules = (systemPrompt, kept, taskKey) => {
  const told = TELLS.has(taskKey) ? keptTold(kept) : SPEAKS.has(taskKey) ? keptTold(kept, { voice: true }) : "";
  return told ? `${systemPrompt}\n\n${told}` : systemPrompt;
};

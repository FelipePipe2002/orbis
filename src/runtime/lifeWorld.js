/*! Open Historia — a scenario's world to live in: its people, its facts and its hidden story © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeWorld.test.js
//
// "Could we create points in history … hidden to the player, so that it does not
// happen that those things do not happen because the AI forgot; I want to be able
// to play the complete story as a new character or one of them" (a player,
// 2026-12-24). A scenario may carry `world.life`: what a life is there, as its
// author wrote it. Nothing in the app knows what world it is.
//
//   world     what everybody there takes for granted, told with every question
//   facts     [{ from, to?, for?, text }]: what holds publicly in those days
//   money     { unit, usual, prices }: what an ordinary month's work brings
//   paper     { name, about }: the newspaper, which has its small news weekly
//   sheet     [{ key, asks, of? }]: what is set down of a person there
//   subjects  [{ name, what }]: what everybody learns there; `caps`, how far by stage
//   stages    { names, day }: years of a school or the like, moved up on that day
//   gauges    [{ name, what, usual }]: what is shown beside health and mood
//   roles     [{ id, says, tags, stage?, paid? }]: what a new person can be there
//   cast      { id: … }: the people of that world. Whoever has `play` can be lived as.
//   story     [point]: what is to come. See below.
//
// A POINT of the story: { id, date, title, truth, seen, public, opens, where, who,
// for, needs, meets }. `truth` is what happens and why, and is told to nobody but
// the one question that needs it (AI/personStory.js); `seen`, what somebody there
// sees of it; `public`, what the papers or the talk say afterwards; `opens`, where
// it stands when it is the player's to act. The game keeps the days: a point is
// not remembered by a model, and so is not forgotten.
//
// What has become of it is in `world.storyNow`: { points: { id: { standing, how,
// date } }, open, changes }. A point is reached once, as written or, where the
// player has changed what it needs, otherwise or not at all.

import { addGameDays, compareGameDates, diffGameDays, isGameDate, parseGameDate } from "./gameDates.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 200).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const livesInWorld = (world) => (isRecord(world?.life) && (Array.isArray(world.life.story) || isRecord(world.life.cast)) ? world.life : null);

// ---- Facts and stages ----------------------------------------------------------------------------------

const within = (entry, date) => (!entry.from || compareGameDates(entry.from, date) <= 0) && (!entry.to || compareGameDates(entry.to, date) >= 0);
const meant = (entry, tags) => !list(entry.for).length || entry.for.some((tag) => tags.includes(tag));
// What somebody there knows of these days, the player's person by their `tags`.
export const factsAt = (life, date, tags = []) => list(life?.facts).filter((entry) => within(entry, date) && meant(entry, tags)).map((entry) => clean(entry.text, 400)).join(" ");

// Which year of the school (or whatever it is) somebody is in, by the day they entered: 0 before, and past the last once they have left.
export const stageAt = (life, entered, date) => {
  const day = life?.stages?.day;
  if (!day || !isGameDate(entered) || compareGameDates(date, entered) < 0) return 0;
  const [a, b] = [parseGameDate(entered), parseGameDate(date)];
  const [month, first] = day.split("-").map(Number);
  const turned = (at) => at.year - (at.month < month || (at.month === month && at.day < first) ? 1 : 0);
  return turned(b) - turned(a) + 1;
};
export const stageTold = (life, entered, date) => { const names = list(life?.stages?.names); const at = stageAt(life, entered, date); return at < 1 ? "" : at > names.length ? clean(life.stages.after) : clean(names[at - 1]); };
// How far somebody of that stage can have come in what is learned there.
export const capAt = (life, stage) => { const caps = list(life?.stages?.caps); return caps.length ? caps[Math.max(0, Math.min(caps.length - 1, stage))] : 100; };

export const ageOn = (born, date) => { const [a, b] = [parseGameDate(born), parseGameDate(date)]; return a && b ? Math.max(0, b.year - a.year - (b.month < a.month || (b.month === a.month && b.day < a.day) ? 1 : 0)) : null; };

// ---- The cast --------------------------------------------------------------------------------------------

export const castOf = (life, name) => { const said = fold(name); return said ? Object.values(life?.cast ?? {}).find((one) => fold(one.name) === said || list(one.aliases).some((other) => fold(other) === said)) ?? null : null; };
// Those one can live as: [{ id, name, play }].
export const playable = (life) => Object.entries(life?.cast ?? {}).filter(([, one]) => isRecord(one.play)).map(([id, one]) => ({ id, name: one.name, born: one.born, play: one.play }));
// What somebody of the cast is by that day: what is said of them, and what they keep to themselves.
export const castNow = (one, date) => ({ about: list(one?.about).filter((entry) => typeof entry === "string" || within(entry, date)).map((entry) => clean(entry.text ?? entry, 400)).join(" "), keeps: list(one?.keeps).filter((entry) => within(entry, date)).map((entry) => clean(entry.text, 500)).join(" ") });
export const isAlive = (one, date) => !one?.dies || compareGameDates(one.dies, date) > 0;

// Somebody of the cast as one the player's person knows (runtime/person.js people).
export const asKnown = (one, { is = "", wants = "", feels = 50, date = "" } = {}) => ({
  name: one.name, is: is || one.is, wants: wants || one.wants || "", feels, since: date, met: date, ...(one.animal ? { animal: true } : {}), ...(one.manner ? { manner: one.manner } : {}), ...(one.voice ? { voice: one.voice } : {}), skills: skillsFrom(one.skills, one.general),
});
const GENERAL_USUAL = Object.freeze({ Strength: 50, Agility: 50, Intelligence: 50, Charisma: 50, Willpower: 50, Creativity: 50 });
export const skillsFrom = (skills = {}, general = {}) => [...Object.entries({ ...GENERAL_USUAL, ...general }).map(([name, value]) => ({ name, value })), ...Object.entries(skills).map(([name, value]) => (isRecord(value) ? { name, ...value } : { name, value }))];

// The record of a person begun as one of the cast, ready to live. (Their pay and purse are in the world's own money.)
export const personFromCast = (life, id) => {
  const one = life?.cast?.[id];
  if (!isRecord(one?.play)) return null;
  const { play } = one;
  const date = play.from;
  const people = list(play.people).map((entry) => { const other = life.cast?.[entry.id]; return other ? asKnown(other, { ...entry, date }) : entry.name ? { ...entry, since: date, met: date } : null; }).filter(Boolean);
  const pay = Number(play.pay) || 0;
  return {
    name: one.name, about: clean(play.about, 1200), town: play.town, ready: true, born: one.born ?? "", age: ageOn(one.born, date) ?? play.age ?? 0, work: play.work, lives: play.lives, trouble: play.trouble ?? "", health: play.health ?? 90, mood: play.mood ?? 60,
    tags: list(play.tags), entered: play.entered ?? "", sheet: Object.entries(play.sheet ?? {}).map(([key, value]) => ({ key, value: String(value) })),
    money: { unit: life.money?.unit ?? "$", usual: life.money?.usual ?? 800, pay, costs: Math.round(pay * 0.7), inHand: Number(play.purse) || 0 },
    people, skills: asTaught(life, skillsFrom(play.skills, play.general), play.tags), skillsOpen: false, ...(list(life.gauges).length ? { gauges: gaugesOf(life) } : {}), followers: play.followers ?? 0, castId: id,
    diary: [{ id: "life-start", date, round: 0, kind: "start", title: play.work, text: [play.lives, play.trouble].filter(Boolean).join(" ") }], worldSince: date, newsSince: date, othersSince: date, wantsSince: addGameDays(date, 1) || date,
  };
};

// Somebody new in that world, by what was picked for them (AI/personRequest.js readBorn): { tags, entered, gauges, sheet }.
// `stage`: which year of the school they begin in; `sheet`, what was set down of them ({ key: value }).
export const placeInWorld = (life, { role = "", stage = 0, sheet = {} } = {}, date = "") => {
  const chosen = list(life?.roles).find((one) => one.id === role || one.says === role) ?? list(life?.roles)[0] ?? {};
  const lines = list(life?.sheet).filter((line) => !list(line.for).length || line.for.some((tag) => list(chosen.tags).includes(tag))).map(({ key }) => ({ key, value: clean(sheet[key], 160) })).filter((line) => line.value);
  const day = parseGameDate(date);
  const [month, first] = String(life?.stages?.day ?? "01-01").split("-").map(Number);
  const pad = (value) => String(value).padStart(2, "0");
  // (The last time that day came, or it is today; and as many years before it as they have done.)
  const year = day ? day.year - (day.month < month || (day.month === month && day.day < first) ? 1 : 0) - Math.max(0, stage - 1) : 0;
  return {
    tags: [...new Set([...list(chosen.tags), ...lines.filter((line) => list(life.sheet).find((one) => one.key === line.key)?.tag).map((line) => fold(line.value))])], ...(chosen.stage && stage && day ? { entered: `${year}-${pad(month)}-${pad(first)}` } : {}),
    ...(list(life?.gauges).length ? { gauges: gaugesOf(life) } : {}), sheet: lines, paid: chosen.paid !== false,
  };
};
export const gaugesOf = (life) => Object.fromEntries(list(life?.gauges).map((one) => [one.name, one.usual ?? 80]));
const LEARNS = "some";
// What a pupil is taught is practised by itself.
export const asTaught = (life, skills, tags) => { const taught = new Set(list(life?.subjects).map((one) => fold(one.name))); const pupil = list(life?.roles).some((role) => role.stage && list(role.tags).every((tag) => list(tags).includes(tag))); return pupil ? skills.map((skill) => (taught.has(fold(skill.name)) && !skill.practice ? { ...skill, practice: LEARNS } : skill)) : skills; };

// ---- The story --------------------------------------------------------------------------------------------

export const STANDINGS = Object.freeze(["changed", "off", "done"]);
const CHANGES_MOST = 40;
export const normalizeStoryNow = (raw) => (isRecord(raw) ? {
  points: Object.fromEntries(Object.entries(isRecord(raw.points) ? raw.points : {}).filter(([id, now]) => id && STANDINGS.includes(now?.standing)).map(([id, now]) => [id, { standing: now.standing, ...(clean(now.how, 600) ? { how: clean(now.how, 600) } : {}), ...(clean(now.date, 20) ? { date: clean(now.date, 20) } : {}) }])),
  open: clean(raw.open, 80), changes: list(raw.changes).map((one) => ({ date: clean(one?.date, 20), text: clean(one?.text, 400) })).filter((one) => one.text).slice(-CHANGES_MOST),
} : { points: {}, open: "", changes: [] });

// How near somebody is to a point: "mine", one of those it is about; "near", where it can be seen; "far".
export const nearness = (point, person) => (list(point.who).some((name) => fold(name) === fold(person?.name)) ? "mine" : list(point.for).some((tag) => list(person?.tags).includes(tag)) ? "near" : "far");
const pending = (point, now) => !["off", "done"].includes(now.points[point.id]?.standing);
// The points of the days after `from`, up to `to`, the first first: [{ …point, near, now }].
export const storyDue = (life, storyNow, person, { from = "", to = "" } = {}) => {
  const now = normalizeStoryNow(storyNow);
  return list(life?.story).filter((point) => compareGameDates(point.date, from) > 0 && compareGameDates(point.date, to) <= 0 && pending(point, now))
    .map((point) => ({ ...point, near: nearness(point, person), now: now.points[point.id] ?? null })).sort((a, b) => compareGameDates(a.date, b.date));
};
// The first of them that is the player's own to act in: the days stop there.
export const storyHolds = (due) => due.find((point) => point.near === "mine" && point.opens) ?? null;
// Those to come that something the player did could touch: the nearest, and those about whoever was there.
export const storyAhead = (life, storyNow, date, { names = [], most = 9 } = {}) => {
  const now = normalizeStoryNow(storyNow);
  const ahead = list(life?.story).filter((point) => compareGameDates(point.date, date) > 0 && pending(point, now) && point.needs);
  const said = names.map(fold);
  const about = ahead.filter((point) => list(point.who).some((name) => said.includes(fold(name))) || list(point.on).some((name) => said.includes(fold(name))));
  return [...new Set([...ahead.slice(0, 4), ...about])].slice(0, most).sort((a, b) => compareGameDates(a.date, b.date));
};
// `told`: { points: [{ id, standing, how }], open, changes: [text] }
export const withStory = (storyNow, told, { date = "" } = {}) => {
  const now = normalizeStoryNow(storyNow);
  const points = { ...now.points };
  for (const one of list(told.points)) points[one.id] = { ...points[one.id], standing: one.standing, ...(one.how ? { how: one.how } : {}), date };
  return normalizeStoryNow({ points, open: told.open ?? now.open, changes: [...now.changes, ...list(told.changes).map((text) => ({ date, text }))] });
};
export const changesTold = (storyNow, most = 12) => normalizeStoryNow(storyNow).changes.slice(-most).map((one) => `- ${one.date}: ${one.text}`).join("\n");
export const daysTo = (from, to) => Math.max(0, diffGameDays(from, to) ?? 0);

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
//   facts     [{ from, to?, for?, by?, while?, text }]: what holds publicly in those days; as "09-01", on
//             those days of every year. `by`: a point of the story it comes of, without which it is not so
//   money     { unit, usual, prices }: what an ordinary month's work brings
//   paper     { name, about, kinds, places, never }: the newspaper, which has its small news weekly
//   sheet     [{ key, asks, of?, unset? }]: what is set down of a person there. `unset`
//             stands until a story point assigns a value. An `onEnrollment` value
//             follows attendance. A `requiresEnrollment` choice waits for both.
//   barriers  [{ place, item?, holder?, condition? }] Conditions are visible facts required for passage.
//   subjects  [{ name, what, elective?, fromStage?, throughStage?, supplies?, permission?, lessons? }]
//             Signed subjects are separate from prior learning. A lesson or assessment can name its `subject`.
//   stages    { names, day, caps, tags, before, after }: years of a school or the like, moved
//             up on that day; `place` { town, lives, from, to }, where they are in those days; `tags`, what only those have who are there now
//   gauges    [{ name, what, usual }]: what is shown beside health and mood
//   roles     [{ id, says, tags, stage?, paid? }]: what a new person can be there
//   things    [name]: objects the story turns on
//   undone    { fact: text or [text] }: how a fact the story rests on (`needs`) would have come to an end,
//             each way by itself
//   cast      { id: … }: the people of that world. Whoever has `play` can be lived as.
//             `school` [{ from, to }]: when they are where the school is, `while` a fact of the story holds;
//             `gone` [{ from, to, by? }]: when nobody can find them or hear from them.
//             `requiredIn` lists recurring scene ids where they have to be there, even if they never speak.
//             See castProfile.js for knowledge, roles, affiliations and directional relationships.
//   letters   how those who are apart hear of each other there: "by owl post"
//   scenes    [{ id, for, stages?, from?, to?, skip?, weekday?, where, with?, seen, opens }]: everyday
//             moments of which one or two come into a stretch of days; `with`: the first of
//             these of the cast who is at the school then
//   story     [point]: what is to come. See below.
//
// A POINT of the story: { id, date, title, truth, seen, public, opens, where, who,
// for, needs, rests?, otherwise?, elsewhere?, meets, but?, stages?, own?, sets?, leaves?, returns? }. `needs`: [fact], what has to be so for it, each by itself;
// `rests`: [id], earlier points without which it is not the same;
// `otherwise`: [text], what would really turn it round (beside who dies in it);
// `elsewhere`: [name], who of `who` is not there yet where it opens. It is there for whoever has a tag of
// `for` (`but` those), of one of those years (`stages`) if it says so, and with `own`
// it is theirs to act in; with `yearly` { from, to, except } its date is a day of every
// year; `sets` { key, meant: { name: value } } is what it settles of the sheet. `truth` is what happens and why, and is told to nobody but
// the one question that needs it (AI/personStory.js); `seen`, what somebody there
// sees of it; `public`, what the papers or the talk say afterwards; `opens`, where
// it stands when it is the player's to act (`{name}` in them is the player's person). The game keeps the days: a point is
// not remembered by a model, and so is not forgotten.
//
// What has become of it is in `world.storyNow`: { points: { id: { standing, how,
// date } }, open, scenes, fallen: [{ fact, words, date }], changes }. A point is reached once, as written or, where the
// player has changed what it needs, otherwise or not at all.

import { conditionsAt } from "./storyConditions.js";
import { recordedOutcome } from "./storyOutcomes.js";
import { YEARLY, activeAt, arrived, cameSo, canReceiveMail, castDirection, castNow, castOf, castRole, groupsOf, isAlive, isGone, standingWith, stageAt, within } from "./castProfile.js";
export { AS_WRITTEN, belongsTo, castNow, castOf, isAlive, isGone, stageAt } from "./castProfile.js";
import { castRows, profileRows, startStats } from "./lifeProfile.js";
import { courseChoices, courseConflict, enrolledAt, withCourseChoices } from "./courseChoices.js";
import { learningRecord } from "./curriculum.js";
import { sceneAllowed } from "./sceneCalendar.js";
import { isFamily } from "./lore.js";
import { privacyOf, publicText } from "./recordVisibility.js";
import { standingsOf } from "./standings.js";
import { addGameDays, astronomicalYear, compareGameDates, diffGameDays, formatGameDate, isGameDate, parseGameDate, shiftGameYear } from "./gameDates.js";

// So many of the everyday moments are remembered, so that others come first.
const SCENES_KEPT = 40;
const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (value) => clean(value, 4000).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const livesInWorld = (world) => (isRecord(world?.life) && (Array.isArray(world.life.story) || isRecord(world.life.cast) || list(world.life.subjects).some(one => clean(one?.name)) || list(world.life.barriers).some(one => clean(one?.place)) || standingsOf(world.life.standings).standings?.length) ? world.life : null);

// ---- Facts and stages ----------------------------------------------------------------------------------

const meant = (entry, tags) => !list(entry.for).length || entry.for.some((tag) => tags.includes(tag));
// What somebody there knows of these days, the player's person by their `tags`.
export const factsAt = (life, date, tags = [], storyNow = null) => list(life?.facts).filter((entry) => activeAt(entry, date, storyNow, life) && meant(entry, tags) && !isFallenFact(entry.while, storyNow)).map((entry) => clean(entry.text, 400)).join(" ");

export const stageTold = (life, entered, date) => {
  const names = list(life?.stages?.names);
  const at = stageAt(life, entered, date);
  if (!names.length || !isGameDate(entered)) return "";
  return at < 1 ? clean(life.stages.before) : at > names.length ? clean(life.stages.after) : clean(names[at - 1]);
};
// The year they begin next, where it begins within the holidays before it.
const HOLIDAYS = 70;
export const nextEnrollmentDate = (life, date) => {
  const day = parseGameDate(date);
  if (!day || !YEARLY.test(life?.stages?.day)) return "";
  const [month, first] = life.stages.day.split("-").map(Number);
  const year = day.month > month || (day.month === month && day.day > first) ? shiftGameYear(day.year, 1) : day.year;
  const next = formatGameDate({ year, month, day: first });
  return isGameDate(next) ? next : "";
};
const nextStart = (life, date) => {
  const next = nextEnrollmentDate(life, date);
  return (diffGameDays(date, next) ?? 999) <= HOLIDAYS ? next : "";
};
// What somebody can be found by on a day: their tags, without those of a school they are not at (yet, or any more), and
// `first-1991` for all who entered it that year.
export const tagsOn = (life, person, date) => {
  const tags = list(person?.tags);
  if (!isGameDate(person?.entered)) return tags;
  const at = stageAt(life, person.entered, date);
  const there = at >= 1 && at <= list(life?.stages?.names).length;
  return [...tags.filter((tag) => there || !list(life?.stages?.tags).includes(tag)), ...(there ? [`first-${parseGameDate(person.entered).year}`] : [])];
};
// How far somebody of that stage can have come in what is learned there.
export const capAt = (life, stage) => { const caps = list(life?.stages?.caps); return caps.length ? caps[Math.max(0, Math.min(caps.length - 1, stage))] : 100; };

export const ageOn = (born, date) => { const [a, b] = [parseGameDate(born), parseGameDate(date)]; return a && b ? Math.max(0, astronomicalYear(b.year) - astronomicalYear(a.year) - (b.month < a.month || (b.month === a.month && b.day < a.day) ? 1 : 0)) : null; };

// ---- The cast --------------------------------------------------------------------------------------------

// Those one can live as: [{ id, name, play }].
export const playable = (life) => Object.entries(life?.cast ?? {}).filter(([, one]) => isRecord(one.play)).map(([id, one]) => ({ id, name: one.name, born: one.born, play: one.play }));
// Those of the cast a text names who are about on that day, and can be come upon (`apart`: they cannot).
export const castNamed = (life, text, date, storyNow = null) => { const said = ` ${fold(String(text ?? "").replace(/[^\p{L}\p{N}'’ -]+/gu, " ").replace(/['’]s\b/g, " ")).slice(0, 4000)} `; return Object.values(life?.cast ?? {}).filter((one) => !one.apart && arrived(one, date) && !isGone(one, date, storyNow, life) && isAlive(one, date, storyNow) && [one.name, ...list(one.aliases)].some((name) => said.includes(` ${fold(name)} `) && castOf(life, name) === one)); };

// Their role can change, and a long one can lose its last few words in a
// save. Keep the species and the names they answer to apart from that role.
// A creature with a voice can still have a species. The animal flag means
// it cannot speak, as it did in saves before the species was kept.
export const companionIdentity = one => {
  if (!isRecord(one)) return {};
  const field = value => typeof value === "string" ? clean(publicText(value), 60) : "";
  // Ignore a stale creature field on a record explicitly marked human.
  const human = one.human === true || /^(?:a )?human(?: being)?(?:,|$)/u.test(fold(one.kind));
  const species = human ? "" : field(one.species).replace(/[.\s]+$/, "");
  const aliases = [];
  const used = new Set([fold(one.name)]);
  for (const entry of list(one.aliases)) {
    const alias = field(entry);
    if (!alias || used.has(fold(alias))) continue;
    aliases.push(alias);
    used.add(fold(alias));
  }
  return {
    ...privacyOf(one),
    ...(species ? { species } : {}),
    ...(aliases.length ? { aliases } : {}),
    ...(human || one.speaks === true || one.animal === false ? { animal: false } : one.animal === true || species ? { animal: true } : {}),
  };
};

// Somebody of the cast as one the player's person knows (runtime/person.js people).
// (`to`: the name of the player's person; `one.feels` { name: 0-100, all }, how they feel from the first.)
export const asKnown = (one, details = {}) => {
  const { is = "", wants = "", to = "", calls = "", date = "", feels = standingWith(details.life, one, to, date, details.storyNow) } = details;
  const identity = companionIdentity(one);
  const supplied = companionIdentity(details);
  const conflict = identity.species && supplied.species && fold(identity.species) !== fold(supplied.species);
  return {
    name: one.name, is: (conflict && one.is) || is || one.is, wants: wants || one.wants || "", feels, since: date, met: date,
    ...supplied, ...identity,
    ...(one.manner ? { manner: one.manner } : {}), ...(one.voice ? { voice: { ...one.voice, ...(calls ? { calls } : {}) } } : {}), skills: skillsFrom(grownSkills(one, date), one.general),
  };
};
// (What a pupil of the cast can do is written for the day a life as them begins; they learn on.)
const LEARNED_A_YEAR = 8, LEARNED_MOST = 84;
const grownSkills = (one, date) => {
  const years = one.play?.entered && isGameDate(date) ? Math.floor((diffGameDays(one.play.from, date) ?? 0) / 365.25) : 0;
  return years < 1 ? one.skills : Object.fromEntries(Object.entries(one.skills ?? {}).map(([name, value]) => [name, Math.max(value, Math.min(LEARNED_MOST, value + LEARNED_A_YEAR * Math.min(years, 8)))]));
};
const GENERAL_USUAL = Object.freeze({ Strength: 50, Agility: 50, Intelligence: 50, Charisma: 50, Willpower: 50, Creativity: 50 });
export const skillsFrom = (skills = {}, general = {}) => [...Object.entries({ ...GENERAL_USUAL, ...general }).map(([name, value]) => ({ name, value })), ...Object.entries(skills).map(([name, value]) => (isRecord(value) ? { name, ...value } : { name, value }))];

// A preset may bind a field to the actual start of attendance. The date
// belongs to the student. The term calendar by itself never enrols anyone.
// A second field can wait for its own story event after admission.
export function withEnrollmentFields(person, life, date) {
  const bound = list(life?.sheet).filter(field => field.unset && (field.onEnrollment || field.requiresEnrollment));
  if (!bound.length) return person;
  const status = person.setupFacts?.enrollment;
  const attending = isGameDate(person.entered)
    ? (!status || status === "attending") && stageAt(life, person.entered, date) > 0
    : status === "attending";
  const sheet = [...list(person.sheet)];
  const meant = { ...person.meant };
  let tags = list(person.tags);
  for (const field of bound) {
    const i = sheet.findIndex(one => one.key === field.key);
    // Authored cast members can have a history before this scenario.
    if (!status && !person.entered && person.castId && i >= 0) continue;
    const active = attending && field.onEnrollment ? clean(field.onEnrollment, 160) : "";
    const value = active || (attending && field.requiresEnrollment && sheet[i]?.value) || field.unset;
    if (i < 0) sheet.push({ key: field.key, value });
    else if (sheet[i].value !== value) sheet[i] = { ...sheet[i], value };
    if (value === field.unset && field.tag) {
      const options = list(field.of).map(fold);
      tags = tags.filter(tag => !options.includes(tag));
    }
    if (!person.castId && field.requiresEnrollment) delete meant[field.key];
  }
  const { meant: _old, ...rest } = person;
  return { ...rest, sheet, ...(person.tags ? { tags } : {}), ...(Object.keys(meant).length ? { meant } : {}) };
}

// The record of a person begun as one of the cast, ready to live. (Their pay and purse are in the world's own money.)
export const personFromCast = (life, id) => {
  const one = life?.cast?.[id];
  if (!isRecord(one?.play)) return null;
  const { play } = one;
  const date = play.from;
  const people = list(play.people).map((entry) => { const other = life.cast?.[entry.id]; return other ? arrived(other, date) && asKnown(other, { ...entry, life, to: one.name, date }) : entry.name ? { ...entry, since: date, met: date } : null; }).filter(Boolean);
  const pay = Number(play.pay) || 0;
  const choices = courseChoices(list(play.courseChoices).map(one => ({ ...one, date: one?.date || date })));
  const learning = learningRecord(play.learning);
  const person = withEnrollmentFields({
    ...(choices.length ? { courseChoices: choices } : {}), ...(learning.length ? { learning } : {}),
    name: one.name, about: clean(play.about, 1200), town: play.town, ready: true, born: one.born ?? "", age: ageOn(one.born, date) ?? play.age ?? 0, work: play.work, lives: play.lives, trouble: play.trouble ?? "", health: play.health ?? 90, mood: play.mood ?? 60,
    tags: list(play.tags), entered: play.entered ?? "", ...(isRecord(play.meant) ? { meant: play.meant } : {}), sheet: castRows(life, play),
    money: { unit: life.money?.unit ?? "$", usual: life.money?.usual ?? 800, pay, costs: Math.round(pay * 0.7), inHand: Number(play.purse) || 0 },
    people, skills: asTaught(life, skillsFrom({ ...one.skills, ...play.skills }, { ...one.general, ...play.general }), play.tags), skillsOpen: false, ...(list(life.gauges).length ? { gauges: startStats(life, play.gauges) } : {}), followers: play.followers ?? 0, castId: id,
    diary: [{ id: "life-start", date, round: 0, kind: "start", title: play.work, text: [play.lives, play.trouble].filter(Boolean).map((line) => line.replace(/[.\s]*$/, ".")).join(" ") }], worldSince: date, newsSince: date, othersSince: date, wantsSince: addGameDays(date, 1) || date,
  }, life, date);
  return withCourseChoices(person, life, [], date);
};

// Somebody new in that world, by what was picked for them (AI/personRequest.js readBorn): { tags, entered, gauges, sheet }.
// `stage`: which year of the school they begin in; `sheet`, what was set down of them ({ key: value }).
export const placeInWorld = (life, { role = "", stage = 0, sheet = {}, meant: picked = {}, setupFacts } = {}, date = "") => {
  const chosen = list(life?.roles).find((one) => one.id === role || one.says === role) ?? list(life?.roles)[0] ?? {};
  const enrollment = chosen.stage && setupFacts?.enrollment;
  const inactive = enrollment === "eligible" || enrollment === "none";
  const tags = inactive ? [] : list(chosen.tags);
  const unknown = list(setupFacts?.unknownFields);
  const lines = profileRows(life, sheet, { unknown, tags });
  const day = parseGameDate(date);
  const [month, first] = String(life?.stages?.day ?? "01-01").split("-").map(Number);
  // (The last time that day came, or, in the holidays, the next: the year they are said to be in is the one they begin.
  // And as many years before it as they have done.)
  const next = nextStart(life, date);
  const year = !day ? 0 : (next ? parseGameDate(next).year : day.year - (day.month < month || (day.month === month && day.day < first) ? 1 : 0)) - Math.max(0, stage - 1);
  const entered = inactive ? ""
    : enrollment && isGameDate(setupFacts.startsOn) ? setupFacts.startsOn
      : enrollment === "scheduled" ? nextEnrollmentDate(life, date)
        : chosen.stage && stage && day ? `${year}-${life.stages.day}` : "";
  // What the story has still to settle for them is not known yet: what was picked is what it means to say.
  const meant = { ...picked };
  for (const key of unknown) delete meant[key];
  // (Only where the story comes to it soon: whoever begins in October has been put somewhere in September.)
  const soon = (key, sheet) => pointsBetween(life, addGameDays(date, -1) || date, addGameDays(date, HOLIDAYS + 20)).some((point) => point.sets?.key === key && nearness(point, { tags: chosen.tags, entered, sheet }, life) !== "far");
  for (const line of lines) {
    const { unset, requiresEnrollment } = list(life.sheet).find((one) => one.key === line.key);
    if (!unset) continue;
    if (requiresEnrollment && (picked[line.key] || !stageAt(life, entered, date))) {
      line.value = unset;
      delete meant[line.key];
      continue;
    }
    if (inactive || enrollment === "scheduled") { line.value = unset; continue; }
    if (!entered) continue;
    if (line.value === unset) { if (picked[line.key] && !soon(line.key, [line])) { line.value = picked[line.key]; delete meant[line.key]; } continue; }
    if (!soon(line.key, [])) continue;
    meant[line.key] = line.value;
    line.value = unset;
  }
  const placed = {
    ...(Object.keys(meant).length ? { meant } : {}),
    tags: [...new Set([...tags, ...lines.filter((line) => list(life.sheet).find((one) => one.key === line.key)?.tag && line.value !== list(life.sheet).find((one) => one.key === line.key).unset).map((line) => fold(line.value))])], ...(entered ? { entered } : {}),
    ...(list(life?.gauges).length ? { gauges: gaugesOf(life) } : {}), sheet: lines, paid: chosen.paid !== false,
  };
  const { setupFacts: _facts, ...result } = withEnrollmentFields({ ...placed, setupFacts }, life, date);
  return result;
};
export const gaugesOf = life => startStats(life);
// Lesson time is independent of a routine the player can start or stop.
export const asTaught = (life, skills, tags) => {
  const taught = new Set(list(life?.subjects).filter(one => !one.elective && !(one.fromStage > 1)).map(one => fold(one.name)));
  const pupil = !life?.stages?.day && !list(life?.roles).length
    || list(life?.roles).some(role => role.stage && list(role.tags).every(tag => list(tags).includes(tag)));
  return pupil ? skills.map(skill => taught.has(fold(skill.name)) ? { ...skill, lesson: true } : skill) : skills;
};
export const lessonDays = (life, person, from, to) => {
  if (["eligible", "none"].includes(person.setupFacts?.enrollment)) return 0;
  if (!list(person.skills).some(skill => skill.lesson)) return 0;
  const count = Math.max(0, diffGameDays(from, to) ?? 0);
  const stages = life?.stages;
  if (!stages?.day || !list(stages.names).length) return count;
  if (!isGameDate(person.entered)) return 0;
  let days = 0;
  for (let offset = 1; offset <= count; offset++) {
    const date = addGameDays(from, offset);
    const stage = stageAt(life, person.entered, date);
    if (stage > stages.names.length) break;
    if (stage > 0 && (!stages.place || within(stages.place, date))) days++;
  }
  return days;
};

// What the author has thought of for somebody to do in these days ([{ from, to, for, stages, text }]), and where a life begins on such a
// day if the player has not said (`openings`, the same).
const offeredAt = (entries, life, person, date) => { if (!isGameDate(date) || !person) return []; const tags = tagsOn(life, person, date); const at = stageAt(life, person?.entered, date); return list(entries).filter((one) => within(one, date) && (!list(one.for).length || one.for.some((tag) => tags.includes(tag) || list(person?.tags).includes(tag))) && (!list(one.stages).length || one.stages.includes(at))).map((one) => clean(one.text, 700)).filter(Boolean); };
export const todoAt = (life, person, date) => offeredAt(life?.todo, life, person, date);
export const openingAt = (life, person, date) => offeredAt(life?.openings, life, person, date)[0] ?? "";

// ---- The story --------------------------------------------------------------------------------------------

export const STANDINGS = Object.freeze(["changed", "off", "done"]);
const CHANGES_MOST = 40;
export const normalizeStoryNow = (raw) => (isRecord(raw) ? {
  points: Object.fromEntries(Object.entries(isRecord(raw.points) ? raw.points : {}).filter(([id, now]) => id && STANDINGS.includes(now?.standing)).map(([id, now]) => [id, { standing: now.standing, ...recordedOutcome(now), ...Object.fromEntries(["how", "seen", "opens"].map((key) => [key, clean(now[key], 720)]).filter(([, value]) => value)), ...(list(now.dead).length ? { dead: list(now.dead).map((name) => clean(name, 60)).filter(Boolean).slice(0, 12) } : {}), ...(clean(now.date, 20) ? { date: clean(now.date, 20) } : {}) }])),
  open: clean(raw.open, 80), scenes: list(raw.scenes).map((id) => clean(id, 60)).filter(Boolean).slice(-SCENES_KEPT), fallen: list(raw.fallen).map((one) => ({ fact: clean(one?.fact, 160), words: clean(one?.words, 200), date: clean(one?.date, 20) })).filter((one) => one.fact).slice(-60), changes: list(raw.changes).map((one) => ({ date: clean(one?.date, 20), text: clean(one?.text, 400) })).filter((one) => one.text).slice(-CHANGES_MOST),
} : { points: {}, open: "", scenes: [], fallen: [], changes: [] });

// (`{name}` in `seen` and `opens` is the player's person.)
const named = (point, person) => ({ ...point, ...Object.fromEntries(["seen", "opens"].filter((key) => point[key]).map((key) => [key, String(point[key]).replaceAll("{name}", person?.name ?? "")])) });
// How near somebody is to a point: "mine", one of those it is about; "near", where it can be seen; "far".
export const isUnsettled = (life, person, key) => { const { unset } = list(life?.sheet).find((line) => line.key === key) ?? {}; return Boolean(unset) && list(person?.sheet).some((line) => line.key === key && line.value === unset); };
export const nearness = (point, person, life = null) => {
  if (point.subject && !enrolledAt(life, person, point.subject, point.date)) return "far";
  if (point.sets && list(life?.sheet).some(field => field?.key === point.sets.key && field.requiresEnrollment)
      && (!stageAt(life, person?.entered, point.date) || ["none", "eligible"].includes(person?.setupFacts?.enrollment))) return "far";
  const isOf = (names) => list(names).some((name) => fold(name) === fold(person?.name));
  if (isOf(point.who)) return "mine";
  // (Whoever comes to the school in a later year has still to be settled there as the first-years are.)
  if (isOf(point.but) || (list(point.stages).length && !point.stages.includes(stageAt(life, person?.entered, point.date)) && !isUnsettled(life, person, point.sets?.key))) return "far";
  return tagsOn(life, person, point.date).some((tag) => list(point.for).includes(tag)) ? (point.own ? "mine" : "near") : "far";
};
// What is set down of somebody, with a line of it settled: their tags go with it.
export const withSheet = (life, person, key, value) => {
  const line = list(life?.sheet).find((one) => one.key === key);
  if (!line || !clean(value) || line.onEnrollment) return person;
  if (line.requiresEnrollment) {
    const school = list(life.sheet).find(field => field.onEnrollment);
    if (!school || !list(person.sheet).some(row => row.key === school.key && row.value === school.onEnrollment)) return person;
    if (!isUnsettled(life, person, key) || !list(line.of).includes(value) || value === line.unset) return person;
  }
  const { meant = {}, ...rest } = person;
  const { [key]: _, ...others } = meant;
  const old = list(line.of).map(fold);
  return {
    ...rest, ...(Object.keys(others).length ? { meant: others } : {}),
    sheet: list(person.sheet).some((one) => one.key === key) ? person.sheet.map((one) => (one.key === key ? { key, value } : one)) : [...list(person.sheet), { key, value }],
    ...(line.tag ? { tags: [...list(person.tags).filter((tag) => !old.includes(tag)), fold(value)] } : {}),
  };
};
// Whom a point takes out of the school for good (its `leaves`: { who, as, lives?, company? }), and brings back from there
// (`returns`: { who, as }). `company`: where they are, only these are; nobody else finds them.
export const withLeft = (life, point, person) => {
  const isOf = (names) => list(names).some((name) => fold(name) === fold(person?.name));
  if (isOf(point?.returns?.who) && person.company) { const { company, ...rest } = person; return { ...rest, work: clean(point.returns.as, 160), lives: clean(company.home, 200) }; }
  if (!isOf(point?.leaves?.who)) return person;
  const { entered, term, ...rest } = person;
  return { ...rest, ...(list(point.leaves.company).length ? { company: { with: list(point.leaves.company), home: person.lives ?? "" }, lives: clean(point.leaves.lives, 200) } : {}), work: clean(point.leaves.as, 160), tags: list(person.tags).filter((tag) => !list(life?.stages?.tags).includes(tag)) };
};
// Those of the cast who are in a point besides the player: whoever tells it has to know who they are.
const presentFor = (life, one, point, now) => one && arrived(one, point.date)
  && !list(point.elsewhere).some(name => fold(name) === fold(one.name))
  && !list(one.gone).some(span => (!span.by || span.by !== point.id) && activeAt(span, point.date, now, life))
  && (!point.date || isAlive(one, addGameDays(point.date, -1) || point.date, now));

export const thereIn = (life, point, person, storyNow = null) => [...new Set([...list(point.meets).map((id) => life?.cast?.[id]), ...list(point.who).map((name) => castOf(life, name))])]
  .filter((one) => presentFor(life, one, point, storyNow) && fold(one.name) !== fold(person?.name)).slice(0, 6).map((one) => ({ name: one.name, is: castRole(life, one, point.date, storyNow), manner: one.manner, says: one.voice?.way ?? "", about: castDirection(life, one, point.date, storyNow) }));
// Those of the cast who share a line of what is set down of them, one that puts people together (a House), and are where they are:
// the nearest in age first.
export const peersOf = (life, person, date, storyNow = null) => {
  if (life?.stages?.place && person?.entered && !termAt(life, person, date)) return [];
  const lines = list(person?.sheet).filter(line => line.value && !isUnsettled(life, person, line.key));
  if (!lines.length) return [];
  const born = (one) => parseGameDate(one?.born)?.year ?? 0;
  return Object.values(life.cast ?? {}).filter((one) => fold(one.name) !== fold(person.name) && !one.apart && !one.animal
    && arrived(one, date) && !isGone(one, date, storyNow, life) && isAlive(one, date, storyNow)
    && (!life.stages?.place || atSchool(one, date, storyNow, life) && (list(one.affiliations).length || isPupil(life, one, date, storyNow)))
    && groupsOf(life, one, date, storyNow).some(group => lines.some(({ key, value }) => fold(group.key) === fold(key) && fold(group.value) === fold(value))))
    .sort((one, other) => Math.abs(born(one) - born(person)) - Math.abs(born(other) - born(person))).slice(0, 5).map(one => ({ name: one.name, is: castRole(life, one, date, storyNow), manner: one.manner, says: one.voice?.way ?? "", about: castDirection(life, one, date, storyNow) }));
};
// Where one of the cast lives on that day and among whom, for what goes on in their own life (AI/personOthers.js): those they are named
// with first, then those who share a line with them, then the nearest in age. { place, around: [{ name, is }] }.
const AMONG_MOST = 6;
export const livesAmong = (life, person, one, date, storyNow = null) => {
  if (!life || isLost(life, person, one, date, storyNow) || (life.stages?.place ? !atSchool(one, date, storyNow, life) : !groupsOf(life, one, date, storyNow).length)) return { place: "", around: [] };
  const born = (other) => parseGameDate(other?.born)?.year ?? 0;
  const groups = groupsOf(life, one, date, storyNow);
  const shared = other => groupsOf(life, other, date, storyNow).some(group => groups.some(row => fold(row.key) === fold(group.key) && fold(row.value) === fold(group.value)));
  const told = (from, other) => castNow(from, date, storyNow, life).about.includes(other.name);
  const young = isPupil(life, one, date, storyNow);
  const near = (other) => (told(one, other) || told(other, one) ? 0 : 100) + (shared(other) ? 0 : 30) + Math.min(29, Math.abs(born(other) - born(one)));
  return {
    place: clean(life.stages?.place?.town, 60),
    around: Object.values(life.cast ?? {}).filter((other) => other !== one && !other.apart && !other.animal && fold(other.name) !== fold(person?.name) && isAlive(other, date, storyNow) && !isLost(life, person, other, date, storyNow) && (life.stages?.place ? atSchool(other, date, storyNow, life) && isPupil(life, other, date, storyNow) === young : shared(other)))
      .sort((a, b) => near(a) - near(b)).slice(0, AMONG_MOST).map(({ name, is }) => ({ name, is })),
  };
};
// Whom a part of the story that is not theirs has somewhere else on that day: a boy who had crashed a flying car sat at the feast.
export const busyOn = (life, storyNow, person, date, but = "") => [...new Set(pointsBetween(life, addGameDays(date, -1) || date, date).filter((point) => !point.yearly && point.id !== but && cameSo(point.id, storyNow) && nearness(point, person, life) !== "mine").flatMap((point) => list(point.who)))].filter((name) => fold(name) !== fold(person?.name));
// What they are while they are at the school: a plan to look after somebody there is no other work.
export const schoolWork = (life, person, date) => {
  const at = isGameDate(person?.entered) ? stageAt(life, person.entered, date) : 0;
  if (at < 1 || at > list(life?.stages?.names).length || person.company) return "";
  const role = person.setupFacts?.enrollment && list(life.roles).find(one => one.stage && list(one.tags).every(tag => list(person.tags).includes(tag)));
  return clean(life.stages.work, 160) || clean(role?.says, 160) || clean(list(person.diary).find((entry) => entry.kind === "start")?.title, 160);
};
// Whom somebody named in a point knows after it: those it names, and the others who are in it with them, unless it is half the world.
const MET_MOST = 8;
export const metIn = (life, point, now = null) => [...new Set([...list(point.meets).map((id) => life?.cast?.[id]), ...(list(point.who).length <= MET_MOST ? list(point.who).map((name) => castOf(life, name)) : [])])].filter((one) => presentFor(life, one, point, now) && !one.apart);
// Whether a point is about them by name, not only one they are near enough to act in.
export const isNamedIn = (point, person) => list(point.who).some((name) => fold(name) === fold(person?.name));
// Where a pupil is while the school year lasts (`stages.place`): { town, lives }, or null when they are at home.
export const termAt = (life, person, date) => {
  const place = life?.stages?.place;
  const at = place && isGameDate(person?.entered) ? stageAt(life, person.entered, date) : 0;
  if (at < 1 || at > list(life.stages.names).length || !within(place, date)) return null;
  const line = (key) => { const { unset } = list(life.sheet).find((one) => one.key === key) ?? {}; const value = list(person.sheet).find((one) => one.key === key)?.value ?? ""; return value === unset ? "" : value; };
  return { town: clean(place.town, 60), lives: clean(String(place.lives ?? "").replace(/\{(\w+)\}/g, (_, key) => line(key)), 160) };
};
// (`isFamily`: runtime/lore.js.)
// (`while`: a fact of the story without which they are not there any more.)
const isFallenFact = (fact, storyNow) => Boolean(fact) && list(storyNow?.fallen).some((one) => one.fact === fact);
export const isLost = (life, person, one, date, storyNow = null) => {
  const record = castOf(life, one?.name);
  return conditionsAt(life, storyNow, date).some(row => row.state === "still" && row.name === (record?.name || one?.name))
    || !arrived(record, date) || (!list(person?.company?.with).some(name => fold(name) === fold(record?.name))
    && isGone(record, date, storyNow, life));
};
export const atSchool = (one, date, storyNow = null, life = null) => arrived(one, date) && !isGone(one, date, storyNow, life) && !isFallenFact(one?.while, storyNow) && list(one?.school).some((entry) => activeAt(entry, date, storyNow, life));
// Early saves have no placement for a new acquaintance. Look for a shared
// routine in term, or a first meeting in the opening scene. A date alone
// could just as well be the day a letter came from home.
const sharesTerm = (life, person, one) => {
  if (one.away || one.at === "elsewhere") return false;
  if (one.at === "school") return true;
  const week = person.week;
  if (isGameDate(week?.since) && termAt(life, person, week.since)
    && list(week.hours).some((hour) => fold(hour.with) === fold(one.name))) return true;
  return isGameDate(one.met) && Boolean(termAt(life, person, one.met))
    && list(person.diary).some((page) => page.kind === "opening" && page.date === one.met
      && (page.who === one.name || list(page.lines).some((line) => !line.me && line.who === one.name)));
};
// Whether somebody a pupil knows is somewhere else: at school, whoever is not there; at home, whoever is not of the family.
export const isFar = (life, person, one, date, storyNow = null) => {
  if (person?.company) return !one.animal && !list(person.company.with).some((name) => fold(name) === fold(one.name));
  if (!life?.stages?.place || !isGameDate(person?.entered) || one.animal) return false;
  const other = castOf(life, one.name);
  return termAt(life, person, date) ? !(other ? atSchool(other, date, storyNow, life) : sharesTerm(life, person, one)) : !isFamily(one);
};
// An unavailable postal route blocks a remote conversation, not a visit.
// Use the saved contact for the family's location, even when given only a name.
export const unreachable = (life, person, one, date, storyNow = null) =>
  isLost(life, person, one, date, storyNow) || (Boolean(life?.letters)
    && !canReceiveMail(life, one, date, storyNow)
    && isFar(life, person, list(person?.people).find(contact => contact.name === one.name) ?? one, date, storyNow));

// Whether somebody they know is a pupil there on that day: one of the cast by their years, somebody else by what they are to them.
const GROWN = 19;
export const isPupil = (life, one, date, storyNow = null) => { const other = castOf(life, one.name); return other ? atSchool(other, date, storyNow, life) && (ageOn(other.born, date) ?? GROWN) < GROWN : one.at === "school" && !/\b(?:teacher|professor|master|mistress|head|keeper|matron|nurse|librarian)\b/i.test(one.is); };
// The everyday moments of the days after `from`, up to `to`: none seen lately. `roll`: (of) => 0..1.
const WEEKEND = [0, 6];
export const scenesFor = (life, storyNow, person, { from = "", to = "", roll = () => 0.5 } = {}) => {
  const days = Math.max(0, diffGameDays(from, to) ?? 0);
  const most = days < 1 ? 0 : days < 3 ? (roll("any") < 0.35 ? 1 : 0) : days < 12 ? 1 : days < 40 ? 2 : 3;
  const seen = normalizeStoryNow(storyNow).scenes;
  const required = Object.values(life?.cast ?? {}).filter(one => list(one.requiredIn).length);
  const present = (one, date) => one && arrived(one, date) && isAlive(one, date, storyNow)
    && !isGone(one, date, storyNow, life) && !isFallenFact(one.while, storyNow)
    && (!list(one.school).length || atSchool(one, date, storyNow, life));
  const found = [];
  for (let index = 0; index < most; index += 1) {
    const date = addGameDays(from, 1 + Math.min(days - 1, Math.floor(((index + roll(`day${index}`)) / most) * days)));
    const tags = tagsOn(life, person, date);
    const at = stageAt(life, person?.entered, date);
    const available = sceneAllowed(life, person, date, storyNow);
    const free = list(life?.scenes).filter((scene) => within(scene, date) && !(scene.skip && within({ from: scene.skip[0], to: scene.skip[1] }, date)) && meant(scene, tags) && (!list(scene.stages).length || scene.stages.includes(at)) && !(scene.weekday && WEEKEND.includes(new Date(`${date}T12:00:00Z`).getUTCDay()))
      && required.every(one => !one.requiredIn.includes(scene.id) || present(one, date))
      && (!scene.subject || enrolledAt(life, person, scene.subject, date))
      && available(scene)
      && !courseConflict(life, person, date, [scene.seen, scene.opens].filter(Boolean).join(" "))
      && !found.some((one) => one.scene === scene.id)).map((scene) => ({ scene, with: list(scene.with).find((id) => {
        const one = life.cast?.[id];
        return present(one, date) && fold(one.name) !== fold(person.name);
      }) })).filter((one) => !list(one.scene.with).length || one.with);
    if (!free.length) continue;
    // (Those that came longest ago, or never, first.)
    const age = ({ scene }) => { const last = seen.lastIndexOf(scene.id); return last < 0 ? SCENES_KEPT + 1 : seen.length - last; };
    const oldest = Math.max(...free.map(age));
    const open = free.filter((one) => age(one) >= Math.min(oldest, SCENES_KEPT / 2));
    const one = open[Math.floor(roll(`which${index}`) * open.length)];
    found.push({ ...named(one.scene, person), scene: one.scene.id, id: `scene-${one.scene.id}-${date}`, date, near: "mine", who: [], meets: one.with ? [one.with] : [], sight: clean(named(one.scene, person).seen, 900) });
  }
  return found;
};
// What a point means to settle for somebody: { key, of, meant }, or null.
export const settles = (life, point, person) => {
  const line = list(life?.sheet).find((one) => one.key === point?.sets?.key);
  return line ? { key: line.key, of: list(line.of).filter((one) => one !== line.unset), meant: clean(point.sets.meant?.[person.name] ?? person.meant?.[line.key]) } : null;
};
// The points of the days after `from`, up to `to`: one that comes every year once for each of them (`year-sorting@1992`).
const inYear = (point, year) => ({ ...point, id: `${point.id}@${year}`, date: `${year}-${point.date}` });
const comesIn = ({ yearly }, year) => year >= (yearly.from ?? 0) && year <= (yearly.to ?? 9999) && !list(yearly.except).includes(year);
export const pointsBetween = (life, from, to) => {
  const years = [parseGameDate(from)?.year ?? 0, parseGameDate(to)?.year ?? 0];
  return list(life?.story).flatMap((point) => (point.yearly ? Array.from({ length: Math.max(0, Math.min(200, years[1] - years[0] + 1)) }, (_, index) => years[0] + index).filter((year) => comesIn(point, year)).map((year) => inYear(point, year)) : [point]))
    .filter((point) => compareGameDates(point.date, from) > 0 && compareGameDates(point.date, to) <= 0);
};
export const pointOf = (life, id) => {
  const [own, year] = clean(id, 80).split("@");
  const point = list(life?.story).find((one) => one.id === own);
  return !point || Boolean(point.yearly) !== Boolean(year) ? null : year ? inYear(point, Number(year)) : point;
};
const pending = (point, now) => !["off", "done"].includes(now.points[point.id]?.standing);
// (`late`: how it looks for whoever comes to it in a later year than the others. Told as it is for the first-years, somebody who
// had been there for a year was sorted with them.)
const isLate = (point, person, life) => Boolean(point.late) && list(point.stages).length > 0 && !point.stages.includes(stageAt(life, person?.entered, point.date)) && isUnsettled(life, person, point.sets?.key);
// The points of the days after `from`, up to `to`, the first first: [{ …point, near, now }].
export const storyDue = (life, storyNow, person, { from = "", to = "" } = {}) => {
  const now = normalizeStoryNow(storyNow);
  return pointsBetween(life, from, to).filter((point) => pending(point, now))
    .map((point) => { const other = now.points[point.id] ?? null; return { ...named(isLate(point, person, life) ? { ...point, seen: point.late, there: undefined } : point, person), ...(other?.seen ? { seen: other.seen, opens: other.opens ?? "" } : {}), near: nearness(point, person, life), now: other }; }).sort((a, b) => compareGameDates(a.date, b.date));
};
// Whose years at the school (or the like) are over by `to`, and were not at `from`: what they are from then on, or null.
export const leavesSchool = (life, person, from, to) => { const most = list(life?.stages?.names).length; return most && isGameDate(person?.entered) && stageAt(life, person.entered, from) <= most && stageAt(life, person.entered, to) > most ? clean(life.stages.after) : ""; };
// The first of them that is the player's own to act in: the days stop there.
// (Not where it only settles something of them, nor where the next such moment follows on it within a day: the train, the lake, the Hat and
// the first dinner are one evening, and are told through. Any page can be stepped into, and what follows is taken back then.)
export const storyHolds = (due) => {
  const own = due.filter((point) => point.near === "mine" && point.opens);
  return own.find((point, index) => !point.sets && !own.slice(index + 1).some((next) => (diffGameDays(point.date, next.date) ?? 9) <= 1)) ?? null;
};
// The stop is the last of the player's moments that day. Keep the ones
// leading up to it in order, including any that settle a line of the sheet.
export const storyThroughHold = (due) => {
  const hold = storyHolds(due);
  return { hold, points: hold ? due.filter((point) => compareGameDates(point.date, hold.date) <= 0) : due };
};
// The facts the story to come rests on (its points' `needs`) that something the player did could touch: whoever of the cast or
// which of the `things` of that world they name has to have been in what was said and done. Each once, the soonest needed first.
// (Asked of the next points whatever had been done, the 9B had a letter home to his mother undo four of them, 2026-12-24.)
export const factsAhead = (life, storyNow, date, { said = "", but = "", most = 6 } = {}) => {
  const now = normalizeStoryNow(storyNow);
  const words = (text) => ` ${fold(String(text ?? "").replace(/[^\p{L}\p{N}'’ -]+/gu, " ").replace(/['’]s\b/g, " "))} `;
  const heard = words(said);
  const names = castNamed(life, said, date, storyNow).filter((one) => fold(one.name) !== fold(but)).flatMap((one) => [one.name, ...list(one.aliases)]);
  const marks = [...names, ...list(life?.things).filter((thing) => heard.includes(` ${fold(thing)} `))].map((mark) => ` ${fold(mark)} `);
  if (!marks.length) return [];
  // (What a point rests on is so from the points on before it: nobody is a champion yet, or dead.)
  const isBehind = (id) => { const other = list(life.story).find((point) => point.id === id); return !other || compareGameDates(other.date, date) <= 0; };
  const ahead = list(life?.story).filter((point) => !point.yearly && list(point.needs).length && compareGameDates(point.date, date) > 0 && pending(point, now) && list(point.rests).every(isBehind)).sort((a, b) => compareGameDates(a.date, b.date));
  return [...new Set(ahead.flatMap((point) => point.needs))].filter((fact) => !now.fallen.some((one) => one.fact === fact) && marks.some((mark) => words(fact).includes(mark))).slice(0, most);
};
// What of a point's own facts has fallen: [{ fact, words }].
export const fallenOf = (point, storyNow) => normalizeStoryNow(storyNow).fallen.filter((one) => list(point.needs).includes(one.fact));
// A link on its own just requires that the earlier event happened. A different
// ending still counts, and an old save may have no record of the event at all.
// Where the author also wrote conditions, the story can still find another way.
const needsReview = (point, now) => {
  if (now.points[point.id]) return false;
  const facts = list(point.needs);
  if (!facts.length) return list(point.rests).some((id) => now.points[id]?.standing === "off");
  return now.fallen.some((one) => facts.includes(one.fact)) || list(point.rests).some((id) => !cameSo(id, now));
};
export const restless = (due, storyNow) => {
  const now = normalizeStoryNow(storyNow);
  return due.filter((point) => needsReview(point, now));
};

// Walk the full calendar from storyDue in order. Cancelling a bridge opening
// can also cancel tomorrow's crossing and next week's delivery in the same skip.
export const reconsiderStory = async (due, storyNow, { date, reconsider }) => {
  let now = normalizeStoryNow(storyNow);
  for (const point of due) {
    if (!needsReview(point, now)) continue;
    now = list(point.needs).length
      ? await reconsider(point, now)
      : withStory(now, { points: [{ id: point.id, standing: "off" }] }, { date });
  }
  return now;
};
// `told`: { points: [{ id, standing, how }], open, changes: [text] }
export const withStory = (storyNow, told, { date = "" } = {}) => {
  const now = normalizeStoryNow(storyNow);
  const points = { ...now.points };
  for (const one of list(told.points)) points[one.id] = { ...points[one.id], standing: one.standing, ...recordedOutcome(one), ...(one.how ? { how: one.how } : {}), ...(one.seen ? { seen: one.seen, opens: one.opens ?? "" } : {}), ...(one.dead ? { dead: one.dead } : {}), date: one.date || date };
  return normalizeStoryNow({ points, open: told.open ?? now.open, scenes: [...now.scenes, ...list(told.scenes)], fallen: [...now.fallen, ...list(told.fallen).map((one) => ({ ...one, date }))], changes: [...now.changes, ...list(told.changes).map((text) => ({ date, text }))] });
};
export const changesTold = (storyNow, most = 12) => normalizeStoryNow(storyNow).changes.slice(-most).map((one) => `- ${one.date}: ${one.text}`).join("\n");
export const daysTo = (from, to) => Math.max(0, diffGameDays(from, to) ?? 0);

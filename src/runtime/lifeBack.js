/*! Open Historia — taking back what has happened to a person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeBack.test.js
//
// "I would like to be able to go back on events too, so I can write {he is selected to Gryffindor}" (a player, 2026-12-24). Two ways:
//
//   A moment of the days that stand open: what the player said in a scene, or a page they had the AI add. `world.lifeBack` keeps what
//   each of them changed, as it was before (keepBack), and taking one back takes back those after it too (withTakenBack). It is there
//   until time passes.
//   A page of the days that have just passed: these end with it, and what came after never was (cutDays; AI/gameplay.js goBackTo).
import { keepFieldEdits, lastCorrection } from "./characterEditor.js";
import { compareGameDates, diffGameDays } from "./gameDates.js";

const list = (value) => (Array.isArray(value) ? value : []);
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
// Lists whose entries are known by one of their fields: only those that changed are kept.
const KEYED = Object.freeze({ people: "name", archive: "name", diary: "id", lore: "id", pursuits: "id", agreed: "id" });
const RECORDS_MOST = 16;

const isKeyed = (key, value) => KEYED[key] && Array.isArray(value) && value.every((one) => one?.[KEYED[key]]) && new Set(value.map((one) => one[KEYED[key]])).size === value.length;
export const undoOf = (before, after) => Object.fromEntries([...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter((key) => !same(before?.[key], after?.[key])).map((key) => {
  const was = before?.[key];
  if (!isKeyed(key, was) || !isKeyed(key, after?.[key] ?? [])) return [key, was === undefined ? {} : { was }];
  const id = KEYED[key];
  const now = new Map(list(after?.[key]).map((one) => [one[id], one]));
  return [key, { items: was.filter((one) => !same(one, now.get(one[id]))), order: was.map((one) => one[id]) }];
}));
export const withUndone = (now, undo) => {
  const next = { ...now };
  for (const [key, one] of Object.entries(undo ?? {})) {
    if (one.order) {
      const id = KEYED[key];
      const [was, is] = [new Map(list(one.items).map((item) => [item[id], item])), new Map(list(now?.[key]).map((item) => [item[id], item]))];
      next[key] = one.order.map((name) => was.get(name) ?? is.get(name)).filter(Boolean);
    } else if ("was" in one) next[key] = one.was;
    else delete next[key];
  }
  return next;
};
// What followed from the same moment a little later (somebody has understood a secret) belongs to it.
const withMore = (undo, more) => {
  const next = { ...undo };
  for (const [key, one] of Object.entries(more)) {
    const had = next[key];
    if (!had) next[key] = one;
    else if (had.order && one.order) { const id = KEYED[key]; next[key] = { ...had, items: [...had.items, ...one.items.filter((item) => had.order.includes(item[id]) && !had.items.some((other) => other[id] === item[id]))] }; }
  }
  return next;
};

// `of`: { page, line } — the page it is on, and which of its lines the player's words became; a page added has no line.
export const keepBack = (world, next, { page, line = -1, round = 0 }) => ({
  ...next, lifeBack: [...list(world?.lifeBack).filter((one) => one.round === round), {
    page, line, round, ...(lastCorrection(world?.person) ? { corrected: lastCorrection(world.person) } : {}), person: undoOf(world?.person, next.person),
    ...(same(world?.storyNow, next.storyNow) ? {} : { storyNow: world?.storyNow ?? null }),
    ...(same(world?.lifeNews, next.lifeNews) ? {} : { lifeNews: world?.lifeNews ?? null }),
    ...(world?.kept ? { kept: world.kept } : {}),
  }].slice(-RECORDS_MOST),
});
export const alsoBack = (world, next) => {
  const records = list(world?.lifeBack);
  return records.length ? { ...next, lifeBack: records.map((one, index) => (index === records.length - 1 ? { ...one, person: withMore(one.person, undoOf(world.person, next.person)) } : one)) } : next;
};

// Changing one instruction should not leave the memories from a
// discarded conversation in every other record. Keep new rules, explicit
// corrections and deletions while rolling back the unchanged instructions.
const priorRecords = (kept, before) => {
  const previous = new Map(list(before.rules).map(rule => [rule.id || rule.what, rule]));
  const rules = list(kept?.rules).map(rule => {
    const prior = previous.get(rule.id || rule.what);
    return prior?.what === rule.what ? prior : rule;
  });
  return { ...before, rules };
};
// The world as it was before that line of that page was said (`line` -1: before the page was added), or null where there is no such
// line. A scene from before this was kept has only its lines cut: what they changed stays.
export const withTakenBack = (world, { page, line = -1 }) => {
  const entry = list(world?.person?.diary).find((one) => one.id === page);
  if (!entry || (line >= 0 && !entry.lines?.[line]?.me)) return null;
  const records = list(world.lifeBack);
  const at = records.findIndex((one) => one.page === page && one.line === line);
  if (at < 0) {
    if (line < 0) return null;
    const { over, turned, alone, ...open } = entry;
    return { ...world, person: { ...world.person, diary: world.person.diary.map((one) => (one === entry ? { ...open, lines: entry.lines.slice(0, line) } : one)) } };
  }
  let next = { ...world };
  for (const one of records.slice(at).reverse()) {
    next = { ...next, person: withUndone(next.person, one.person), ...("storyNow" in one ? { storyNow: one.storyNow ?? undefined } : {}), ...("lifeNews" in one ? { lifeNews: one.lifeNews ?? undefined } : {}), ...(one.kept ? { kept: priorRecords(next.kept, one.kept) } : {}) };
  }
  return { ...next, person: keepFieldEdits(next.person, world.person, records[at].corrected ?? 0), lifeBack: records.slice(0, at) };
};

// The point where a player can change their mind. An added page closed the one
// before it. Undoing that addition in memory also restores the scene's choices,
// its consequences and the people in it. Ordinary days need a turn replay too.
// Never reopen a page by just removing its closed flag, or mix two futures.
export const diaryPath = (world, entryId) => {
  const diary = list(world?.person?.diary);
  const at = diary.findIndex((entry) => entry.id === entryId);
  const entry = diary[at];
  if (!entry || entry.round !== diary.at(-1).round) return null;
  const following = (pages) => pages.slice(at + 1).filter((one) => !["skill", "raise"].includes(one.kind));
  const later = following(diary);
  // Even a later event on the same date can have a player reply. Take its
  // effects back first, including secrets which a date cut alone would keep.
  const replace = later.map((one) => one.id);
  const first = list(world.lifeBack).find((one) => replace.includes(one.page));
  const before = first ? withTakenBack(world, first) : world;
  const kept = before?.person?.diary;
  if (!kept || diary.slice(0, at + 1).some((one, index) => one.id !== kept[index]?.id)) return null;
  const rest = following(kept);
  if (rest.some((one) => one.kind === "next")) return null;
  return { world: before, page: kept[at], replace, rewindTurn: rest.length > 0 };
};

// The set of later events must be exactly the one the player confirmed.
export const checkedDiaryPath = (world, entryId, replace = []) => {
  const path = diaryPath(world, entryId);
  if (!path || !same(path.replace, replace)) throw new Error("That moment has changed. Check the events and try again.");
  return path;
};

// ---- Days that end with one of their pages ----------------------------------------------------------
//
// A diary plan can be an old pursuit or a promise coming due. Even when it
// came from the player it no longer has their directions in braces. Keep
// their original words, in order, for just the plans this skip reached.
export const submittedPlansFor = (written, lived) => {
  const reached = new Set(list(lived?.plans).map((plan) => plan.id));
  for (const page of [...list(lived?.story), ...list(lived?.endings)]) if (page.plan) reached.add(page.plan.id);
  return list(written).filter((plan) => reached.has(plan.id)).map(({ id, text, approach }) => ({
    id, text, ...(["careful", "bold"].includes(approach) ? { approach } : {}),
  }));
};

// `days`, what the last days brought as they were landed (AI/gameplay.js livePersonDays): { lived, ids: { plans, acts, news, others,
// days }, points, posts, ... }, `ids` beside each of them the page it became. `pages`: those pages in their order.
export const cutDays = (days, pages, { upTo }) => {
  const at = pages.findIndex((entry) => entry.id === upTo);
  if (at < 0) return null;
  const kept = new Set(pages.slice(0, at + 1).map((entry) => entry.id));
  const gone = new Set(pages.slice(at + 1).map((entry) => entry.id));
  const { date } = pages[at];
  const isIn = (id, on) => kept.has(id) || (!gone.has(id) && Boolean(on) && compareGameDates(on, date) <= 0);
  const { lived } = days;
  const ids = {};
  const next = { ...lived };
  // A later emergency must not cancel the earlier lessons on a shorter
  // replay. Only the part of its date range still in the story is kept.
  const since = diffGameDays(lived.interruptedFrom, date);
  if (since !== null && lived.interruptedDays > 0) {
    next.interruptedDays = Math.max(0, Math.min(lived.interruptedDays, since + 1));
    if (Number.isFinite(lived.interruptedLessons)) next.interruptedLessons = Math.min(next.interruptedDays, lived.interruptedLessons);
  }
  for (const key of ["plans", "acts", "news", "others", "between"]) {
    // A plan played on a story page has no page of its own. On a day with
    // several pages, the date alone can keep a plan the player just undid.
    const stays = list(lived[key]).map((one, index) => isIn(key === "plans" && one.at ? `story-${one.at}` : days.ids?.[key]?.[index], one.date));
    next[key] = list(lived[key]).filter((_, index) => stays[index]);
    ids[key] = list(days.ids?.[key]).filter((_, index) => stays[index]);
  }
  next.story = list(lived.story).filter((one) => isIn(`story-${one.point.id}`, one.point.date));
  if (!kept.has(days.ids?.days)) next.days = null;
  // (What the last page asked and left open was never reached.)
  if (gone.size) for (const key of ["ask", "bonds", "met"]) delete next[key];
  // (What stood at the end of it all is only true where all of it was done.)
  if (next.plans.length < list(lived.plans).length) next.after = { health: lived.after?.health, mood: lived.after?.mood };
  const cut = { ...days, to: date, lived: next, ids: { ...days.ids, ...ids }, points: list(days.points).filter((point) => isIn(`story-${point.id}`, point.date)), posts: list(days.posts).filter((post) => !post?.date || compareGameDates(post.date, date) <= 0), everyday: list(days.everyday).filter((scene) => isIn(`story-${scene.id}`, scene.date)) };
  if (Array.isArray(days.submittedPlans)) cut.submittedPlans = submittedPlansFor(days.submittedPlans, next);
  return { date, kept, days: cut };
};

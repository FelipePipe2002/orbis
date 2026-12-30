/*! Orbis — the visible effects of living a day. AGPL-3.0-or-later (see LICENSE). */
import { publicRecord, visibleRecord } from "./recordVisibility.js";
import { gaugeEffects } from "./gaugeEffects.js";
import { currentConcern } from "./lifeConcerns.js";
import { compareGameDates, isGameDate } from "./gameDates.js";

// The change belongs to the same save (and same undo) as the event.
// Keep a short public history, never the referee's notes or hidden skills.
const limit = 40;
const labelOf = value => typeof value === "string" ? value.trim().slice(0, 140) : "";
export function recentChanges(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(item => visibleRecord(item) && labelOf(item.label)
    && Number.isFinite(item.before) && Number.isFinite(item.after)
    && (item.before !== item.after || (item.capped === true && [0, 100].includes(item.after) && labelOf(item.reason))))
    .slice(-limit).map(({ date, label, before, after, reason }) => ({
      date: labelOf(date).slice(0, 20), label: labelOf(label), before, after, reason: labelOf(reason),
      ...(before === after ? { capped: true } : {}),
    }));
}

export function withChanges(before, after, date, reason, options = {}) {
  // Stepping into an old page converts its opening paragraph to a line.
  // Charge only the new narration, never the opening a second time.
  const prior = new Map((before.diary || []).map(page => [page.id, page]));
  const pages = [], additions = [];
  for (const page of after.diary || []) {
    if (!publicRecord(page) || !isGameDate(page.date) || compareGameDates(page.date, date) > 0) continue;
    const old = prior.get(page.id);
    const offset = old?.lines?.length ?? (old?.text && old.text === page.lines?.[0]?.says ? 1 : 0);
    if (old && !(page.lines?.length > offset)) continue;
    pages.push(page);
    additions.push(old ? { ...page, text: "", lines: page.lines.slice(offset) } : page);
  }
  after = currentConcern(before, after, date, pages);
  const effects = gaugeEffects(before, after, additions, options);
  if (effects.size) {
    const gauges = { ...after.gauges };
    for (const [name, effect] of effects) gauges[name] = effect.value;
    after = { ...after, gauges };
  }
  const changes = [];
  const add = (label, from, to, cause = reason, effect) => {
    if (Number.isFinite(from) && Number.isFinite(to) && (from !== to || effect?.capped)) {
      changes.push({ date: effect?.date || date, label, before: from, after: to, reason: effect?.reason || cause, capped: effect?.capped });
    }
  };
  add("Health", before.health, after.health);
  add("Mood", before.mood, after.mood);
  for (const [name, value] of Object.entries(after.gauges ?? {})) add(name, before.gauges?.[name], value, reason, effects.get(name));
  for (const skill of (after.skills ?? []).filter(visibleRecord)) {
    const old = before.skills?.find(item => item.name === skill.name && visibleRecord(item));
    if (old) add(skill.name, old.value, skill.value, after.diary?.findLast(page =>
      visibleRecord(page) && page.skill === skill.name && !before.diary?.some(prev => prev.id === page.id))?.title || reason);
  }
  if (!changes.length) return after;
  return { ...after, changes: recentChanges([...(before.changes ?? []), ...changes]) };
}

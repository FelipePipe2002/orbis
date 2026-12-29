/*! Orbis — the visible effects of living a day. AGPL-3.0-or-later (see LICENSE). */
import { visibleRecord } from "./recordVisibility.js";

// The change belongs to the same save (and same undo) as the event.
// Keep a short public history, never the referee's notes or hidden skills.
const limit = 40;
const labelOf = value => typeof value === "string" ? value.trim().slice(0, 140) : "";
export function recentChanges(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(item => visibleRecord(item) && labelOf(item.label)
    && Number.isFinite(item.before) && Number.isFinite(item.after) && item.before !== item.after)
    .slice(-limit).map(({ date, label, before, after, reason }) => ({
      date: labelOf(date).slice(0, 20), label: labelOf(label), before, after, reason: labelOf(reason),
    }));
}

export function withChanges(before, after, date, reason) {
  const changes = [];
  const add = (label, from, to, cause = reason) => {
    if (Number.isFinite(from) && Number.isFinite(to) && from !== to) {
      changes.push({ date, label, before: from, after: to, reason: cause });
    }
  };
  add("Health", before.health, after.health);
  add("Mood", before.mood, after.mood);
  for (const [name, value] of Object.entries(after.gauges ?? {})) add(name, before.gauges?.[name], value);
  for (const skill of (after.skills ?? []).filter(visibleRecord)) {
    const old = before.skills?.find(item => item.name === skill.name && visibleRecord(item));
    if (old) add(skill.name, old.value, skill.value, after.diary?.findLast(page =>
      visibleRecord(page) && page.skill === skill.name && !before.diary?.some(prev => prev.id === page.id))?.title || reason);
  }
  if (!changes.length) return after;
  return { ...after, changes: recentChanges([...(before.changes ?? []), ...changes]) };
}

/*! Orbis — dated cast records for every preset, AGPL-3.0-or-later (see LICENSE). */
import { astronomicalYear, compareGameDates, isGameDate, parseGameDate } from "./gameDates.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = value => clean(value).toLowerCase();
const list = value => Array.isArray(value) ? value : [];

export const YEARLY = /^\d\d-\d\d$/;
export const within = (entry, date) => {
  if (YEARLY.test(entry.from ?? "") && YEARLY.test(entry.to ?? "")) { const day = String(date).slice(-5); return entry.from <= entry.to ? day >= entry.from && day <= entry.to : day >= entry.from || day <= entry.to; }
  return (!entry.from || compareGameDates(entry.from, date) <= 0) && (!entry.to || compareGameDates(entry.to, date) >= 0);
};
// Whether what comes of a point of the story is so: not, where the player has made it come otherwise or not at all.
export const AS_WRITTEN = "as it was written";
export const cameSo = (id, storyNow) => { const now = id ? storyNow?.points?.[id] : null; return !now || (now.standing !== "off" && now.observation !== "unresolved" && (!now.how || now.how === AS_WRITTEN)); };

// Which year of the school (or whatever it is) somebody is in, by the day they entered: 0 before, and past the last once they have left.
export const stageAt = (life, entered, date) => {
  const day = life?.stages?.day;
  if (!day || !isGameDate(entered) || compareGameDates(date, entered) < 0) return 0;
  const [a, b] = [parseGameDate(entered), parseGameDate(date)];
  const [month, first] = day.split("-").map(Number);
  const turned = (at) => astronomicalYear(at.year) - (at.month < month || (at.month === month && at.day < first) ? 1 : 0);
  return turned(b) - turned(a) + 1;
};
// (`diesIn`: the point of the story it happens in; where that came otherwise, they live.)
export const isAlive = (one, date, storyNow = null) => !one?.dies || compareGameDates(one.dies, date) > 0 || (Boolean(one.diesIn) && !cameSo(one.diesIn, storyNow) && !list(storyNow?.points?.[one.diesIn]?.dead).includes(one.name));

// The editor previews the written schedule. A game uses the actual outcome,
// including a cancellation, a new ending or a point still awaiting the player.
export const activeAt = (entry, date, storyNow = null, life = null) => {
  if (!entry || !within(entry, date)) return false;
  if (!entry.by) return true;
  const point = list(life?.story).find(item => item.id === entry.by);
  let id = entry.by;
  if (point?.yearly) {
    const year = parseGameDate(date)?.year;
    if (!year || year < point.yearly.from || year > point.yearly.to || list(point.yearly.except).includes(year) || date.slice(-5) < point.date) return false;
    id += "@" + year;
  } else if (point?.date && compareGameDates(date, point.date) < 0) return false;
  if (!storyNow) return true;
  if (storyNow.points?.[id]?.standing !== "done") return false;
  return storyNow.open !== id && cameSo(id, storyNow);
};
export const isGone = (one, date, storyNow = null, life = null) => list(one?.gone).some(entry => activeAt(entry, date, storyNow, life));
export const arrived = (one, date) => !date || [one?.born, one?.from].every(first => !first || compareGameDates(first, date) <= 0);
export const castOf = (life, name) => {
  const said = fold(name);
  if (!said) return null;
  let matched = null, ambiguous = false;
  for (const one of Object.values(life?.cast ?? {})) {
    if (fold(one.name) === said) return one;
    if (!list(one.aliases).some(alias => fold(alias) === said)) continue;
    if (matched) ambiguous = true;
    matched = one;
  }
  return ambiguous ? null : matched;
};

// Delivery can be interrupted without a person being absent. Look up the
// current record even for a contact the player met before the interruption.
export const canReceiveMail = (life, one, date, storyNow = null) => {
  if (!isGameDate(date)) return true;
  const record = castOf(life, typeof one === "string" ? one : one?.name);
  return !list(record?.noMail).some(span => activeAt(span, date, storyNow, life));
};

// A role is additional to the person's ordinary description. It cannot be
// awarded by a generated line, a future assignment or a past qualification.
const enrolled = one => one?.play?.entered || list(one?.school).find(row => isGameDate(row.from))?.from;
const qualified = (one, role) => !role.requires || list(one.qualifications).some(item => fold(item) === fold(role.requires));
const active = (rows, date, now, life) => list(rows).filter(row => typeof row === "string" || activeAt(row, date, now, life));
const textOf = rows => rows.map(row => clean(row.text ?? row, 500)).filter(Boolean).join(" ");
export const rolesAt = (life, one, date, now) => active(one?.roles, date, now, life).filter(role =>
  qualified(one, role) && (!Number(role.minStage) || stageAt(life, enrolled(one), date) >= Number(role.minStage)));
export const castRole = (life, one, date, now) => [one?.is, ...rolesAt(life, one, date, now).map(row => clean(row.text))].filter(Boolean).join(", ");

export const groupsOf = (life, one, date, now) => {
  const groups = new Map();
  for (const line of list(life?.sheet)) {
    if (!line.tag) continue;
    const value = one?.play?.meant?.[line.key] ?? one?.play?.sheet?.[line.key];
    if (value) groups.set(fold(line.key), { key: line.key, value: clean(value, 80) });
  }
  for (const row of active(one?.affiliations, date, now, life)) {
    if (row.key && row.value) groups.set(fold(row.key), { key: clean(row.key), value: clean(row.value, 80) });
  }
  return Array.from(groups.values());
};
export const belongsTo = (life, name, date = "", now = null) => groupsOf(life, castOf(life, name), date, now)
  .map(row => row.key + ": " + row.value).join(", ");

const relations = (life, one, date, now) => active(one?.relationships, date, now, life)
  .filter(row => Object.hasOwn(life?.cast ?? {}, row.id) && arrived(life.cast[row.id], date));
export const standingWith = (life, one, to, date, now) => {
  const other = castOf(life, to);
  return relations(life, one, date, now).findLast(row => life.cast[row.id] === other && row.feels !== undefined && row.feels !== "")?.feels
    ?? one?.feels?.[to] ?? one?.feels?.all ?? 50;
};

// Keep the three audiences separate. No private record is part of an
// ordinary page, the player's notes, or another person's public profile.
export const TRUSTED = 65;
export const castNow = (one, date, now = null, life = null) => {
  const read = rows => textOf(active(rows, date, now, life));
  const details = [
    one?.guardian && "Guardian: " + clean(one.guardian),
    one?.appearance && "Appearance: " + clean(one.appearance),
    ...relations(life, one, date, now).map(row => "With " + life.cast[row.id].name + ": " + clean(row.text)),
    read(one?.about),
  ];
  return { about: details.filter(Boolean).join(" · "), keeps: read(one?.keeps) };
};

export const castDirection = (life, one, date, now, { trust = 0 } = {}) => {
  if (!one) return "";
  const links = groupsOf(life, one, date, now).map(row => row.key + ": " + row.value);
  const extra = rolesAt(life, one, date, now).map(role => role.text);
  const friend = trust >= TRUSTED && textOf(active(one.friends, date, now, life));
  return [
    one.voice?.calls && "How to address the player: " + clean(one.voice.calls, 100),
    one.reactions?.danger && "In danger: " + clean(one.reactions.danger),
    one.reactions?.misconduct && "When someone breaks a rule: " + clean(one.reactions.misconduct),
    ...extra, ...links, castNow(one, date, now, life).about,
    friend && "Shared with this friend in confidence: " + friend,
  ].filter(Boolean).join(" ");
};

export function previewCast(life, id, date) {
  const one = life?.cast?.[id];
  const state = castNow(one, date, null, life);
  const available = Boolean(one && arrived(one, date) && isAlive(one, date) && !isGone(one, date, null, life));
  const shared = textOf(active(one?.friends, date, null, life));
  const details = [one?.name, castRole(life, one, date), belongsTo(life, one?.name, date), one?.manner, one?.voice?.way, one?.voice?.calls, state.about].filter(Boolean).join(" · ");
  const links = (a, b) => relations(life, a, date).filter(row => life.cast[row.id] === b)
    .map(row => clean(row.text) + (row.feels !== undefined && row.feels !== "" ? " (" + row.feels + "/100)" : "")).join(" · ");
  const relationships = Object.values(life?.cast ?? {}).filter(other => one && other !== one && arrived(other, date))
    .map(other => ({ name: other.name, outgoing: links(one, other), incoming: links(other, one) }))
    .filter(row => row.outgoing || row.incoming);
  return { available, shared, public: details, friend: [details, shared].filter(Boolean).join(" · "), private: state.keeps, relationships };
}

export function auditCast(life, date) {
  const cast = Object.entries(life?.cast ?? {});
  const story = list(life?.story);
  const issues = [];
  const report = (id, name, issue, detail = "") => issues.push({ id, name, issue, detail });
  for (const [id, one] of cast) {
    const flag = (issue, detail) => report(id, one.name, issue, detail);
    for (const key of ["about", "friends", "keeps", "affiliations", "relationships", "roles", "gone", "school"]) {
      for (const row of list(one[key])) {
        const event = row.by && story.find(point => point.id === row.by);
        if (event && !event.yearly && isGameDate(row.from) && compareGameDates(row.from, event.date) < 0) {
          flag("This fact starts before its event.", event.title);
        }
      }
    }
    for (const role of list(one.roles)) {
      if (!qualified(one, role)) flag("This role needs a qualification.", role.requires);
      if (Number(role.minStage) && (!enrolled(one) || !life.stages?.day)) flag("This role needs a starting year.", role.text);
    }
    for (const alias of list(one.aliases)) {
      if (alias && castOf(life, alias) !== one) flag("This alias matches several people.", alias);
    }
    for (const row of list(one.relationships)) {
      if (!Object.hasOwn(life.cast, row.id)) flag("A relationship has no matching person.", row.text);
    }
  }
  const checked = new Set();
  for (const point of story) {
    let on = point.date;
    if (point.yearly) {
      let year = Math.max(parseGameDate(date)?.year ?? 1, point.yearly.from ?? 1);
      if (year === parseGameDate(date)?.year && date.slice(-5) > point.date) year++;
      while (list(point.yearly.except).includes(year)) year++;
      if (year > (point.yearly.to ?? 9999)) continue;
      on = String(year).padStart(4, "0") + "-" + point.date;
    } else if (compareGameDates(on, date) < 0) continue;
    const inspect = (name, one, key) => {
      if (!one) {
        if (name && !checked.has(name)) report("", name, "No cast record for this participant.", point.title);
        checked.add(name);
        return;
      }
      const id = key || cast.find(([, record]) => record === one)?.[0];
      const flag = issue => report(id, one.name, issue, point.title);
      if (!arrived(one, on) || (one.diesIn !== point.id && !isAlive(one, on)) || list(one.gone).some(row => row.by !== point.id && activeAt(row, on, null, life))) {
        flag("This participant is unavailable on the event date.");
      }
      if (checked.has(one)) return;
      checked.add(one);
      if (!one.from && !list(one.school).length && !one.play?.entered) flag("No arrival date or attendance period.");
      if (!groupsOf(life, one, on).length) flag("No affiliation recorded.");
      if (!list(one.gone).length) flag("No absence recorded.");
    };
    for (const name of list(point.who)) inspect(name, castOf(life, name));
    for (const id of list(point.meets)) inspect(id, life?.cast?.[id], id);
  }
  return issues;
}

// A prompt projection, never a second stored version of a contact. A
// friendship or post may lapse between two pages of the same round.
export function forCastPrompt(life, contact, date, now, options) {
  const one = castOf(life, contact.name);
  if (!one) return contact;
  return {
    ...contact,
    is: castRole(life, one, date, now) || contact.is,
    manner: one.manner || contact.manner,
    ...(one.voice ? { voice: { ...contact.voice, ...one.voice } } : {}),
    ...(one.speaks === true ? { animal: false } : typeof one.animal === "boolean" ? { animal: one.animal } : {}),
    belongs: belongsTo(life, one.name, date, now),
    note: castDirection(life, one, date, now, options),
  };
}

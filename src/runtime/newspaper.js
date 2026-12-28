/*! Open Historia — the player's country's newspaper: what is kept of it and when it comes out © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/newspaper.test.js
//
// "a new tab on the bottom right, that is News or something like that and looks
// like a news paper", "from time to time, not each turn, because for example i
// could simulate a day, or maybe on request" (a player, 2026-12-23).
//
// world.newspaper: { name, motto, editions }. An edition is written from the events
// since the one before it (AI/newspaperRequest.js), when the player asks for one;
// and of itself after about a season, or when something befell the country that a
// paper would bring out a special edition for. Never for a day in which nothing did.
// Without a model an edition is still set, from the events' own words.
//
// Plain data, no React and no AI.

import { compareGameDates, diffGameDays, parseGameDate } from "./gameDates.js";
import { publicRecord, publicReports } from "./recordVisibility.js";
import { governmentStanding } from "./homePolitics.js";
import { SHEET_FIGURES } from "./orderResults.js";

const clean = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const fold = (value) => clean(value, 1e4).toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);
const whole = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0);

export const EDITIONS_KEPT = 12;
// An edition comes out of itself this many days after the last.
export const SEASON_DAYS = 90;
const NEWS_MOST = 16;
const BRIEFS = 4;
// The figures a paper prints, and what is kept to say how they moved.
const FIGURES = ["growth", "inflation", "unemployment", "stability"];

const article = (raw, most) => {
  const headline = clean(raw?.headline, 160);
  return headline ? { headline, text: clean(raw.text, most), eventId: clean(raw.eventId, 120), ...(clean(raw.standfirst, 300) ? { standfirst: clean(raw.standfirst, 300) } : {}), countries: list(raw.countries).map((name) => clean(name, 80)).filter(Boolean).slice(0, 3) } : null;
};
export const normalizeEdition = (raw) => {
  const lead = article(raw?.lead, 2400);
  if (!lead || !clean(raw.date, 20)) return null;
  const said = clean(raw.quote?.words, 300) ? { words: clean(raw.quote.words, 300), who: clean(raw.quote.who, 120) } : null;
  const opinion = clean(raw.opinion?.text, 900) ? { title: clean(raw.opinion.title, 140), text: clean(raw.opinion.text, 900) } : null;
  const eventIds = list(raw.eventIds).map((id) => clean(id, 120)).filter(Boolean).slice(0, 40);
  const supplements = list(raw.supplements).flatMap((part) => {
    const row = article(part, 1200);
    if (!row?.text || !eventIds.includes(row.eventId) || !["letters", "abroad", "town", "war", "record"].includes(part.kind)) return [];
    return [{ ...row, kind: part.kind }];
  }).slice(0, 10);
  return {
    id: clean(raw.id, 60) || `edition-${whole(raw.number)}`, number: whole(raw.number), round: whole(raw.round), date: clean(raw.date, 20), from: clean(raw.from, 20), ...(raw.special === true ? { special: true } : {}), ...(raw.asked === true ? { asked: true } : {}),
    lead, stories: list(raw.stories).map((entry) => article(entry, 1200)).filter(Boolean).slice(0, 3),
    briefs: list(raw.briefs).map((entry) => ({ text: clean(entry?.text, 260), eventId: clean(entry?.eventId, 120) })).filter((entry) => entry.text).slice(0, 6),
    ...(said ? { quote: said } : {}), ...(opinion ? { opinion } : {}),
    figures: list(raw.figures).filter((entry) => entry?.what in SHEET_FIGURES && Number.isFinite(Number(entry.now))).map((entry) => ({ what: entry.what, now: Number(entry.now), ...(Number.isFinite(entry.was) ? { was: entry.was } : {}) })).slice(0, 6),
    ...(Number.isFinite(raw.voters) ? { voters: raw.voters } : {}), eventIds,
    ...(supplements.length ? { supplements } : {}),
  };
};
export const normalizeNewspaper = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const editions = list(raw.editions).map(normalizeEdition).filter(Boolean).slice(-EDITIONS_KEPT);
  const name = clean(raw.name, 60);
  return editions.length || name ? { name, motto: clean(raw.motto, 120), editions } : null;
};

// ---- What there is to print -----------------------------------------------------------

export const countriesOf = (event) => list(event?.places).map((place) => place?.kind === "country" ? clean(place.name, 80) : /^country:\s*(.+)$/i.exec(clean(place, 120))?.[1]).filter(Boolean);
const isMajor = (event) => fold(event?.importance) === "major";
export const concerns = (event, player) => event?.playerRelated === true || countriesOf(event).some((name) => fold(name) === fold(player));

// The events since the last edition, the weightiest first; `hidden`: ids of those
// the player has not been shown yet.
export const newsSince = (events, paper, { player = "", hidden = null } = {}) => {
  const last = paper?.editions?.at(-1);
  const printed = new Set(list(paper?.editions).flatMap((edition) => edition.eventIds));
  const fresh = publicReports(list(events)).filter((event) => clean(event?.title) && clean(event?.description) && parseGameDate(clean(event?.date, 20)) && !printed.has(event.id) && !hidden?.has(event.id)
    && (!last || compareGameDates(event.date, last.from || last.date) >= 0));
  const weight = (event) => (isMajor(event) ? 4 : 0) + (concerns(event, player) ? 3 : 0) + (event.notable === true ? 1 : 0);
  // (Of two as weighty, the newer.)
  return fresh.map((event, index) => ({ event, index })).sort((one, other) => weight(other.event) - weight(one.event) || other.index - one.index).slice(0, NEWS_MOST).map(({ event }) => event);
};

// What a paper brings out a special edition for: who governs changed, or was voted on, or a war of the country's own began.
const isExtraordinary = (event, player) => list(event?.impacts?.politicalActorOps).some((operation) => fold(operation?.polityKey) === fold(player) && ["form-coalition", "leave-coalition", "replace-leader"].includes(fold(operation?.op)))
  || (isMajor(event) && fold(event?.kind) === "military" && concerns(event, player) && Boolean(clean(event?.warId)));

// Whether an edition is due of itself: "season", "special" or "".
export const editionDue = (events, paper, { player = "", date = "", startDate = "" } = {}) => {
  const news = newsSince(events, paper, { player });
  if (news.length < 3) return "";
  const last = paper?.editions?.at(-1)?.date || startDate;
  if (news.some((event) => isExtraordinary(event, player) && (!last || compareGameDates(event.date, last) >= 0))) return "special";
  return last && diffGameDays(last, date) >= SEASON_DAYS ? "season" : "";
};

export const figuresFor = (world, player, before = null) => {
  const sheet = world?.countryStats?.[player];
  return FIGURES.flatMap((what) => {
    const now = SHEET_FIGURES[what].at.reduce((value, key) => value?.[key], sheet);
    if (now === null || now === undefined || now === "" || !Number.isFinite(Number(now))) return [];
    const was = before?.figures?.find((entry) => entry.what === what)?.now;
    return [{ what, now: Math.round(Number(now) * 10) / 10, ...(Number.isFinite(was) ? { was } : {}) }];
  });
};

const sentences = (value, count, most) => {
  const text = clean(value, 4000);
  const found = (text.match(/[^.!?。]+[.!?。]+["”’)]*\s*/gu) ?? []).slice(0, count).join("").trim();
  return clean(found || text, most);
};

// An edition set from the events' own words, where no model wrote it.
export const setEdition = (news) => {
  const [first, ...rest] = news;
  const from = (event, count, most) => ({ headline: event.title, text: sentences(event.description, count, most), eventId: event.id, countries: countriesOf(event) });
  return { lead: { ...from(first, 8, 1600), standfirst: "" }, stories: rest.slice(0, 2).map((event) => from(event, 3, 700)), briefs: rest.slice(2, 2 + BRIEFS).map((event) => ({ text: event.title, eventId: event.id })) };
};

// The edition as it is kept: what was written, over what the events say where
// something is missing, with the figures of the day.
// A promise is public only if its own words appeared in a published election
// story. The result also needs its own source. At most two follow-ups per issue.
const followUps = (world, published, paper, player, date) => {
  const pledges = list(world.projects).filter(publicRecord).filter((row) => list(row.tags).includes("campaign pledge") && fold(row.ownerCode) === fold(player));
  if (!pledges.length || !parseGameDate(date)) return [];
  const sources = new Map(publicReports(published).filter((event) => parseGameDate(event.date) && compareGameDates(event.date, date) <= 0).map((event) => [event.id, event]));
  const printed = new Set(list(paper?.editions).flatMap((edition) => list(edition.supplements).filter((entry) => entry.kind === "record").map((entry) => entry.eventId)));
  const records = [];
  for (const pledge of pledges) {
    const due = clean(pledge.targetDate, 20);
    if (!parseGameDate(due) || compareGameDates(date, due) <= 0 || !clean(pledge.summary)) continue;
    const ids = list(pledge.eventIds);
    if (!ids.length || ids.some((id) => !sources.has(id))) continue;
    const first = sources.get(ids.at(-1));
    if (first.kind !== "domestic" || !fold(first.description).includes(fold(pledge.summary))) continue;
    const outcome = ["complete", "failed"].includes(pledge.status);
    if (!outcome && !["active", "stalled"].includes(pledge.status)) continue;
    const result = outcome ? sources.get(ids[0]) : first;
    if (printed.has(result.id) || (outcome && (result === first || fold(result.title) !== fold(pledge.lastUpdate)))) continue;
    const headline = !outcome ? "Promise overdue" : pledge.status === "complete" ? "Promise kept" : "Promise broken";
    const text = [pledge.summary, outcome ? result.title : ""].filter(Boolean).join(" — ");
    records.push({ kind: "record", headline, standfirst: due, text, countries: [], eventId: result.id, origin: first.id });
    if (records.length === 2) break;
  }
  return records;
};

export const editionFrom = (written, news, { world = {}, paper = null, player = "", date = "", startDate = "", round = 0, special = false, asked = false, published = news } = {}) => {
  const set = setEdition(news);
  const last = paper?.editions?.at(-1) ?? null;
  const number = (last?.number ?? 0) + 1;
  const { voters } = governmentStanding(world, player);
  const lead = written?.lead?.headline && written.lead.text ? written.lead : set.lead;
  const used = new Set([lead.eventId]);
  const others = (entries, fallback) => [...list(entries), ...fallback].filter((entry) => entry?.eventId && !used.has(entry.eventId) && used.add(entry.eventId));
  const stories = others(list(written?.stories).filter((story) => story?.headline && story.text), set.stories).slice(0, 2);
  // Archive the reports with their edition. A later war, a move or another
  // newspaper must never change what was in an earlier issue.
  const supplements = news.filter((event) => event.warId).slice(0, 5).map((event) => ({
    kind: "war", headline: event.title, text: sentences(event.description, 5, 1000), eventId: event.id,
    countries: countriesOf(event), standfirst: event.date,
  }));
  for (const [kind, part] of [["letters", written?.letter], ["abroad", written?.abroad], ["town", written?.town]]) {
    const source = news.find((event) => event.id === part?.eventId);
    if (!source || !part?.text || !part.headline) continue;
    const town = clean(world.person?.town, 100);
    const foreign = countriesOf(source).find((name) => fold(name) !== fold(player));
    if ((kind === "town" && !town) || (kind === "abroad" && !foreign)) continue;
    const local = [lead, ...stories].find((item) => item.eventId === source.id);
    supplements.push({
      kind, headline: part.headline, text: part.text, eventId: source.id,
      countries: kind === "abroad" ? [foreign] : [],
      standfirst: kind === "town" ? town : kind === "abroad" ? local?.headline || source.title : source.title,
    });
  }
  const record = followUps(world, published, paper, player, date);
  return normalizeEdition({
    ...written, id: `edition-${number}-${date}`, number, round, date, from: last?.date || startDate, special, asked, lead, stories, briefs: others(written?.briefs, [...set.briefs, ...set.stories.map((story) => ({ text: story.headline, eventId: story.eventId }))]).slice(0, BRIEFS),
    figures: figuresFor(world, player, last), ...(voters === null ? {} : { voters }),
    eventIds: [...new Set([...news.map((event) => event.id), ...record.flatMap((part) => [part.eventId, part.origin])])],
    supplements: [...supplements, ...record],
  });
};

export const withEdition = (paper, edition, { name = "", motto = "" } = {}) => normalizeNewspaper({ name: paper?.name || name, motto: paper?.motto || motto, editions: [...list(paper?.editions), edition] });

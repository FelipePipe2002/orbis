/*! Orbis — scores for a scenario's head-to-head competitions, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { visibleRecord } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const clean = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 80) : "";
const tally = value => Number.isSafeInteger(value) && value >= 0 ? Math.min(99999, value) : 0;
const fields = ["id", "name", "skill", "rival", "side", "other", "from", "until"];
const eligible = (cup, date) => isGameDate(date) && compareGameDates(cup.from, date) <= 0 && compareGameDates(date, cup.until) <= 0;
export const standingsOf = (raw, { start = false, date = "" } = {}) => {
  const ids = new Set();
  const standings = list(raw).filter(visibleRecord).flatMap(one => {
    const cup = Object.fromEntries(fields.map(key => [key, clean(one[key])]));
    if (Object.values(cup).some(value => !value) || ids.has(cup.id) || cup.side === cup.other
      || !isGameDate(cup.from) || !isGameDate(cup.until) || compareGameDates(cup.from, cup.until) > 0) return [];
    ids.add(cup.id);
    const final = (!start && one.final === true) || (isGameDate(date) && compareGameDates(date, cup.until) >= 0);
    return [{ ...cup, won: start ? 0 : tally(one.won), lost: start ? 0 : tally(one.lost), ...(final ? { final: true } : {}) }];
  }).slice(0, 8);
  return standings.length ? { standings } : {};
};

// Match against the referee's assessment of the skill and the opponent.
// The player cannot claim points just by mentioning a competition.
export const competitionFor = (person, skill, rival, from, to) => {
  if (!skill || !rival || !visibleRecord(skill) || !visibleRecord(rival)) return null;
  const choices = list(person.standings).filter(cup => !cup.final && cup.skill === skill.name && cup.rival === rival.name
    && (!isGameDate(from) || compareGameDates(cup.until, from) > 0) && (!isGameDate(to) || compareGameDates(cup.from, to) <= 0));
  return choices.length === 1 ? choices[0] : null;
};

const point = value => ["side", "other"].includes(value) ? value : "";
export const keptMatch = (match, standings, pending) => {
  const id = clean(match?.id);
  const cup = standings?.find(row => row.id === id);
  if (!visibleRecord(match) || !cup) return {};
  return { match: { id, ...(!pending && point(match.point) ? { point: match.point, team: cup[match.point] } : {}) } };
};
export const pointFor = (person, id, date, winner) => {
  const cup = list(person.standings).find(row => row.id === id && !row.final && eligible(row, date));
  if (!cup) return {};
  const side = point(winner);
  return { match: { id, ...(side ? { point: side, team: cup[side] } : {}) } };
};
export const matchOnPage = (person, plan, date = plan?.date) =>
  plan?.match ? pointFor(person, plan.match.id, date, plan.hangs ? "" : plan.match.point) : {};

// Count only the pages that survived a stop. Replaying a cut starts
// from the pre-round tally, including when the player finished a scene.
export const afterMatches = (person, pages, to) => {
  if (!person.standings?.length) return {};
  const rows = person.standings.map(cup => {
    const results = pages.filter(page => visibleRecord(page) && !page.hangs && visibleRecord(page.match) && page.match.id === cup.id &&
      eligible(cup, page.date) && compareGameDates(page.date, to) <= 0);
    const points = side => results.filter(page => page.match.point === side).length;
    return { ...cup, won: cup.won + points("side"), lost: cup.lost + points("other") };
  });
  return standingsOf(rows, { date: to });
};

export const decidedMatch = (person, entry, winner, went) => {
  if (!entry.hangs || !entry.match) return {};
  // A game on the last day may have been left hanging when the clock
  // advanced. It still belongs to that day's competition.
  const cup = list(person.standings).find(one => one.id === entry.match.id);
  if (!cup) return {};
  const result = winner === "side" && went === "done" || winner === "other" && ["part", "refused"].includes(went);
  return pointFor({ standings: [{ ...cup, final: false }] }, cup.id, entry.date, result ? winner : "");
};

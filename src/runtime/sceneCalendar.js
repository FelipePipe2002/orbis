/*! Orbis — conditions on the day of an ordinary scene, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/sceneCalendar.test.js
import { activeAt, cameSo } from "./castProfile.js";
import { WEATHER_ODDS, climateOf, seasonOf } from "./fronts/weather.js";
import { addGameDays, compareGameDates, isGameDate, parseGameDate } from "./gameDates.js";
import { breakAt } from "./holidayCalendar.js";
import { pointsBetween, stageTold, tagsOn, termAt } from "./lifeWorld.js";
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => publicText(value).normalize("NFKC").toLowerCase().replace(/[’]/gu, "'");
const phrase = value => fold(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const contains = (body, name) => name && (" " + body + " ").includes(" " + name + " ");
const dated = (entry, date) => publicRecord(entry) && (!isGameDate(entry.date) || compareGameDates(entry.date, date) <= 0);

// A batch can include a future emergency and several changes of residence.
// Filter the dated blocks themselves as well as the list of previous pages.
// Leave actual appointments and promises with dates in their text intact.
function current(text, date) {
  if (typeof text !== "string") return text;
  const lines = text.split("\n").filter(line => {
    const span = /^\s*(?:-\s*)?From (-?\d{4,}-\d\d-\d\d) (?:through (-?\d{4,}-\d\d-\d\d)|onward)\b/iu.exec(line);
    return !span || (compareGameDates(span[1], date) <= 0 && (!span[2] || compareGameDates(date, span[2]) <= 0));
  });
  return lines.length === 1 && /^\[Calendar changes/u.test(lines[0]) ? "" : lines.join("\n");
}

export function historyOn(date, context = {}) {
  if (!isGameDate(date)) return context;
  const result = { ...context };
  if (context.before) result.before = list(context.before).filter(page => dated(page, date));
  if (context.settled) result.settled = list(context.settled).map(line => current(line, date)).filter(Boolean);
  if (context.constraints) result.constraints = current(context.constraints, date);
  if (context.facts) result.facts = current(context.facts, date);
  return result;
}

const fixture = /\b(?:fixtures?|matches|match|season opener|kick.?off|game day|gameday|home game|league game|cup final|first game)\b/u;
const spectator = /\b(?:stands|bleachers|grandstand|spectators?|fans|supporters|cheering crowd|ticket holders?)\b/u;
const score = /\b(?:score(?:board)?|goals?|half.?time|penalty|tied|draw|referee|umpire|[a-z]+ all|nil|hoops?|fans|cheer(?:s|ing)?)\b/iu;
const training = /\b(?:drills?|practi[cs](?:e|ing|ed)|training|workout|try.?outs?|trials?|scrimmage|warm.?up|rehearsal|mock|friendly|practice match)\b/u;
const upcoming = /\b(?:tomorrow|yesterday|last year|in the past|next (?:month|week|season)|upcoming|remember|look forward to|tickets? for|before the|prepare for|cancelled|canceled|postponed|if|will|would|might|could)\b/u;
const inPlay = text => !training.test(text) && (fixture.test(text) || (spectator.test(text) && score.test(text)));
const incident = /\b(?:panic|emergency|chaos|accident|commotion|disaster|crisis|uproar|crash|injury)\b/u;
const recalled = /\b(?:earlier|already|after|following|since|recall|remember|from the|still shaken)\b/u;
const attendance = /\b(?:attend(?:ing)? (?:my |a |your |the )?(?:school|classes|lessons?)|during (?:the )?(?:class|lesson)|class begins|in (?:the )?classroom|today's lecture|the teacher opens)\b/u;
const snow = /\b(?:snow(?:fall|drift|ball|man|flakes?|covered)?|snows|snowing|blizzard|snowy (?:ground|weather|pitch|field|street))\b/u;
const exceptional = /\b(?:artificial|enchanted|fake|imitation|magic(?:al)?|indoor|plastic|painted) snow\b|\bsnow (?:globe|machine)|\b(?:mountain|peak|summit|glacier|altitude|alpine|ski slope)s?\b/u;

// The venue comes from the author's visible description. Never tell the
// routine writer the fixture's participants, score or hidden complication.
const venue = text => phrase(text).replace(/^(?:the )?(?:(?:stands|bleachers|grandstand) (?:of|at|by) (?:the )?)?/u, "")
  .split(/ (?:and|in|near|before|during) /u)[0];
const at = (body, place) => contains(body, place)
  || (/\b(?:pitch|stadium|arena|rink|court|field|track|grounds)$/u.test(place) && contains(body, "the " + place.split(" ").at(-1)));
function firstFixtures(life, date, storyNow, tags) {
  const start = life?.stages?.day;
  // An opener is evidence of a boundary. A random scheduled match isn't.
  // Don't let next year's opener close the current season.
  const term = stamp => parseGameDate(stamp).year - Number(stamp.slice(-5) < (start || "01-01"));
  const places = new Set();
  for (const point of pointsBetween(life, date, addGameDays(date, 366))) {
    if (!publicRecord(point) || !point.where || !cameSo(point.id, storyNow) || term(point.date) !== term(date)) continue;
    if (point.for?.length && !point.for.some(tag => tags.includes(tag))) continue;
    const words = fold([point.title, point.sight || point.seen].join(" "));
    if (!/\b(?:(?:season|league|home) opener|(?:first|opening) (?:[\p{L}-]+ ){0,3}(?:match|game|fixture|race)|(?:season|league) (?:begins|opens|kicks off))\b/u.test(words)) continue;
    const where = venue(point.where);
    if (where) places.add(where);
  }
  return [...places];
}

// Active scenario notices can close a workshop, just the public seats,
// or all play in one sport. A closure ends with its dated source.
function closures(facts) {
  const result = [];
  for (const line of facts.split(/[.!?;,\n]+/gu)) {
    const shut = /(?:^|\bthe )([\p{L}\p{N}'-]+(?: [\p{L}\p{N}'-]+){0,4}?) (?:is |remains |stays |will be )?(?:closed|shut|off limits|out of bounds|unavailable)\b(.*)/u.exec(line.trim());
    const seats = /\bno (?:spectators?|visitors?|fans)(?: (?:are )?(?:allowed|permitted))? (?:at|on|in|inside) (.+)/u.exec(line);
    const sport = /\bthere is no (?:house |league |school )?([\p{L}-]+)\s*$/u.exec(line);
    const place = venue(shut?.[1] || seats?.[1] || sport?.[1] || "");
    if (!place) continue;
    if (sport && !/\bno (?:house|league|school) /u.test(line)) continue;
    result.push({ place, visitors: Boolean(seats || /\b(?:to|for) (?:the public|visitors|spectators|fans)\b/u.test(shut?.[2])) });
  }
  return result;
}

function today(life, person, date, storyNow) {
  const tags = tagsOn(life, person, date);
  const facts = list(life?.facts).filter(row => publicRecord(row) && activeAt(row, date, storyNow, life)
    && (!row.for?.length || row.for.some(tag => tags.includes(tag)))
    && (!row.while || !list(storyNow?.fallen).some(one => one.fact === row.while && dated(one, date))))
    .map(row => fold(row.text)).join("\n");
  const closed = closures(facts);
  const openers = firstFixtures(life, date, storyNow, tags);
  const holiday = breakAt(life, date);
  const pupil = life?.stages?.place && person?.entered && !person.company;
  const out = pupil && (holiday || !termAt(life, person, date));
  const stage = stageTold(life, person?.entered, date);
  const lat = person?.place?.lat ?? person?.latitude;
  const known = Number.isFinite(lat) && Math.abs(lat) <= 90;
  const season = known && seasonOf(parseGameDate(date).month, lat);
  const noSnow = known && !WEATHER_ODDS[climateOf(lat)][season].snow && !snow.test(facts);
  return { date, closed, openers, out, stage, noSnow };
}

export function sceneGuide(life, person, date, storyNow = null) {
  if (!isGameDate(date)) return "";
  const { closed, openers, out, stage, noSnow } = today(life, person, date, storyNow);
  return [
    stage && "Current stage: " + stage + ".",
    out && "Outside teaching time. No ordinary classes or assumed access to school facilities.",
    noSnow && "No local snowfall in ordinary outdoor scenes this season.",
    ...closed.map(one => one.place + (one.visitors ? " is closed to visitors." : " is closed.")),
    ...openers.map(place => "The first fixture at " + place + " is still ahead. Practice only. No match, score, spectators or earlier match incident."),
  ].filter(Boolean).join(" ");
}

function problem(today, person, event, body, source) {
  const prose = phrase([event.where, source, body].join(" "));
  const sentences = fold(body).replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ").split(/[.!?;\n]/gu);
  if (today.out && attendance.test(fold(body))) return "No ordinary class is in session during this break.";
  if (today.noSnow && !snow.test(source) && sentences.some(line => snow.test(line) && !upcoming.test(line) && !exceptional.test(line))) {
    return "Keep the weather local to this season. No invented snow.";
  }
  for (const one of today.closed) {
    if (!at(prose, one.place) || (one.visitors && !spectator.test(prose) && !/\b(?:watch|visitors?|visit)\b/u.test(prose))) continue;
    if (event.where && at(phrase(event.where), one.place)) return one.place + " is closed.";
    if (sentences.some(line => at(phrase(line), one.place)
      && !/\b(?:outside|closed|shut|unable|not|never|cannot|away from)\b/u.test(line)
      && /\b(?:at|on|in|enter|inside|into|visit|watch|play|attend|train|training|practise|practice|work)\b/u.test(line))) return one.place + " is closed.";
  }
  for (const place of today.openers) {
    if (!at(prose, place)) continue;
    if (sentences.some(line => !upcoming.test(line) && inPlay(line)) || (inPlay(prose) && !upcoming.test(prose))) {
      return "The first fixture has not taken place. Keep this to training or another ordinary activity.";
    }
    if (sentences.some(line => incident.test(line) && recalled.test(line))
      && !list(person?.diary).some(page => dated(page, today.date) && at(phrase(page.text), place) && incident.test(fold(page.text)))) {
      return "There has been no recorded incident at this venue yet.";
    }
  }
  return "";
}

// Draw once per prospective day, before random scene selection. Removing
// a closed venue at this stage leaves the other ordinary choices available.
export function sceneAllowed(life, person, date, storyNow) {
  const calendar = today(life, person, date, storyNow);
  return scene => {
    const body = fold([scene.where, scene.seen, scene.opens].join(". "));
    return !problem(calendar, person, scene, body, body);
  };
}

export function sceneConflict(life, person, event, words = event?.text, storyNow = null) {
  const date = event?.date || event?.point?.date;
  if (!words || !isGameDate(date)) return "";
  const body = Array.isArray(words) ? words.filter(line => publicRecord(line) && !line.me && !line.who).map(line => line.says).join(". ") : words;
  const source = fold([event.point?.seen, event.point?.where, event.told, event.goes].join(" "));
  return problem(today(life, person, date, storyNow), person, event, body, source);
}

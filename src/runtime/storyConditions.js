/*! Orbis — temporary effects of a confirmed story outcome, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/storyConditions.test.js
import { AS_WRITTEN, castOf } from "./castProfile.js";
import { compareGameDates, diffGameDays, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { outcomeSecret } from "./storyOutcomes.js";

const list = value => Array.isArray(value) ? value : [];
const clean = (value, n) => typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, n) : "";
const fold = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const has = (value, phrase) => Boolean(fold(phrase)) && (" " + fold(value) + " ").includes(" " + fold(phrase) + " ");
const before = (a, b) => compareGameDates(a, b) < 0;
const during = (row, date) => isGameDate(date) && !before(date, row.from) && (!row.until || before(date, row.until));
const named = (life, name) => castOf(life, name)?.name || name;

// A condition names its patient. Being in the crowd, being the player or
// being listed in point.who is never itself a reason to be affected.
export function storyConditions(raw) {
  return list(raw).slice(0, 24).flatMap(row => {
    const name = clean(row?.name, 80), text = clean(publicText(clean(row?.text, 480)), 240);
    if (!name || !text || !publicRecord(row)) return [];
    const state = ["still", "bed", "limited"].includes(row.state) ? row.state : "limited";
    const conflicts = [...new Set(list(row.conflicts).map(word => clean(word, 100)).filter(Boolean))].slice(0, 12);
    const dates = ["from", "until"].filter(key => isGameDate(row[key])).map(key => [key, row[key]]);
    const events = ["outcome", "ends", "endOutcome"].filter(key => clean(row[key], 60)).map(key => [key, clean(row[key], 60)]);
    return [{ name, text, state, ...Object.fromEntries([...dates, ...events]),
      ...(conflicts.length ? { conflicts } : {}), ...(["open", "brief", "closed"].includes(row.visits) ? { visits: row.visits } : {}) }];
  });
}

function happened(point, record, outcome) {
  if (!record || record.standing !== "done" || record.observation === "unresolved") return false;
  if (list(point.outcomes).length && !record.outcome) return false;
  if (outcome) return record.outcome === outcome && list(point.outcomes).some(row => row?.id === outcome);
  return (!record.how || record.how === AS_WRITTEN) && (!record.outcome || point.outcomes?.[0]?.id === record.outcome);
}

// Resolve from the actual completed occurrences, including the actual
// end event. No timer or second copy on the cast to get stale on undo.
function periods(life, storyNow, date) {
  const story = list(life?.story);
  if (!storyNow?.points || !isGameDate(date) || !story.some(point => point?.conditions?.length)) return [];
  const points = new Map(story.map(point => [point.id, point]));
  const done = [];
  for (const [id, record] of Object.entries(storyNow.points)) {
    if (id === storyNow.open || record?.standing !== "done") continue;
    const [key, year] = id.split("@");
    const point = points.get(key);
    if (!point || Boolean(year) !== Boolean(point.yearly)) continue;
    const scheduled = year ? year + "-" + point.date : point.date;
    const day = isGameDate(record.date) && before(scheduled, record.date) ? record.date : scheduled;
    if (isGameDate(day) && !before(date, day)) done.push({ point, record, day, id });
  }
  done.sort((a, b) => compareGameDates(a.day, b.day));
  const rows = [];
  for (const { point, record, day, id } of done) {
    for (const row of storyConditions(point.conditions)) {
      if (!happened(point, record, row.outcome)) continue;
      const from = row.from && before(day, row.from) ? row.from : day;
      if (before(date, from)) continue;
      const end = row.ends && done.find(other => other.point.id === row.ends && !before(other.day, from)
        && happened(other.point, other.record, row.endOutcome));
      const until = end && (!row.until || before(end.day, row.until)) ? end.day : row.until;
      const text = outcomeSecret(life, row.text) ? "" : row.text;
      rows.push({ ...row, text, name: named(life, row.name), source: id, from, until: until || "" });
    }
  }
  return rows;
}

export const conditionsAt = (life, storyNow, date) => periods(life, storyNow, date).filter(row => during(row, date));
export const recoveriesBy = (life, storyNow, date) => periods(life, storyNow, date).filter(row => !during(row, date));

// Omit invented personal experiences during incapacitation. Keep records
// from before it, later accounts, and conversations with a conscious patient.
export function conditionHistory(life, storyNow, date, one) {
  if (!one?.name) return one;
  const name = named(life, one.name);
  const missed = periods(life, storyNow, date).filter(row => row.name === name && row.state === "still");
  if (!missed.length) return one;
  const valid = entry => !missed.some(row => during(row, entry?.date));
  const history = { ...one };
  for (const key of ["own", "diary", "memory", "lasting", "talk"]) if (Array.isArray(one[key])) history[key] = one[key].filter(valid);
  for (const key of ["matter", "why", "moment"]) if (one[key] && !valid(one[key])) delete history[key];
  return history;
}

function labels(life, name) {
  const one = castOf(life, name);
  const first = name.split(" ")[0];
  const unique = !/^(?:mr|mrs|ms|miss|dr|professor|captain|the|a)$/iu.test(fold(first))
    && !Object.values(life?.cast || {}).some(other => other.name !== name && fold(other.name).split(" ")[0] === fold(first));
  return [...new Set([name, ...list(one?.aliases), ...(unique ? [first] : [])].map(fold).filter(Boolean))].sort((a, b) => b.length - a.length);
}

const status = row => row.name + " — " + row.text + " " + (row.state === "still" ? "Unable to move, speak or observe." : row.state === "bed" ? "At the bedside, able to talk." : "")
  + (row.visits === "closed" ? " No visitors." : row.visits === "brief" ? " Brief visits only." : row.state !== "limited" ? " A visit does not mean release." : "");

export function conditionGuide(life, storyNow, date, focus = "", speaker = "") {
  const who = named(life, speaker);
  const lines = [];
  for (const row of periods(life, storyNow, date)) {
    const personal = row.name === who;
    if (during(row, date)) {
      if (personal || !focus || labels(life, row.name).some(word => has(focus, word))) lines.push(status(row));
    } else if (personal && row.state === "still" && (focus || diffGameDays(row.until, date) < 30)) {
      lines.push(row.name + " could not witness anything from " + row.from + " until returning on " + row.until + ". Report only what was learned afterwards. Do not claim memories of the missing days.");
    }
  }
  return lines.length ? "Current public conditions override ordinary habits. Keep causes and future changes unstated.\n" + lines.join("\n") : "";
}

const moving = /^(?:(?:is|was|now|still|also|has|had|quietly|suddenly|slowly|always|usually|often|just) )*(?:mov(?:es?|ed|ing)|chas(?:es?|ed|ing)|springs?|jumps?|leaps?|pounc(?:es?|ed|ing)|bounds?|pads?|scurri(?:es|ed)|scratches|accompanies|follows?|runs?|ran|dashes|sprints?|flew|flies|walks?|paces?|strolls?|joins?|arrives?|hurries|leaves?|stands?|sitting|sits?|plays?|trains?|works?|visits?|helps?|hands?|carries|brings?|consults?|teaches|attends?|eats?|searches|picks?|writes?|wanders?|heads? (?:for|to)|comes? (?:to|over|in)|goes|talks?|says?|whispers?|speaks?|calls?|nods?|smiles?|waves?|looks? at|turns?|answers?|purrs?|barks?|meows?|awake|wakes?|gets? up|healed|cured|recovered|discharged|fine again)\b/u;
const beside = /\b(?:hospital|infirmary|ward|sickbay|bedside|bed|clinic)\b/u;
const out = /\b(?:library|park|corridor|schoolyard|classroom|gym|pitch|deck|shop|restaurant|street|garden|market|hallway|class|office|work|workshop|court|field)\b/u;
const active = /^(?:begins? to |starts? to |is |now |still )?(?:bats?|batting|launch(?:es|ed|ing)?|darts?|bolts?|grabs?|swipes?|stalks?|trots?|prowls?|dances?|twitches|hisses|scampers?|scrambles?|stirs?|hunts?|snatches?|catches|leaps?|leads?|rolls?|jumps?|spins?|laughs?)\b/u;
const travelling = /^(?:(?:is|was|still|now|already|again|slowly|quietly) )*(?:walking|running|jogging|sprinting|strolling|heading|rushing|wandering|pacing|swimming|dancing|practi[cs]ing|training|climbing|skating|competing|flying)\b/u;
const doing = /^(?:(?:is|was|still|now|already|again|quietly) )*(?:helping|laughing|speaking|working|studying|taking|talking|writing|eating|caring for|reading|holding|passing|looking at|listening|standing|sitting|waving|smiling|watching)\b/u;
const visit = /\b(?:visit|meet|join|sit beside|stand beside|at the bedside of|go to see)\s*$/u;
const history = /\b(?:once|would|used to|back then|if|unless|before|could|hopes?|never|no longer|can t|cannot|wasn t|didn t|doesn t|isn t|not|did not|might)\b/u;
const present = /^(?:(?:is|was|still|now|also) )*(?:at|in|on|near|by|beside|stands?|sits?|sitting|meets?|holds?|waiting|leans?)\b/u;
function violates(sentence, row, names, direct) {
  const words = fold(sentence);
  if (!words || history.test(words) || /[?？]/u.test(sentence)) return false;
  const branch = names.find(word => has(words, word));
  if (!branch && !direct) return false;
  if (list(row.conflicts).some(phrase => has(words, phrase))) return true;
  if (row.state === "limited") return false;
  const index = branch ? (" " + words + " ").indexOf(" " + branch + " ") : -1;
  const beforeName = index < 0 ? "" : words.slice(0, index).trim();
  const after = (index < 0 ? words.replace(/^i (?:(?:am|m) )?/u, "") : words.slice(index + branch.length).trim()).replace(/^(?:who|and (?:s?he|it|they)) /u, "");
  const visiting = visit.test(beforeName);
  if (visiting && (row.visits === "closed" || row.visits === "brief" && /\b(?:all (?:day|night|morning)|hours?|overnight)\b/u.test(words))) return true;
  if (travelling.test(after) || row.state === "still" && (moving.test(after) || active.test(after) || doing.test(after))) return true;
  if (row.state === "bed" && /^(?:(?:is|was|has|am|now|already|finally) )*(?:walks?|runs?|plays?|competes?|trains?|sprints?|heads? (?:to|for)|leaves? (?:the )?(?:hospital|ward|infirmary|clinic)|gets? up|joins? (?:us|you|the)|discharged|recovered)\b/u.test(after)) return true;
  if (beside.test(words)) return false;
  if (out.test(words) && (visiting || present.test(after) || moving.test(after) || doing.test(after) || /\b(?:meet|see|spot|find|with)$/u.test(beforeName))) return true;
  return false;
}

function passages(page, speaker) {
  if (typeof page === "string") return [{ who: speaker, says: page }];
  if (Array.isArray(page)) return page.filter(line => publicRecord(line) && !line.me);
  if (!publicRecord(page)) return [];
  return [{ who: speaker, says: page.text || page.says }, { says: page.turned }, ...passages(list(page.lines))];
}

export function conditionProblem(life, storyNow, date, page, speaker = "", { happening, releasing } = {}) {
  // On the page of the accident the patient may still act before getting
  // hurt. A confirmed discharge, on the other hand, lifts the old limit.
  const rows = periods(life, storyNow, date).filter(row => !releasing || row.ends !== releasing.split("@")[0]);
  if (!rows.length) return "";
  for (const line of passages(page, speaker)) {
    const who = named(life, line.who);
    const visible = publicText(line.says);
    if (!visible) continue;
    for (const row of rows) {
      let text = visible;
      if (row.source === happening) {
        const sign = storyNow.points[happening].witnessed;
        const at = sign ? visible.indexOf(sign) : -1;
        if (at < 0) continue;
        text = visible.slice(at + sign.length);
      }
      const personal = who === row.name;
      if (!during(row, date)) {
        if (personal && row.state === "still" && /\b(?:while|when|during) (?:i was |my |the )?(?:away|unconscious|incapacitated|petrified|absence|coma)\b/iu.test(text)
          && /\bi (?:saw|read|helped|visited|attended|remember|watched|cared for)\b/iu.test(text)) return "They could not witness or take part in events during that absence.";
        continue;
      }
      if (personal && row.state === "still") return status(row);
      const names = labels(life, row.name);
      const words = text.replace(/\b(\p{Lu}\p{Ll}{0,2})\.(?=\s+\p{Lu})/gu, "$1");
      if (words.split(/(?<=[.!?。！？;\n])["”’»]?\s+|,?\s+\b(?:but|whereas|while|yet)\s+/iu).some(sentence => violates(sentence, row, names, personal))) return status(row);
    }
  }
  return "";
}

// These checks are for the author's preview. A victim can be absent from
// point.who (that field also controls who gets an interactive opening).
export function auditConditions(life) {
  const issues = [];
  const story = list(life?.story);
  for (const point of story) for (const row of storyConditions(point.conditions)) {
    const actor = castOf(life, row.name);
    const id = Object.keys(life?.cast || {}).find(key => life.cast[key] === actor) || "";
    const report = (issue, detail = point.title || point.id) => issues.push({ id, name: row.name, issue, detail });
    if (!actor) report("This person or animal is missing from the cast.");
    if (row.outcome && !list(point.outcomes).some(one => one.id === row.outcome)) report("This outcome is missing.");
    if (row.ends && !story.some(other => other.id === row.ends)) report("This recovery event is missing.");
    if (row.endOutcome && !list(story.find(other => other.id === row.ends)?.outcomes).some(one => one.id === row.endOutcome)) report("This recovery outcome is missing.");
    if (row.until && !before(row.from || point.date, row.until)) report("Recovery is due before the condition begins.");
    if (row.state === "limited") continue;
    const names = labels(life, actor?.name || row.name);
    const shown = new Set();
    for (const one of Object.values(life?.cast || {})) {
      for (const text of [one.is, one.manner, one.appearance, ...list(one.about).map(part => part.text || part)]) {
        if (typeof text !== "string" || !/\b(?:always|every (?:day|night|morning)|constantly|never leaves|invariably)\b/iu.test(text)) continue;
        if ((one === actor || names.some(alias => has(text, alias))) && !shown.has(text)) {
          shown.add(text);
          report("A standing description may contradict this condition.", clean(text, 240));
        }
      }
    }
  }
  return issues;
}

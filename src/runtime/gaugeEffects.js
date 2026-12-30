/*! Orbis — witnessed effort and recovery in a preset's current reserves, AGPL-3.0-or-later (see LICENSE). */
import { statsOf } from "./lifeProfile.js";
import { compareGameDates, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const clamp = value => Math.min(100, Math.max(0, value));

// Classify the meaning supplied by the author. A permanent ability,
// lifetime total or unrelated stat stays entirely under its own rules.
function reserve(stat) {
  const name = stat.name.toLowerCase(), meaning = String(stat.what || "").toLowerCase();
  if (/\b(?:permanent|mastery|talent|experience|rank|total|cumulative|count|potential|capacity|maximum|lifetime|ability level|skill level|points scored)\b/u.test(name + " " + meaning)) return null;
  if (/^(?:stress|strain|anxiety)$/u.test(name)) return ["calm", -1];
  if (/^(?:fatigue|exhaustion|tiredness)$/u.test(name)) return ["energy", -1];
  if (/^(?:rest|sleep|stamina|energy|physical energy)$/u.test(name) || /\b(?:how well .{0,30}slept|remaining (?:energy|stamina)|energy left)\b/u.test(meaning)) return ["energy", 1];
  if (/^(?:composure|calm|calmness|poise)$/u.test(name) || /\b(?:clear head under pressure|current composure)\b/u.test(meaning)) return ["calm", 1];
  if (/^(?:mana|spell energy|magical energy)$/u.test(name) || /\b(?:magic|spells?|cast)\b/u.test(name + " " + meaning)
    && /\b(?:right now|now|current|remaining|left|depleted|replenish\w*)\b/u.test(meaning)) return ["reserve", 1];
  return null;
}

const strenuous = /\b(?:you (?:are |feel |grow |return )?(?:drained|exhausted|fatigued|worn out|out of breath|barely standing|(?:soaked(?: through)?|drenched|freezing) and (?:shaking|shivering))|you (?:work|run|fight|climb|swim|train|stand guard|stay awake|keep watch|study) (?:all night|until dawn|for hours)|you (?:pull|drag|carry|haul) [^.!?]{1,55}(?:to safety|(?:up )?(?:onto|to) (?:the )?(?:bank|shore|riverbank|beach)|(?:out of|from) (?:the )?(?:fire|water|wreckage|river|sea|lake|flood|rubble))|you (?:miss|lose) (?:a night of )?sleep|you barely sleep|your (?:arms|legs|muscles) (?:ache|burn|give way))\b/u;
const exercise = /\byou (?:sprint|race|train hard|lift weights|run laps|practi[cs]e (?:sprints?|running|climbing|swimming)|push yourself|carry [^.!?]{1,30} uphill)\b/u;
const sleepless = /\byou (?:find it impossible to sleep|lie awake all night|cannot sleep|can't sleep|spend (?:a|the) sleepless night|go without sleep)\b/u;
const longPractice = /\byou (?:have )?(?:practi[cs]ed?|train(?:ed)?|run|work(?:ed)?|studied|study) (?:for hours|until (?:dawn|midnight)|all (?:day|night))\b/u;
const casting = /\byou (?:cast|recast|perform|practi[cs]e|repeat|attempt|conjure) [^.!?]{0,45}\b(?:charms?|spells?|enchantments?|magic|curses?|hexes?|incantations?)\b|\byou (?:speak|recite|whisper) (?:the |an? )?incantation\b|\byour (?:magic|mana) (?:drains?|fades?|runs? low)\b/u;
const strained = /\b(?:you (?:are |feel |remain )?(?:panic|freeze in fear|terrified|frightened|shaken|overwhelmed|on edge|under attack|under fire)|you (?:dodge|flee|escape) (?:the |an? )?(?:attack|blow|fire|curse|gunfire)|your (?:voice|hands?|knees) (?:shakes?|trembles?) (?:in|with|from) (?:fear|panic|terror))\b/u;
const fear = /\b(?:(?:fear|panic|dread|terror|anxiety) (?:that )?(?:grips?|seizes?|fills?|rises? in|in) (?:you|your (?:own )?(?:chest|throat|eyes|shoulders))|you feel (?:fear|panic|dread|terror)|you feel a chill run down your spine|your (?:hands?|knees|voice) (?:are )?(?:trembling|shaking|shake|tremble)[^.!?]{0,35}\b(?:fear|panic|dread|terror|anxiety))\b/u;
const calm = /\byou (?:regain (?:your )?(?:composure|nerve)|steady (?:yourself|your breathing)|calm (?:down|yourself)|relax|unwind|meditate|take a quiet break|catch your breath)\b/u;
const rest = /\byou (?:(?:close your eyes and )?fall asleep|(?:close your eyes|go back to bed|return to bed|lie down) and sleep|(?:sleep|slept|have slept) (?:well|soundly|deeply|late|in|through the night)|get (?:a )?(?:full|good|solid) night's sleep|rest (?:well|overnight|for|until|all|at home)|take (?:a |the )?(?:nap|day off)|spend (?:a |the )?(?:quiet|restful|relaxing) (?:day|week|weekend|holiday|break)|recover (?:your strength|fully))\b/u;
const uncertain = /\b(?:if|could|might|may|will|would|should|remember|wish|imagine|pretend|dream|hope|plan|promise|tomorrow|never|not|cannot)\b|n't\b|[?？]/u;

function effects(page) {
  if (!publicRecord(page) || /^(?:n|o)\d/u.test(page.of) || ["heard", "news", "letter", "raise", "skill"].includes(page.kind)) return [];
  const outcomes = list(page.lines).filter(line => publicRecord(line) && !line.me && !line.who);
  const prose = page.lines?.length ? outcomes.map(line => publicText(line.says)).join(". ") : publicText(page.text);
  const statements = prose.replace(/“[^”]*”|"[^"]*"|«[^»]*»|\{[^}]*\}/gu, " ").match(/[^.!?;]+[.!?;]*/gu) || [];
  return statements.flatMap(line => {
    // A later clause about somebody else ("and she is not breathing")
    // does not undo an earlier effort. Keep conditions on the effort.
    const body = line.trim().toLowerCase().replace(/’/gu, "'")
      .replace(/, (?:and|but) (?:he|she|they) (?:is|are|was|were|does|do|did)\b.*$/u, "");
    // "You cannot sleep" describes a cost. A bystander's later inaction
    // ("but they do not speak") need not negate a witnessed reaction.
    if (uncertain.test(body.replace(sleepless, "").replace(/, but (?:they|he|she) (?:do|does) not [^.!?;]*[.!;]*$/u, ""))) return [];
    const recovery = rest.test(body);
    const much = /\b(?:week|holiday|for hours|all night|until dawn|repeatedly|over and over)\b/u.test(body);
    const energy = strenuous.test(body) || sleepless.test(body) ? -12 : exercise.test(body) || longPractice.test(body) ? -4 : recovery ? (much ? 12 : 6) : 0;
    const reserve = casting.test(body) ? (much || energy < -4 ? -8 : -3) : recovery ? 6 : 0;
    const nerves = strained.test(body) || fear.test(body) ? -6 : calm.test(body) || (recovery && much) ? 6 : 0;
    const hurt = /\b(?:injured|collapsed|exhausted|fracture|sprain|wounded|petrified|unconscious)\b|\b(?:breaks|broke|break) (?:his|her|their|your) (?:arm|leg|wrist|ankle)\b/u.test(body);
    // Being beside an injured person does not put the player in the bed.
    const personal = /\byou (?:are|were|lie|remain|fall|feel|have been) (?:badly |severely |seriously |slightly |still )?(?:injured|exhausted|wounded|petrified|unconscious)\b|\byou (?:collapse|(?:break|sprain|fracture) your)\b|\b(?:injures?|wounds?) you\b|\b(?:leaves?|finds?) you (?:injured|wounded|unconscious)\b|\b(?:breaks?|broke|fractures?|sprains?) your (?:arm|leg|wrist|ankle)\b|\byour (?:arm|leg|ankle|wrist|body|head) (?:is |was )?(?:broken|fractured|sprained|injured|wounded)\b/u.test(body);
    const quote = line.trim().replace(/\.\.$/u, ".");
    const reason = quote.length > 110 ? quote.slice(0, 110).replace(/\s+\S*$/u, "") + "…" : quote;
    return [{ date: page.date, reason, energy, reserve, calm: nerves, hurt: hurt && personal, otherHurt: hurt && !personal }];
  });
}

// Each explicit effect belongs to its own day. Count a practice or a
// recovery once per day even if it appears again in the closing summary.
// A referee's matching verdict already charged the effort. Never stack it.
export function gaugeEffects(before, after, pages, { profile, from, verdict } = {}) {
  const definitions = statsOf(profile);
  const updates = new Map();
  if (!definitions.length || !after.gauges) return updates;
  const events = pages.filter(page => isGameDate(page.date) && (!from || compareGameDates(page.date, from) >= 0)).flatMap(effects);
  for (const stat of definitions.filter(publicRecord)) {
    const name = stat.name, initial = before.gauges?.[name], projected = after.gauges[name];
    const meaning = reserve(stat);
    if (!meaning || !Number.isFinite(initial) || !Number.isFinite(projected)) continue;
    const [type, direction] = meaning;
    const days = new Map();
    for (const event of events) {
      const change = event[type] * direction;
      if (!change) continue;
      const id = event.date + Math.sign(change);
      if (Math.abs(days.get(id)?.change || 0) < Math.abs(change)) days.set(id, { ...event, change });
    }
    if (!days.size) {
      if ((projected - initial) * direction < 0 && events.some(one => one.otherHurt) && !events.some(one => one.hurt)) updates.set(name, { value: initial });
      continue;
    }
    let value = initial;
    for (const one of days.values()) value = clamp(value + one.change);
    if (verdict?.[name] && projected !== initial && Math.sign(projected - initial) === Math.sign(value - initial)) value = projected;
    const last = [...days.values()].findLast(one => value === initial || Math.sign(one.change) === Math.sign(value - initial));
    const capped = initial === value && (value === 100 && last.change > 0 || value === 0 && last.change < 0);
    updates.set(name, { value, reason: last.reason, capped, date: last.date });
  }
  return updates;
}

/*! Orbis — dated limits on ordinary activities while someone recovers, AGPL-3.0-or-later (see LICENSE). */
import { addGameDays, addGameMonths, compareGameDates, diffGameDays, isGameDate } from "./gameDates.js";
import { within } from "./castProfile.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { recoveriesBy } from "./storyConditions.js";
import { WEEKDAYS, weekdayAt } from "./week.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => String(value || "").normalize("NFKC").toLowerCase().replace(/’/gu, "'").trim();
const escape = value => value.replace(/[.*+?^$()|[\]{}\\]/gu, "\\$&");
const numbers = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

// Store the first free day, not a counter of rounds. A prescribed period
// ends on the same day whether it was crossed in one advance or ten.
function until(date, words) {
  const end = /\b(until|through|till) (?:next )?(\d{4,}-\d\d-\d\d|tomorrow|[a-z]+day)\b/u.exec(words);
  if (end) {
    const weekday = WEEKDAYS.findIndex(day => fold(day) === end[2]);
    const last = isGameDate(end[2]) ? end[2] : end[2] === "tomorrow" ? addGameDays(date, 1)
      : weekday >= 0 ? addGameDays(date, (weekday - weekdayAt(date) + 7) % 7 || 7) : "";
    if (last) return end[1] === "through" ? addGameDays(last, 1) : last;
  }
  const span = /\bfor (?:the next |another )?(\d+|[a-z]+) (day|week|month)s?\b/u.exec(words);
  if (span) {
    const count = span[1] === "a" ? 1 : Number(span[1]) || numbers.indexOf(span[1]);
    if (count > 0) return span[2] === "month" ? addGameMonths(date, count) : addGameDays(date, count * (span[2] === "week" ? 7 : 1));
  }
  return /\b(?:today|tonight|overnight|rest of the day)\b/u.test(words) ? addGameDays(date, 1) : "";
}

// Match full names and unique shorter labels. Neither a shared first
// name nor a quotation about an absent friend identifies a patient.
function participants(life, person) {
  const names = new Map();
  const absences = new Map();
  for (const one of [person, ...list(person?.people), ...list(person?.archive), ...Object.values(life?.cast || {})]) {
    if (!publicRecord(one) || !one.name) continue;
    if (list(one.gone).length) absences.set(one.name, one.gone);
    for (const alias of [one.name, one.name.split(" ")[0], ...list(one.aliases)]) {
      const key = fold(alias);
      if (!key || key === "you") continue;
      names.set(key, names.has(key) && names.get(key) !== one.name ? "" : one.name);
    }
  }
  if (person?.name) names.set("you", person.name);
  const pattern = new RegExp("(?<![\\p{L}\\p{M}])(?:" + [...names.keys()].sort((a, b) => b.length - a.length).map(escape).join("|") + ")(?![\\p{L}\\p{M}])", "gu");
  return sentence => [...sentence.matchAll(pattern)].flatMap((match, i, matches) => {
    const name = names.get(match[0]);
    if (!name) return [];
    const before = sentence.slice(0, match.index).trim();
    // Share the predicate of “A and B are bedridden”, but never charge
    // “A waves at B, who wears a sling” to A.
    let end = match.index + match[0].length;
    while (matches[i + 1] && /^(?:,|(?:, )?and)$/u.test(sentence.slice(end, matches[i + 1].index).trim())) {
      const next = matches[++i];
      end = next.index + next[0].length;
    }
    const after = sentence.slice(end, matches[i + 1]?.index).replace(/^(?:,? who\b|,)?\s*/u, "").trim();
    return [{ name, before, after, absences: absences.get(name) || [] }];
  });
}

const ward = /\b(?:hospital(?: wing)?|infirmary|sickbay|medical bay|clinic|ward|bedside|hospitali[sz]ed)\b/u;
// Discard unrelated pages before parsing and sorting their dates. A diary
// can hold thousands of entries, most with no bearing on recovery.
const cue = new RegExp(ward.source + "|\\b(?:unconscious|bed ?rest|bedridden|in bed|confined|sick leave|medical leave|signed off|off (?:work|duty)|ruled out|barred from|sidelined|sling|crutches|plaster cast|arm cast|leg cast|visitors?|visiting|admitted|discharge[ds]?|release[ds]?|recovered|clear(?:s|ed)|fit (?:for|to)|healed)\\b", "iu");
const injured = /\b(?:brok(?:e|en)|breaks?|fractured?|sprained?|dislocated?|permanent|chronic|lifelong)\b/iu;
const medical = words => cue.test(words) || injured.test(words);
const relevant = page => medical(page.text || page.story) || medical(page.turned)
  || list(page.lines).some(line => !line?.me && (medical(line?.says) || medical(line?.does)));
const hypothetical = /\?|\b(?:might|maybe|possibly|if|whether|could|would|should|imagine|remember|hopes?|plans?|wants?|dreams?|rumou?rs?|yesterday|last week|used to|previously|will (?:be|return|admit|release|discharge|clear)|was once|perhaps)\b/u;
const remote = /\b(?:letter|postcard|messages?|phone|video call|radio|photograph|picture|broadcast|recording|tells? you about|heard about|news of)\b/u;
const noVisits = /\b(?:no visitors?|no one (?:is allowed to|may|can) visit|visitors? (?:are )?(?:forbidden|barred|banned|not allowed)|(?:bans?|bars?|barred|banned|prohibits?) (?:all )?visitors?|visiting (?:is )?(?:forbidden|suspended|banned))\b/u;
const limited = /\b(?:limited visits?|strict visiting|visiting hours|(?:only |have |for )?(?:\d+|five|ten|fifteen) minutes)\b/u;
const freed = /^(?:(?:is|are|was|were|has been|have been|gets?|got|has|have|now|finally|fully|already) )*(?:discharged|released (?:from|by)|allowed (?:out|home)|cleared (?:to|for|by)|fit (?:for|to)|recovered(?! (?:an?|the|his|her|their|your)\b)|healed|(?:out of|back from|returns? from|back after) (?:the )?(?:hospital|infirmary|sick leave|medical leave|injury)|leaves? (?:the )?(?:hospital|ward|infirmary))\b/u;
const ordered = /\b(?:nurse|doctor|medic|physician|healer|surgeon|hospital|clinic|trainer|coach)\b.{0,48}\b(?:clears?|cleared|discharges?|discharged|releases?|released)\s*$/u;
const gear = /\b(?:sling|crutches|(?:plaster|arm|leg) cast)\b/u;
const activity = /^(?:(?:still|now|immediately|quietly|also|already|again) )*(?:runs?|jogs?|swims?|trains?|practi[cs]es?|competes?|scores?|sprints?|kicks?|takes? the field|(?:is|are) (?:running|training|practi[cs]ing|swimming|sprinting)|plays? (?:in|a match|football|soccer|tennis)|joins? (?:in |the )?(?:practice|training|match))\b/u;
const job = /\b(?:works? (?:a |the |their |his |her )?(?:shift|counter|desk|at|in|on)|clocks? in|starts? (?:their |his |her |the )?(?:shift|work)|on duty|takes? over (?:the |your )?shift|reports? for (?:work|duty)|operates? the|serves? customers)\b/u;
const outside = /\b(?:lake(?:shore)?|outdoors?|park|beach|pitch|arena|stadium|field|court|gym|playing ground|canteen|cafeteria|cafe|restaurant|corridor|hallway|class(?:room)?|library|playground|campus|shop|office|factory|workshop|warehouse|workplace|street|garden|courtyard|market|dining hall|training ground)\b/u;
const present = /^(?:(?:is|are|now|still) )?(?:at|by|on|beside|near|in|stands?|sits?|sitting|standing|leans?|waits?|joins?|walks?|meets?|greets?|arrives?|eats?|speaks?|says?|asks?|nods?|hands?|waves?|laughs?|talks?|steps?|comes?|answers?|picks?|takes?|opens?|passes?|carri(?:es|ed)|holds?|turns?)\b/u;
const encounter = /\b(?:meet|find|see|join|greet|visit|walk with|sit (?:with|beside|next to)|talk to|speak to|stand beside|play with|train with)\s*$/u;
const visitsOn = (row, date) => row?.visitsUntil && compareGameDates(date, row.visitsUntil) >= 0 ? "" : row?.visits || "";

// The diary is the persistent record. Rebuild from the actual visible
// pages so reloading, rewinding or replacing a response also unsets its
// restrictions. Orders, pending plans and the scenario's private outcome
// are never evidence of admission, injury or discharge.
function pageText(page) {
  if (typeof page === "string") return page;
  const lines = list(page?.lines).filter(line => publicRecord(line) && !line.me);
  const text = publicText(page?.text || page?.story);
  const passages = text && !lines.some(line => !line.who && publicText(line.says) === text) ? [text] : [];
  for (const line of lines) {
    const words = publicText(line.says);
    if (!line.who || line.who === "-") passages.push(words);
    else {
      const deed = words.match(/\*([^*]+)\*/u)?.[1] || line.does;
      if (deed) passages.push(line.who + " " + deed);
      passages.push(line.who + " says “" + words.replace(/\*[^*]+\*/gu, "") + "”");
    }
  }
  return [...passages, publicText(page?.turned)].filter(Boolean).join("\n");
}

function pagesThrough(person, date, pages, current) {
  const diary = list(person?.diary);
  const index = current?.id ? diary.findIndex(page => page.id === current.id) : -1;
  const prior = index >= 0 ? diary.slice(0, index) : diary;
  return [...prior, ...list(pages)].filter(page => publicRecord(page) && !["heard", "news", "start"].includes(page.kind)
    && relevant(page) && isGameDate(page.date) && compareGameDates(page.date, date) <= 0 && page !== current && (!current?.id || page.id !== current.id))
    .sort((a, b) => compareGameDates(a.date, b.date));
}

function revisit(book, page, find, testing = false) {
  const raw = fold(pageText(page));
  if (!testing && !cue.test(raw)) return "";
  const date = page.date;
  const words = raw.replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ");
  const care = ward.test(words);
  const policy = /\b(?:family only|only (?:immediate )?family|no visitors? except family)\b/u.test(raw) ? "family" : noVisits.test(raw) ? "closed" : limited.test(raw) ? "brief" : "";
  const visitsUntil = policy && until(date, raw.split(/[.!;\n]+/u).find(sentence => noVisits.test(sentence) || limited.test(sentence)) || "");
  const permission = /\b(?:nurse|doctor|attendant|medic|healer|staff|guard)\b.{0,45}\b(?:lets? you in|ushers? you in|allows? (?:you|visitors)|grants? (?:you )?permission|approves? (?:your |a )?visit)\b/u.test(words);
  for (const sentence of words.split(/[.!;\n]+/u)) {
    if (hypothetical.test(sentence.replace(/\bwants? (?!to\b)/gu, "")) || remote.test(sentence)) continue;
    for (const { name, before, after, absences } of find(sentence)) {
      const key = kind => name + "|" + kind;
      const active = kind => {
        const item = book.get(key(kind));
        return item && (!item.until || compareGameDates(date, item.until) < 0) ? item : undefined;
      };
      const put = (kind, details = {}) => book.set(key(kind), { name, kind, date, source: page.id || "", until: until(date, sentence) || active(kind)?.until || "", ...details });
      if (/\b(?:never|not (?!cleared to play)|without|isn't|hasn't|cannot|doesn't)\b/u.test(after.split(",")[0]) || /\b(?:never|not|without|unable to|cannot|can't)\s*$/u.test(before)) continue;
      // A fresh knockout needs a visible recovery before a return to
      // sport. An isolated report cannot impose a permanent diagnosis.
      if (/^(?:(?:lies?|is|still|was|knocked) )*unconscious\b/u.test(after)
          && !active("sport")) {
        const recent = { until: until(date, sentence) || addGameDays(date, 7), dated: Boolean(until(date, sentence)) };
        put("sport", recent);
        if (!active("care")) put("care", { ...recent, acute: true });
      }
      if (freed.test(after) || ordered.test(before) || /\b(?:discharged|released) from (?:the )?(?:hospital|infirmary|ward),?$/u.test(before)) {
        // Going home does not cancel an independent prohibition on
        // training or work. A return-to-play decision is specific too.
        book.delete(key("care"));
        const recovered = /\b(?:recovered|healed)\b/u.test(after);
        if (recovered || /\b(?:work|duty|shift|medical leave|sick leave)\b/u.test(after)) book.delete(key("duty"));
        if (recovered || /\b(?:training|train|play|practi[cs]e|sports?|competition|compete|match)\b/u.test(after)) book.delete(key("sport"));
      }
      if (/\b(?:no longer (?:wears?|needs?)|removes?|takes? off|discards?|abandons?)\b.{0,35}\b(?:sling|crutches|cast)\b/u.test(after)) {
        const old = book.get(key("aid"));
        if (old) book.set(key("aid"), { ...old, until: date });
        continue;
      }
      const patient = active("care");
      const visiting = /\bvisit$/u.test(before) || care && /\b(?:sit (?:with|by|beside|next to)|stand beside|at the bedside of)$/u.test(before)
        || /\b(?:by|at|beside|go to|enter)$/u.test(before) && /^(?:'s )?(?:bed|bedside|hospital room)/u.test(after);
      if (testing && patient && visiting && !permission) {
        const visits = visitsOn(patient, date);
        if (visits === "closed" || visits === "family" && !/\b(?:family|parent|sibling|brother|sister)\b/u.test(words)) return name + " has restricted visitors. Ask staff or wait outside unless a visit is authorised.";
        if (visits === "brief" && /\b(?:hours?|all (?:day|morning|evening|night)|overnight)\b/u.test(sentence)) return "Keep the visit to " + name + " brief.";
      }
      if (testing && !visiting) {
        const doing = after.split(/,|\band [\p{L}]+ (?:is|are|has|walks|runs|works|visits)\b/u)[0];
        if (active("duty") && job.test(doing)) return name + " is on leave. Show clearance before returning to work.";
        if (active("sport") && (activity.test(doing) || /\b(?:pitch|training ground|playing field|rink|stadium)\b/u.test(words) && /^(?:has it|throws?|catches|passes|kicks?|grabs?|plays? with)\b/u.test(doing))) return name + " is sidelined. Show clearance before training or competing.";
        const elsewhere = !/\b(?:about|discusses|describes|mentions)\b/u.test(doing) && (outside.test(sentence) || !care && outside.test(words));
        const moving = (present.test(after) || encounter.test(before)) && !/\b(?:about|discusses|mentions?|thinks? of|story of|asks? after|wonders? about)\s*$/u.test(before);
        if (patient?.acute && !care && !/\b(?:about|mentions?|remember|thinks? of|asks? after|story of|wonders? about)\b/u.test(before)
          && (moving || /^(?:places?|moves?|plays?|picks?|appears?|pockets?|grabs?|pulls?|throws?|passes?|sulks?|wants?|interrupts?|puts?)\b/u.test(after))) {
          return name + " recently lost consciousness. Show a brief bedside scene in the infirmary, or establish recovery before normal activity.";
        }
        if (patient && (activity.test(doing) || job.test(doing) || moving && elsewhere && !ward.test(sentence))) return name + " is still in care. Show a visit there or a release before returning to ordinary activities.";
      }
      const stay = /^(?:(?:is|are|was|were|has been|have been|remains?|lies?|must|still|now|kept|to be|stay|stays|on|under|strict|ordered|placed) )*(?:bedridden|bed ?rest|confined to (?:bed|the ward|home)|admitted to (?:the )?(?:hospital|ward|infirmary|sickbay)|hospitali[sz]ed|in (?:the )?(?:hospital|infirmary|ward|sickbay)(?! (?:visiting|for work|to visit|to see|as a visitor))|petrified in the hospital)\b/u.test(after)
        || /^(?:(?:is|are|must|kept|ordered to|still) )*(?:stay|stays|remain|remains|kept) in bed\b/u.test(after)
        || /^and (?:a|an|the) (?:[\p{L}]+ ){1,4}(?:lie|are|remain) (?:petrified|confined|hospitali[sz]ed|bedridden)\b/u.test(after)
        || /\b(?:admits?|hospitali[sz]es?|confines?)$/u.test(before) && care;
      const attended = care && (/^'s (?:pulse|hospital bed|bedside|temperature|bandages?)\b/u.test(after)
        || /^(?:sits? up|lies?|rests?|sleeps?|is) (?:in |on )?(?:a |the |his |her |their )?(?:next )?bed\b/u.test(after)
        || /^(?:is |was |lies? |sits? )?(?:awake|asleep|unconscious|sitting up with|bandaged|recovering|resting in bed)\b/u.test(after)
        || /\b(?:takes?|rushes|carries|brings?|escorts?)$/u.test(before) && /^to (?:the )?(?:hospital|infirmary|sickbay|ward)\b/u.test(after)
        || /\b(?:taken|led|brought|rushed|sent|carried|admitted)\b.{0,30}\bto (?:the )?(?:hospital|infirmary|sickbay|ward)\b/u.test(after));
      const observed = visiting && care && (policy || /^(?:'s )?(?:bed|bedside|hospital room)/u.test(after));
      if (visiting ? observed && !patient : stay || attended || patient && policy && care) {
        // A matching authored absence can bound the episode, but cannot
        // start it. The unseen end of that story is not a public forecast.
        const span = absences.find(one => one.by && page.id === "story-" + one.by && isGameDate(one.to) && within(one, date));
        const explicit = until(date, sentence);
        const end = explicit || (patient?.acute && attended ? addGameDays(date, 2) : patient?.until) || (span ? addGameDays(span.to, 1) : (visiting || !stay) && !patient ? addGameDays(date, 1) : "");
        put("care", { ...(patient?.acute && !stay ? { acute: true } : {}), visits: policy || visitsOn(patient, date), visitsUntil: policy ? visitsUntil : patient?.visitsUntil || "", until: end, dated: Boolean(explicit || patient?.dated) });
      }
      if (/^(?:(?:is|are|was|were|remains?|has been|takes?|on|placed|signed|put|must|stay|still) )*(?:sick leave|medical leave|off work|off duty)\b/u.test(after)) {
        const shift = /\boff (?:duty|work)\b/u.test(after) && !until(date, sentence) && !active("duty");
        put("duty", shift ? { until: addGameDays(date, 1) } : {});
      }
      if (/^(?:(?:is|was|are|has been|remains?|still) )*(?:sidelined|ruled out(?! as)|barred from (?:training|playing)|not cleared to play|out (?:injured|with an injury))\b/u.test(after)) put("sport");
      const aid = gear.exec(after)?.[0];
      if (aid && after.indexOf(aid) < 65 && /\b(?:wears?|wearing|still|in a|using|uses|on|has|needs?)\b/u.test(after)) {
        const old = book.get(key("aid"));
        const renewed = /\b(?:new injury|injur\w* again|fresh injury|renewed|doctor orders|prescribed)\b/u.test(sentence) || until(date, sentence);
        if (testing && old?.aid === aid && !active("aid") && !renewed) return name + "'s old " + aid + " is not current evidence. Omit it or establish why it is needed again.";
        // A sighting is evidence for this episode, not a diagnosis or
        // proof of recovery. Repeating a prop cannot renew it indefinitely.
        if (!old || renewed || old.aid !== aid) put("aid", { aid, until: until(date, sentence) || addGameMonths(date, 1) });
      }
    }
  }
  return "";
}

// Date the evidence for an injury separately from admission or clearance.
// An old mention stops being evidence of a current fracture. It never
// supplies a discharge date, nor cancels an expressly lasting condition.
const part = "(wrist|ankle|arm|leg|finger|rib|toe|hand|foot|elbow|shoulder|knee|collarbone|nose)";
const diagnosis = new RegExp("\\b(?:broken|fractured|sprained|dislocated) " + part + "\\b|\\b" + part + " (?:is |was |still |has been )*(?:broken|fractured|sprained|dislocated|fracture)\\b|\\b(?:broke|breaks?|fractures?|sprains?|dislocates?) (?:his |her |their |my |your |the )?" + part + "\\b", "u");
const denial = /\b(?:do(?:es)? not have|do(?:es)?n't have|haven't got|never had|isn't|is not|no longer|no fracture|not broken|never broke|not a)\b/u;
const recent = /\b(?:broke|breaks?|sprains?|fractures|dislocates|another fall|new injury|fresh injury|again today|just diagnosed|doctor confirmed)\b/u;
function injuries(book, page, find, testing = false) {
  const source = fold(pageText(page));
  if (!injured.test(source)) return "";
  const words = testing ? source : source.replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " ");
  let subject = "";
  for (const sentence of words.split(/(?<=[.!?;])["”’»]?\s+|\n/u)) {
    const actors = find(sentence);
    const prior = subject;
    const possible = actors.filter(row => !row.before.endsWith("you") && !/^(?:say|ask|tell|reply)\b/u.test(row.after));
    subject = possible.length === 1 ? possible[0].name : "";
    if (/[?？]|\b(?:if|might|could|would|remembers?|used to|back then|before|ago|last year|once|thought)\b/u.test(sentence)) continue;
    if (prior && !actors.length && /^["“]?(?:he|she|they)\b/u.test(sentence)) actors.push({ name: prior, after: sentence });
    for (const { name, after } of actors) {
      const match = diagnosis.exec(after);
      if (!match || match.index > 95 || denial.test(after) || /\b(?:asks?|about|whether|your|imagine)\b/u.test(after.slice(0, match.index))) continue;
      const body = match.slice(1).find(Boolean);
      const key = name + "|injury|" + body;
      const old = book.get(key);
      const lasting = /\b(?:permanent|chronic|lifelong|lasting damage|never healed)\b/u.test(after);
      if (old && !lasting && !recent.test(after)) {
        if (testing && old.until && compareGameDates(page.date, old.until) >= 0) return name + "'s " + body + " injury is not current evidence. Do not repeat an old diagnosis without a fresh incident.";
        continue;
      }
      const explicit = until(page.date, after);
      book.set(key, { name, kind: "injury", body, date: page.date, source: page.id, lasting, until: explicit || (lasting ? "" : addGameMonths(page.date, 2)) });
    }
  }
  return "";
}

function through(life, person, date, pages, current, storyNow) {
  const find = participants(life, person), book = new Map();
  if (isGameDate(date)) for (const page of pagesThrough(person, date, pages, current)) {
    revisit(book, page, find);
    injuries(book, page, find);
  }
  for (const one of [...list(person?.people), ...list(person?.archive)]) {
    if (!publicRecord(one)) continue;
    for (const line of list(one.talk)) {
      if (!publicRecord(line) || line.me || !isGameDate(line.date) || compareGameDates(line.date, date) > 0) continue;
      const words = fold(publicText(line.text));
      if (!denial.test(words)) continue;
      for (const row of book.values()) {
        if (row.name === one.name && row.kind === "injury" && compareGameDates(line.date, row.date) >= 0 && words.includes(row.body)) {
          row.until = line.date;
          row.denied = true;
        }
      }
    }
  }
  // A confirmed cure ends care for that episode only. An unrelated leave,
  // a newer admission and a recovery erased by taking a turn back survive.
  for (const row of recoveriesBy(life, storyNow, date)) {
    const key = row.name + "|care", admission = book.get(key);
    if (admission && row.state !== "limited" && compareGameDates(admission.date, row.from) >= 0
        && compareGameDates(admission.date, row.until) < 0) book.delete(key);
  }
  return { book, find };
}

export function recoveryAt(life, person, date, pages = [], storyNow) {
  const { book } = through(life, person, date, pages, null, storyNow);
  return [...book.values()].filter(row => !row.until || compareGameDates(date, row.until) < 0)
    .map(row => row.kind === "care" ? { ...row, visits: visitsOn(row, date) } : row);
}

export function recoveryGuide(life, person, date, pages = [], storyNow) {
  const { book } = through(life, person, date, pages, null, storyNow);
  const facts = [];
  for (const row of book.values()) {
    if (row.kind === "injury") {
      const stale = row.until && compareGameDates(date, row.until) >= 0;
      const status = row.denied ? "They subsequently denied this injury." : stale ? "Old report only. No current diagnosis." : row.lasting ? "Lasting condition." : "Do not infer a hospital stay.";
      facts.push(row.date + " — " + row.name + ", " + row.body + " injury. " + status);
      continue;
    }
    if (row.until && compareGameDates(date, row.until) >= 0) {
      if (row.kind === "aid" && diffGameDays(row.date, date) <= 90) facts.push(row.name + " had a temporary aid on " + row.date + ". Do not repeat it without new evidence.");
      continue;
    }
    const visits = visitsOn(row, date);
    const status = row.kind === "aid" ? "seen with " + row.aid : row.kind === "duty" ? "on leave from work" : row.kind === "sport" ? "sidelined from practice and competition"
      : row.acute ? "recently lost consciousness. Show care or establish recovery before ordinary activity"
      : "in care. " + (visits === "closed" ? "No visitors" : visits === "brief" ? "Brief bedside visits only" : visits === "family" ? "Family visits only" : "Keep visits at the bedside") + ". A visit is not a discharge";
    const dated = row.until && row.dated !== false && row.kind !== "aid" && (row.kind !== "care" || row.dated);
    facts.push(row.date + " — " + row.name + " " + status + (dated ? ". Restriction ends " + row.until : "") + ".");
  }
  return facts.length ? "Observed recovery on " + date + ". Show an actual release before a restricted person resumes normal activity.\n" + facts.slice(-10).join("\n") : "";
}

export function recoveryProblem(life, person, date, page, pages = [], storyNow) {
  if (!isGameDate(date) || !page || typeof page !== "string" && !publicRecord(page)) return "";
  const { book, find } = through(life, person, date, pages, page, storyNow);
  const draft = { ...(typeof page === "string" ? { text: page } : page), date };
  return injuries(book, draft, find, true) || revisit(book, draft, find, true);
}

/*! Orbis — what the player has seen and actually done in a course, AGPL-3.0-or-later (see LICENSE). */
import { stageAt, within } from "./castProfile.js";
import { enrolledAt } from "./courseChoices.js";
import { compareGameDates, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";
import { failedDemonstration, misfire } from "./performedAction.js";
import { weekdayAt, WEEKDAYS } from "./week.js";

const list = value => Array.isArray(value) ? value : [];
const clean = (value, limit = 100) => publicText(value).replace(/\s+/gu, " ").trim().slice(0, limit);
const fold = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const mentions = (text, alias) => Boolean(alias) && (" " + fold(text) + " ").includes(" " + fold(alias) + " ");
const states = ["seen", "attempted", "mastered"];
const results = ["failed", "partial", "passed"];
const on = (record, date) => !record.date || compareGameDates(record.date, date) <= 0;
const key = row => fold(row.subject) + "|" + fold(row.name);
const excerpt = value => {
  const detail = clean(value, 240);
  if (detail.length < 240 || /[.!?]$/u.test(detail)) return detail;
  return detail.match(/^.{40,}[.!?](?=\s)/u)?.[0] || detail.replace(/\s+\S*$/u, "") + "…";
};

// An undated record without a source is prior training supplied at the
// start. Neither a strong general skill nor enrolment implies mastery.
export function learningRecord(raw) {
  return list(raw).filter(publicRecord).flatMap(row => {
    const subject = clean(row.subject), name = clean(row.name);
    if (!name || !subject || !states.includes(row.state) || row.date && !isGameDate(row.date)) return [];
    return [{ subject, name, state: row.state, ...(row.date ? { date: row.date } : {}),
      ...(row.source ? { source: clean(row.source, 160) } : {}), ...(results.includes(row.result) ? { result: row.result } : {}),
      ...(row.detail ? { detail: excerpt(row.detail) } : {}) }];
  }).sort((a, b) => a.date && b.date ? compareGameDates(a.date, b.date) : Number(Boolean(a.date)) - Number(Boolean(b.date)));
}

function lessonsOf(life) {
  return list(life?.subjects).filter(publicRecord).flatMap(subject => list(subject.lessons).filter(publicRecord).flatMap(row => {
    const name = clean(row.name);
    if (!name || !subject.name) return [];
    return [{ ...row, name, subject: clean(subject.name), aliases: [name, ...list(row.aliases).map(value => clean(value)).filter(Boolean)],
      equipment: clean(row.equipment), teacher: clean(row.teacher), assessment: clean(row.assessment, 180),
      restricted: clean(row.restricted, 180), alternative: clean(row.alternative, 180), permission: clean(row.permission) }];
  }));
}

function permitted(person, lesson) {
  const tag = fold(lesson.permission);
  return Boolean(tag) && (list(person.tags).some(value => fold(value) === tag)
    || list(person.sheet).some(field => publicRecord(field) && fold(field.key) === tag
      && /^(?:yes|true|permitted|allowed|granted|approved|valid|1)$/u.test(fold(field.value))));
}

function startingKnowledge(person, lesson) {
  const notTrained = list(person.setupFacts?.untrained);
  if (notTrained.some(note => named(lesson, note) || mentions(note, lesson.subject))) return;
  const detail = list(person.setupFacts?.knowledge).map(note => clean(note, 200))
    .find(note => named(lesson, note) && !/\b(?:no|not|never|without|untrained|unable|cannot|can't|wants? to|hopes? to|plans? to)\b/iu.test(note));
  if (!detail) return;
  if (/\b(?:mastered|expert in|certified in|proficient in)\b/iu.test(detail)) return { state: "mastered", detail };
  return { state: /\b(?:practi[cs]ed|attempted|tried|performed)\b/iu.test(detail) ? "attempted" : "seen", detail };
}

// A course can use the same exercise again with a new teacher or a
// different assessment. Match the stage first, then attach the history.
function courses(life, person, date) {
  const lessons = lessonsOf(life);
  if (!lessons.length || !isGameDate(date)) return [];
  const count = list(life?.stages?.names).length;
  const stage = count ? stageAt(life, person.entered, date) : 1;
  const graduate = count > 0 && stage > count;
  const staff = person.setupFacts?.enrollment === "none";
  const holiday = Boolean(life?.stages?.place && !within(life.stages.place, date));
  const current = new Map();
  for (const lesson of lessons) {
    const id = key(lesson);
    const active = enrolledAt(life, person, lesson.subject, date)
      && (!lesson.fromStage || stage >= lesson.fromStage) && (!lesson.throughStage || stage <= lesson.throughStage);
    const earlier = current.get(id);
    if (!active && earlier) {
      if (lesson.equipment) earlier.otherTools.push(lesson.equipment);
      continue;
    }
    const history = list(person.learning).filter(row => publicRecord(row) && key(row) === id && on(row, date));
    const prior = startingKnowledge(person, lesson);
    if (prior) history.unshift(prior);
    const state = states.findLast(value => history.some(row => row.state === value));
    const permission = permitted(person, lesson);
    current.set(id, { ...lesson, active, graduate, holiday, permission, state, staff,
      otherTools: earlier ? [...earlier.otherTools, earlier.equipment].filter(Boolean) : [],
      limited: Boolean(lesson.restricted && !graduate && !staff && !permission),
      first: history.find(row => row.date),
      last: history.findLast(row => row.state !== "seen") || history.at(-1) });
  }
  return [...current.values()];
}

const named = (lesson, words) => lesson.aliases.some(alias => mentions(words, alias));
const equipment = (lesson, words) => mentions(words, lesson.equipment);
const related = (lesson, focus) => {
  const first = fold(lesson.name).split(" ")[0];
  return named(lesson, focus) || equipment(lesson, focus) || first.length >= 4 && mentions(focus, first);
};
const which = (lesson, focus) => /\b(?:first|initial|earliest|original)\b/iu.test(focus) && lesson.first || lesson.last;
export function lessonEvidence(life, person, date, focus = "", who = "") {
  const rows = courses(life, person, date).filter(row => row.first);
  const matches = rows.filter(row => related(row, focus));
  const about = matches.length ? matches : rows.filter(row => mentions(focus, row.subject) || who && fold(row.teacher) === fold(who));
  return about.map(row => which(row, focus)).filter(row => isGameDate(row.date));
}
const testing = /\b(?:exam(?:s|inations?)?|assessments?|practicals?|proctor(?:ed|ing)?|under observation|anti[- ]cheat(?:ing)?|against cheating)\b/iu;
const individual = /\b(?:proctor(?:ed|ing)?|invigilat(?:ed|or)|(?:independent|individual|supervised|closed[- ]book) (?:assessment|exam|test|practical)|anti[- ]cheat(?:ing)?|against cheating|prevent(?:s|ing)? cheating|(?:candidate|student)'s own work|(?:work|answer) (?:independently|unaided)|(?:no|without) outside help)\b/iu;
const elsewhere = /\b(?:before|after|revise for|prepare for|study for|remember|recall|discuss|about|tomorrow|next week|last week|upcoming|practice|mock|sample|revision|results|yesterday)\b/iu;
const during = value => (testing.test(value) || individual.test(value)) && !elsewhere.test(value);
const outside = /\b(?:at home|back home|homework|(?:on|over|for|during) (?:your |the )?(?:summer|break|holidays?|vacation)|outside (?:of )?(?:school|class|the workshop)|unsupervised|away from (?:school|class|the workshop))\b/iu;
const use = /\b(?:practi[cs]e|practising|practicing|train|use|using|handle|perform|try|attempt|cast|operate|run|repeat|rehearse|work on|drill|test|fire up|ride|fly)\b/iu;
const theory = /\b(?:draw|sketch|diagram|theory|read about|describe|without using|on paper|before (?:you |we )?(?:go|leave)|under supervision|with supervision)\b/iu;
const refusal = /\b(?:no|never|cannot|can't|couldn't|mustn't|shouldn't|don't|do not|doesn't|does not|not to|refuse|forbidden|banned|prohibited|off limits|out of bounds|locked away|not allowed|without permission)\b/iu;
const handled = /\b(?:pick up|touch|hold|grip|grab|mount|saddle|fetch|take|borrow|equip|carry|reach for|hand(?:s|ed)? you|pass(?:es|ed)? you|laid out for you|in your hands?)\b/iu;
const recalled = /\b(?:taught you|you (?:were taught|(?:have )?(?:learned|learnt|mastered))|you (?:heard|saw) in class|as (?:you )?(?:learned|practi[cs]ed)|(?:yesterday's|last \w+'s|your) (?:lesson|class) on|as you were taught|as usual)\b/iu;
const unsuccessful = /\b(?:fail(?:s|ed|ure)?|unsuccessful|nothing happens|doesn't work|does not work|cannot|can't|won't|miss(?:es|ed)?|wrong|instead|breaks|snaps|fizzles|falls apart|no effect|refuses to|never moves)\b/iu;
const partial = /\b(?:briefly|momentarily|partly|partially|almost|halfway|only for|(?:fades?|disappears?|vanishes?) (?:after|in)|for (?:a|one|two|three|four|five|\d+) (?:moment|second)s?|before (?:bending|turning|falling|changing) back|not quite|better than|improv(?:ed|es))\b/iu;
const mastered = /\b(?:master(?:ed)?|(?:pass(?:ed)?|ace(?:d)?) (?:the|your|this)|(?:correctly|perfectly|successfully|cleanly|consistently) (?:twice|three times|every time|unaided|without help|on your own|by yourself|independently)|(?:twice|three times) in a row|without (?:any )?a mistake)\b/iu;
const success = /\b(?:succeed|successfully|correctly|perfectly|complete|finish|flawlessly|pass|passed|make it work|full marks|right answer|it works)\b/iu;
const corrupts = /\b(?:it|[\p{L}-]+) (?:rewrit(?:es|ing)|chang(?:es|ing)|twists?|snaps?|alters?|distorts?|corrects?|replac(?:es|ing)|smears?|erases?|fill(?:s|ing) in)\s+(?:your|the candidate's|the student's) (?:own )?(?:answer|paper|writing|marks?|work|result)s?\b|\b(?:pen|tool|machine|computer|device|equipment|instrument|quill)\b[^.!?]{0,50}\b(?:refuses? to write|ready to cheat|does the work|fights you|forces? (?:a|an|your) (?:error|hand|mistake))\b/iu;
const examHelp = /\b(?:writes?|wrote|provides?|supplies|supplied|fills? in|filled in|whispers?|gives?|gave|feeds?|reveals?|show(?:s|ed)?)\b[^.!?]{0,45}\b(?:answer|solution|result)s?\b|\b(?:does|did|finishes|completes|solves|solved) (?:the (?:exercise|problem|test|work)|it) for you\b|\b(?:copy|copied) (?:his|her|their|another student's|the other candidate's) answers?\b/iu;
const unearned = /\b(?:answer|solution)s? (?:appear|fill|write|are written)\w*[^.!?]{0,60}\b(?:on (?:their|its) own|without (?:you|your)|by itself|automatically)\b|\b(?:pass|marks?|credit|points?)\b[^.!?]{0,50}\b(?:without (?:trying|writing|doing|answering)|(?:didn't|haven't|never) (?:write|do|finish|answer))\b/iu;
const independent = /\b(?:on your own|yourself|under supervision|while \w+ watches|independently|unaided|without help)\b/iu;
const remedied = /\byou (?:rewrite|redo|repeat|answer|solve|complete|perform|start (?:over|again))\b/iu;
const sentences = value => value.replace(/[’]/gu, "'").split(/(?<=[.!?])\s+|\n+/u).map(line => line.trim()).filter(Boolean);

// Plan summaries can name the player instead of addressing them. The
// narrator may use a first name only if it uniquely identifies them.
function addressed(person, line) {
  const full = clean(person.name), first = full.split(" ")[0];
  const names = [full];
  if (![...list(person.people), ...list(person.archive)].some(one => fold(one.name).split(" ")[0] === fold(first))) names.push(first);
  const which = names.find(name => name && line.toLowerCase().startsWith(name.toLowerCase() + " "));
  if (!which) return line;
  const words = line.slice(which.length + 1).replace(/^tries\b/iu, "try").replace(/^(pass|touch|finish)es\b/iu, "$1")
    .replace(/^(attempt|practi[cs]e|use|perform|repeat|master|cast|complete|execute|take|hold|demonstrate|borrow|pick|run|test|fail|prepare|make|succeed|handle|ride|write)s\b/iu, "$1");
  return "You " + words;
}

// When an answer was rejected and the pupil started over, only that
// second performance can count. A request to try again is insufficient.
function assessed(words) {
  let start = 0;
  for (const [index, line] of words.entries()) {
    const aid = examHelp.exec(line);
    const own = aid && /\byou (?:(?:try|attempt|begin|start|decide) to )?$/iu.test(line.slice(0, aid.index))
      && !/^(?:copy|copied) /iu.test(aid[0]);
    const example = /\b(?:demonstrat(?:ion|es?)|example|model solution|sample problem|answer key|after the exam)\b/iu.test(line);
    if (!refusal.test(line) && !example && (unearned.test(line) || corrupts.test(line) && !/\b(?:you|yourself) (?:rewrite|correct|erase|replace|change|alter|fill)\b/iu.test(line) || aid && !own)) start = -1;
    if (start < 0 && remedied.test(line) && independent.test(line) && !refusal.test(line)) start = index;
  }
  return start < 0 ? [] : words.slice(start);
}

export const underAssessment = text => sentences(clean(text, 12000)).some(line => during(line) && individual.test(line));
export const assessmentAction = text => /\b(?:proctor|exam(?:s|iner|inations?)?|test|assess\w*|practicals?|question|writing|answers?|papers?|invigilator|candidate|marks?|grade|exercise|exercises|attempt|demonstrate|perform)\b/iu.test(text);
export function assessmentGuide(focus) {
  if (!individual.test(focus)) return "";
  return "An individual test checks the candidate's own work. Keep any safeguards working as specified. Do not invent cheating, a borrowed answer, or a tool that does their work. Show the exercise by name and the candidate's attempt. An honest failure is possible.";
}

export function curriculumGuide(life, person, date, focus = "") {
  const rows = courses(life, person, date);
  if (!rows.length) return "";
  const order = lesson => related(lesson, focus) || mentions(focus, lesson.subject) ? 0 : lesson.last ? 1 : lesson.active ? 2 : 3;
  const guide = rows.sort((a, b) => order(a) - order(b)).map(lesson => {
    const { subject, name, teacher, equipment, assessment, state } = lesson;
    const record = which(lesson, focus);
    const when = record?.date && WEEKDAYS[weekdayAt(record.date)] + " " + record.date;
    const status = lesson.active ? "available to learn" : lesson.graduate ? "course finished" : "not in the current course";
    return [
      subject + " / " + name + " — " + status + ", " + (state || "no recorded experience"),
      record && [when, record.result, excerpt(record.detail)].filter(Boolean).join(" ").replace(/\.$/u, ""),
      lesson.active && teacher && "teacher " + teacher,
      equipment && equipment + (lesson.active || lesson.permission ? " available" : " unavailable from the course"),
      !lesson.permission && lesson.otherTools.filter(tool => tool !== equipment).map(tool => tool + " unavailable from the course").join(", "),
      lesson.active && assessment && "assessment " + assessment,
      lesson.limited && "outside training: " + lesson.restricted.replace(/\.$/u, "") + (lesson.alternative ? ". Alternative: " + lesson.alternative : ""),
      lesson.permission && "permission granted for outside practice",
    ].filter(Boolean).map(value => value.replace(/\.$/u, "")).join(". ") + ".";
  });
  return [
    "When describing an exercise, name it in the action the student takes. Use the student's own attempts and corrections in practice, revision and examinations. Available is not already learned. Never invent past lessons, mastery or access.",
    rows.some(row => row.first) && "Keep the recorded weekday and date or omit them. Do not guess when a lesson took place.",
    "Respect restrictions in advice as well as action. In an individual assessment only the student's own performance earns a result. Equipment must retain its stated function.",
    ...guide,
  ].filter(Boolean).join("\n").slice(0, 2900);
}

// Validate the final prose as well as the intended action. A failed,
// unsanctioned experiment is possible. A made-up earlier lesson is not.
export function lessonProblem(life, person, date, text, { focus = "", exam = false, away, advice = false, who = "" } = {}) {
  const rows = courses(life, person, date);
  const individualTest = exam || [focus, text].some(value => sentences(clean(value, 12000))
    .some(line => during(line) && (rows.length || individual.test(line))));
  if (!rows.length && !individualTest) return "";
  const words = sentences(clean(text, 12000)).map(line => addressed(person, line));
  if (individualTest && individual.test(focus)
    && !/\b(?:I|you) (?:try to |attempt to )?(?:cheat|copy|borrow|steal)\b/iu.test(focus)
    && words.some(line => !refusal.test(line) && /\b(?:the|a|your) cheating \p{L}+|\byou (?:try to |attempt to )?(?:cheat\b|copy (?:a |the |someone|another|from)|(?:borrow|use|take) [^.!?]{0,35}(?:'s|their|his|her) (?:empty )?(?:workbook|answers?|exam paper|answer sheet))\b/iu.test(line)))
    return "Keep the stated safeguards in place. Show an independent attempt without inventing cheating or borrowing a classmate's work.";
  if (individualTest && words.length && !assessed(words).length)
    return "The assessment must show the student's own work. Do not let a tool or another person supply the answer.";
  for (const lesson of rows) {
    if (lesson.staff) continue;
    const { name, active, permission, limited, holiday, state, graduate } = lesson;
    const relevant = named(lesson, focus) || mentions(focus, lesson.subject);
    for (const [index, line] of words.entries()) {
      const technique = named(lesson, line), item = equipment(lesson, line);
      if (refusal.test(line)) continue;
      const watching = observer.exec(line);
      if (watching && !/\b(?:you|your|then|before|afterwards?)\b/iu.test(line.slice(watching.index + watching[0].length))) continue;
      const own = /\b(?:you|your)\b/iu.test(line);
      if (!permission && !graduate && (advice || own) && (handled.test(line) || use.test(line))) {
        const tool = !active && item ? lesson.equipment : lesson.otherTools.find(tool => mentions(line, tool));
        if (tool && !rows.some(one => one.active && one.equipment === tool))
          return tool + " is unavailable at this stage. Keep it out of the student's hands.";
      }
      if (limited && ((away ?? holiday) || outside.test(line) || outside.test(focus) || outside.test(words[index - 1]))
        && (technique || item || mentions(line, lesson.subject) || relevant
          || advice && who && fold(who) === fold(lesson.teacher) && /\b(?:practi[cs]e|drill|rehearse)\b/iu.test(line))
        && use.test(line) && !theory.test(line) && !(lesson.alternative && mentions(line, lesson.alternative)))
        return lesson.restricted + (lesson.alternative ? " Alternative: " + lesson.alternative : "");
      if (!technique) continue;
      if (!state && recalled.test(line)) return "There is no earlier lesson in " + name + ". Show a new attempt or use an actual earlier lesson.";
      if (!active && !graduate && state !== "mastered" && !theory.test(line) && !observer.test(line)
        && (advice && use.test(line) || actor.test(line) || direct(lesson, line) || own && (use.test(line) || success.test(line)))
        && !unsuccessful.test(line + " " + words[index + 1]) && !partial.test(line))
        return name + " is beyond the current course. Only observation or a fallible first experiment is supported.";
    }
  }
  return "";
}

// Only the performed action in the visible narrative counts. Exclude
// the outline, headline, claims in dialogue and the player's own orders.
function narrationOf(entry) {
  const narration = list(entry.lines).filter(line => publicRecord(line) && !line.me && !line.who).map(line => publicText(line.says));
  return list(entry.lines).length ? narration.join("\n") : publicText(entry.text);
}

const observer = /\b(?:you (?:watch|see|observe|study|are shown)|demonstrates?|shows you how|in front of you)\b/iu;
const hypothetical = /\b(?:want to|plan to|decide to|intend to|going to|will|would|could|might|hope to|asked to|you should|you must|you know|you remember|you recall|pretend|imagine|refuse to|if you)\b/iu;
const actor = /\byou (?:try|attempt|practi[cs]e|draw|measure|test|complete|perform|master|repeat|work on|rehearse|run|make|pass|execute|demonstrate|apply|use|begin|cast|prepare|mix|finish|do|build|write|solve|succeed|fail)\b/iu;
const direct = (lesson, line) => lesson.aliases.some(name => mentions(line, "you " + name));

const shifted = /^(?:\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?|(?:The |Your )(?:other )?(?:instructor|teacher|partner|friend|other)) (?:shows?|takes?|performs?|succeeds?|finishes|executes?|gets?|completes?|passes|tries|masters?|answers?|writes?)\b/u;
function performance(lesson, words, index) {
  const line = words[index];
  // A tool being set up for a named exercise isn't a performance by
  // itself. Look for the student's first actual operation straight after it.
  const prepared = /\byou (?:set up|prepare)\b.*\bfor\b/iu.test(line);
  const working = prepared && /^you (?:roll|turn|apply|press|start|use|pull|push|cut|fold|run|mix|pour|drill|draw|try|perform|repeat)\b/iu.test(words[index + 1]);
  const start = index > 0 && actor.test(words[index - 1]) && !hypothetical.test(words[index - 1])
    && /^(?:the|your|it)\b/iu.test(line) && !observer.test(line) ? index - 1 : index;
  let end = index + 1;
  while (end < words.length && end < index + (working ? 5 : 3) && !shifted.test(words[end]) && !hypothetical.test(words[end])) end++;
  const detail = words.slice(start, end).join(" ");
  const did = prepared ? working : actor.test(words[start]) || direct(lesson, line) || observer.test(line) && end > index + 1 && actor.test(words[index + 1]);
  if (!did && /\b(?:slides? (?:off|away)|fades?|slips? (?:off|away)|collapses?|breaks?|fails?)\b/iu.test(line)) {
    // The instructor can correct a grip between the attempt and the
    // first mention of its product. This is evidence of trying only.
    const before = words.slice(Math.max(0, index - 5), index);
    const last = before.findLastIndex(value => (actor.test(value) || /\byou (?:swing|roll|turn|press|cut|lift|pull|push|strike)\b/iu.test(value))
      && !hypothetical.test(value) && !observer.test(value));
    if (last >= 0 && before.slice(last + 1).some(value => /\b(?:correct\w*|adjust\w*|guid\w*) (?:your|the)\b/iu.test(value))
      && !before.slice(last + 1).some(value => observer.test(value) || shifted.test(value) && !/\btakes your (?:hand|wrist|arm|elbow)\b/iu.test(value))) {
      return { state: "attempted", result: /\b(?:fails?|breaks?)\b/iu.test(line) ? "failed" : "partial",
        detail: [before[last], ...before.slice(last + 1).filter(value => /your/iu.test(value)), line].join(" ") };
    }
  }
  if (!did) return observer.test(line) ? { state: "seen", detail: line } : null;
  const result = words.slice(start, end).some(misfire) ? "failed" : partial.test(detail) ? "partial" : unsuccessful.test(detail) ? "failed" : mastered.test(detail) || success.test(detail) ? "passed" : "";
  const credit = result === "passed" && mastered.test(detail) && (lesson.active || lesson.graduate || lesson.state === "mastered");
  return { state: credit ? "mastered" : "attempted", result, detail };
}

function evidenceOf(lesson, words) {
  let found;
  for (const [index, line] of words.entries()) {
    if (hypothetical.test(line) || !named(lesson, line)) continue;
    const event = performance(lesson, words, index);
    if (event && (!found || event.state !== "seen")) found = event;
  }
  return found;
}

export function withLearning(person, life, entries) {
  const lessons = lessonsOf(life);
  if (!lessons.length || !list(entries).length) return person;
  const incoming = new Set(entries.map(entry => entry?.id).filter(Boolean));
  const learning = learningRecord(person.learning).filter(row => !incoming.has(row.source));
  for (const entry of [...entries].filter(publicRecord).sort((a, b) => compareGameDates(a.date, b.date))) {
    if (!entry.id || !isGameDate(entry.date) || /^after-/u.test(entry.id) || !["story", "opening", "days", "people", "next", "plan"].includes(entry.kind)) continue;
    const narration = narrationOf(entry);
    const raw = sentences(narration.replace(/“[^”]*”|"[^"]*"|«[^»]*»/gu, " "));
    const demo = failedDemonstration(narration);
    const body = raw.join(" ");
    if (!demo && !lessons.some(lesson => named(lesson, body))) continue;
    const narrative = raw.map(line => addressed(person, line));
    const exam = testing.test(body) || testing.test(entry.title);
    const words = exam ? assessed(narrative) : narrative;
    if (!words.length) continue;
    for (const lesson of courses(life, { ...person, learning }, entry.date)) {
      const found = evidenceOf(lesson, words) || (!exam && demo && lesson.aliases.some(alias => fold(alias) === fold(demo.name))
        ? { state: "attempted", result: "failed", detail: demo.detail } : null);
      if (!found) continue;
      const blocked = lessonProblem(life, { ...person, learning }, entry.date, found.detail, { exam });
      if (blocked && found.state !== "seen") continue;
      learning.push({ subject: lesson.subject, name: lesson.name, date: entry.date, source: entry.id, ...found });
    }
  }
  if (!learning.length && !list(person.learning).length) return person;
  return { ...person, learning: learningRecord(learning) };
}

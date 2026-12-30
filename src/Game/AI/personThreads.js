/*! Open Historia — reading what is open in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personThreads.test.js
//
// What the last pages have done with everything that is open (runtime/threads.js). Asked for the list anew, the 35B copied the old one, five
// lines of five. Asked of each by itself, and first what the pages do with it, it knew that the key was back with the teacher, that the
// debt still stood, and that a carved present was due on Friday.
import { addGameDays, compareGameDates, diffGameDays, formatGameDateReadable, parseGameDate } from "../../runtime/gameDates.js";
import { LANGUAGES } from "../../runtime/i18n.js";
import { pageTold } from "../../runtime/person.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { passingTask } from "../../runtime/lifeConcerns.js";
import { remoteNote, threadReach, unreadOf } from "../../runtime/threads.js";
import { toYou } from "./personChain.js";
import { deadlineOf } from "./personDeadlines.js";
import { COMPACT_FORM, dayName, inLanguage, pick, record, text, whole, words } from "./personRequest.js";

export const PERSON_THREADS_TASK = "personThreads";
export const PERSON_DUE_TASK = "personDue";
const list = (value) => (Array.isArray(value) ? value : []);
const FRESH_MOST = 3;
const FRESH_ASKED = 5;
const DAYS_NAMED = 14;
const PAGES_MOST = 12;

const NOW = Object.freeze({ same: "they do not touch it", moved: "it has moved on", over: "it is over: done, given back, answered, or come to nothing" });
const OPEN = "an outstanding commitment or assigned task";
const UNSETTLED = "another unresolved matter";
const DEBT = "a debt still owed or a loan still held";
const NO_DAY = "no day";
const LATER = "later than these";
const visiblePages = unread => [...unread.pages, ...unread.played].filter(visibleRecord).slice(-PAGES_MOST);
const exchanges = unread => unread.talks.filter(visibleRecord).map(talk => ({
  ...talk, lines: talk.lines.filter(visibleRecord).slice(-10),
}));
const sourceDays = (unread) => [...new Set([
  ...visiblePages(unread).map((page) => page.date),
  ...exchanges(unread).flatMap((talk) => talk.lines.map((line) => line.date)),
].filter(Boolean))];
// (By its name alone, "on Sunday" was the Sunday after.)
const daysFrom = (date) => Array.from({ length: DAYS_NAMED }, (_, index) => { const on = addGameDays(date, index + 1); return [`${dayName(on)} (${index ? `in ${index + 1} days` : "tomorrow"})`, on]; });
const nothing = (said) => /^\W*(?:nothing|none|nobody|n\/a|no more)\b/i.test(said) || said.length < 12;
const SMALL = new Set(["you", "your", "the", "and", "his", "her", "him", "she", "for", "with", "that", "this", "has", "have", "must", "will", "are", "was", "still", "from", "back", "some", "their", "them"]);
export const wordsOf = (told) => [...new Set(String(told).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((word) => word.length > 2 && !SMALL.has(word)).map((word) => word.slice(0, 5)))];
// (George's charm was open, and came back as a new thing in other words.)
export const isSame = (one, other) => { const [a, b] = [wordsOf(one.what), wordsOf(other.what)]; const both = a.filter((word) => b.includes(word)).length; const less = Math.min(a.length, b.length); return less > 1 && (both >= less * 0.6 || (both > 1 && Boolean(one.due) && one.due === other.due)); };

// A promise near the beginning can already be fulfilled when the player
// steps in. Keep the later action and its outcome separate from the setup.
const playedScene = page => {
  const lines = list(page.lines).filter(visibleRecord).map(line => ({ ...line, says: publicText(line.says) }));
  const at = lines.findIndex(line => line.me);
  const visible = { ...page, text: page.lines?.length ? "" : publicText(page.text), title: publicText(page.title), lines, turned: publicText(page.turned) };
  if (at < 0) return pageTold(visible, 1200);
  return [
    at ? pageTold({ ...visible, lines: lines.slice(0, at), turned: "" }, 800) : "",
    "[Later in the same scene, after the player stepped in. These actions and replies happened.]",
    pageTold({ ...visible, title: "Continuation", lines: lines.slice(at) }, 1800),
  ].filter(Boolean).join("\n");
};
const talkLine = (line, who) => `${line.date ? dayName(line.date) + ". " : ""}${line.me ? "You" : who}${line.declined ? " (declined)" : ""}: ${text(publicText(line.text), 600)}`;
const outcomes = "Read through the last exchange. What actually happened later supersedes earlier intentions. A task completed early is over. A declined offer, an answered question, advice, warnings, wishes and ordinary preparations create no obligation. Only record a deadline explicitly set for that exact task. A nearby date or a date in a question does not count. Never turn someone else’s first-person statement into a promise by the player.";

// `unread`: what was lived since (runtime/threads.js unreadOf). `date`: today. `only`: "old" or "new", for a small model: with the open
// ones in view it gave them again as new, and a sister's dragon had no place left. (What is there already is left out by readThreads.)
export const buildThreadsRequest = (person, unread, { date = "", language = "", only = "", asked = FRESH_ASKED } = {}) => {
  const threads = only === "new" ? [] : list(person.threads);
  const sources = sourceDays(unread);
  const appointments = list(person.agreed).filter(one => visibleRecord(one) && !one.broken);
  const day = pick([NO_DAY, ...daysFrom(date).map(([name]) => name), LATER], "Only a new future deadline set by the pages or talks. Count from the date someone actually spoke. For an unchanged or elapsed deadline, choose no day. Never push it into a new week.");
  const pages = visiblePages(unread);
  return {
    tool: { name: "submit_threads", description: "What has become of everything that is open, and what is newly open.", schema: record({
      ...Object.fromEntries(threads.map((one, index) => [`open${index + 1}`, record({
        did: words(4, 200, `What the pages and talks do with it, in one sentence, with who does what. "Nothing" where they do not touch it.`),
        now: pick(Object.values(NOW), "What that makes of it."),
        stands: words(4, 200, "How it stands now, in one short sentence, to the player as \"you\". A day by its name, never \"tomorrow\" or \"tonight\"."),
        ...(expired(one, date) ? {
          renewal: words(0, 200, "This deadline has passed. Quote the whole sentence explicitly giving the same person a new deadline for this task, including the date. A consequence or someone else taking over is not a renewal. Otherwise leave empty and choose no day."),
          resolution: words(0, 200, "Time passing alone does not settle a task. To close it, quote the words showing what happened to that particular task on a page or in conversation. Otherwise leave empty."),
        } : {}),
        day,
      })])),
      ...Object.fromEntries(Array.from({ length: only === "old" ? 0 : asked }, (_, index) => [`new${index + 1}`, record({
        what: words(4, 180, `${index ? "The next" : "Something"} that they open and that has to come back one day: a promise, a debt, an invitation, a task, a quarrel, a riddle. The weightiest first. One sentence to the player as "you", with who and what. Nothing that is open already, and nothing that was over on the same page. "Nothing" where there is ${index ? "no more" : "none"}.`),
        evidence: words(0, 200, "Quote the words establishing it, including a deadline if one was given. Copy an exact clause, in its original language. Empty for Nothing."),
        ...(pages.some(page => list(page.lines).some(line => visibleRecord(line) && line.me)) ? {
          after: words(0, 200, "In the later scene, what did the player actually do about this? Copy the LAST clause showing the result after the player stepped in. Look for the same object even if the action uses different words. Empty if untouched."),
        } : {}),
        status: pick([OPEN, UNSETTLED, "completed, declined or answered", "advice, intention or speculation", DEBT, "only for that scene or day", "nothing"], "Classify at the end of the last day. Leave out passing directions, actions in progress and immediate danger. For an unresolved matter quote what makes it last beyond that scene. Skip elapsed arrangements, but keep debts still owed. An early result is completed. A failed attempt may still leave a task outstanding."),
        who: words(0, 60, "Who waits for it or is behind it, by name. Empty if nobody."),
        ...(sources.some((on) => on !== date) ? { source: pick(["", ...sources], "Which page or conversation first gives this task? Give the date it was said. Empty if unclear.") } : {}),
        day,
        else: words(4, 220, "What comes of it if you do nothing: what somebody then does or says, or what is lost. One sentence. It fits how weighty it is: a forgotten coffee ends no friendship."),
      })])),
    }) },
    systemPrompt: [
      `You keep account, for a life game, of what is open in the life of ${person.name}, who is "you" on its pages. It is ${dayName(date)}.`,
      person.people.length ? `[The people]\n${person.people.map((one) => `- ${one.name}, ${one.is}${one.animal ? ", an animal" : ""}`).join("\n")}` : "",
      appointments.length ? `[Already scheduled. Never add these appointments or attendance as a new task. Only include a separate task and its deadline if explicitly stated in the pages or conversation.]\n${appointments.map((one) => `- With ${one.who}${one.day ? `, ${dayName(one.day)}` : ""}: ${text(one.text, 160)}`).join("\n")}` : "",
      outcomes,
      "Keep objects as described. Never turn an ordinary object into a famous or named one without its name in the exchange. A tentative offer is not acceptance.",
      COMPACT_FORM,
      inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      threads.length ? `[Open before]\n${threads.map((one, index) => `${index + 1}. ${one.what}${one.who ? ` (${one.who})` : ""}${timingOf(one, date)}${one.stands ? ` So far: ${one.stands}` : ""}`).join("\n")}` : "",
      pages.length ? `[What was lived since]\n${pages.map((page) => `${dayName(page.date)}. ${publicText(page.title)}\n${playedScene(page)}`).join("\n\n")}` : "",
      ...exchanges(unread).map((talk) => `[Said between you and ${talk.who} since]\n${talk.lines.map(line => talkLine(line, talk.who)).join("\n")}`),
      only === "old" ? "What has become of each?" : threads.length ? "What has become of each, and what is newly open?" : "What is open after this, for the days to come?",
    ].filter(Boolean).join("\n\n"),
  };
};
const expired = (one, date) => Boolean(one.pastDue || (one.due && date && compareGameDates(one.due, date) < 0));
const timingOf = (one, date) => expired(one, date)
  ? ` [Deadline passed on ${dayName(one.pastDue || one.due)}. Do not roll it forward.]`
  : one.due ? `, by ${dayName(one.due)}` : "";

// Never count a page title, a date heading, a plan or the old description
// as evidence that somebody has really given the player another deadline.
const passage = value => text(value, 2400).normalize("NFKC").toLowerCase().replace(/’/g, "'").replace(/[“”]/g, '"');
const spoken = unread => [
  ...visiblePages(unread).flatMap(page => {
    const lines = [...(page.lines?.length ? page.lines : [{ says: page.text }]), { says: page.turned }]
      .filter(line => visibleRecord(line) && !line.declined && line.says)
      .map(line => ({ date: page.date, body: passage(publicText(line.says)), me: line.me, pending: Boolean(page.hangs || page.could?.length) }));
    const at = lines.findIndex(line => line.me);
    const after = at > 0 ? lines.slice(at) : [];
    return lines.map((line, index) => index < at ? { ...line, after } : line);
  }),
  ...exchanges(unread).flatMap(talk => talk.lines.filter(line => !line.declined)
    .map(line => ({ date: line.date, body: passage(publicText(line.text)), me: line.me }))),
];
// Resolve relative dates once, from the day of the promise. Use the same
// reading in the diary summary and the deadline kept on the calendar.
const counts = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen".split(" ");
const relativeWords = new RegExp("\\b(?:(on|by|before|until|for) )?(?:(?:(?:the )?day after )?tomorrow|in ([1-9]\\d*|" + counts.join("|") + ") days?)\\b", "i");
const relativeDay = (words, source) => {
  const match = relativeWords.exec(words);
  if (!match) return "";
  const count = match[2]?.toLowerCase();
  const days = count ? Number(count) || counts.indexOf(count) + 1 : /after/i.test(match[0]) ? 2 : 1;
  return addGameDays(source, days);
};
// A renewed date must be present in the quote. Match complete numbers
// (the 18th is never the 8th) and anchor weekdays to when they were spoken.
const dateIn = (quote, source, due, language) => {
  if (deadlineOf(quote, source) === due || relativeDay(quote, source) === due) return true;
  const tokens = value => " " + passage(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const words = tokens(quote);
  const names = [due, formatGameDateReadable(due, "D MMMM"), formatGameDateReadable(due, "MMMM D")];
  if (names.some(name => name && words.includes(tokens(name)))) return true;
  const locale = LANGUAGES.find(row => [row.code, row.name, row.native].some(key => passage(key) === passage(language)))?.code;
  if (!locale || locale === "en") return false;
  const { day, month, year } = parseGameDate(due);
  const value = new Date(0);
  value.setUTCFullYear(year, month - 1, day);
  const label = options => tokens(new Intl.DateTimeFormat(locale, { ...options, calendar: "gregory", timeZone: "UTC" }).format(value));
  if (words.includes(label({ day: "numeric", month: "long" }))) return true;
  const days = diffGameDays(source, due);
  return days > 0 && days < 7 && words.includes(label({ weekday: "long" }));
};
// A substring can cut off "Do not" or the question mark. Match a whole
// sentence or spoken line in the source, even when the only evidence the
// reader supplied was a copy of that instruction in the summary.
const unwrapped = value => value.replace(/^["«]+|[.!。！"»]+$/gu, "").trim();
const commitmentBy = (one, sentence, me, language) => {
  if (/[?？]/.test(sentence)) return false;
  if (language && !/^en(?:glish|[-_].*)?$/i.test(language)) return true;
  if (/\b(?:not|never|no longer|cannot|don't|can't|won't|unless|if)\b/.test(sentence)) return false;
  // The same object and a new date can describe what someone *else*
  // will do after the player missed the deadline. Their plans don't
  // put the player under a new obligation.
  const playerTask = /^(?:you|your)\b|\byou to\b/i.test(one.what);
  const actor = /\b(\p{L}+)(?:'ll| (?:will|shall|plans? to|intends? to|is going to))\b/u.exec(sentence)?.[1];
  const playerQuote = /\b(?:you (?:say|answer|reply|agree|promise|tell)|(?:say|answer|reply|promise) you)\b/u.test(sentence);
  if (playerTask && !me && !playerQuote && /\b(?:i|we)(?:'m|'re|'ve| (?:am|are|have|promise|agree|intend|plan))\b/u.test(sentence)
    && /^you (?:have |had )?(?:promised|agreed|committed|pledged|undertook)\b/iu.test(one.what)) return false;
  return !playerTask || !actor || actor === "you" || ((me || playerQuote) && (actor === "i" || actor === "we")) || /\byou until\b/.test(sentence);
};
const verifiedChange = (one, words, unread, due, language, summary = "") => {
  const quote = passage(words);
  const recap = passage(summary);
  if (!quote && !recap) return false;
  const calendar = wordsOf([due && dayName(due), dayName(one.pastDue || one.due)].join(" "));
  const task = wordsOf(one.what).filter(word => !calendar.includes(word));
  const related = part => wordsOf(part).some(word => task.includes(word));
  return spoken(unread).some(line => {
    if (!line.date || compareGameDates(line.date, one.pastDue || one.due) < 0) return false;
    if (!due) return !/[?？]/.test(quote) && related(quote) && line.body.includes(quote);
    return line.body.split(/(?<=[.!?。！？]["»]?)\s+/u).some(sentence => {
      if (!commitmentBy(one, sentence, line.me, language)) return false;
      const speech = [...sentence.matchAll(/"([^"]+)"|«([^»]+)»/gu)].map(match => match[1] || match[2]);
      return [sentence, ...speech].map(unwrapped).some(part => part && (unwrapped(quote) === part || recap.includes(part))
        && related(part) && dateIn(part, line.date, due, language));
    });
  });
};

// Keep the speaker's date. A generated summary cannot supply evidence for
// its own deadline, and a question cannot become a promise by dropping '?'.
const freshSource = (said, records, source, player, language) => {
  if (![OPEN, UNSETTLED, DEBT].includes(said.status)) return null;
  const quote = unwrapped(passage(said.evidence));
  if (!quote) return null;
  const found = records.findLast(line => (!source || line.date === source) && line.body.split(/(?<=[.!?。！？]["»]?)\s+/u)
    .some(sentence => sentence.includes(quote) && (said.status === UNSETTLED || commitmentBy(said, sentence, line.me, language))));
  if (!found?.after) return found;
  // A pre-intervention promise is insufficient when that very matter
  // came up again. A separate, untouched promise keeps its original day.
  const incidental = new Set(wordsOf([player, said.who, said.day, "tomorrow today tonight morning evening"].join(" ")));
  const topic = wordsOf(said.what).filter(word => !incidental.has(word));
  const later = found.after.filter(line => wordsOf(line.body).some(word => topic.includes(word)));
  if (!later.length) return found;
  const outcome = unwrapped(passage(said.after));
  return outcome && later.some(line => line.body.includes(outcome)) ? found : null;
};
const statedDay = (quote, on, proposed, language) => {
  const relative = deadlineOf(quote, on) || relativeDay(quote, on);
  if (relative || !proposed) return relative;
  const days = diffGameDays(on, proposed);
  const weekday = dayName(proposed).split(" ")[0].toLowerCase();
  const named = days > 0 && days < 7 && quote.split(/[^\p{L}]+/u).includes(weekday);
  return named || dateIn(quote, on, proposed, language) ? proposed : "";
};
// A long skip can read an invitation for the first time weeks after it
// expired. Only a real debt may outlive that date on first reading. Debts
// already on the books are handled separately by verifiedChange.
const stillOpen = (said, quote, line, date, due, language) => {
  const earlier = line.date && date && compareGameDates(line.date, date) < 0;
  const english = !language || /^en(?:glish|[-_].*)?$/i.test(language);
  const debt = english ? /\b(?:owes?|debt|unpaid|repay(?:ment)?|pay (?:\w+ )?back|borrowed|lent|loaned|on loan|still outstanding)\b/.test(quote)
    : said.status === DEBT;
  if (debt) return true;
  if (said.status === DEBT) return false;
  if (due) return !date || compareGameDates(due, date) >= 0;
  if (!english) return true;
  if (earlier && /\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(quote + " " + passage(said.what))) return false;
  if (/\b(?:tomorrow|next (?:week|month|year|term|season)|every (?:day|week|month)|from now on)\b/.test(quote)) return true;
  if (/\b(?:stay|wait|stand|remain) (?:right )?(?:here|there|back|still|put|outside|inside)\b/.test(quote)) return false;
  // A pending page can stop in the middle of an action. The action
  // belongs there, even when the writer predicts trouble afterwards.
  if (said.status === UNSETTLED) {
    // "Next time!" gives neither an object nor a reason for a dispute.
    const incidental = wordsOf([said.who, "next time today tonight morning evening get take keep make give"].join(" "));
    const topic = wordsOf(said.what);
    const lasts = /\b(?:still|ongoing|unresolved|unknown|missing|lost|stolen|mystery|unsolved|unanswered|secret|invitation|invites?|please come|dispute|refuses?|promises?|agreed)\b/.test(quote);
    if ((line.pending || earlier) && !lasts) return false;
    // A note can say "please come" while the surrounding narration
    // identifies who sent the invitation and where it was found.
    return wordsOf(lasts ? line.body : quote).some(word => !incidental.includes(word) && topic.includes(word));
  }
  return true;
};
// The preset can name things the player hasn't encountered yet. Check
// compound proper names without teaching the reader those names or
// treating an ordinary word from the same list as a unique object.
const newItemCheck = (life, person, records) => {
  const phrase = value => " " + passage(value).replace(/'/gu, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
  const titles = list(life?.things).filter(name => /(?:^|\s)\p{Lu}\S*\s+.*\p{Lu}/u.test(name)).map(phrase);
  if (!titles.length) return () => false;
  const known = [...records.map(line => line.body), ...list(person.facts)
    .filter(one => visibleRecord(one) && ["owner", "name"].includes(one.kind)).map(one => publicText(one.of))].map(phrase);
  const unseen = titles.filter(name => !known.some(line => line.includes(name)));
  return (value, before) => unseen.some(name => phrase(value).includes(name) && !phrase(before).includes(name));
};
export const readThreads = (answer, person, { date = "", language = "", life } = {}) => {
  if (!answer || typeof answer !== "object") return null;
  const dates = new Map(daysFrom(date));
  const unread = unreadOf(person);
  const sources = sourceDays(unread);
  const threads = list(person.threads);
  const records = spoken(unread);
  const introducesItem = newItemCheck(life, person, records);
  // ("Tomorrow at four", kept as it was said, was tomorrow with every turn: a rival waited at his board for three weeks.)
  const named = (told, on) => told.replace(new RegExp(relativeWords, "gi"), (words, prep, count, at) => {
    const day = relativeDay(words, on);
    return day ? (prep || (at ? "on" : "On")) + " " + dayName(day) : words;
  }).replace(/\btonight\b/gi, `on the evening of ${dayName(on)}`);
  const toPlayer = (told, on = date) => named(toYou(told.replace(/\bthe player\b/gi, person.name), person), on);
  const old = Object.fromEntries(threads.flatMap((one, index) => {
    const said = answer[`open${index + 1}`];
    if (!said) return [];
    const past = expired(one, date);
    const over = said.now === NOW.over && (!past || verifiedChange(one, said.resolution, unread));
    const moved = said.now === NOW.moved;
    const proposed = moved ? dates.get(said.day) ?? "" : "";
    const due = proposed && past && !verifiedChange(one, said.renewal, unread, proposed, language, said.stands) ? "" : proposed;
    const stands = nothing(text(said.stands)) || introducesItem(said.stands, one.what) ? "" : toPlayer(whole(said.stands, 200));
    return [[one.id, { over, moved, stands, due }]];
  }));
  const fresh = [];
  const interacted = records.some(line => line.me);
  // (One that has just ended does not begin again, either.)
  for (let index = 1; index <= FRESH_ASKED && fresh.length < FRESH_MOST; index += 1) {
    const said = answer[`new${index}`];
    if (!said || nothing(text(said.what))) continue;
    let source = sources.includes(said.source) ? said.source : "";
    // A legacy reply to an uninterrupted page can still be read. Once the
    // player has intervened, the old account alone can no longer bind them.
    const check = interacted || said.status !== undefined || said.evidence !== undefined;
    const line = check && freshSource(said, records, source, person.name, language);
    if (check && !line) continue;
    if (line) source = line.date;
    const what = toPlayer(whole(said.what, 180), source || date);
    if (nothing(what) || introducesItem(what) || passingTask(what)) continue;
    const proposed = dates.get(said.day) || "";
    const who = nothing(`${text(said.who, 60)}            `) ? "" : text(said.who, 60);
    let due = (source && deadlineOf(what, source)) || proposed;
    if (check) {
      const booked = proposed && appointmentsOf(person).some(one => one.day === proposed
        && (!who || label(who) === label(one.who)) && label(said.evidence).includes(label(one.text)));
      const quote = passage(said.evidence);
      const when = statedDay(quote, source || date, proposed, language) || (booked ? proposed : "");
      if (!stillOpen(said, quote, line, date, when, language)) continue;
      due = said.status === UNSETTLED ? "" : when;
    }
    const next = { what, who, due, else: nothing(text(said.else)) || introducesItem(said.else) ? "" : toPlayer(whole(said.else, 220)) };
    if (next.due && !supportedAtAppointment(next, person, unread, language)) continue;
    // (What it says of one that is there already belongs to that one.)
    const there = threads.find((one) => isSame({ ...one, due: old[one.id]?.due || one.due }, next));
    if (there && old[there.id]?.moved && !expired(there, date)) Object.assign(old[there.id], { ...(there.else ? {} : { else: next.else }), due: old[there.id].due || next.due });
    if (!there && !fresh.some((one) => isSame(one, next))) fresh.push(next);
  }
  return { old, fresh };
};

// An appointment already has its own plan and outcome. A second copy in
// the list of unfinished business could be judged missed on the same day
// that the person attended. Keep additional tasks at that appointment.
const label = value => text(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const attending = new Set([
  "a an the your you have has with are is to at in on for of be will must",
  "attend attending meet meeting join scheduled agreed planned arranged booked confirmed expects expected",
].join(" ").split(" "));
// The schedule is context, not evidence that the player promised anything
// else. For a new task at a booked meeting, look for both the occasion and
// a detail of the extra task in what was actually said. Existing tasks
// survive even when their source has scrolled out of the recent pages.
const appointmentsOf = person => list(person.agreed).filter(one => visibleRecord(one) && one.day && !one.broken && label(one.text));
function supportedAtAppointment(next, person, unread, language) {
  const same = appointmentsOf(person).filter(one => one.day === next.due &&
    (one.who && label(one.who) === label(next.who) || !next.who && label(next.what).includes(label(one.text))));
  if (!same.length) return true;
  const context = new Set(wordsOf([next.who, dayName(next.due), next.due, ...same.map(one => one.text), ...attending].join(" ")));
  const task = wordsOf(next.what).filter(word => !context.has(word));
  return task.length > 0 && spoken(unread).some(line =>
    (same.some(one => label(line.body).includes(label(one.text))) || dateIn(line.body, line.date, next.due, language))
    && wordsOf(line.body).some(word => task.includes(word)));
}

export function separateAppointments(person) {
  const agreed = appointmentsOf(person);
  const lost = list(person.lost);
  if ((!agreed.length && !lost.length) || !person.threads?.length) return person;
  // As with appointments, an old request from a dead contact cannot bring
  // them back. Don't erase a later matter about them or another person's task.
  const retired = thread => visibleRecord(thread) && thread.who && lost.some(one =>
    label(one.name) === label(thread.who) && (!thread.opened || !one.date || compareGameDates(thread.opened, one.date) <= 0));
  const threads = person.threads.filter(thread => !retired(thread) && !agreed.some(one => {
    if (!thread.due || one.day !== thread.due || !visibleRecord(thread)) return false;
    const who = label(one.who);
    const words = " " + label(thread.what) + " ";
    if (thread.who && who && label(thread.who) !== who) return false;
    if (!thread.who && who && !words.includes(" " + who + " ")) return false;
    const activity = " " + label(one.text) + " ";
    if (!words.includes(activity)) return false;
    const context = new Set(label([who, dayName(one.day), one.day].join(" ")).split(" "));
    return words.replace(activity, " ").trim().split(" ").every(word => !word || context.has(word) || attending.has(word));
  }));
  return threads.length === person.threads.length ? person : { ...person, threads };
}

// ---- When its day has come --------------------------------------------------------------------------------

const DONE = "it has been seen to already, and is only given, shown or told on that day";
const PLANNED = "one of these plans is about it, and it is told with that plan";
const NOT = "nothing has been done for it";
const LET_BE = "there is nothing more to it";
// By the time a deadline is judged these exchanges have usually been
// marked read. Show what happened instead of just repeating the task.
const dueHistory = (person, due, date) => {
  const relevant = on => on && compareGameDates(on, date) <= 0 && due.some(one => !one.opened || compareGameDates(on, one.opened) >= 0);
  const pages = list(person.diary).filter(page => visibleRecord(page) && relevant(page.date)
    && (page.turned || list(page.lines).some(line => visibleRecord(line) && line.me)));
  const talks = list(person.people).filter(visibleRecord).flatMap(one =>
    list(one.talk).filter(line => visibleRecord(line) && relevant(line.date)).map(line => ({ ...line, who: one.name })));
  const records = [
    ...pages.slice(-3).map(page => ({ date: page.date, body: dayName(page.date) + "\n" + playedScene(page) })),
    ...talks.map(line => ({ date: line.date, body: talkLine(line, line.who) })),
  ].sort((a, b) => compareGameDates(a.date, b.date)).slice(-10);
  return records.length ? "[Recent visible actions and conversations]\n" + records.map(entry => entry.body).join("\n") : "";
};
// `plans`: what the player sets out to do in these days, judged.
export const buildDueRequest = (person, due, { plans = [], date = "", language = "" } = {}) => ({
  tool: { name: "submit_due", description: "Whether it was seen to.", schema: record(Object.fromEntries(due.map((_, index) => [`due${index + 1}`, record({
    by: words(4, 160, "What shows that it was seen to: something done before, or a plan, by its number. \"Nothing\" where there is no such thing."),
    is: pick([DONE, PLANNED, NOT, LET_BE], "What that makes of it. To mean to do something is not to do it."),
  })]))) },
  systemPrompt: [`You keep account, for a life game, of what is open in the life of ${person.name}, who is "you". It is ${dayName(date)}.`, outcomes,
    `Choose "${LET_BE}" for matters already completed, declined or merely advised. Use "${DONE}" only if a handoff or showing remains due on the day.`, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: [
    `[Whose day comes now]\n${due.map((one, index) => `${index + 1}. ${one.what}, by ${dayName(one.due)}.${one.stands ? ` So far: ${one.stands}` : ""}`).join("\n")}`,
    dueHistory(person, due, date),
    `[What ${person.name} sets out to do in these days]\n${plans.map((plan, index) => `${index + 1}. ${text(plan.text, 200)}`).join("\n") || "Nothing of their own."}`,
    "Was each of them seen to?",
  ].filter(Boolean).join("\n\n"),
});
// A missing or malformed verdict is not a missed obligation. Entries
// omitted here retain their deadline and can be judged on the next turn.
const dueState = new Map([[DONE, "done"], [PLANNED, "planned"], [LET_BE, "over"], [NOT, "not"]]);
export const readDue = (answer, due) => due.flatMap((one, index) => {
  const is = dueState.get(answer?.[`due${index + 1}`]?.is);
  return is ? [{ ...one, is }] : [];
});

// The pages they ask for, as what is certain in these days (personChain.js beatsOf). `due`: readDue. `quiet`: one that nobody has spoken of
// for weeks, or null, and the day it comes up.
// (Over a light bulb not paid for, a landlord put them out of the flat.)
export const threadBeats = (person, { due = [], quiet = null, on = "", life, storyNow } = {}) => {
  const beats = [];
  for (const one of quiet ? [...due, quiet] : due) {
    const date = one === quiet ? on : one.on;
    const reach = threadReach(person, one, { date, life, storyNow });
    if (reach === "unreachable" || (one === quiet && reach === "wait")) continue;
    const note = reach === "near" ? "" : remoteNote(one.who);
    let told;
    if (one === quiet) {
      told = `Something comes up again of which nobody has spoken for weeks: ${one.what}${one.stands ? ` Last known: ${one.stands}` : ""} Show a present consequence or resolution that fits what has happened since. Never replay the old scene.`;
    } else if (one.is === "done") {
      told = `This is the day for something that was open: ${one.what} You have seen to it${one.stands ? ` (${one.stands})` : ""}, and now it comes to pass.`;
    } else if (one.is === "not" && one.else) {
      told = `The day has come and gone for something that was open: ${one.what} You have not done it. So this happens now: ${one.else} It is as big as the thing itself and no bigger: over something small nobody weeps or breaks with you, and it can be told with a wink.`;
    } else continue;
    beats.push({ id: `t${one === quiet ? due.length : beats.length}`, date, told: told + note });
  }
  return beats.sort((a, b) => compareGameDates(a.date, b.date));
};

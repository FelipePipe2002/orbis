/*! Open Historia — what is settled in a person's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personFacts.test.js
//
// The list of what is so (runtime/facts.js), held against the last pages. (What code sees
// of a page by itself: personSlips.js.)
import { asAgreed, factText, sameFact } from "../../runtime/facts.js";
import { isGameDate } from "../../runtime/gameDates.js";
import { pageTold, splitWords } from "../../runtime/person.js";
import { publicText, visibleRecord } from "../../runtime/recordVisibility.js";
import { toYou } from "./personChain.js";
import { confirmedChanges, injuryMatches } from "./factChanges.js";
import { reviewHandoffs } from "./itemHandoffs.js";
import { wordsOf } from "./personThreads.js";
import { COMPACT_FORM, dayName, inLanguage, pick, record, text, whole, words } from "./personRequest.js";

export const PERSON_FACTS_TASK = "personFacts";
const NOBODY = "nobody";
const list = (value) => (Array.isArray(value) ? value : []);
const THINGS_ASKED = 5;
const LIVES_ASKED = 2;
const NOW = Object.freeze({ so: "it is still so", other: "it is otherwise now", gone: "it is used up, over, or matters to nobody any more" });
const nothing = (said) => /^\W*(?:nothing|none|nobody|no thing|n\/a|no more|no change)\b/i.test(said) || !said.trim();
const LASTS = "still worth knowing next month";
const ownership = ["bought or won", "permanent gift", "known owner", "loan to be returned"];
const duration = pick(["passing or empty", LASTS], "Holding an item in one's hand, poses, moods, ordinary bodily states and current activities pass. Only record lasting changes.");

// Talks have no diary page. Keep the two sides on each line so an “I”
// cannot quietly turn into the player when the other person said it.
export const factTalks = (person, date) => [...person.people, ...list(person.archive)].flatMap((other) => {
  const lines = other.talk.filter((line) => line.date === date);
  return lines.some((line) => line.me) ? lines.map((line) => ({
    speaker: line.me ? person.name : other.name, listener: line.me ? other.name : person.name, text: line.text, date,
    ...(line.declined ? { declined: true } : {}),
  })) : [];
}).slice(-32);
const speakerAt = (talks) => talks.map((line, i) => `T${i + 1} (${line.speaker} to ${line.listener})`);
const narrative = "on the pages";
const lasting = (one) => one?.duration === undefined || one.duration === LASTS;

// The same sentence that prompted a refusal once became the player's
// promise to do the favour they were asking for. Require evidence from
// the person undertaking it. Check the whole sentence, so a question
// cannot become an undertaking by quoting only a few words of it.
const quoteText = (value) => text(value, 2600).normalize("NFKC").replace(/’/g, "'").toLowerCase();
// A short speech tag can interrupt one sentence. For an item's evidence
// accept that continuous spoken sentence as well as the literal passage.
// Leave questions and complete sentences (often different speakers) apart.
const speechOf = value => value.replace(/([,，])(?:”|")\s+[\p{L}\p{M} '’-]{1,48}[,，]\s+(?:“|")/gu, "$1 ");
const inEnglish = language => !language || /^en(?:glish|[-_].*)?$/i.test(language);
// A quotation can be accurate and still describe only one moment. A
// command establishes no right of access. Returning a borrowed object
// changes its custody, without granting a new, ongoing permission.
const grantsAccess = quote => {
  if (/\b(?:(?:may|can|must|do|are) not|cannot|can't|never|(?:no|without) (?:permission|access)|just this once|this time only)\b/.test(quote)) return false;
  if (/\b(?:whenever|anytime|any time|as often as you like)\b/.test(quote)) return true;
  if (/\b(?:bring|hand|give|put) (?:it|them|this) back\b|\breturn (?:it|them|this) (?:by|before|after)\b|\bfor (?:an?|one|\d+) (?:minutes?|hours?)\b/.test(quote)) return false;
  if (/\b(?:have|get|take) (?:it|them) back\b/.test(quote)) return false;
  return /\b(?:may|can|permission|access to|access granted|allow(?:s|ed)?|permit(?:s|ted)?|grant(?:s|ed)?|authori[sz](?:e|es|ed)|welcome to|free to|go ahead|yours to)\b/.test(quote);
};
const momentaryHandling = quote => {
  if (/\b(?:safekeeping|custody|in trust|on behalf of|entrusted|on loan|until|indefinitely|permanently|for \w+ (?:day|week|month|year|term|season)s?)\b/.test(quote)) return false;
  if (/\b(?:in|into) (?:your|my|his|her|their) pocket\b/.test(quote)) return true;
  return /\b(?:hold(?:s|ing)?|held|grip(?:s|ped|ping)?|clutch(?:es|ed|ing)?|pick(?:s|ed|ing)? up|in (?:my|your|his|her|their|the) (?:hand|palm|fist)s?|(?:slide[sd]?|slid|slips?|slipped|falls?|fell) (?:under|onto|off|across|behind)|(?:pull(?:s|ed)?|takes?|took|draws?|drew) [^.!?]* (?:from|out of) (?:my|your|his|her|their) (?:bag|pocket|case|satchel))\b/.test(quote);
};
// A finder or courier can handle an item without acquiring it. A transfer
// needs stronger evidence than the title of an item already owned.
const acquisition = /\b(?:buys?|bought|purchases?|purchased|wins?|won|inherits?|inherited|gifts?|gifted|gives?|gave|given|sells?|sold|awards?|awarded|to keep|transfers?|transferred|belongs?|owns?|owned|owner)\b/;
const ownerRecords = (person, pages, talks) => [
  ...pages.filter(visibleRecord).flatMap(page => {
    if (!page.lines?.length) return [{ text: page.text, listener: person.name }];
    const lines = page.lines.filter(visibleRecord);
    const others = new Set(lines.filter(line => !line.me && line.who).map(line => line.who));
    const listener = others.size === 1 ? [...others][0] : undefined;
    return [...lines.map(line => ({ text: line.says, speaker: line.me ? person.name : line.who,
      listener: line.me ? listener : person.name })), { text: page.turned, listener: person.name }];
  }),
  ...talks.filter(line => visibleRecord(line) && !line.declined).map(talk => ({ ...talk, talk })),
].flatMap(({ text, speaker, listener, talk }) => (speechOf(quoteText(publicText(text))).match(/[^.!?。！？]+[.!?。！？]*/gu) ?? [])
  .filter(body => !/[?？]/.test(body)).map(body => ({ body, speaker, listener, talk })));
const loan = /\b(?:lend(?:s|ing)?|lent|loans?|loaned|borrow(?:s|ing|ed)?|entrust(?:s|ed)?|on loan)\b/;
const hypothetical = /\b(?:would|might|could|will|shall|should|if|never|\w+n't|not|wants? to|tries? to|tried to|plans? to)\b/;
const namedOwner = (person, owner, clause, speaker, listener, atEnd = false) => {
  const source = plain(clause);
  if (!atEnd && /^ (?:you|your) /.test(source)) return listener;
  if (!atEnd && /^ (?:i|my|me) /.test(source)) return speaker;
  const contacts = [...list(person.people), ...list(person.archive)];
  const people = [...new Set([owner, person.name, speaker, listener, ...contacts.map(one => one.name)].filter(Boolean))];
  const matches = name => atEnd ? source.endsWith(plain(name)) : source.startsWith(plain(name));
  const full = people.filter(matches);
  if (full.length) return full.sort((a, b) => b.length - a.length)[0];
  const short = people.filter(name => name.split(" ").some(matches));
  return short.length === 1 ? short[0] : "";
};
const ownerSource = (person, records, item, evidence, owner, intent, language) => {
  const quote = quoteText(evidence);
  if (!quote || /[?？]/.test(quote)) return "";
  const names = wordsOf(item);
  // A quotation can replace the opening article of an introduction.
  const passage = quote.replace(/^(?:an?|the)\s+(?=\S+\s+\S+\s+\S+)/, "");
  for (const { body, speaker, listener } of records) {
    if (!body.includes(passage) || (names.length && !wordsOf(body).some(word => names.includes(word)))) continue;
    if (!inEnglish(language)) return owner;
    if (hypothetical.test(body)) continue;
    const party = clause => namedOwner(person, owner, clause, speaker, listener);
    if (intent === "permanent gift") {
      // The person saying "I've brought you a book" is the giver.
      // In a private exchange the two parties are unambiguous.
      if (loan.test(body) || /\b(?:back|until|for now)\b/.test(body)) continue;
      if (speaker && listener && /\bi(?:'ve| have)? brought you\b/.test(quote)) return listener;
      if (!/\b(?:gift(?:ed|s)?|present|donat(?:ed|es?)|(?:yours|for you) to keep|gives?|gave|given|awarded)\b/.test(quote)) continue;
      const handoff = quote.split(/\b(?:gives?|gave|gifted|awarded)\b/);
      if (handoff.length === 2) {
        const recipient = party(handoff[1].split(/\bto\b/).at(-1));
        if (recipient) return recipient;
        if (party(handoff[0]) === owner) continue;
      }
    } else if (intent === "loan to be returned") {
      if (!loan.test(quote) || /\b(?:may|can|permission to) borrow\b/.test(body)) continue;
      if (/\bborrow(?:s|ed|ing)?\b/.test(quote)) {
        // "The wrench you borrowed" identifies the tool, not a new
        // loan or evidence that the old loan is still outstanding.
        if (/\S+\s+(?:you|i|we|they|he|she) borrowed\b/.test(quote)) continue;
        const lender = quote.split(/\bfrom\b/)[1];
        if (lender ? party(lender) !== owner : party(quote) === owner) continue;
      } else if (party(quote) && party(quote) !== owner) continue;
    } else if (intent === "known owner") {
      if (momentaryHandling(quote) && !acquisition.test(quote)) continue;
      // A shared surname alone is insufficient to choose one of the
      // people bearing it. Avoid treating "it's" as a person's name.
      const possessive = quote.match(/^(.*?)\b([\p{L}-]+)'s\s+/u);
      if (possessive && !/^(?:it|that|here|there|what|he|she)$/.test(possessive[2])
        && namedOwner(person, owner, possessive[1] + possessive[2], speaker, listener, true) !== owner) continue;
      if (/\byours?\b/.test(quote)) {
        if (listener !== owner) continue;
      } else if (/\b(?:my|mine)\b/.test(quote)) {
        if (speaker && speaker !== owner) continue;
      } else if (!acquisition.test(quote) && !/'s\b|\b(?:his|hers?|theirs?|ours?)\b/.test(quote)) continue;
    } else if (!acquisition.test(quote) || party(quote) && party(quote) !== owner) continue;
    return owner;
  }
  return "";
};
const committed = /\b(?:i|we)(?:'ll| (?:will|shall)| (?:promise|swear|undertake|pledge|agree)(?: you)? to)\s+/;
const narrated = /\b(?:(?:promise[sd]|agreed|agrees|undertook|you promise) to|you (?:say|said) you(?:'ll| will))\s+/;
const declined = /\b(?:will not|shall not|won't|can't|cannot|don't|do not|never|refus(?:e|ed|es)|declin(?:e|ed|es)|if|unless)\b/i;
// Sharing an object does not establish an action. If somebody says
// "I'll ask the porter to lend a cart", the speaker promises to ask.
// Lending the cart is the porter's decision. Keep a following request
// out of the undertaking even when both occur in a single sentence.
const undertakes = (sentence, verb, quote, inTalk) => {
  if (!verb || declined.test(sentence)) return false;
  return sentence.split(/[,;:—]|\b(?:but|please)\b/).some((clause) => {
    const commitment = committed.exec(clause) ?? (!inTalk && narrated.exec(clause));
    if (!commitment) return false;
    const action = clause.slice(commitment.index + commitment[0].length).trim();
    return action.split(/\band\s+/).some((part) => {
      const first = part.replace(/^(?:also|still|personally|definitely|gladly|certainly)\s+/, "").match(/^\p{L}+/u)?.[0];
      return first === verb && (!quote || quote.includes(verb));
    });
  });
};
const promiseSource = (row, line, pages, language, player) => {
  if (line?.declined || (row.intent && row.intent !== "the speaker commits")) return null;
  const quote = quoteText(row.evidence);
  // Older readers supplied only a talk-line id. A narrative claim must
  // always identify its source in the actual pages being read.
  if (!quote && (!line || row.evidence !== undefined)) return null;
  const verb = quoteText(row.of).replace(/^to\s+/, "").match(/^\p{L}+/u)?.[0];
  const english = inEnglish(language);
  if (english && quote) {
    const action = quoteText(row.of);
    if (/^(?:to )?(?:be there|meet (?:on|in|at|by|outside|after|before)|visit .+ (?:tomorrow|tonight|today))\b/.test(action)) return null;
    // "I'll help you" doesn't establish a particular task or deadline.
    // Keep a promise with its object even if its time is in another field.
    const details = wordsOf(action).slice(1);
    if (details.length && !details.some(word => wordsOf(quote).includes(word))) return null;
  }
  const records = line ? [line] : pages.filter(visibleRecord).map((page) => ({ text: publicText(pageTold(page, 2400)), date: page.date }));
  return records.find((record) => quoteText(record.text).match(/[^.!?。！？]+[.!?。！？]*/gu)?.some((sentence) => {
    if ((quote && !sentence.includes(quote)) || /[?？]/.test(sentence)) return false;
    if (!english) return quote && row.intent === "the speaker commits";
    if (!line) {
      const act = narrated.exec(sentence);
      if (act) {
        const before = plain(sentence.slice(0, act.index)).trim().split(" ").at(-1);
        const by = quoteText(row.by);
        if (/^you /.test(act[0]) || before === "you") {
          if (by !== quoteText(player)) return false;
        } else if (before && !["i", "we", "he", "she", "they"].includes(before) && !plain(by).includes(plain(before))) return false;
      }
    }
    return undertakes(sentence, verb, quote, Boolean(line));
  }));
};

// Those the last pages may have changed: the thing or the one it is about is named in them. (Asked of all each time, it was a page of "still so".)
export const factsTouched = (person, pages) => {
  const told = new Set(wordsOf(pages.map((page) => `${page.title} ${pageTold(page, 2400)}`).join(" ")));
  return list(person.facts).filter((one) => {
    const of = wordsOf(one.of);
    const hits = of.filter(word => told.has(word));
    // A withdrawal may name the resource alone, without the original
    // verb. This only asks for a check, it never withdraws access itself.
    if (one.kind === "permission" && hits.some(word => word.length > 3)) return true;
    return of.length > 0 && hits.length >= Math.min(2, of.length);
  });
};
// `pages`: what was lived since. `only`: "old" or "new", as with the threads (personThreads.js). (Asked for "what is settled", in sentences, it
// gave only promises and appointments. Keep the facts behind them distinct from what the calendar has to do.)
// Local models read old facts and identify new ones in separate calls.
// The latter still needs to recognise a permission that simply continues.
const previousGrants = touched => {
  const known = touched.filter(one => one.kind === "permission");
  if (!known.length) return "";
  return "[Access already recorded. Do not repeat unchanged permissions. For a renewal use the same action and parties.]\n"
    + known.map(factText).join("\n") + "\n\n";
};
export const buildFactsRequest = (person, pages, { touched = [], date = "", language = "", only = "", talks = [] } = {}) => ({
  tool: { name: "submit_facts", description: "What is so after these pages.", schema: record({
    ...(only === "new" ? {} : Object.fromEntries(touched.map((one, index) => [`fact${index + 1}`, record({
      did: words(4, 160, `Quote the words from a page or the player's speech that establish a change to this: ${factText(asAgreed(person, one))}. Include the subject and the new state. "Nothing" if unchanged.`),
      now: pick(Object.values(NOW), "What that makes of it."),
      ...(one.kind === "permission" ? {
        access: pick(["unchanged", "withdrawn"], "Only withdrawn when the pages explicitly end this exact permission. Other grants stay separate."),
      } : {}),
      ...(one.kind === "owner" ? {
        owner: words(0, 60, "Full name of the owner now. A loan changes possession only. Empty if ownership is unclear."),
        borrower: words(0, 60, "Who still has it on loan at the end. Empty after a return or if unknown."),
      } : {}),
      is: words(4, 150, "What still holds at the end. Keep lasting custody, storage or damage. Omit temporary locations and poses."),
    })]))),
    ...(only === "old" ? {} : {
      lasting: { type: "array", minItems: 0, maxItems: 5, description: "New or changed names, promises and permissions only. Skip calendar entries, ordinary payments and passing states. Put belongings in the thing fields.", items: record({
        kind: pick(["name", "promise", "permission"], "Permission means lasting access explicitly granted, still valid at the end. Mark a withdrawn permission as over in its old record."),
        source: pick([narrative, ...speakerAt(talks)], "Where established. For a promise in a talk, choose the line where the speaker personally commits."),
        intent: pick(["other", "request, refusal or invitation", "the speaker commits", "permission granted"], "Classify the evidence. A command, advice or one-time leave is other. Permission must grant access beyond this scene."),
        evidence: words(0, 180, "Copy the exact clause giving the new name, making the commitment or granting access. Include who acted. A named possession or change of owner is not a naming event."),
        by: words(0, 60, "Who gave the name, made the promise or granted access? Use their full name."),
        to: words(0, 60, "Who received permission or the promise, or shares the name? Full name or empty."),
        of: words(1, 70, "The exact name given to an object, group or place, the promised action beginning with the speaker's verb, or the permitted action starting with a verb including its limits. No private notes."),
        is: words(1, 160, "What bears the name, when the promise is due or where permission was granted. Use full names. Leave out temporary details."),
      }) },
      ...Object.fromEntries(Array.from({ length: THINGS_ASKED }, (_, index) => [`thing${index + 1}`, record({
        thing: words(3, 60, `${index ? "Another lasting object" : "First, a durable item " + person.name + " bought, won, received or lent"}. A particular item somebody could speak of next month. Item alone, two to six words, no person's name. "Nothing" if none. Skip coins, food eaten and paper of the day.`),
        duration,
        intent: pick(["possession only", ...ownership], "How was ownership established? A later loan leaves this unchanged. Possession only if unknown."),
        evidence: words(0, 150, "Quote one clause naming the item and establishing purchase, prize, gift, ownership or loan. For possession only, quote the lasting change itself, e.g. damage or storage. No speaker label."),
        owner: words(0, 60, "Who bought, won or owns it? For an item due back give the lender. Full name or empty."),
        borrower: words(0, 60, "Who has it on loan and still owes it back? Full name or empty."),
        is: words(4, 150, "At the end of the LAST page, who keeps it and in what lasting condition? Omit temporary locations."),
      })])),
      ...Object.fromEntries(Array.from({ length: LIVES_ASKED }, (_, index) => [`life${index + 1}`, record({
        who: pick([NOBODY, ...person.people.filter((one) => !one.animal).map((one) => one.name), person.name], "Of whom something is so since these pages that was not so before, and that will last: an illness, a debt and to whom, work or a home that is lost or found, a falling out, something they have found out. Mostly nobody."),
        duration, evidence: words(0, 180, "Copy one exact clause showing the lasting personal change and who experienced it. Empty for nobody."),
        is: words(4, 150, "What is so of them now, using the words from that clause. No plans, promises, permissions, possessions or moods. Those facts belong only in their own fields."),
      })])),
    }),
  }) },
  systemPrompt: [`You keep the facts of a life game, so that nobody tells them wrongly later. In narration "you" is ${person.name}. In dialogue "I" is the speaker and "you" the listener. Write full names, including ${person.name}, instead of pronouns. Never turn a request, refusal, declined invitation or passing state into a fact. Appointments already have a calendar. Leave them out of promises. It is ${dayName(date)}.`,
    "Follow each item from the first page to the last. Use one thing field per item. If A buys it and B takes it away to return later, owner = A, borrower = B. Quote the purchase. Once returned, owner = A, borrower is empty. A handoff alone never changes ownership.",
    "For a gift, name the recipient as owner, never the giver. A loan needs evidence of lending or a duty to return it. A handoff during an exercise is temporary. When an item is lost, its owner stays the same. When someone recovers, end only the matching injury. Prefer the latest confirmed result to an older description.",
    "Finding or carrying an item proves neither ownership nor a loan. In dialogue 'your' refers to the listener, 'my' to the speaker. If ownership is unclear choose possession only and use the original words for a lasting change. Picking up or holding an item is passing. Skip momentary positions and one-off permission to collect an item.",
    person.people.length ? `[The people]\n${person.people.map((one) => `- ${one.name}, ${one.is}`).join("\n")}` : "", COMPACT_FORM, inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: (only === "new" ? previousGrants(touched) : touched.length ? `[So it was]\n${touched.map((one, index) => `${index + 1}. ${factText(asAgreed(person, one))}`).join("\n")}\n\n` : "")
    + (talks.length ? `[Talk before these pages]\n${speakerAt(talks).map((label, i) => `${label}: ${talks[i].text}${talks[i].declined ? " [Declined or undecided. No promise.]" : ""}`).join("\n")}\n\n` : "")
    + `[What was lived since]\n${pages.map((page) => `${dayName(page.date)}. ${page.title}\n${pageTold(page, 2400)}`).join("\n\n")}\n\n`
    + (only === "old" ? "How is each of these now?" : "What names, promises, permissions, ownership and lasting changes have been established?"),
});
// An item first described as a package can be called by its real name
// after it is opened. Only resolve such a return within the original page,
// when the player offers it and the owner actually takes it in narration.
const sceneLoan = (person, entry, said, prose) => {
  if (!visibleRecord(entry) || !entry.id || !isGameDate(entry.date) || !list(entry.lines).every(visibleRecord)) return null;
  const intro = plain(publicText(entry.text || entry.lines?.[0]?.says));
  const title = plain(publicText(entry.title));
  const loans = list(person.facts).filter(one => visibleRecord(one) && one.kind === "owner" && one.by && one.to === person.name
    && (one.origin ? one.origin.page === entry.id && one.origin.date === entry.date
      : one.since === entry.date && (intro.includes(plain(one.of))
        || title.includes(plain(one.of)) && wordsOf(one.of).some(word => wordsOf(intro).includes(word)))));
  if (loans.length !== 1) return null;
  const [loan] = loans;
  const names = [quoteText(loan.by)];
  const first = names[0].split(" ")[0];
  if (![person, ...list(person.people), ...list(person.archive)].some(one => one.name !== loan.by && quoteText(one.name).split(" ")[0] === first)) names.push(first);
  const offers = splitWords(said).filter(part => part.kind !== "note").flatMap(part => quoteText(publicText(part.text)).match(/[^.!?]+[.!?]*/gu) ?? [])
    .map(line => line.trim()).filter(line => !declined.test(line) && !line.includes("?")
      && /^(?:i (?:.*?\b(?:and|then) )?)?(?:offer|return|hand|pass|give)\b/.test(line));
  if (!offers.length) return null;
  const accepted = (publicText(prose).match(/[^.!?。！？]+[.!?。！？]*/gu) ?? []).map(s => s.trim()).flatMap(line => {
    const body = quoteText(line);
    const owner = names.find(name => body.startsWith(name + " "));
    if (!owner || declined.test(body) || /[?？]/.test(body)) return [];
    const take = /^(?:takes?|took|accepts?|accepted|receives?|received) (?:back )?(?:(?:the|his|her|their) )?([\p{L}'-]+(?: [\p{L}'-]+){0,4}?)(?= back\b| from you\b| from your\b|[,.!]|$)/u.exec(body.slice(owner.length + 1));
    if (!take) return [];
    const item = take[1];
    const pronoun = /^(?:it|them)$/.test(item);
    if (!pronoun && !intro.includes(plain(item))) return [];
    const offered = offers.some(line => wordsOf(loan.of).some(word => wordsOf(line).includes(word))
      || (!pronoun && plain(line).includes(plain(item))) || /^(?:i )?(?:offer|return|hand|pass|give) (?:it|them)\b/.test(line));
    return offered ? [{ loan, item, intro, did: text(line.split(",")[0], 150) }] : [];
  });
  return accepted.length === 1 ? accepted[0] : null;
};

// Stepping into an existing page can move an object before the next days
// are written. Ask about just the items mentioned in this exchange, in
// the existing scene verdict. Only the accepted exchange can change them.
export const sceneItems = (person, said, play, request, entry) => {
  const names = new Set([person.name, "You", ...list(person.people).map(one => one.name)]);
  const prose = [play.comes, play.stand].filter(Boolean).join(" ");
  const sentences = [...new Set(prose.match(/[^.!?。！？]+[.!?。！？]*/gu)?.map(s => s.trim()))]
    .filter(s => s.length <= 150 && !/[?？]/.test(s));
  const choices = fact => {
    const subject = wordsOf(fact.of);
    return sentences.filter(s => wordsOf(s).some(word => subject.includes(word)));
  };
  const receipt = sceneLoan(person, entry, said, prose);
  const direct = factsTouched(person, [{ text: [said, prose].join(" ") }]).filter(one =>
    visibleRecord(one) && one !== receipt?.loan && (one.kind === "owner" || (!one.kind && !names.has(one.of) && choices(one).length)));
  const touched = (receipt ? [...direct, receipt.loan] : direct).slice(-3);
  if (!touched.length) return { request, touched };
  const items = buildFactsRequest(person, [], { touched, only: "old" }).tool.schema;
  // "Still so" proved ambiguous: the object still existed but was no
  // longer in hand. For ordinary items ask just for the supported change.
  touched.forEach((fact, index) => {
    const key = "fact" + (index + 1);
    if (fact === receipt?.loan) {
      items.properties[key] = record({ returned: pick(["Nothing", receipt.did], `Did ${fact.by} take back the very same ${fact.of} lent to ${fact.to} on this page, possibly under another name? Nothing for a different item, an offer alone or any doubt.`) });
      return;
    }
    if (fact.kind) return;
    items.properties[key] = record({ did: pick(["Nothing", ...choices(fact)], `Previously: ${factText(fact)}. Which sentence confirms a change to this item? Nothing for an attempt, a proposal, or no change.`) });
  });
  const schema = record({ ...request.tool.schema.properties, items });
  return { request: { ...request, tool: { ...request.tool, schema } }, touched };
};

export const changedItems = (answer, person, entry, said, lines, touched, language) => {
  if (!answer || (!touched.length && !answer.changed)) return null;
  const page = { id: entry.id, date: entry.date, lines: [{ me: true, says: said }, ...lines] };
  const outcomes = list(lines).filter(line => visibleRecord(line) && !line.who && !line.me);
  const changes = {};
  touched.forEach((fact, index) => {
    const key = "fact" + (index + 1);
    const one = answer.items?.[key];
    if (!one || nothing(text(one.did))) return;
    if (fact.kind) changes[key] = one;
    else if (outcomes.some(line => plain(line.says).includes(plain(one.did)))) {
      changes[key] = { did: one.did, now: NOW.other, is: one.did };
    }
  });
  const found = readFacts(changes, person, { touched, pages: [page], language, scene: true });
  const receipt = sceneLoan(person, entry, said, outcomes.map(line => line.says).join(" "));
  if (receipt) {
    const { loan, item, intro, did } = receipt;
    const index = touched.findIndex(one => one.id === loan.id);
    const verdict = index >= 0 && answer.items?.["fact" + (index + 1)]?.returned;
    // Older scene reviews had only the summary. Require the same action,
    // object and both parties there as well as in the accepted exchange.
    const summary = plain(publicText(answer.changed)).trim();
    const start = plain(person.name).trim() + " returns ";
    const end = " to " + plain(loan.by).trim();
    const alias = summary.slice(start.length, -end.length).replace(/^the /, "");
    const old = !answer.items && summary.startsWith(start) && summary.endsWith(end)
      && intro.includes(plain(alias)) && (alias === item || alias.endsWith(" " + item) || /^(?:it|them)$/.test(item));
    if (verdict === did || old) found.old[loan.id] = { by: loan.by, to: "", is: did, origin: { page: entry.id, date: entry.date } };
  }
  return found && Object.keys(found.old).length ? { old: found.old, fresh: [] } : null;
};

// Find the source ourselves. Never accept a guessed listener, a title,
// an instruction to the writer, or a reply inventing its own correction.
const sourcesFor = (person, pages, talks) => {
  const records = [];
  const spoken = words => splitWords(words).filter(part => part.kind !== "note").map(part => part.text);
  for (const page of pages) {
    if (!page.id || !isGameDate(page.date) || !visibleRecord(page) || !list(page.lines).every(visibleRecord)) continue;
    const lines = page.lines?.length ? page.lines.flatMap(line => line.me ? spoken(line.says) : line.who ? [] : [line.says]) : [page.text];
    records.push({ origin: { page: page.id, date: page.date }, lines: [...lines, page.turned].filter(Boolean) });
  }
  const contacts = [...list(person.people), ...list(person.archive)];
  for (const line of talks) {
    if (!isGameDate(line.date) || line.speaker !== person.name || line.declined || !visibleRecord(line)) continue;
    const other = contacts.find(entry => entry.name === line.listener && visibleRecord(entry));
    if (!other?.talk?.some(entry => entry.me && entry.date === line.date && entry.text === line.text && visibleRecord(entry))) continue;
    records.push({ origin: { contact: other.name, date: line.date }, lines: spoken(line.text) });
  }
  // The key and a well may be in two unrelated sentences on one page.
  // Do not use the second sentence to prove a change in the first.
  return records.map(record => ({ ...record, lines: record.lines.flatMap(line =>
    (quoteText(line).match(/[^.!?。！？]+[.!?。！？]*/gu) ?? []).filter(sentence => !/[?？]/.test(sentence))) }));
};

const plain = value => " " + quoteText(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
// A possession has a name already. A new name needs the actual words
// giving it, not a remark about who owns the object or happens to hold it.
const namedIn = (row, line, records, language) => {
  const quote = plain(row.evidence);
  if (line?.declined || !quote.trim() || /[?？]/.test(row.evidence) || !quote.includes(plain(row.of))) return false;
  if (inEnglish(language) && !/\b(?:nam(?:e|es|ed|ing)|call(?:s|ed|ing)?|dub(?:s|bed|bing)?|christen(?:s|ed|ing)?|nickname[ds]?|known as|goes by)\b/.test(quote)) return false;
  return records.some(({ body, talk }) => talk === line && plain(body).includes(quote));
};
// An unchecked personal note could bring back a promise that the speaker
// never made, or an ownership claim that failed its own evidence check.
const personalChange = (one, person, records, language) => {
  const quote = plain(one.evidence ?? one.is);
  if (!quote.trim() || /[?？]/.test(one.evidence ?? one.is)) return false;
  const english = inEnglish(language);
  if (english && /\b(?:promis(?:e[ds]?|ing)|pledge[ds]?|will|shall|agrees? to|permission|owns?|owned|belongs? to|borrow(?:s|ed)?)\b/i.test(one.is)) return false;
  const first = quoteText(one.who).split(" ")[0];
  const shared = [person, ...person.people].some(other => other.name !== one.who && quoteText(other.name).split(" ")[0] === first);
  const named = quote.includes(plain(one.who)) || !shared && quote.includes(plain(first));
  const said = wordsOf(quote);
  const names = wordsOf(one.who);
  const claim = wordsOf(one.is).filter(word => !names.includes(word));
  if (!claim.length || !claim.every(word => said.includes(word))) return false;
  return records.some(({ body, speaker, listener }) => plain(body).includes(quote)
    && (!english || injuryMatches(person, one.who, { body, speaker, listener })) && (named
    || speaker === one.who && (!english || /\b(?:i|my)\b/.test(quote))
    || listener === one.who && (!english || /\b(?:you|your)\b/.test(quote))));
};
const sourceOf = (records, fact, change, evidence, player) => {
  const quote = plain(evidence || change.is);
  if (!quote.trim() || /[?？]/.test(evidence || change.is)) return null;
  const subject = wordsOf(fact.of.replace(/^.*['’]s\s+/u, ""));
  const state = wordsOf(change.is || "");
  const parties = ["by", "to"].filter(key => change[key] && change[key] !== fact[key] && change[key] !== player);
  const hits = records.filter(record => record.lines.some(line => {
    if (!plain(line).includes(quote)) return false;
    if (parties.some(key => !plain(line).includes(plain(change[key])))) return false;
    const words = wordsOf(line);
    return subject.some(word => words.includes(word)) && state.every(word => words.includes(word));
  }));
  return hits.length === 1 ? hits[0].origin : null;
};

export const readFacts = (answer, person, { touched = [], talks = [], pages = [], language = "", scene = false } = {}) => {
  if (!answer || typeof answer !== "object") return null;
  const toPlayer = (told) => toYou(told.replace(/\bthe player\b/gi, person.name), person);
  const sources = sourcesFor(person, pages, talks);
  const records = ownerRecords(person, pages, talks);
  const linked = pages.some(page => page.id) || talks.some(line => line.date);
  const old = {};
  const change = (one, update, evidence) => {
    const origin = sourceOf(sources, one, update, evidence, person.name);
    // Older readers did not supply page IDs or dates. Their updates
    // remain usable as facts, without granting new knowledge in a talk.
    if (!linked || origin) old[one.id] = origin ? { ...update, origin } : update;
  };
  touched.forEach((one, index) => {
    const said = answer[`fact${index + 1}`];
    if (!said) return;
    if (linked && one.kind === "owner" && inEnglish(language)) {
      // "Sold the bike" alone can be a clipped denial or an offer.
      const quote = plain(said.did || said.is);
      if (!quote.trim() || !records.some(({ body }) => plain(body).includes(quote) && !hypothetical.test(body))) return;
    }
    if ((one.kind === "permission" && said.access === "withdrawn") || said.now === NOW.gone) {
      // A lost item still has an owner. A passing handoff, a denial or
      // an offer to sell cannot silently erase the record of title.
      if (linked && one.kind === "owner" && inEnglish(language)
        && !/\b(?:destroyed|consumed|burnt up|used up|sold|discarded|thrown away)\b/.test(quoteText(said.did))) return;
      return change(one, { gone: true }, said.did);
    }
    if (said.now !== NOW.other) return;
    const is = one.kind ? whole(said?.is ?? "", 150) : toPlayer(whole(said?.is ?? "", 150));
    if (nothing(is) || /^unknown\b/i.test(is)) return;
    if (one.kind === "owner") {
      const by = text(said.owner, 60);
      // A free-text update alone can contradict the owner in the heading.
      if (nothing(by) || /^unknown\b/i.test(by)) return;
      if (linked && by !== one.by && inEnglish(language)
        && (!acquisition.test(quoteText(said.did)) || loan.test(quoteText(said.did)))) return;
      const borrower = text(said.borrower, 60);
      return change(one, { by, to: nothing(borrower) || borrower === by ? "" : borrower, is }, said.did);
    }
    change(one, { is }, said.did);
  });
  const fresh = [];
  const add = (of, is, detail = {}, evidence = "") => {
    if (nothing(of) || nothing(is) || /^(?:no change|unknown)/i.test(is)) return;
    const fact = { of, is, ...detail };
    if (asAgreed(person, fact) !== fact) return;
    const there = list(person.facts).find((one) => sameFact(one, fact));
    // A fresh mention by the borrower must not undo a recorded transfer.
    // The explicit "owner now" update above controls a change of title.
    if (there && fact.kind === "owner" && (old[there.id] || fact.by !== there.by)) return;
    if (there && fact.kind === "permission" && old[there.id]?.gone) return;
    if (there) change(there, { is, ...detail, ...(there.revoked ? { revoked: false } : {}) }, evidence);
    else {
      const origin = sourceOf(sources, fact, fact, evidence, person.name);
      if (origin) fact.origin = origin;
      // A direct commitment or grant has already been checked against
      // its two parties. Other unlocated notes grant nobody new knowledge.
      else if (linked && !["promise", "permission"].includes(fact.kind)) fact.origin = null;
      // The loan and the return can fall in the very same turn. A later
      // holder supersedes the earlier one without transferring ownership.
      const previous = fresh.findIndex(one => sameFact(one, fact));
      if (previous === -1) fresh.push(fact);
      else if (fact.kind === "owner" && fact.by === fresh[previous].by) fresh[previous] = fact;
    }
  };
  for (const row of list(answer.lasting)) {
    if (!["name", "promise", "owner", "permission"].includes(row?.kind)) continue;
    const line = talks[speakerAt(talks).indexOf(row.source)];
    if (row.source !== narrative && !line) continue;
    if (row.kind === "name") {
      if (list(person.facts).some(fact => fact.kind === "owner" && sameFact(fact, { kind: "owner", of: text(row.of, 70) }))) continue;
      if ((linked || row.evidence !== undefined) && !namedIn(row, line, records, language)) continue;
    }
    const promise = row.kind === "promise";
    const permission = row.kind === "permission";
    const title = row.kind === "owner" && ownership.includes(row.intent);
    if (row.kind === "owner" && row.intent && !title) continue;
    if (permission || title) {
      const quote = quoteText(row.evidence);
      if (line?.declined || !quote || /[?？]/.test(quote)) continue;
      if (permission && row.intent !== "permission granted") continue;
      if (permission && inEnglish(language) && (!grantsAccess(quote) || !records.some(record =>
        record.talk === line && record.body.includes(quote) && grantsAccess(record.body)))) continue;
      // A narrator's quotation can be attributed to the same character
      // in an earlier talk. For property only, check the pages too. A
      // permission still needs its exact speaker and listener.
      const onPage = () => pages.some(page => quoteText(pageTold(page, 2400)).includes(quote));
      if (line ? !quoteText(line.text).includes(quote) && !(title && onPage()) : !onPage()) continue;
    }
    const source = promise && promiseSource(row, line, pages, language, person.name);
    if (promise && !source) continue;
    const parties = (promise || permission) && line;
    // The giver of a prize is not its owner. Older responses only had by.
    const named = parties ? line.speaker : text(row.kind === "owner" ? row.owner ?? row.by : row.by, 60);
    const by = title ? ownerSource(person, records, row.of, row.evidence, named, row.intent, language) : named;
    const recipient = parties ? line.listener : text(row.to, 60);
    const back = row.kind === "owner" && (by === recipient || quoteText(row.is) === quoteText(by));
    const to = back ? "" : recipient;
    if (((promise || permission) && (nothing(to) || by === to)) || (row.kind !== "name" && nothing(by))) continue;
    // Store the action, not a second copy of the relationship. Otherwise
    // any mention of permission also reopens every unrelated grant.
    const of = text(row.of, 70);
    const action = permission ? of.replace(/^(?:permission\s+)?to\s+/i, "") : of;
    add(action, text(row.is, 160), { kind: row.kind, by, to, ...(source?.date ? { saidOn: source.date } : {}) }, row.evidence);
  }
  // Read an item's acquisition and whereabouts together. When both were
  // separate answers a full list of promises left no room for ownership,
  // and a second note often named the borrower as the owner.
  for (let index = 1; index <= THINGS_ASKED; index += 1) {
    const one = answer[`thing${index}`];
    if (!one || !lasting(one)) continue;
    const item = text(one.thing, 60);
    const is = text(one.is, 150);
    const by = text(one.owner, 60);
    if (ownership.includes(one.intent)) {
      // A rejected claim must not sneak back as an untyped location note.
      if (nothing(by)) continue;
      const owner = ownerSource(person, records, item, one.evidence, by, one.intent, language);
      if (!owner) continue;
      const borrower = text(one.borrower, 60);
      const to = nothing(borrower) || borrower === owner || one.intent === "permanent gift" ? "" : borrower;
      add(item, is, { kind: "owner", by: owner, to }, one.evidence);
      continue;
    }
    const state = toPlayer(whole(one.is ?? "", 150));
    // A person who picks something up on a page may hand it back a moment
    // later. Even a note without an owner needs evidence of the lasting
    // state, beyond the names of the object and the people handling it.
    if (one.intent === "possession only") {
      const quote = plain(one.evidence);
      if (inEnglish(language) && momentaryHandling(quote)) continue;
      const names = wordsOf(item);
      const labels = new Set([...names, ...wordsOf(by), ...wordsOf(one.borrower)]);
      const claim = wordsOf(state);
      const said = wordsOf(quote);
      if (!claim.some(word => !labels.has(word)) || !claim.every(word => said.includes(word)) || !names.some(word => said.includes(word))
        || !records.some(record => plain(record.body).includes(quote))) continue;
    }
    const duplicate = fact => fact?.kind === "owner" && typeof fact.of === "string"
      && sameFact(fact, { kind: "owner", of: item }) && quoteText(is) === quoteText(fact.is);
    if ([...fresh, ...list(person.facts), ...list(answer.lasting)].some(duplicate)) continue;
    add(toPlayer(item).replace(/[.\s]+$/, "").replace(/^You (?=\S)/, "Your "), state, {}, one.evidence);
  }
  for (let index = 1; index <= LIVES_ASKED; index += 1) {
    const one = answer[`life${index}`];
    if (!one || !lasting(one) || one.who === NOBODY) continue;
    if ((linked || one.evidence !== undefined) && !personalChange(one, person, records, language)) continue;
    if (one.who === person.name || !/^you\b/i.test(toPlayer(text(one.is)))) {
      add(one.who === person.name ? "You" : text(one.who, 60), toPlayer(whole(one.is ?? "", 150)), {}, one.evidence);
    }
  }
  // Scene reviews have their own accepted-line check above. Across
  // whole pages a later return can be missing from the verdict entirely.
  if (!scene && linked && inEnglish(language)) {
    reviewHandoffs(person, pages, talks, old, fresh);
    confirmedChanges(person, pages, talks, old, fresh);
  }
  return { old, fresh };
};

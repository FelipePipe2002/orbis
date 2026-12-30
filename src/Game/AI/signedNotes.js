/*! Orbis — exact wording and delivery of a player's note, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const plain = value => publicText(value).normalize("NFKC").toLowerCase().replace(/’/gu, "'").replace(/[^\p{L}\p{N}\p{M}']+/gu, " ").trim();
const quotes = /“[^”]*”|"[^"]*"|«[^»]*»|「[^」]*」|(?<![\p{L}\p{M}])['‘](?:[^'’]|['’](?=\p{L}))*['’](?!\p{L})/gu;
const writing = /\b(?:note|letter|card|postcard|message|inscription|label|write|writing|inscribe|sign|signed)\b/iu;
const denied = /\b(?:never|not|without|instead of|refuse|refused|if|might|could|hope|plan to|try to|imagine|forget to|forgot to|fail to|failed to)\b|n['’]t\b|[?？]/iu;

// The literal lives in the action on the page. Never take words from an
// instruction to the narrator, a conversation or an invented signature.
function letters(person, plan) {
  if (!person?.name || !plan || /[{}]/u.test(plan)) return [];
  const names = [person.name, person.name.split(" ")[0]].map(plain);
  return [...publicText(plan).matchAll(quotes)].flatMap(match => {
    const before = plan.slice(0, match.index).split(/[.!?]/u).at(-1);
    if (!writing.test(before) || denied.test(before)) return [];
    const words = match[0].slice(1, -1).trim();
    const name = names.find(name => name && plain(words).endsWith(" " + name));
    if (!name) return [];
    return [{ words, body: plain(words).slice(0, -name.length).trim(), before }];
  });
}

export function signedProse(person, plan, story) {
  if (!story || !writing.test(story)) return story;
  for (const note of letters(person, plan)) {
    story = story.replace(quotes, (quoted, index) => {
      const line = plain(quoted.slice(1, -1));
      if (line.length < 6 || !(line === note.body || note.body.startsWith(line + " ") || line === note.body + " you")) return quoted;
      const before = story.slice(0, index).split(/[.!?]/u).at(-1);
      const after = story.slice(index + quoted.length).split(/[.!?]/u)[0];
      if (!writing.test(before) && !/^[,\s]*(?:you (?:write|wrote|inscribe)|(?:the )?(?:note|letter|card|message) (?:says|reads))/iu.test(after)) return quoted;
      if (denied.test(before)) return quoted;
      return quoted[0] + note.words + quoted.at(-1);
    });
  }
  return story;
}

// Let an exchange of greetings intervene. Resolve the pronoun only when
// the intended addressee is the last person visibly approached.
function lastEncounter(person, who, names, before) {
  const others = [...list(person.people), ...list(person.archive)]
    .filter(one => one.name !== who).map(one => plain(one.name).split(" ")[0]).filter(Boolean);
  for (const sentence of before.reverse()) {
    if (denied.test(sentence)) return false;
    const line = " " + plain(sentence) + " ";
    const action = [...line.matchAll(/ you (?:find|meet|approach|walk up to|see|greet|join) /gu)].at(-1);
    const target = action ? line.slice(action.index + action[0].length) : line;
    if (/\b(?:with|beside|alongside|introduces|joins|another|someone else|walks away|leaves)\b/u.test(target)
        || others.some(name => (" " + target).includes(" " + name + " "))) return false;
    if (action) return names.some(name => name && target.startsWith(name + " "));
  }
  return false;
}

// No inferred delivery on the date of writing. A posted message can
// arrive later. Only a visible handover or receipt makes the words
// available to that reader, including when a later page names the note.
function received(person, who, narration, completed) {
  const names = [plain(who)];
  const first = names[0].split(" ")[0];
  if (![...list(person.people), ...list(person.archive), person].some(one => one.name !== who && plain(one.name).split(" ")[0] === first)) names.push(first);
  const note = "(?:(?:your|the|my|a) )?(?:signed |written |sealed )?(?:letter|note|card|message|postcard|inscription)";
  const offer = new RegExp("(?:^| )(?:hold out|held out|offer|offered|extend|extended|hand over|pass over) " + note
    + "(?: (?:you (?:have |had )?(?:written|signed)|to (?:him|her|them)))?$", "u");
  const unquoted = narration.replace(quotes, " ");
  const sentences = unquoted.split(/(?<=[.!?;])|\n/u).map(value => value.trim()).filter(Boolean);
  const addressed = completed && names.some(name => name && (" " + plain(unquoted) + " ").includes(" " + name + " ")
    && new RegExp("(?:^| )(?:hand|give|pass|deliver) (?:it|" + note + ") to " + name + "(?: |$)", "u").test(plain(completed)));
  // A completed, addressed handoff can use only pronouns in the narrative.
  // Require both the transfer and visible receipt, with no competing actor.
  if (addressed) {
    const others = plain(unquoted).replaceAll(plain(who), " ");
    const ambiguous = [...list(person.people), ...list(person.archive)].some(one => one.name !== who
      && (" " + others + " ").includes(" " + plain(one.name).split(" ")[0] + " "));
    if (!ambiguous && sentences.some(line => !denied.test(line) && /\byou (?:hand|give|pass) (?:it|the (?:paper|note|letter|card)) to (?:him|her|them)\b/iu.test(line)
        && /\b(?:he|she|they) (?:takes?|accepts?|receives?) it\b/iu.test(line))
        && sentences.some(line => !denied.test(line) && /\b(?:he|she|they) (?:puts?|pockets?|reads?|opens?|folds?|keeps?) (?:the|your) (?:note|card|letter|paper)\b/iu.test(line))) return true;
  }
  return sentences.some((sentence, index) => {
    // A relative clause about what the recipient did next ("who
    // catches it without looking up") doesn't negate the handoff.
    const transfer = sentence.split(/,\s+who\s+(?:catches|takes|opens|reads|accepts)\b/iu)[0];
    if (denied.test(transfer) || /[?？]/u.test(sentence)) return false;
    const line = plain(transfer);
    // A quoted message may sit between an offer and its acceptance.
    // Resolve "it" only against that adjacent, unambiguous document.
    const previous = sentences[index - 1];
    if (addressed && /\byou (?:hand|give|pass) (?:him|her|them) (?:the|your) (?:note|letter|card)\b/iu.test(line)
        && lastEncounter(person, who, names, sentences.slice(Math.max(0, index - 3), index))) return true;
    if (addressed) {
      // "You write the letter, seal it and give it to Jo." The recipient
      // and transfer are explicit. Only "it" needs a referent.
      const hand = /\b(?:hand|give|pass|deliver) it to (.+)$/u.exec(line);
      if (hand && names.some(name => name && (hand[1] + " ").startsWith(name + " "))) {
        const lead = line.slice(0, hand.index).trim();
        const here = /^you (?:write|sign|seal|fold|finish|address|take out)\b/u.test(lead) && writing.test(lead);
        const adjacent = previous && writing.test(previous) && !denied.test(previous)
          && /^you(?: (?:fold|sign|seal) it (?:once |twice )?and)?$/u.test(lead);
        if ((here || adjacent) && !/\b(?:fetch|pick up|instead|swap|exchange)\b/u.test(lead)) return true;
      }
    }
    if (previous && !denied.test(previous) && offer.test(plain(previous))
        && names.some(name => name && new RegExp("^" + name + " (?:takes?|took|accepts?|accepted|receives?|received) it(?: |$)", "u").test(line))) return true;
    return names.some(name => name && new RegExp("(?:^| )(?:(?:you|i) (?:hand|give|gave|pass|deliver)(?:ed)? (?:"
      + name + " " + note + "|" + note + " to " + name + ")|" + name + " (?:receives?|received|opens?|opened|takes?|took|reads?|accepts?|accepted) " + note + ")(?: |$)", "u").test(line));
  });
}

export function deliveredNotes(person, who, date) {
  if (!who || !isGameDate(date)) return "";
  const pending = [], read = [];
  for (const page of list(person?.diary)) {
    if (!publicRecord(page) || !isGameDate(page.date) || compareGameDates(page.date, date) > 0) continue;
    const narration = list(page.lines).length ? page.lines.filter(line => publicRecord(line) && !line.who && !line.me).map(line => publicText(line.says)).join("\n") : publicText(page.text);
    const written = ["done", "part"].includes(page.went) && writing.test(narration) ? letters(person, page.plan) : [];
    pending.push(...written);
    if (!pending.length || !received(person, who, narration, page.went === "done" && written.length === 1 ? page.plan : "")) continue;
    const quoted = pending.filter(note => plain(narration).includes(note.body));
    const candidates = quoted.length ? quoted : written.length ? written : pending;
    if (candidates.length !== 1) continue;
    const [note] = candidates;
    if (!quoted.length && !written.length && !plain(note.before).includes(plain(who))) continue;
    read.push(page.date + " — " + person.name + " to " + who + " (exact written words): “" + note.words + "”");
    pending.splice(pending.indexOf(note), 1);
  }
  return read.slice(-3).join("\n");
}

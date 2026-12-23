/*! Open Historia — a campaign's older history, as a small model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localHistory.test.js
//
// Older events are folded into the campaign's history (historyConsolidation.js)
// and never shown to the simulation again. The fold rides on a time skip as a
// job at the end of it, and a small model does it badly: Qwen3.5 9B left it
// out, or wrote sixty words, and once, given 35 events of January to March to
// fold, summed up the May it had just written. A player's campaign had lost its
// first three months.
//
// So a skip answered by a local model does not carry the job. Once its events
// are in hand the fold is a request of its own (gameplay.js tellLocalHistory)
// that sees the old events and nothing else. It asks for a list: the matters
// that make up the period, each with the events it is made of and what came of
// it. A list has a length, where a paragraph is as short as the model likes.
// The rest is done here: the dates, the years, what was left out, and a second
// reading of a year that has grown too long. Import-free, so it is tested.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value).toLowerCase();
const wordsIn = (value) => (text(value, 1e6) ? text(value, 1e6).split(" ").length : 0);

export const LOCAL_HISTORY_TASK = "localHistory";
// What wrote a history document, on its `source`: one written this way is not read again.
export const LOCAL_HISTORY_SOURCE = "ai-own-request";

// As many events as one request sums up well.
export const EVENTS_PER_REQUEST = 30;
// The year being played, and a year that is over, may be this long; past it
// their older entries are read again and told in fewer (historyTiers.js gives
// the three years kept 9,000 characters of the prompt between them).
export const YEAR_CHARS = 4500;
export const PAST_YEAR_CHARS = 2200;
// About what one entry runs to, and how many of the newest are left as they are.
const ENTRY_CHARS = 300;
const NEWEST_KEPT = 5;
// The canon's kinds (historyTiers.js CANON_KINDS), by names that leave no doubt:
// told to look for a "regime", the model gave it every reform.
const FACT_KINDS = Object.freeze({ treaty_signed: "treaty", leader_died: "death", government_fell: "regime", border_moved: "border", new_office_holder: "office", war_begun_or_ended: "war" });

const yearOf = (date) => { const match = /^(-?\d{1,6})(?:-|$)/.exec(text(date, 20)); return match ? Number(match[1]) : NaN; };

// Whether a history already folded says too little of its events to stand for
// them: under six words an event. One of this module's own is left alone.
export const historyIsThin = (document, foldedEvents) => {
  if (foldedEvents < 12 || document?.source === LOCAL_HISTORY_SOURCE) return false;
  const written = [document?.text, ...list(document?.years).map((entry) => entry?.text), ...list(document?.eras).map((entry) => entry?.text)];
  return written.reduce((sum, part) => sum + wordsIn(part), 0) < foldedEvents * 6;
};

// The events of a fold in requests of EVENTS_PER_REQUEST, none left with a handful.
export const historyParts = (events) => {
  const all = list(events);
  const count = Math.max(1, Math.ceil(all.length / EVENTS_PER_REQUEST));
  const size = Math.ceil(all.length / count);
  return Array.from({ length: count }, (_, index) => all.slice(index * size, (index + 1) * size)).filter((part) => part.length);
};

// `events`: [{ date, title, description }]. With `condense` they are the entries
// of a year already written, to be told in that many. The number is fixed: free
// to choose, the model told fourteen in three, and made one matter lead to
// another that had nothing to do with it.
export const buildLocalHistoryRequest = (events, { player = "", language = "", orders = [], condense = 0 } = {}) => {
  const count = events.length;
  const number = { type: "integer", minimum: 1, maximum: count };
  const most = condense || Math.max(1, Math.min(15, Math.ceil(count / 2)));
  const matters = {
    type: "array", minItems: condense || Math.min(most, Math.max(1, Math.ceil(count / 3.5))), maxItems: most,
    description: condense ? "The year in fewer entries, in order." : "The matters that make up this period, the weightiest first.",
    items: {
      type: "object",
      properties: {
        events: { type: "array", minItems: 1, maxItems: 10, items: number, description: `The numbers of the ${condense ? "entries" : "events"} it is made of.` },
        what: { type: "string", minLength: 40, maxLength: 420, description: "One to three sentences: who did what, what came of it, and how it stood at the end. Names, places and terms, not generalities." },
      },
      required: ["events", "what"], additionalProperties: false,
    },
  };
  const facts = {
    type: "array", maxItems: 8,
    description: "Facts that hold for years, each exactly what its kind says: not a plan, a proposal, a vote, a protest or a reform. Most periods have one or two; empty when there is none.",
    items: {
      type: "object",
      properties: {
        event: { ...number, description: "The number of the event that tells of it." },
        kind: { type: "string", enum: Object.keys(FACT_KINDS) },
        fact: { type: "string", minLength: 10, maxLength: 220, description: "One sentence, complete in itself." },
        office: { type: "string", maxLength: 80, description: "For new_office_holder: the office, such as \"President of Chile\". Else empty." },
        holder: { type: "string", maxLength: 80, description: "For new_office_holder: who holds it from now on. Else empty." },
      },
      required: ["event", "kind", "fact", "office", "holder"], additionalProperties: false,
    },
  };
  const told = list(orders).map((order) => text(order, 160)).filter(Boolean).slice(-20);
  return {
    tool: {
      name: "submit_history",
      description: "The history of one period.",
      schema: {
        type: "object",
        properties: { matters, ...(condense ? {} : { facts }) },
        required: ["matters", ...(condense ? [] : ["facts"])], additionalProperties: false,
      },
    },
    systemPrompt: [
      "You keep the history of an alternate-history strategy game. What you write replaces the events below: whoever continues this world later will read your words and never the events.",
      condense
        ? "Below are the entries of one year, numbered. Tell the year in fewer: join the entries that are one matter into one that says how it began and how it stood at the end. Every entry goes into one of yours."
        : "Below are the events of one period, numbered. Group them into matters: every event that belongs to one dispute, project, negotiation or crisis goes into one, and unrelated news is not put together. Every event that changed something belongs to a matter.",
      "Matters that merely happened in the same weeks stay apart: never write that one led to another unless it is said below.",
      "Write what happened, as standing facts. Keep who agreed to what, what was promised, refused or begun, who holds which office, and what is still undecided. Go only by the events: add nothing from real history.",
      player ? `Call ${text(player, 80)} by its name, never "the player".` : "",
      language && fold(language) !== "english" ? `Write in ${text(language, 40)}.` : "",
      told.length ? `What ${text(player, 80) || "the player's government"} ordered in this time:\n${told.map((order) => `- ${order}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: events.map((event, index) => `${index + 1}. ${[text(event?.date, 20), text(event?.title, 200)].filter(Boolean).join(" ")}${event?.description ? `\n${text(event.description, 600)}` : ""}`).join("\n\n"),
  };
};

// The numbers are the question's, and mean nothing to whoever reads this later.
const NUMBERED = /\b(?:events?|entr(?:y|ies)) #?\d+/i;
const whole = (value) => {
  const said = text(value, 420).replace(/\s*[([][^)\]]*\b(?:events?|entr(?:y|ies)) #?\d+[^)\]]*[)\]]/gi, "");
  if (/[.!?。！？…"”)]$/u.test(said)) return said;
  // Closed by its limit in the middle of a sentence: back to the last whole one.
  const end = Math.max(...[". ", "! ", "? ", "。"].map((mark) => said.lastIndexOf(mark)));
  return end > 60 ? said.slice(0, end + 1) : `${said}.`;
};

// The answer as entries of the history, in date order: { date, text }. An event
// that mattered and is in none of the matters is told by its own headline.
export const readLocalHistory = (answer, events) => {
  const covered = new Set();
  const entries = [];
  for (const matter of list(answer?.matters)) {
    const numbers = [...new Set(list(matter?.events).map(Number))].filter((number) => events[number - 1]).sort((a, b) => a - b);
    // Nothing in it that an earlier matter has not told.
    if (!numbers.some((number) => !covered.has(number)) || wordsIn(matter?.what) < 6) continue;
    numbers.forEach((number) => covered.add(number));
    // By its last event, which is how far it had come.
    entries.push({ at: numbers.at(-1), date: text(events[numbers.at(-1) - 1].date, 20), text: whole(matter.what) });
  }
  if (!entries.length) return null;
  events.forEach((event, index) => {
    if (covered.has(index + 1) || fold(event?.importance) !== "major" || !text(event?.title)) return;
    entries.push({ at: index + 1, date: text(event.date, 20), text: `${text(event.title, 200).replace(/[.\s]+$/, "")}.` });
  });
  const facts = [];
  for (const entry of list(answer?.facts)) {
    const event = events[Number(entry?.event) - 1];
    if (!event || !FACT_KINDS[entry?.kind] || wordsIn(entry?.fact) < 3 || NUMBERED.test(`${entry.fact} ${entry.holder}`)) continue;
    const date = text(event.date, 20);
    // An office is its holder: the fact with the same office that comes later replaces this one.
    if (FACT_KINDS[entry.kind] === "office") {
      if (text(entry.office) && text(entry.holder) && !/[(;:]/.test(entry.holder)) facts.push({ date, kind: "office", text: `${text(entry.office, 80)}: ${text(entry.holder, 80)}`, key: text(entry.office, 80) });
      continue;
    }
    facts.push({ date, kind: FACT_KINDS[entry.kind], text: whole(entry.fact) });
  }
  return { entries: entries.sort((a, b) => a.at - b.at).map(({ date, text: said }) => ({ date, text: said })), facts };
};

// A year as it is kept: a line an entry, each opening with its date.
export const writeYear = (entries) => entries.map((entry) => [entry.date, entry.text].filter(Boolean).join(": ")).join("\n");
export const readYear = (value) => String(value ?? "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
  const match = /^(-?\d{1,6}(?:-\d{2}){0,2}): (.+)$/.exec(line);
  return match ? { date: match[1], text: match[2] } : { date: "", text: line };
});

// The entries of a year in about `room` characters: the newest as they are, the
// older told in fewer. As they were when that fails.
const shortened = async (entries, { ask, room, player, language }) => {
  const recent = entries.slice(-NEWEST_KEPT);
  const older = entries.slice(0, -NEWEST_KEPT);
  const target = Math.max(3, Math.floor((room - writeYear(recent).length) / ENTRY_CHARS));
  if (target >= older.length) return entries;
  try {
    const material = older.map((entry) => ({ date: entry.date, title: "", description: entry.text }));
    const read = readLocalHistory(await ask(buildLocalHistoryRequest(material, { player, language, condense: target })), material);
    return read ? [...read.entries, ...recent] : entries;
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    return entries;
  }
};

// The whole fold: { summary, years, canon } as judgeSkipHistoryAnswer takes it,
// or null. `ask(request)` puts one question to the model. `current` are the
// years the history has; with `again` they are written anew from `events`.
export const foldLocalHistory = async (events, { ask, current = [], again = false, player = "", language = "", orders = [] } = {}) => {
  const added = [];
  const canon = [];
  for (const part of historyParts(events)) {
    const read = readLocalHistory(await ask(buildLocalHistoryRequest(part, { player, language, orders })), part);
    // A part unread is a part lost for good: the whole fold waits instead.
    if (!read) return null;
    added.push(...read.entries);
    canon.push(...read.facts);
  }
  if (!added.length) return null;
  // The years the fold writes, and those over that are still at full length.
  const written = new Map(again ? [] : list(current).map((entry) => [Number(entry?.year), readYear(entry?.text)]));
  const touched = new Set();
  for (const entry of added) {
    const year = yearOf(entry.date);
    if (!Number.isFinite(year)) continue;
    written.set(year, [...(written.get(year) ?? []), entry]);
    touched.add(year);
  }
  const newest = Math.max(...touched);
  const years = [];
  for (const [year, entries] of written) {
    const room = year < newest ? PAST_YEAR_CHARS : YEAR_CHARS;
    // A year a fifth over is let be: it is not worth a request, nor what it loses.
    const long = writeYear(entries).length > room * 1.2;
    if (!long && !touched.has(year)) continue;
    years.push({ year, text: writeYear(long ? await shortened(entries, { ask, room, player, language }) : entries) });
  }
  return { summary: added.map((entry) => entry.text).join(" ").slice(0, 1600), years, canon };
};

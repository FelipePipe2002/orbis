/*! Open Historia — the long stories of a campaign a small model tells, kept on their own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localStorylines.test.js
//
// A storyline is what carries a campaign from one time skip to the next
// (nativeWorldDirector.js): the skip is shown those that are due, and records
// where each stands as a line of ten coded fields. A small model does not write
// that line. After nine months of test campaigns Qwen3.5 9B had opened none,
// and once sent the format itself back as its answer. So a skip answered by a
// local model is not asked for them. When its events are in hand one short
// question is: which of the running stories did they move, and which began.
//
// The answer is plain fields. What a small model is bad at is done here: how
// pressing a story is and how fast it moves, when it should be over, whether an
// event really belongs to it, and that a story nobody has moved for three months,
// or whose time is up, ends. A story moves only on an event that tells of it,
// so nothing here happens that the player was not shown, but for an end that is
// due. Import-free, so it is tested.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value).toLowerCase();

export const LOCAL_STORYLINES_TASK = "localStorylines";

// How many stories run at once: enough for a world, few enough to keep in mind.
const MOST_RUNNING = 5;
// Of them, how many may be the player's country's, and how many others'. Told in
// words that one story had to be about others, the model opened none: they are
// two lists, and the second is offered only the events that leave the player out.
const MOST_OF_A_SIDE = 3;
const HOME_LEAST = 2;
const DAY = 86400000;
// Told by no event for this long, a story moves or is over.
export const STALLED_DAYS = 90;
const LENGTHS = Object.freeze({ "a few months": 120, "about a year": 365, "several years": 900 });
const KINDS = ["diplomacy", "economy", "politics", "security", "society", "disaster"];
// What a move does to a story's pressure (how much is at stake) and momentum
// (how fast it changes). The scheduler goes by them. Momentum stays below 70:
// above it a story has to be reworked at every skip.
const MOVES = Object.freeze({ quiet: [0, -12], advances: [0, 6], escalates: [15, 12], eases: [-15, -4], ends: [0, 0] });
// What a new story can be about, and how pressing that makes it. Of a test game's
// first two months the stories kept were a trade delegation's visit and a
// president's: asked what is at stake, the model says that it is nothing.
const NOTHING = "nothing: a visit, a ceremony, a meeting or a thing already over";
const STAKES = Object.freeze({
  "land, a border or a war": 60, "who governs a country": 55, "many people's lives or homes": 55, "the money or trade of a whole country": 50, "an alliance or a treaty": 50, "a law, a project or a reputation": 40, [NOTHING]: 0,
});
const clamp = (value, low, high) => Math.max(low, Math.min(high, Math.round(value)));

const dayOf = (date) => {
  const match = /^(-?\d{1,6})-(\d{2})-(\d{2})$/.exec(text(date, 20));
  if (!match) return NaN;
  const at = new Date(0);
  return at.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};
const daysBetween = (from, to) => Math.round((dayOf(to) - dayOf(from)) / DAY);
const addDays = (date, days) => {
  const from = dayOf(date);
  if (!Number.isFinite(from)) return "";
  const at = new Date(from + days * DAY);
  const year = at.getUTCFullYear();
  return `${year < 0 ? "-" : ""}${String(Math.abs(year)).padStart(4, "0")}-${String(at.getUTCMonth() + 1).padStart(2, "0")}-${String(at.getUTCDate()).padStart(2, "0")}`;
};

const quietDays = (story, date) => daysBetween(story?.lastVisibleEventDate || story?.startedDate, date);
const isOver = (story, date) => Boolean(story?.endsBy) && daysBetween(story.endsBy, date) >= 0;
// A war of years or a frozen border does not end because a season passed without
// news of it: a story with this much at stake waits for its next step
// (localChapters.js) and ends by an event alone.
const WEIGHTY = 60;
const isWeighty = (story) => (Number(story?.pressure) || 0) >= WEIGHTY;
// (Nor has one gone quiet that a scenario began with and nobody has told yet:
// an election of October was over in August.)
const isStalled = (story, date) => !isWeighty(story) && Boolean(story?.lastVisibleEventDate) && quietDays(story, date) >= STALLED_DAYS;

// A name of one word is known by its beginning, so that "Argentine" is
// Argentina's and "Chinese" China's.
const names = (told, country) => {
  const name = plain(country);
  return Boolean(name) && told.includes(` ${name.includes(" ") ? name : name.slice(0, Math.max(4, Math.min(5, name.length - 1)))}`);
};
const plain = (value) => String(value ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const textOf = (event) => ` ${plain(`${event?.title ?? ""} ${event?.description ?? ""}`)} `;

// The stories the question is about. A war is the war ledger's, and the unrest
// the engine hides in a puppet state (nativeDiplomaticDirector.js
// puppetCoupStorylineId) is nobody's to tell yet.
// Where a world has more of them than one question holds, those the period's events
// tell of come first, then those whose time is up. `told`: ids of the ones that
// had their step in the period already (localChapters.js).
const storiesOpen = (storylines) => list(storylines).filter((story) => fold(story?.status) === "active" && fold(story?.kind) !== "war" && !text(story?.id, 80).startsWith("storyline-puppet-"));
export const runningStories = (storylines, { events = [], stopDate = "", told = [] } = {}) => {
  const open = storiesOpen(storylines).filter((story) => !told.includes(story.id));
  if (open.length <= MOST_RUNNING + 1) return open;
  const weight = (story) => (events.some((event) => tellsOf(event, story)) ? 4 : 0) + (stopDate && (isOver(story, stopDate) || isStalled(story, stopDate)) ? 2 : 0);
  return open.map((story) => ({ story, weight: weight(story) })).sort((one, other) => other.weight - one.weight).slice(0, MOST_RUNNING + 1).map(({ story }) => story);
};

// What the skip itself is told of them, beside the records it is shown: that
// the running stories are its to tell on, and which must be settled in this period.
// `chapters`: the stories whose next step is written beside the skip, by title:
// told of by both, a siege was lifted twice.
export const storiesNote = (storylines, stopDate, { chapters = [], player = "" } = {}) => {
  const elsewhere = chapters.length ? `Written already, by others: the next step of ${chapters.map((title) => text(title, 120)).join("; ")}. Leave these out altogether, and tell of other countries and other matters. What this prompt says of the world has happened already and is never news: tell what comes after it.` : "";
  // (What is the player's country's alone is decided by the player's orders.)
  const running = runningStories(storylines, { stopDate }).filter((story) => !(player && list(story.participants).length === 1 && fold(story.participants[0]) === fold(player))).filter((story) => !chapters.some((title) => fold(title) === fold(story.title)));
  if (!running.length) return elsewhere ? `[Running stories]\n${elsewhere}` : "";
  const due = running.filter((story) => isOver(story, stopDate) || isStalled(story, stopDate));
  return [
    "[Running stories]",
    `These stories are under way. Give ${chapters.length ? "one" : "at least two"} of them ${chapters.length ? "its" : "their"} next step in this period, ${chapters.length ? "" : "each "}in an event of its own that names the countries concerned and changes how the story stands:`,
    ...running.map((story) => `- ${text(story.title, 120)}: ${text(story.question || story.state, 220)}`),
    "What is said of them there and elsewhere in this prompt has happened already. It is never news: an event tells what comes after it. The names of the stories are for you, and are in no event.",
    ...(due.length ? [`Due to be settled by the end of this period, with an event that says how it came out: ${due.map((story) => text(story.title, 120)).join("; ")}.`] : []),
    ...(elsewhere ? [elsewhere] : []),
  ].join("\n");
};

export const buildLocalStorylinesRequest = (events, { player = "", language = "", storylines = [], stopDate = "", told = [] } = {}) => {
  const running = runningStories(storylines, { events, stopDate, told });
  // Free to open none, the model opened none: it must while few are running.
  const all = storiesOpen(storylines);
  const room = Math.max(0, MOST_RUNNING - all.length);
  const home = all.filter((story) => list(story.participants).some((name) => fold(name) === fold(player))).length;
  const abroad = events.map((event, index) => (player && names(textOf(event), player) ? 0 : index + 1)).filter(Boolean);
  const openings = (count, offered, wanted) => {
    // (A world with many matters open still has room for one of the player's own.)
    const most = Math.max(0, Math.min(running.length ? 1 : 2, offered === every && count < HOME_LEAST ? Math.max(1, room) : room, MOST_OF_A_SIDE - count, offered.length));
    return { minItems: count < wanted ? Math.min(1, most) : 0, maxItems: most };
  };
  const now = { type: "string", minLength: 12, maxLength: 400, description: `One or two sentences: how it stands on ${text(stopDate, 20) || "the last day"}, by what its own events say and nothing of the others.` };
  const question = { type: "string", minLength: 8, maxLength: 300, description: "The question later events will settle, in at most 15 words, as \"Will ...?\" or \"Who ...?\". For a story that ends: the question it settled." };
  const opening = (offered, whose) => ({
    type: "object",
    properties: {
      event: { type: "integer", enum: offered, description: "The number of the event that begins it." },
      atStake: { type: "string", enum: Object.keys(STAKES), description: "What can be won or lost in it by the end." },
      title: { type: "string", minLength: 5, maxLength: 80, description: "A short name for the whole story, not the event's headline." },
      kind: { type: "string", enum: KINDS },
      countries: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", minLength: 2, maxLength: 60 }, description: `${whose} By their full names, only those the event tells of.` },
      question,
      now,
      length: { type: "string", enum: Object.keys(LENGTHS), description: "How long until it is settled." },
    },
    required: ["event", "atStake", "title", "kind", "countries", "question", "now", "length"], additionalProperties: false,
  });
  const every = events.map((_, index) => index + 1);
  const stories = Object.fromEntries(running.map((story, index) => {
    const mustEnd = isOver(story, stopDate) || isStalled(story, stopDate);
    return [`story${index + 1}`, {
      type: "object",
      description: text(story.title, 120),
      properties: {
        move: { type: "string", enum: mustEnd ? ["advances", "escalates", "ends"] : Object.keys(MOVES), description: "quiet: no event tells of it. ends: its question has its answer, or it came to nothing. A vote still to be held, a law announced or a meeting called is no end." },
        now,
        question,
      },
      required: ["move", "now", "question"], additionalProperties: false,
    }];
  }));
  return {
    tool: {
      name: "submit_stories",
      description: "Where the long stories stand.",
      schema: {
        type: "object",
        properties: {
          // Asked story by story which events were its own, the model shared
          // every event out among them: a climate summit moved a naval base on.
          ...(running.length ? { events: {
            type: "object", description: "Of each event, the one running story it tells of, or none. Most tell of none.",
            properties: Object.fromEntries(events.map((_, index) => [`event${index + 1}`, { type: "string", enum: ["none", ...Object.keys(stories)] }])),
            required: events.map((_, index) => `event${index + 1}`), additionalProperties: false,
          } } : {}),
          ...(running.length ? { running: { type: "object", description: "Each running story.", properties: stories, required: Object.keys(stories), additionalProperties: false } } : {}),
          opened: { type: "array", ...openings(home, every, 1), description: "New long stories the player's country is part of, that one of the events begins.", items: opening(every, "The player's country and the others it is about.") },
          ...(abroad.length ? { openedElsewhere: { type: "array", ...openings(all.length - home, abroad, 2), description: "New long stories between other countries, or inside one of them.", items: opening(abroad, "The countries it is about, never the player's.") } } : {}),
        },
        required: [...(running.length ? ["events", "running"] : []), "opened", ...(abroad.length ? ["openedElsewhere"] : [])], additionalProperties: false,
      },
    },
    systemPrompt: [
      "You keep the long stories of an alternate-history strategy game: matters that take months or years, with sides that want different things and an outcome nobody knows yet. You are given the events of one period, numbered.",
      running.length ? "First say of each event which running story it tells of: only when it is about that very matter, not when it merely happens in the same country. Then say where each running story stands now, by its own events. A story with none is quiet." : "",
      "Open new stories from the events. A good one is a dispute, a crisis, a reform someone fights, a rivalry, a hard negotiation. A visit, a ceremony, a statement or a thing already finished is not one.",
      `The player governs ${text(player, 80) || "one of these countries"}. Never say what the player decides, promises or does beyond what the events say.`,
      language && fold(language) !== "english" ? `Write every title, question and description in ${text(language, 40)}. Country names stay as they are in the lists.` : "",
      running.length ? `Running stories:\n${running.map((story, index) => {
        const mustEnd = isOver(story, stopDate) || isStalled(story, stopDate);
        return `story${index + 1}. ${text(story.title, 120)} (${list(story.participants).map((name) => text(name, 40)).join(", ")}). Question: ${text(story.question, 220) || "none written yet"} So far: ${text(story.state, 420)}${mustEnd ? " THIS STORY'S TIME IS UP: unless an event moves it, it ends now. Say how it came out." : ""}`;
      }).join("\n")}` : "No story is running yet.",
    ].filter(Boolean).join("\n\n"),
    userMessage: events.map((event, index) => `${index + 1}. ${text(event?.date, 20)} ${text(event?.title, 200)}\n${text(event?.description, 700)}`).join("\n\n"),
  };
};

// ---- Reading the answer --------------------------------------------------------

const words = (value) => new Set(plain(value).split(" ").filter((word) => word.length >= 5).map((word) => word.slice(0, 6)));
// Whether an event tells of a story: it names one of the countries and shares a
// word of what the story is called and asks, or shares two. A country's own name
// is no such word: everything that happens there has it.
// The event a new story is opened from has only to name a country of it, or share a word.
const tellsOf = (event, { participants, title, question }, { begins = false } = {}) => {
  const told = textOf(event);
  const named = list(participants).some((country) => names(told, country));
  const eventWords = words(told);
  const countries = [...words(list(participants).join(" "))].map((word) => word.slice(0, 5));
  const shared = [...words(`${title} ${question ?? ""}`)].filter((word) => eventWords.has(word) && !countries.includes(word.slice(0, 5))).length;
  if (begins) return named || shared >= 1;
  return named ? shared >= 1 : shared >= 2;
};

// Where a story stands after an event moved it. Handed how it stood, the model
// gives that back word for word; then its newest event tells it better.
const standingNow = (now, before, event) => {
  const said = words(now);
  const old = words(before);
  const same = [...said].filter((word) => old.has(word)).length / Math.max(1, said.size);
  if (text(now) && (same < 0.75 || !event)) return text(now, 400);
  const sentences = text(event?.description, 2000).match(/[^.!?。]+[.!?。]+/gu) ?? [];
  return text(sentences.slice(0, 2).join("") || event?.title || now || before, 400);
};

const slug = (value) => fold(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 50);
const setKey = (names) => list(names).map(fold).sort().join("|");

// The answer as the records the storyline ledger takes (nativeWorldDirector.js
// applyWorldStorylineUpdates), and which events each is told by:
// { updates, links: [[event index, storyline id]], counts }.
// `countries` are the names on the map; empty, every name is taken.
// `sameStory(title, title)` says whether two titles are one story's.
export const readLocalStorylines = (answer, { events = [], storylines = [], countries = [], player = "", stopDate = "", sameStory = () => false, told: toldAlready = [] } = {}) => {
  const running = runningStories(storylines, { events, stopDate, told: toldAlready });
  const onMap = new Map(list(countries).map((name) => [fold(name), text(name, 60)]));
  const updates = [];
  const links = [];
  const counts = { moved: 0, ended: 0, opened: 0, refused: 0 };
  if (!answer || typeof answer !== "object") return { updates, links, counts };

  running.forEach((story, index) => {
    const said = answer?.running?.[`story${index + 1}`];
    const own = { ...story, question: text(said?.question, 300) || story.question };
    const told = events.map((_, at) => at + 1).filter((number) => answer?.events?.[`event${number}`] === `story${index + 1}` && tellsOf(events[number - 1], own));
    const due = isOver(story, stopDate) || isStalled(story, stopDate);
    // Only an event moves a story, but for one whose time is up.
    const move = told.length ? (MOVES[said?.move] && said.move !== "quiet" ? said.move : "advances") : due ? "ends" : "quiet";
    const [stakes, pace] = MOVES[move];
    told.forEach((number) => links.push([number - 1, story.id]));
    updates.push({
      id: story.id,
      status: move === "ends" ? "resolved" : "active",
      pressure: clamp((Number(story.pressure) || 40) + stakes, 5, 90),
      momentum: clamp((Number(story.momentum) || 45) + pace, 5, 68),
      startedDate: story.startedDate, kind: story.kind, title: story.title, participants: list(story.participants), eventIndexes: [],
      state: move === "quiet" ? text(story.state, 500) || text(said?.now, 400) : standingNow(said?.now, story.state, events[told.at(-1) - 1]),
      question: move === "quiet" && story.question ? story.question : own.question,
      // A story an event moved after its time has some months more.
      // (One with much at stake and no end in sight is given none.)
      endsBy: move !== "ends" && (story.endsBy ? isOver(story, stopDate) : !isWeighty(story)) ? addDays(stopDate, LENGTHS["a few months"]) : story.endsBy ?? "",
    });
    if (move === "ends") counts.ended += 1;
    else if (move !== "quiet") counts.moved += 1;
  });

  const open = storiesOpen(storylines);
  let homeOpen = open.filter((story) => list(story.participants).some((name) => fold(name) === fold(player))).length;
  const room = Math.max(0, MOST_RUNNING - open.length + counts.ended);
  const known = [...list(storylines)];
  const ids = new Set(known.map((story) => story?.id));
  const abroad = new Set(list(answer?.openedElsewhere));
  // The two lists by turns, so that neither takes all the room there is.
  const sides = [list(answer?.openedElsewhere), list(answer?.opened)];
  const opened = Array.from({ length: Math.max(...sides.map((side) => side.length)) }, (_, index) => sides.map((side) => side[index])).flat().filter(Boolean);
  for (const entry of opened) {
    const event = events[Number(entry?.event) - 1];
    const title = text(entry?.title, 80);
    const participants = [...new Set(list(entry?.countries).map((name) => (onMap.size ? onMap.get(fold(name)) ?? "" : text(name, 60))).filter((name) => name && !(abroad.has(entry) && fold(name) === fold(player))))];
    const kind = KINDS.includes(entry?.kind) ? entry.kind : "politics";
    const mine = participants.some((name) => fold(name) === fold(player));
    const again = known.some((story) => fold(story?.title) === fold(title) || sameStory(story?.title, title)
      // Two countries have one quarrel of a kind at a time; one country may have several troubles.
      || (participants.length > 1 && fold(story?.status) === "active" && fold(story?.kind) === kind && setKey(story?.participants) === setKey(participants)));
    if (!event || !title || !participants.length || again || entry?.atStake === NOTHING || (counts.opened >= room && !(mine && homeOpen < HOME_LEAST)) || !tellsOf(event, { participants, title, question: entry?.question }, { begins: true })) {
      counts.refused += 1;
      continue;
    }
    let id = `${slug(title) || "story"}-${text(event.date || stopDate, 7)}`;
    while (ids.has(id)) id += "-b";
    ids.add(id);
    const major = fold(event.importance) === "major";
    if (mine) homeOpen += 1;
    const story = {
      id, status: "active", pressure: Math.max(major ? 50 : 40, STAKES[entry?.atStake] ?? 0), momentum: major ? 60 : 50,
      startedDate: text(event.date, 20) || stopDate, kind, title, participants, eventIndexes: [],
      state: text(entry?.now, 400), question: text(entry?.question, 300),
      endsBy: addDays(stopDate, LENGTHS[entry?.length] ?? LENGTHS["about a year"]),
    };
    known.push(story);
    updates.push(story);
    links.push([Number(entry.event) - 1, id]);
    counts.opened += 1;
  }
  return { updates, links, counts };
};

// What the steps written beside the skip did to their stories (localChapters.js),
// without a question: { updates, links }, as readLocalStorylines gives them.
// `events` are the period's as they stand in the end; a step whose event was
// dropped on the way moved nothing. A war's own standing is the war ledger's.
export const chapterUpdates = (chapters, { events = [], stopDate = "" } = {}) => {
  const updates = [];
  const links = [];
  for (const { title, story, move, now, question, war } of list(chapters)) {
    const at = events.findIndex((event) => fold(event?.title) === fold(title));
    if (at < 0) continue;
    links.push([at, story.id]);
    if (war) continue;
    const [stakes, pace] = MOVES[move] ?? [0, 0];
    updates.push({
      id: story.id, status: move === "ends" ? "resolved" : "active",
      pressure: clamp((Number(story.pressure) || 40) + stakes, 5, 90), momentum: clamp((Number(story.momentum) || 45) + pace, 5, 68),
      startedDate: story.startedDate, kind: story.kind, title: story.title, participants: list(story.participants), eventIndexes: [],
      state: text(now, 400) || text(story.state, 500), question: text(question, 300) || text(story.question, 300),
      endsBy: move === "begins" ? addDays(stopDate, LENGTHS["about a year"]) : move !== "ends" && story.endsBy && isOver(story, stopDate) ? addDays(stopDate, LENGTHS["a few months"]) : story.endsBy ?? "",
    });
  }
  return { updates, links };
};

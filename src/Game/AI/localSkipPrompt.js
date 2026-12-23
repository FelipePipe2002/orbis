/*! Open Historia — a time skip's prompt, for a small model on the player's own machine © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localSkipPrompt.test.js
//
// A skip is one request for a hosted model, and its prompt teaches everything
// the one answer has to carry. A local model is asked for most of it afterwards,
// in questions of its own (localConsequences.js and the rest), so what teaches
// those things is only in its way: at 55,000 tokens the prompt took Qwen3.5 9B
// half a minute to read, and the answer two minutes to write, a third of it
// agents' reports, documents and fields that were asked again or thrown away.
//
// So its prompt is the skip's own with the sections about those taken out, by
// their headings, and one of a few lines in their place; the player's chats are
// kept as what they came to and their last words; and it writes fewer events,
// since the player's orders and the news from elsewhere are written beside it.
// Works on the finished text: a hosted model's prompt is not touched. Import-free.

const list = (value) => (Array.isArray(value) ? value : []);

// Taught, and asked, elsewhere.
const ELSEWHERE = [
  "Levers", "Every Event Carries Its Consequences", "How the Board Is Kept", "How Groups Are Recorded", "How Wars Are Recorded", "How Relations and Agreements Are Recorded",
  "Reading the Diplomatic Ledger", "What Chats Bind", "Front Orders", "Espionage Orders", "Agents' Reports", "Figures the War Needs", "City Coordinates", "Reports — documents, not summaries", "Reports on File",
  "Units and Structures", "Units and Structures on the Map", "What an Order Can Do", "Structures Built During Play", "The World's Share", "Player Focus", "Standing and Intelligence", "Military Strength",
];
export const LOCAL_RECORDS = `[What You Record]
Tell what happened; what it changed is read from your story by others. In an event's impacts write only regionControlOps (a region taken or given up by force), regionTransfers (land that passes by a treaty) and unitOps (a formation raised, moved or destroyed), and only where the story says so. Treaties, relations, wars, economies, governments, buildings, projects, letters and posts have no field here: say plainly in the story who did what with whom, and with what result.
The player's orders of this round are told by somebody else at this moment. Write NO event that carries one of them out, blocks it or debates it.`;

const HEADING = /^\[(?!\d{1,2} )([A-Z][^\]\n]{2,90})\]/;
const BANNER = /^={20,}$/;
const named = (heading, name) => heading === name || heading.startsWith(`${name} —`) || heading.startsWith(`${name} v`);

// The text by section: [{ heading, lines }], a banner being one of its own.
const sectionsOf = (text) => {
  const sections = [{ heading: "", lines: [] }];
  String(text ?? "").split("\n").forEach((line) => {
    const heading = HEADING.exec(line)?.[1];
    if (heading || BANNER.test(line)) sections.push({ heading: heading ?? "", lines: [line] });
    else sections.at(-1).lines.push(line);
  });
  return sections;
};

// [Diplomacy So Far] with each chat's memory and its last words.
const LAST_WORDS = 2;
const WORDS_MOST = 360;
const MESSAGE = /^\[\d{1,2} \p{L}+ -?\d+\] /u;
const shortChats = (lines) => {
  const out = [];
  let messages = [];
  let within = false;
  const flush = () => {
    out.push(...messages.slice(-LAST_WORDS).map((message) => { const said = message.join(" ").replace(/\s+/g, " ").trim(); return said.length > WORDS_MOST ? `${said.slice(0, WORDS_MOST)}…` : said; }));
    messages = [];
    within = false;
  };
  for (const line of lines) {
    if (/^Chat \d+: /.test(line)) { flush(); out.push(line); }
    else if (MESSAGE.test(line)) { messages.push([line]); within = true; }
    else if (within) messages.at(-1).push(line);
    else out.push(line);
  }
  flush();
  return out;
};

// `covert`: ids of the player's orders that nobody abroad knows of, which the
// skip is not shown at all: it told of the agent it had read about being caught.
export const localSkipPrompt = (system, { war = false, covert = [] } = {}) => {
  const kept = [];
  let said = false;
  for (const { heading, lines } of sectionsOf(system)) {
    const elsewhere = ELSEWHERE.some((name) => named(heading, name)) || (!war && ["Taking Ground", "Military Feasibility", "Fronts", "War Weariness, Peace and Alliances"].some((name) => named(heading, name)));
    if (!elsewhere) { kept.push(...(named(heading, "Diplomacy So Far") ? shortChats(lines) : lines)); continue; }
    if (!said) { kept.push(LOCAL_RECORDS, ""); said = true; }
  }
  const shown = covert.length ? kept.filter((line) => !covert.some((id) => line.includes(`[${id}]`))) : kept;
  return shown.join("\n").replace(/\n{3,}/g, "\n\n");
};

// ---- What the skip itself writes --------------------------------------------------

const EVENT_FIELDS = ["date", "title", "description", "importance", "kind", "places", "tags", "playerRelated", "notable", "impacts"];
const IMPACTS = ["regionControlOps", "regionTransfers", "unitOps"];
const ANSWER = ["events", "stopDate", "summary", "clearActions", "spiesOnPlayer"];
const only = (record, names) => Object.fromEntries(Object.entries(record ?? {}).filter(([name]) => names.includes(name)));

// The skip's contract with only what it is still asked for.
export const leanLocalSchema = (schema) => {
  const { events, ...rest } = schema?.properties ?? {};
  if (!events?.items?.properties) return schema;
  const { impacts, ...fields } = only(events.items.properties, EVENT_FIELDS);
  const properties = { events: { ...events, items: { ...events.items, properties: { ...fields, ...(impacts?.properties ? { impacts: { ...impacts, properties: only(impacts.properties, IMPACTS), required: list(impacts.required).filter((name) => IMPACTS.includes(name)) } } : {}) },
    required: list(events.items.required).filter((name) => EVENT_FIELDS.includes(name) && name !== "impacts") } }, ...only(rest, ANSWER) };
  return { ...schema, properties, required: list(schema.required).filter((name) => name in properties) };
};

// How a full period of `total` events is shared out: the orders' own, what
// follows at home, the news from elsewhere, the next steps of the world's long
// stories (localChapters.js), and the rest, which the skip writes.
export const shareOutEvents = ({ total = 11, orders = 0, share = 40, days = 30, chapters = 0 } = {}) => {
  const news = days >= 10 ? Math.min(chapters ? 2 : 3, Math.floor(days / 10)) : 0;
  const mine = Math.min(orders, 12);
  // (One or two of the skip's own are about the player's country as well.)
  const home = Math.max(0, Math.min(3, Math.ceil((total * share) / 100) - mine - 1));
  return { news, home, chapters, skip: Math.max(days >= 10 ? (chapters ? 3 : 4) : 2, Math.min(9, total - mine - home - news - chapters)) };
};

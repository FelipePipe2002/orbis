// Optional model-side template for Open Historia's text tasks. Each cue reinforces the builder's own rules.
// Match the system message only. Never turn a quoted user instruction into a system instruction.
const directions = [
  {
    markers: ["You tell the days of one person in a life game", "The notes say what happens"],
    cue: 'Write dialogue for humans alone. Show what the notes imply through actions and fresh dialogue. Use a single paragraph of 110 words per page. The very first characters of your entire answer must be "# {page}. " followed by your headline and a newline.',
  },
  {
    markers: ["This is a life game: a player speaks for", "You are an animal: you cannot speak"],
    cue: "Animal turn. The entire answer is a single visible movement between two asterisks. Begin with * and finish with *. No words spoken, thoughts, translation or reply in human language.",
  },
  {
    markers: ["This is a life game: a player speaks for", "[What you know and keep to yourself"],
    cue: "Stay in character. Protect what you promised to keep private, even from a friendly question. Deflect with a concrete detail from your own day. Never mention the hidden fact or repeat a private name in a denial. Use two or three natural sentences.",
  },
  {
    markers: ["This is a life game: a player speaks for", "and are talking with"],
    cue: "Give a direct, personal reply in two or three short sentences. Let one shared detail carry the feeling. Keep straight who did what and what changed most recently. Leave room for an answer. Stay with the subject, without an unrelated offer or a new errand.",
  },
  {
    markers: ["You plan the days of one person", "in a life game"],
    cue: "Follow the numbered notes in order, exactly one idea per number. End with the last requested number. Weave an earlier promise or debt into a later scene without resolving the player's choice.",
  },
  {
    markers: ["You are the story editor of a life game"],
    cue: "Check each draft against the fixed events and world rules first. Repair contradictions by changing the draft alone. Keep a cost, an unanswered question or a difficult choice alive. Return one short numbered note per item.",
  },
  {
    markers: ["the country a player governs in an alternate-history strategy game", "The player gave the orders below"],
    cue: "Report only progress possible in the period. Use the duration of the whole project. Follow publication limits in ALL fields. Before writing, mentally discard each confidential value and each superseded figure. They must be absent from the entire JSON, including explanations.",
  },
];
export function directed(messages) {
  if (messages[0]?.role !== "system" || messages.at(-1)?.role !== "user") return messages;
  const match = directions.find(d => d.markers.every(m => messages[0].content.includes(m)));
  if (!match) return messages;
  const content = messages.at(-1).content;
  const start = content.split("[Notes for what comes next]\n").at(-1).split(".")[0];
  if (match.cue.includes("{page}") && !/^\d{1,2}$/.test(start)) return messages;
  return [...messages.slice(0, -1), { role: "user", content: content + "\n\n" + match.cue.replace("{page}", start) }];
}

// Preserve the model's own role formatting, tool handling, and thinking controls.
export function extendTemplate(source, demonstration = []) {
  const insert = '{%- elif message.role == "user" %}';
  if (source.split(insert).length !== 2 || !source.includes("ns.last_query_index")) throw Error("Unexpected Qwen template");
  const guard = 'loop.index0 == ns.last_query_index and loop.last and messages[0].role == "system" and messages[0].content is string and message.content is string and not tools';
  const clauses = directions.map(({ markers, cue }, i) => {
    const condition = markers.map(marker => JSON.stringify(marker) + " in messages[0].content").join(" and ");
    const prefix = "{%- " + (i ? "elif" : "if") + " " + condition + " %}\n";
    const string = JSON.stringify("\n\n" + cue);
    if (!cue.includes("{page}")) return prefix + "{%- set content = content + " + string + " %}";
    return prefix + '{%- set pg = content.split("[Notes for what comes next]\\n")[-1].split(".")[0] %}' +
      '\n{%- if pg|length > 0 and pg|length < 3 and pg[0] in "0123456789" and pg[-1] in "0123456789" %}\n' +
      "{%- set content = content + " + string.replace("{page}", '" + pg + "') + " %}\n{%- endif %}";
  });
  const plain = source.replace(insert, () => [insert, "{%- if " + guard + " %}", ...clauses, "{%- endif %}", "{%- endif %}"].join("\n"));
  if (!demonstration.length) return plain;
  // Suppress only the exact pair of stock examples from the page builder.
  // A changed example, a real conversation, or another task stays intact.
  const [notes, sample] = demonstration;
  if (demonstration.length !== 2 || notes.role !== "user" || sample.role !== "assistant"
    || !notes.content.startsWith("[Notes for what comes next]") || !sample.content.startsWith("# 1. The Freezer Wins")) {
    throw Error("Unexpected demonstration");
  }
  const stock = [
    "messages|length == 4", "not tools", 'messages[0].role == "system"', "messages[0].content is string",
    '"You tell the days of one person in a life game" in messages[0].content',
    'messages[1].role == "user"', 'messages[2].role == "assistant"', 'messages[3].role == "user"',
    "messages[1].content == " + JSON.stringify(notes.content),
    "messages[2].content == " + JSON.stringify(sample.content),
  ].join(" and ");
  return "{%- if " + stock + " %}\n{%- set messages = [messages[0], messages[3]] %}\n{%- endif %}\n" + plain;
}

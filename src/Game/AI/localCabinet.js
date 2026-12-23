/*! Open Historia — what the government of a country nobody plays orders © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localCabinet.test.js
//
// Where the player lives as one person (runtime/person.js), somebody else
// governs their country. Everything the game does with a player's country hangs
// on the orders of its government: what comes of them, how the parties, the
// streets and the army take them, what other governments remember. So this asks
// that government for its orders, and they go the way a player's go, with
// nothing else to change. Import-free but for the words of the figures.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e4).toLowerCase();
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });

export const LOCAL_CABINET_TASK = "localCabinet";
const OF_ITS_OWN = "nothing here: an aim of its own";
const MATTERS_MOST = 12;

export const ordersWanted = (days) => (days < 5 ? 1 : days < 20 ? 2 : 3);

// `matters`: what lies on its table, a line each. `lately`: titles of its last orders.
export const buildCabinetRequest = ({ country = "", leader = "", government = [], figures = "", matters = [], lately = [], war = "", count = 2, from = "", to = "", language = "", rules = "" } = {}) => {
  const table = [...new Set(list(matters).map((entry) => text(entry, 170)).filter(Boolean))].slice(0, MATTERS_MOST);
  return {
    tool: {
      name: "submit_orders", description: `What the government of ${text(country, 80)} orders.`,
      schema: record(Object.fromEntries(Array.from({ length: count }, (_, index) => [`order${index + 1}`, record({
        about: { type: "string", enum: [...table, OF_ITS_OWN], description: "What it is about. Each order about something else." },
        gains: words(15, 160, "Whom it is meant to please or to hurt, and what the government gets by it."),
        order: words(50, 320, "The order, as given to a ministry: one measure with its sum, its rate, its place or its date, and who pays for it. Something that is done, not studied."),
        title: words(10, 90, "The same in a few words, beginning with a verb: \"Cut the export tax on soy by five points\"."),
      })]))),
    },
    systemPrompt: [
      `You are the government of ${text(country, 80)} in an alternate-history strategy game${leader ? `, led by ${text(leader, 80)}` : ""}. Nobody plays it: you decide as this government would, by its ideas, its partners and its fears.`,
      [...government.map((entry) => text(entry, 280)), figures ? text(figures, 600) : ""].filter(Boolean).join("\n"),
      "A government does few things at a time. It keeps to its line where it can, gives way where it must, looks after its own voters first, makes mistakes, and is never above a cheap popularity before an election. What it orders is of the size of its means and has somebody who loses by it. No summits, studies, committees or statements.",
      war ? `[At war]\n${text(war, 500)}` : "",
      lately.length ? `Ordered lately, and not again:\n${lately.slice(-8).map((title) => `- ${text(title, 120)}`).join("\n")}` : "",
      `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
      text(rules, 500) ? `This world: ${text(rules, 500)}` : "",
      language && fold(language) !== "english" ? `Write in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: `[On the table]\n${table.map((entry) => `- ${entry}`).join("\n") || "- Nothing presses."}\n\nWhat does the government order now?`,
  };
};

// [{ title, text }]. `toldBefore(title, order)`: whether it was ordered already.
export const readCabinet = (answer, { toldBefore = () => false } = {}) => {
  const seen = new Set();
  return Object.values(answer && typeof answer === "object" ? answer : {}).flatMap((entry) => {
    const title = text(entry?.title, 100);
    const order = text(entry?.order, 340);
    if (!title || order.length < 20 || seen.has(fold(title)) || toldBefore(title, order)) return [];
    seen.add(fold(title));
    return [{ title, text: order }];
  });
};

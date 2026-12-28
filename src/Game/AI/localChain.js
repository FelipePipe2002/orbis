/*! Open Historia — a government's own events told as one story © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localChain.test.js
//
// A person's days are one chain: whoever was in one page turns up in a later one (personChain.js). A government's events stood each for
// itself: written in the fields of a form, by three requests that do not know of each other, they read like the minutes of a ministry.
// So the player's own are told once more, in plain words and in their order, each knowing the one before and what came of the last period.
// What happened is not touched: the headline, the day, who won and every figure stay, and with them all the game has recorded of it.
import { publicRecord, publicReports, publicText } from "../../runtime/recordVisibility.js";

export const LOCAL_CHAIN_TASK = "localChain";
// Two alone are no story, and the most a turn is made longer by. (One at a time, some three seconds each: of two or three at once, one was
// copied out as it stood.)
const LEAST = 2;
const MOST = 9;
export const AT_ONCE = 1;

const line = (value, max = 400) => { const said = String(value ?? "").replace(/\s+/g, " ").trim(); return said.length <= max ? said : said.slice(0, max).replace(/\s+\S*$/, "…"); };
const list = (value) => (Array.isArray(value) ? value : []);
const figures = value => new Set(String(value ?? "").match(/[+−-]?\p{N}+(?:[.:,]\p{N}+)*%?/gu) ?? []);
// A quantified order is already a result. No new paragraph can prove
// which number is the correction, which is a starting balance or which
// departure a time belongs to. Keep the account the simulation settled.
const quantified = event => list(event.impacts?.actionIds).length > 0 && figures([event.title, event.description, event.digest].join(" ")).size > 0;

// Those told once more: the player's own, in the order they happen; the great ones first where there are too many.
// (Not what others do to their country or beside it: whose deed it is must stay as plain as it was written.)
export const chainOf = (events, { history = false } = {}) => {
  const own = list(events).filter(publicRecord).filter(event =>
    (event.playerRelated === true || list(event.impacts?.actionIds).length > 0)
    && (history || !quantified(event)) && line(event.description).length > 60 && publicText(event.title) && publicText(event.description));
  if (own.length < LEAST) return [];
  const kept = own.length <= MOST ? own : [...own].sort((one, other) => Number(other.importance === "major") - Number(one.importance === "major")).slice(0, MOST);
  return own.filter((event) => kept.includes(event));
};

// The manner, shown and not described (as in personChain.js): of a country there is not. Told in rules alone, it gave the minutes back with a
// line of speech at the end.
const SHOWN = Object.freeze([
  ["Ferry Subsidy Approved by One Vote", "Parliament approved the subsidy for the island ferries with 31 votes to 30, following heated debate. The measure costs 4 million crowns a year. The fishermen's association had blocked the harbour entrance in protest at the delay and lifted the blockade after the vote.",
    "The subsidy for the island ferries passes with 31 votes to 30, and the one is the oldest member of the house, who has slept through the debate and asks his neighbour what he has just voted for. “Boats,” says the neighbour. It will cost 4 million crowns a year; your finance minister writes the number on the back of her hand, because the paper she had it on has gone to the press before she could stop it. In the harbour the fishermen take down the chain they have hung across the entrance, and send the first ferry a bill for the use of it."],
  ["Dockworkers End Strike After Hiring Pledge", "Dockworkers ended their strike after the government pledged to hire 200 of them for the construction of the new piers. The opposition criticised the agreement as vote-buying. Work resumes on Monday.",
    "The dockers have seen what a chain across a harbour can do, and try it with a strike. Your labour minister goes down to them without a coat and without a speech, and comes back with a signature: 200 of them will be hired for the new piers, and work begins again on Monday. “That is not a policy, that is a purchase,” says the leader of the opposition on the steps of the ministry, and a docker behind him wants to know whether they are still buying. The finance minister washes her hand, and writes a new number on it."],
]);
// (As a text the facts were copied out, three at a time; as a list they are told.)
const listed = (number, title, facts) => `${number}. ${line(title, 120)}\n${line(facts, 1100).split(/(?<=[.!?][”"’]?)\s+(?=\p{Lu}|["“])/u).map((one) => `   - ${one.replace(/[.\s]+$/, "")}`).join("\n")}`;
// (And what is only in the example stays there: its crowns, ferries and dockers were in the budget of Uruguay, and its finance minister
// washed her hand of every crisis.)
const BORROWED = [/\bcrowns?\b/i, /\bferr(?:y|ies)\b/i, /\bdockers?\b/i, /\bpiers?\b/i, /\bfishermen\b/i, /\bhand\b/i, /that is a purchase|still buying|not a policy/i];
const borrows = (sentence, facts) => BORROWED.some((one) => one.test(sentence) && !one.test(facts));
const asked = (count) => `Tell ${count > 1 ? `these ${count} events` : "this event"}, and nothing else. Each begins with a line "# number" and then has its paragraph: how it went, with people in it, and not the words of the facts.`;
// `told`: this period's pages so far, `before`: the player's last events before it, each { title, description }.
export const buildChainRequest = (events, { told = [], before = [], ...options } = {}) =>
  chainRequest(publicReports(events), { ...options, rules: publicText(options.rules), state: publicText(options.state), told: publicReports(told), before: publicReports(before) });
const chainRequest = (events, { at = 0, told, before, player = "", leader = "", from = "", to = "", state = "", rules = "", language = "" }) => ({
  systemPrompt: [
    `You write the chronicle of one government in a strategy game, as a good political writer with a dry sense of humour writes it. The player governs ${player || "the country"}: it is "your government", "your minister", and "you" where the head of it is there.`,
    "The facts are given and all of them stand: who did what, every name, figure and place, who won, what is in force and what is not. You add no decision, no result, no figure, no dead, no accident, no country and no name; what the facts do not say has gone wrong has not gone wrong, and what is agreed stays agreed. What you add is how it went: the room, the street, the desk it lay on, who paid for it, what one person said to another, one thing one can see. People without a name are called by what they do.",
    "Each event is ONE paragraph of 70 to 120 words, in whole sentences of different length, with one line of speech at most, between “ and ”. They are one story: what an earlier one began, a later one picks up by name, where the facts allow it. Nothing told is told again. The first sentence is what happens, not the setting. The last one is a deed, a figure or a line of speech, never what it means. No \"signals\", \"underscores\", \"highlights\", \"marks a\", no tensions that rise, no silence, no air and no dates.",
    "(What was asked and answered first is of another country, which there is not: its manner is yours here, its people and things are not.)",
    from ? `The period runs from ${line(from, 20)} to ${line(to, 20)}.` : "",
    line(rules) ? `This world: ${line(rules, 600)}` : "",
    leader ? `The head of the government: ${line(leader, 80)}.` : "", state ? `[The country now, for you alone]\n${line(state, 500)}` : "",
    line(language) && line(language).toLowerCase() !== "english" ? `Write in ${line(language, 40)}.` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: [
    before.length ? `[What was before this period, and is known]\n${before.map((event) => `- ${line(event.title, 110)}: ${line(event.description, 260)}`).join("\n")}` : "",
    told.length ? `[Told already of this period]\n${told.map((event) => `- ${line(event.title, 110)}: ${line(event.description, 260)}`).join("\n")}\nThe last of them ended so: … ${line(told.at(-1).description, 2000).slice(-200)}` : "",
    `[The facts of what comes next, in their order]\n${events.map((event, index) => listed(at + index + 1, event.title, event.description)).join("\n\n")}`,
    asked(events.length),
  ].filter(Boolean).join("\n\n"),
  shown: SHOWN.flatMap(([title, facts, told], index) => [
    { me: true, text: `[The facts of what comes next]\n${listed(index + 1, title, facts)}\n\n${asked(1)}` },
    { text: `# ${index + 1}\n${told}` },
  ]),
});

// Whether most of what it says is said in the facts' own words, whatever the tense.
const sameWords = (told, facts) => {
  const stems = (value) => String(value).toLowerCase().split(/[^\p{L}]+/u).filter((word) => word.length > 4).map((word) => word.slice(0, 5));
  const [mine, given] = [stems(told), new Set(stems(facts))];
  return mine.filter((word) => given.has(word)).length > mine.length * 0.8;
};

// The events with what is told of them, those that could be read. One that has a figure of its own, or has lost its story, stays as it was:
// what the game has recorded of it goes by the facts.
export const readChain = (answer, events, { at = 0, known = [] } = {}) => {
  const said = String(answer ?? "").replace(/\r/g, "");
  const marks = [...said.matchAll(/^[ \t*]*#+[ \t*]*(\d{1,2})\b[^\n]*\n/gm)];
  const names = new Set(known.flatMap((told) => [...figures(told)]));
  return events.map((event, index) => {
    const mark = marks.findIndex((one) => Number(one[1]) === at + index + 1);
    if (mark < 0) return event;
    const told = said.slice(marks[mark].index + marks[mark][0].length, marks[mark + 1]?.index).replace(/\*+/g, "").replace(/\s+/g, " ").trim().split(/(?<=[.!?][”"’]?)\s+/).filter((sentence) => !borrows(sentence, `${event.title} ${event.description}`)).join(" ");
    if (publicText(told) !== told || told.length < 160 || told.length > 1600 || !/[.!?…”"’»]$/.test(told)) return event;
    // (Given back as it stood, it is as it was.)
    if (sameWords(told, event.description)) return event;
    const order = list(event.impacts?.actionIds).length > 0;
    if (order && figures(event.digest).size) return event;
    const facts = figures(`${event.title} ${event.description}`);
    if ([...figures(told)].some((figure) => !facts.has(figure) && (order || !names.has(figure)))) return event;
    return { ...event, description: told };
  });
};

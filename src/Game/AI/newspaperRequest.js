/*! Open Historia — an edition of the player's country's newspaper, as a model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/newspaper.test.js
//
// runtime/newspaper.js says which events there are to print and keeps what comes
// back. The page is asked for in its parts, each naming the event it is about, so
// that every one is there and none is about something that did not happen.

import { countriesOf } from "../../runtime/newspaper.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const fold = (value) => text(value, 1e4).toLowerCase();
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
// What ran into its length limit ends with its last whole sentence.
const whole = (value, max) => {
  const said = text(value, max);
  if (said.length < max - 3 || /[.!?…"”'’)]$/.test(said)) return said;
  const end = Math.max(said.lastIndexOf(". "), said.lastIndexOf("! "), said.lastIndexOf("? "));
  return end > max / 3 ? said.slice(0, end + 1) : said;
};
export const NEWSPAPER_TASK = "newspaper";

export const buildNewspaperRequest = (news, { player = "", date = "", name = "", motto = "", special = false, figures = "", home = "", before = [], language = "", rules = "", person = "", leader = "", town = "" } = {}) => {
  const country = text(player, 80);
  const abroad = news.findIndex((entry) => countriesOf(entry).some((name) => fold(name) !== fold(player)));
  const foreign = countriesOf(news[abroad]).find((name) => fold(name) !== fold(player));
  const number = { type: "integer", minimum: 1, maximum: news.length, description: "The number of the event it is about. Each part another." };
  const story = (least, most, what) => record({ event: number, headline: words(12, 100, "In the present tense, as papers do. Not the event's own title."), text: words(least, most, what) });
  return {
    tool: {
      name: "submit_edition", description: "The front page.",
      schema: record({
        ...(name ? {} : { paper: record({ name: words(4, 40, `What the leading newspaper of ${country} is called: a name that would suit one, made up, and no real paper's.`), motto: words(8, 70, "The line under its name.") }) }),
        lead: record({ event: number, headline: words(10, 80, "The headline across the whole page: short, in the present tense."), standfirst: words(40, 220, "The sentence under it that says why it matters."), text: words(450, 1300, "The story: what happened, who is behind it, whom it hits, what is said about it in the streets and abroad, and what comes next. Six to nine sentences.") }, "What everybody talks about."),
        story2: story(180, 600, "Three to four sentences."), story3: story(180, 600, "Three to four sentences."),
        ...Object.fromEntries([1, 2, 3, 4].slice(0, Math.max(0, Math.min(4, news.length - 3))).map((index) => [`brief${index}`, record({ event: number, text: words(40, 180, "One sentence, for the column of news in brief.") })])),
        quote: record({ words: words(20, 200, "The sentence of the day, as somebody touched by one of these events said it."), who: words(5, 90, "Who said it: by office or trade and place, no name unless the event gives one.") }),
        opinion: record({ title: words(8, 90, "Its title."), text: words(180, 620, `The paper's own view of what the government of ${country} did or left undone, in its own voice: it praises, warns or mocks, and says what it would do.`) }),
        letter: story(60, 360, "A reader writes in the first person about a public event. Sign with a trade, no invented name or private details."),
        ...(foreign ? { abroad: record({
          event: { type: "integer", enum: [abroad + 1] }, headline: words(8, 100, `A different headline in a newspaper in ${foreign}.`),
          text: words(60, 360, `What that paper in ${foreign} emphasises about event ${abroad + 1}. Same facts, a different local concern.`),
        }) } : {}),
        ...(town ? { town: story(60, 360, `For the town paper of ${text(town, 80)}, what a public event means to readers here. No private matters, inventions or new events.`) } : {}),
      }),
    },
    systemPrompt: [
      `You are the editor of ${name ? `${text(name, 60)}, the leading newspaper` : "the leading newspaper"} of ${country}, in an alternate-history strategy game. You write ${special ? "a special edition" : "the front page"} of ${text(date, 20)}, for readers at home: they want to know what it means for them.`,
      "Print what the events below say, and nothing against them: no other deaths, sums, results or decisions. What people feel, fear and joke about is yours to tell. Write as a paper does: plain, quick, with a detail one can see.",
      person ? `The government is led by ${leader || "its own leader"}: the paper neither serves it nor hates it. ${text(person, 200)} is no politician, and is written about only where an event is about them.` : "The government is led by the player: the paper neither serves it nor hates it.",
      figures ? `[${country} in figures]\n${text(figures, 500)}` : "", home ? `[At home]\n${text(home, 700)}` : "",
      before.length ? `Headlines of the last editions, not to be used again: ${before.slice(-4).map((headline) => text(headline, 100)).join("; ")}.` : "",
      text(rules, 500) ? `This world: ${text(rules, 500)}` : "",
      language && fold(language) !== "english" ? `Write the whole page in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: news.map((event, index) => `${index + 1}. ${text(event.date, 20)} ${text(event.title, 160)}\n${text(event.description, index < 4 ? 700 : 320)}`).join("\n\n"),
  };
};

// What editionFrom takes, with the paper's name where it was asked for.
export const readNewspaper = (answer, news) => {
  const eventOf = (part) => news[Number(part?.event) - 1] ?? null;
  const countries = countriesOf;
  const storyOf = (part, most) => { const event = eventOf(part); return event && text(part.headline) ? { headline: text(part.headline, 160), text: whole(part.text, most), eventId: event.id, countries: countries(event), ...(text(part.standfirst) ? { standfirst: text(part.standfirst, 300) } : {}) } : null; };
  return {
    lead: storyOf(answer?.lead, 1300), stories: [answer?.story2, answer?.story3].map((part) => storyOf(part, 600)).filter(Boolean),
    letter: storyOf(answer?.letter, 360), town: storyOf(answer?.town, 360), abroad: storyOf(answer?.abroad, 360),
    briefs: [1, 2, 3, 4].map((index) => answer?.[`brief${index}`]).map((part) => ({ text: whole(part?.text, 180), eventId: eventOf(part)?.id })).filter((brief) => brief.text && brief.eventId),
    quote: answer?.quote, opinion: answer?.opinion ? { title: answer.opinion.title, text: whole(answer.opinion.text, 620) } : null,
    name: text(answer?.paper?.name, 60), motto: text(answer?.paper?.motto, 120),
  };
};

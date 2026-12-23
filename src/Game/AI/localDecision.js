/*! Open Historia — the decision a small model puts to the player © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localDecision.test.js
//
// What a decision is and what choosing does is runtime/decisions.js. This asks
// for one: which event of the period at home comes back to the government as a
// question, and three answers, each with what it gains and what it costs. The
// figures are picked from a list, so that a price is one the game can take.

import { DECISION_FIGURES, SUPPORT, normalizeDecision } from "../../runtime/decisions.js";
import { SHEET_FIGURES } from "../../runtime/orderResults.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e6).toLowerCase();

export const LOCAL_DECISION_TASK = "localDecision";
const OPTIONS = 3;
// How far an answer meets a force that pressed for it (runtime/homePolitics.js MEETS).
const GIVES = Object.freeze({ "what it asks": "all", "a part of it": "part", nothing: "nothing" });
const NOBODY = "no country";
const finite = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

// The words the model picks from, and what each stands for: the figures this
// country's sheet has, and the support of a government that parties carry.
const wordsFor = (sheet, governed) => new Map(DECISION_FIGURES.flatMap((what) => {
  if (what === SUPPORT) return governed ? [["support for the government", what]] : [];
  const figure = SHEET_FIGURES[what];
  return finite(figure.at.reduce((value, key) => value?.[key], sheet)) ? [[figure.label.toLowerCase(), what]] : [];
}));

// `events`: those of the player's country, of this period.
export const buildLocalDecisionRequest = (events, { player = "", sheet = null, governed = false, countries = [], figures = "", settled = [], pressed = null, language = "" } = {}) => {
  const country = text(player, 80) || "the player's country";
  const words = [...wordsFor(sheet, governed).keys()];
  const effect = (description) => ({ type: "string", enum: words, description });
  const record = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required, additionalProperties: false });
  return {
    tool: {
      name: "submit_decision", description: "One decision for the government.",
      schema: record({
        event: { type: "integer", minimum: 1, maximum: events.length, description: "The event it comes from: the one that leaves the government with something still to settle." },
        title: { type: "string", minLength: 12, maxLength: 110, description: "Who wants what from the government, as a headline: \"Rail workers demand an end to the wage freeze\"." },
        situation: { type: "string", minLength: 80, maxLength: 500, description: "Two or three sentences: who presses, what they threaten, and why it cannot wait." },
        ...Object.fromEntries(Array.from({ length: OPTIONS }, (_, index) => [`option${index + 1}`, record({
          label: { type: "string", minLength: 4, maxLength: 50, description: "What the government does, two to six words, beginning with a verb." },
          what: { type: "string", minLength: 30, maxLength: 220, description: "How exactly: a sum, a law, a date, a promise." },
          ...(pressed ? { gives: { type: "string", enum: Object.keys(GIVES), description: `What ${text(pressed.name, 80)} gets by it.` } } : {}),
          improves: effect("What gets better by it."),
          worsens: effect("What gets worse by it. Never the same as what improves."),
          size: { type: "string", enum: ["small", "large"], description: "large for a bold or costly choice." },
          abroad: { type: "string", enum: [NOBODY, ...countries], description: `A country abroad that cares, or "${NOBODY}".` },
          abroad_feels: { type: "string", enum: ["pleased", "offended"] },
        })])),
      }),
    },
    systemPrompt: [
      `You put hard choices to the government of ${country}, which a player leads in an alternate-history strategy game.`,
      "A good choice has no right answer: each option helps something and hurts something else, and somebody loses by it. The three are really different: one gives in, one finds a middle way at a price, one refuses. Improving inflation, unemployment or public debt means it falls.",
      "Keep to what the events say happened: nobody has answered, refused or threatened anything they do not tell of. People only by their office. Each option can be done at once by a government.",
      pressed ? `It is ${text(pressed.name, 80)} that presses, and leaves the government if it is not met. It wants: ${text(pressed.wants, 220)} The three answers differ in how much of that it gets.` : "",
      figures ? `[${country} now]\n${text(figures, 900)}` : "",
      settled.length ? `Settled lately, so not to be asked again: ${settled.slice(-4).map((title) => text(title, 120)).join("; ")}.` : "",
      language && fold(language) !== "english" ? `Write in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: events.map((event, index) => `${index + 1}. ${text(event?.date, 20)} ${text(event?.title, 200)}\n${text(event?.description, 600)}`).join("\n\n"),
  };
};

// The decision as the world keeps it, with the title of the event it comes from
// (its id is given when the turn is written), or null.
export const readLocalDecision = (answer, events, { player = "", sheet = null, governed = false, round = 0, date = "", pressed = null } = {}) => {
  const words = wordsFor(sheet, governed);
  const event = events[Number(answer?.event) - 1];
  const large = (option) => option?.size === "large";
  const decision = normalizeDecision({
    id: `decision-${round}`, round, date, title: answer?.title, text: answer?.situation, ...(pressed ? { force: pressed.force, forceName: pressed.name } : {}),
    options: Array.from({ length: OPTIONS }, (_, index) => answer?.[`option${index + 1}`]).map((option) => ({
      label: option?.label, text: option?.what, ...(pressed ? { meets: GIVES[option?.gives] } : {}),
      gain: { what: words.get(option?.improves), large: large(option) }, cost: { what: words.get(option?.worsens), large: large(option) },
      ...(option?.abroad && option.abroad !== NOBODY && fold(option.abroad) !== fold(player) ? { abroad: { country: option.abroad, better: option.abroad_feels === "pleased" } } : {}),
    })),
  });
  return event && decision ? { decision, eventTitle: text(event.title, 300) } : null;
};

export const decisionEvents = (events, isPlayerEvent) => list(events).filter((event) => event?.playerRelated === true || isPlayerEvent(event)).slice(-8);

/*! Open Historia — what the player's agents overheard, as a small model writes it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localAgentReports.test.js
//
// A hosted skip files its agents' reports in its own answer (foldedSkip.js). A
// local model's skip took half a minute longer for them, so they are asked
// beside its other questions, bounded, and handed on as if the skip had filed
// them (gameplay.js foldedTurnReview). Import-free, so it is tested.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const record = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });

export const LOCAL_AGENT_REPORTS_TASK = "localAgentReports";

// `brief`: the rules and the agents' own, as a hosted skip is given them. A job's
// `others`: whom its country has to do with, but the player's: a talk with the
// player's own country, which a small model wrote all the same, is no secret and is
// not kept, and the agent was left with nothing overheard.
export const buildLocalAgentReportsRequest = (jobs, { brief = "", events = [], from = "", to = "", language = "" } = {}) => ({
  tool: {
    name: "submit_agent_reports", description: "What each agent overheard.",
    schema: record(Object.fromEntries(jobs.map((job) => [job.key, record({
      exchanges: { type: "array", minItems: 1, maxItems: 2, items: record({
        counterpart: list(job.others).length ? { type: "string", enum: job.others.map((name) => text(name, 60)), description: "The other polity in it." } : words(2, 60, "The other polity in it."), date: words(8, 12, "YYYY-MM-DD, in the period."), subject: words(5, 90, "In a few words."),
        messages: { type: "array", minItems: 2, maxItems: 4, items: record({ speaker: words(2, 60, "The polity speaking."), text: words(20, 280, "What was said in private.") }) },
      }) },
      politicalAssessment: record({
        summary: words(40, 320, "How its leadership is minded, in prose."),
        findings: { type: "array", minItems: 1, maxItems: 2, items: record({ topic: words(4, 60, "A short topic."), assessment: words(30, 280, "What the agent makes of it.") }) },
      }),
    })]))),
  },
  systemPrompt: [
    "You write the reports secret agents send home in an alternate-history strategy game.",
    text(brief, 1e5) ? String(brief) : "",
    `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
    language && text(language).toLowerCase() !== "english" ? `Write in ${text(language, 40)}.` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: `[What happened in the period]\n${events.slice(0, 16).map((event) => `- ${text(event?.date, 20)} ${text(event?.title, 160)}`).join("\n")}`,
});

// As the skip's own answer has them: [{ agent, exchanges, politicalAssessment }].
export const readLocalAgentReports = (answer, jobs) => jobs.flatMap((job) => {
  const said = answer?.[job.key];
  return list(said?.exchanges).length || text(said?.politicalAssessment?.summary) ? [{ agent: job.key, ...said }] : [];
});

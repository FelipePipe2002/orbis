/*! Open Historia — what came of an agent's operation, as a small model tells it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localCovertOperations.test.js
//
// The game decides how an agent's operation turned out (runtime/spycraft.js)
// and asks the time skip to write the event it makes
// (covertOperationsDirective.js). A small model left it out: a player's agent
// in Peru got people into its government, the log said "Succeeded", and nothing
// had come of it. So a skip answered by a local model is not told of the
// operations; when its events are in hand they are a question of their own.
// What the answer may not do is checked here: name a culprit nobody knows.
// Import-free, so it is tested.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e6).toLowerCase();

export const LOCAL_COVERT_OPERATIONS_TASK = "localCovertOperations";

const IN_PLACE = "somebody in place";
const GAINS = [IN_PLACE, "papers or knowledge", "damage done", "a decision influenced"];
const KNOWN = "It is known who sent the agent.";
const succeeded = (operation) => operation?.outcome === "success";
// Whether anybody but the two services could notice.
const mustBeNews = (operation) => operation.caught === true || (succeeded(operation) && ["sabotage", "assassinate"].includes(operation.kind));

// Those there is something to tell of: one that failed unseen, or was foiled by
// a turned agent, is only what the log says of it.
export const operationsToTell = (operations) => list(operations).filter((operation) => operation?.outcome !== "foiled" && (succeeded(operation) || operation?.caught));

const verdict = (operation) => [
  succeeded(operation) ? "It SUCCEEDED." : "It FAILED.",
  !operation.caught ? "Nobody noticed the agent, and nobody will ever know who was behind it." : operation.identified ? `The agent was caught, and ${text(operation.target, 60)} knows that ${text(operation.owner, 60)} sent them.` : "The agent was caught and died in custody without saying who sent them. Nobody knows who was behind it.",
].join(" ");

export const buildLocalCovertOperationsRequest = (operations, { from = "", to = "", language = "", rules = "" } = {}) => ({
  tool: {
    name: "submit_operations",
    description: "What came of each operation.",
    schema: {
      type: "object",
      properties: Object.fromEntries(operations.map((operation, index) => [`operation${index + 1}`, {
        type: "object",
        properties: {
          // Named first, so that the report has something to tell of.
          ...(succeeded(operation) && !operation.caught ? {
            gained: { type: "string", enum: GAINS, description: "What the service has now that it did not have." },
            what: { type: "string", minLength: 8, maxLength: 140, description: "That very thing. Somebody in place: by their post, such as \"a deputy secretary in the interior ministry\". Papers: which. Damage: to what." },
          } : {}),
          report: { type: "string", minLength: 60, maxLength: 500, description: "The agent's report home, two or three sentences: which office, place or person it was done through, how, and one thing learned or changed by it. No generalities." },
          ...(mustBeNews(operation) || succeeded(operation) ? {
            noticed: { type: "string", enum: mustBeNews(operation) ? ["yes"] : ["no", "yes"], description: "Whether something happened that the public there would hear of." },
            headline: { type: "string", maxLength: 110, description: "The news it made, as a paper there would print it. Empty when nobody noticed." },
            story: { type: "string", maxLength: 700, description: "The story under it, two to four sentences. Empty when nobody noticed." },
          } : {}),
        },
        required: ["report", ...(mustBeNews(operation) || succeeded(operation) ? ["noticed", "headline", "story"] : [])], additionalProperties: false,
      }])),
      required: operations.map((_, index) => `operation${index + 1}`), additionalProperties: false,
    },
  },
  systemPrompt: [
    "You tell what came of secret operations in an alternate-history strategy game. How each turned out is decided already and is given to you: keep to it exactly.",
    "Real places and institutions; people only by their post. What the public hears never hints at a culprit nobody knows: it is an accident, a crime, a resignation, an appointment, a leak.",
    `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
    text(rules, 400) ? `This world: ${text(rules, 400)}` : "",
    language && fold(language) !== "english" ? `Write in ${text(language, 40)}.` : "",
  ].filter(Boolean).join("\n\n"),
  userMessage: operations.map((operation, index) => `operation${index + 1}. An agent of ${text(operation.owner, 60)} in ${text(operation.target, 60)} was ordered to ${{ sabotage: "sabotage", recruit: "recruit", assassinate: "kill" }[operation.kind] ?? "carry this out"}: "${text(operation.instructions, 400)}". ${verdict(operation)}${operation.caught && operation.identified ? ` ${KNOWN}` : ""}`).join("\n\n"),
});

// { operations, events }: the operations with what came of them ({ result,
// source }), and the news they made. `dateOf(index)`: the date of the news of the
// operation at that place in the list.
export const readLocalCovertOperations = (answer, operations, { dateOf = () => "" } = {}) => {
  const told = operationsToTell(operations);
  const events = [];
  const by = new Map(told.map((operation, index) => {
    const said = answer?.[`operation${index + 1}`];
    const report = text(said?.report, 500);
    const person = succeeded(operation) && !operation.caught && operation.kind !== "recruit" && said?.gained === IN_PLACE ? text(said?.what, 120) : "";
    const title = text(said?.headline, 110);
    const description = text(said?.story, 700);
    // Where nobody knows who was behind it, the news may not say.
    const secret = !(operation.caught && operation.identified);
    const tells = secret && fold(`${title} ${description}`).includes(fold(operation.owner).slice(0, Math.max(4, fold(operation.owner).length - 2)));
    if (said?.noticed === "yes" && title && description && !tells) {
      events.push({
        date: dateOf(index), title, description, kind: "world", source: "espionage",
        importance: succeeded(operation) && operation.kind === "assassinate" ? "major" : "minor",
        places: [`country: ${text(operation.target, 60)}`], impacts: {},
      });
    }
    return [operation, { ...operation, ...(report ? { result: report } : {}), ...(person ? { source: person } : {}) }];
  }));
  return { operations: list(operations).map((operation) => by.get(operation) ?? operation), events };
};

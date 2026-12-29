/*! Open Historia — the player's long efforts, as a small model keeps them going © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localProjects.test.js
//
// An order that takes years belongs on the Projects board (runtime/projects.js),
// where the player follows it. A small model never opened one: a naval
// expansion, public works and a lithium programme were each an event and then
// gone, and the changes it did write were to projects nobody had. So a skip
// answered by a local model is followed by a question about them: of each order,
// whether it is a thing that takes time, and of each project under way, how it
// went. How far that brings it is worked out here, by the time that passed, so
// that a project nobody mentions still moves.

import { headlinesOrder } from "./localPlayerEvents.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value).toLowerCase();

export const LOCAL_PROJECTS_TASK = "localProjects";
export const OPEN_PROJECTS_MOST = 10;
const ORDERS_ASKED = 8;
const DEFAULT_DAYS = 365;
// What an effort brings its country once it is finished: a figure of its sheet
// (localHomeAffairs.js), and which way. Kept among the project's tags, where the
// player reads it too.
export const PROJECT_BRINGS = Object.freeze({
  "nothing to count": null, navy: ["navy", "up a lot"], army: ["army", "up a lot"], "air force": ["air force", "up a lot"], "troop quality": ["troop quality", "up a lot"], "military technology": ["military technology", "up a lot"],
  "economic growth": ["economic growth", "up a little"], "fewer unemployed": ["unemployment", "down a lot"], "lower inflation": ["inflation", "down a lot"], "a sounder budget": ["budget balance", "up a lot"],
  "energy autonomy": ["energy autonomy", "up a lot"], "food autonomy": ["food autonomy", "up a lot"], "economic independence": ["economic independence", "up a lot"], "internal security": ["internal security", "up a lot"], stability: ["stability", "up a little"],
});
// How long such an effort takes, in days.
const TAKES = Object.freeze({ "some months": 180, "about a year": 365, "several years": 1000 });
// How a period went for it, as a share of what the time that passed would bring.
const WENT = Object.freeze({ "not mentioned": 0.6, "went on": 1, "got well ahead": 1.7, "was held up": 0.2 });
const FINISHED = "was finished";
const BROKEN = "the government broke the promise";
const PLEDGE = "campaign pledge";
export const isPledge = (project) => list(project?.tags).includes(PLEDGE);

// Attach only to the election story that survived editing. Reuse the same
// project if the government repeats a promise while it is still outstanding.
export const electionProject = ({ vote, events, projects, player }) => {
  const pledge = vote?.pledge;
  if (!pledge) return null;
  const eventIndex = events.findIndex((event) => event.date === vote.date
    && event.kind === "domestic" && text(event.description, 1600).toLowerCase().includes(fold(pledge.text)));
  if (eventIndex < 0) return null;
  const name = `${pledge.name} · ${vote.winner}`;
  const prior = projects.find((project) => isPledge(project) && fold(project.ownerCode) === fold(player)
    && fold(project.name).startsWith(fold(name) + " · ") && ["active", "stalled"].includes(project.status));
  if (prior) return { eventIndex, op: { op: "update", projectId: prior.id, lastUpdate: pledge.text, ...(pledge.due ? { targetDate: pledge.due } : {}) } };
  return { eventIndex, op: {
    op: "create", kind: "project", status: "active", ownerCode: player, tags: [PLEDGE],
    name: `${name} · ${vote.date}`, startedAt: vote.date, summary: pledge.text,
    ...(pledge.due ? { targetDate: pledge.due } : {}),
  } };
};

// The projects a skip moves: the player's own, open, with an end in sight. An
// agent in place, or any standing effort, has none.
const permitsWork = (project, event) => event?.mandate?.orderId === project.mandateId &&
  (event.mandate.work || (event.mandate.breach && event.mandate.breach !== event.mandate.receipt));
export const projectsUnderWay = (projects, player = "", events = []) => list(projects).filter((project) =>
  (project.mandateId ? ["proposed", "active"].includes(fold(project.status)) && events.some(event => permitsWork(project, event))
    : ["", "active", "planned", "planning", "delayed", "stalled"].includes(fold(project?.status))) && project.ongoing !== true && !list(project.linkedSpyIds).length
  && (!text(project.ownerCode) || fold(project.ownerCode) === fold(player))).slice(0, OPEN_PROJECTS_MOST);

export const buildLocalProjectsRequest = (events, { player = "", projects = [], orders = [], language = "" } = {}) => {
  const cause = { type: "integer", minimum: 0, maximum: events.length, description: "The number of the event that tells of it; 0 when none does." };
  const asked = orders.slice(-ORDERS_ASKED);
  const every = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
  return {
    tool: {
      name: "submit_projects",
      description: "The efforts that take time.",
      schema: every({
        ...(projects.length ? { projects: every(Object.fromEntries(projects.map((project, index) => [`project${index + 1}`, every({
          went: isPledge(project)
            ? { type: "string", enum: ["not mentioned", FINISHED, BROKEN], description: "Choose an outcome only if a numbered event explicitly delivers the promise or abandons it. An overdue pledge or another announcement is not enough. Copy the exact words proving the outcome into note." }
            : { type: "string", enum: [...Object.keys(WENT), FINISHED], description: "How this period went for it, by the events." },
          event: cause, note: { type: "string", maxLength: 200, description: "Where it stands now, in one sentence." },
        })]))) } : {}),
        ...(asked.length ? { orders: every(Object.fromEntries(asked.map((_, index) => [`order${index + 1}`, every({
          takes: { type: "string", enum: ["no time: done, or a one-off", ...Object.keys(TAKES)], description: "Whether it is something to build, raise, research or carry through over time, and how long that takes." },
          name: { type: "string", maxLength: 70, description: "A short name for the effort, such as \"Naval Expansion\". Empty when it takes no time." },
          goal: { type: "string", maxLength: 220, description: "What stands at the end of it, in one sentence. Empty when it takes no time." },
          brings: { type: "string", enum: Object.keys(PROJECT_BRINGS), description: "What the country has more of once it is finished." },
          event: cause,
        })])), "The orders given in this period.") } : {}),
      }),
    },
    systemPrompt: [
      `You keep the list of long efforts of the government of ${text(player, 80) || "the player's country"} in an alternate-history strategy game: works, programmes, reforms and build-ups that take months or years. You are given the events of one period, numbered.`,
      projects.length ? `Under way:\n${projects.map((project, index) => `project${index + 1}. ${text(project.name, 90)} (${Math.round(Number(project.progress) || 0)}% done): ${text(project.summary || project.lastUpdate, 200)}`).join("\n")}` : "",
      asked.length ? `Ordered in this period:\n${asked.map((order, index) => `order${index + 1}. ${text(order.title || order.text, 120)}${text(order.text) && text(order.text) !== text(order.title) ? `: ${text(order.text, 260)}` : ""}`).join("\n")}` : "",
      "A visit, a talk, a statement, a treaty to sign or a decree takes no time. An order that goes on with an effort already under way opens nothing new: it takes no time either.",
      language && fold(language) !== "english" ? `Write names, goals and notes in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: events.map((event, index) => `${index + 1}. ${text(event?.date, 20)} ${text(event?.title, 200)}\n${text(event?.description, 500)}`).join("\n\n"),
  };
};

// A number can point at another story, even one about the same government.
// Look for the project's name or two of its distinguishing words in what the
// model actually read. For a bare headline use the order it answered, when
// available. With neither text nor the order itself, only its tag survives.
const phrase = (value) => value.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const tellsOfProject = (event, project, player, orders) => {
  if (!event || event.playerRelated === false) return false;
  const title = text(event.title, 200);
  let description = text(event.description, 500);
  const ids = list(event.impacts?.actionIds);
  if (!description && ids.length) {
    const answered = orders.filter((order) => ids.includes(order.id));
    if (!answered.length) return true;
    description = answered.map((order) => text(order.text || order.title)).join(" ");
  }
  const story = `${title} ${description}`;
  const name = phrase(text(project.name));
  return Boolean(name && ` ${phrase(story)} `.includes(` ${name} `))
    || headlinesOrder({ title: story }, { title: project.name }, { leaveOut: [player] });
};

// The answer as operations of the board: [{ eventIndex, op, brings? }].
// eventIndex -1 means the board still moves without crediting an event. `brings` is
// the figure a finished one moves and which way. `days`: how long
// the period was; `daysBetween(from, to)` and `addDays(date, days)`: the game's own
// calendar; `sameName(one, other)`: whether two names are one effort's.
export const readLocalProjects = (answer, { events = [], projects = [], orders = [], player = "", days = 30, date = "", daysBetween = () => null, addDays = () => "", sameName = (one, other) => fold(one) === fold(other) } = {}) => {
  const found = [];
  const going = projectsUnderWay(projects, player, events);
  going.forEach((project, index) => {
    const said = answer?.projects?.[`project${index + 1}`];
    const length = daysBetween(project.startedAt, project.targetDate) || DEFAULT_DAYS;
    const before = Number(project.progress) || 0;
    const at = Number(said?.event) - 1;
    if (isPledge(project)) {
      if (![FINISHED, BROKEN].includes(said?.went)) return;
      const subject = text(project.name).split(" · ")[0];
      const evidence = fold(said.note);
      if (evidence.length < 10 || !text(events[at]?.description, 500).toLowerCase().includes(evidence)
        || !tellsOfProject(events[at], { name: subject }, player, orders)) return;
      found.push({ eventIndex: at, op: {
        op: said.went === FINISHED ? "complete" : "fail", projectId: project.id, name: project.name,
        note: text(events[at].title, 200),
      } });
      return;
    }
    const mentioned = said?.went === FINISHED || (Object.hasOwn(WENT, said?.went) && said.went !== "not mentioned");
    const eventIndex = mentioned && tellsOfProject(events[at], project, player, orders) ? at : -1;
    // Only an event finishes a thing, or its own time.
    // A recorded approval makes a start possible. Silence and elapsed
    // time alone still cannot move a proposal or repeat an earlier breach.
    if (project.mandateId && (eventIndex < 0 || !permitsWork(project, events[eventIndex]) || said.went === "was held up")) return;
    const done = said?.went === FINISHED && eventIndex >= 0;
    const progress = Math.min(100, Math.round(before + (days / Math.max(30, length)) * 100 * (WENT[said?.went] ?? (done ? 1 : WENT["not mentioned"]))));
    const note = said?.went === FINISHED && !done && progress < 100 ? "" : text(said?.note, 200);
    const base = { name: text(project.name, 200), ...(text(project.id) ? { projectId: text(project.id) } : {}) };
    if (done || progress >= 100) {
      const brings = list(project.tags).map((tag) => PROJECT_BRINGS[fold(tag)]).find(Boolean);
      found.push({ eventIndex, op: { op: "complete", ...base, progress: 100, ...(note ? { note } : {}) }, ...(brings ? { brings } : {}) });
    }
    else if (progress !== before || note) found.push({ eventIndex, op: { op: "update", ...base, ...(project.mandateId ? { status: "active" } : {}), progress, ...(note ? { lastUpdate: note } : {}) } });
  });
  let open = list(projects).filter((project) => ["", "active", "planned"].includes(fold(project?.status))).length;
  const names = list(projects).map((project) => text(project?.name));
  orders.slice(-ORDERS_ASKED).forEach((order, index) => {
    const said = answer?.orders?.[`order${index + 1}`];
    const name = text(said?.name, 70);
    if (!TAKES[said?.takes] || name.length < 4 || open >= OPEN_PROJECTS_MOST || names.some((known) => sameName(known, name))) return;
    open += 1;
    names.push(name);
    // Where several events answer one order, prefer the one the model meant.
    const answers = (event) => list(event?.impacts?.actionIds).includes(order.id);
    const at = Number(said.event) - 1;
    found.push({
      eventIndex: answers(events[at]) ? at : events.findIndex(answers),
      op: {
        op: "create", name, kind: "project", status: "active", ownerCode: text(player, 80), summary: text(said.goal, 220) || text(order.text || order.title, 220),
        ...(PROJECT_BRINGS[said.brings] ? { tags: [said.brings] } : {}),
        startedAt: date, targetDate: addDays(date, TAKES[said.takes]), progress: Math.min(20, Math.max(3, Math.round((days / TAKES[said.takes]) * 50))),
      },
    });
  });
  return found;
};

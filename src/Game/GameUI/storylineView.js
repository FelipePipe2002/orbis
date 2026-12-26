/*! Open Historia — the long stories of a campaign, as the player may read them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/GameUI/storylineView.test.js
//
// world.storylines is the simulation's own ledger (AI/nativeWorldDirector.js),
// and part of it is not the player's to know: a coup the engine prepares in a
// puppet state, or what a model wrote of a process nothing has shown yet. So a
// story is listed only once an event the player has read tells of it, and by
// those events. What it asks and how it stands are shown only where they were
// written from the events themselves, which is what a story with a question is
// (AI/localStorylines.js), and not while events that moved it are still unread.
// Import-free.

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value) => String(value ?? "").trim();

const TENSE = 55;
const CALM = 30;

// [{ id, title, countries, status: "tense" | "open" | "easing" | "quiet" | "settled",
//    question, state, unread, steps: [{ id, date, title }] newest first }],
// the running ones first, each group by its latest event. `unseen` holds the ids of
// events not shown to the player yet.
export const readableStorylines = (storylines, events, { unseen = new Set(), roundEvents, past = false } = {}) => {
  const ids = roundEvents && new Set(roundEvents.map((event) => text(event.id)));
  const order = new Map(list(events).map((event, index) => [text(event?.id), { event, index }]));
  return list(storylines).filter((story) => text(story?.title) && !text(story?.id).startsWith("storyline-puppet-")).map((story) => {
    const told = [...new Set(list(story.sourceEventIds).map(text))].map((id) => order.get(id)).filter(Boolean).sort((a, b) => b.index - a.index);
    const here = ids ? told.filter(({ event }) => ids.has(text(event.id))) : told;
    const read = here.filter(({ event }) => !unseen.has(text(event.id)));
    const unread = here.length - read.length;
    // The ledger describes the present. Only the linked headlines have
    // historical versions. Never expose a later outcome on an older turn.
    const open = !past && Boolean(text(story.question)) && !told.some(({ event }) => unseen.has(text(event.id)));
    const pressure = Number(story.pressure) || 0;
    const running = story.status !== "resolved" || unread > 0;
    return {
      id: text(story.id), title: text(story.title), countries: list(story.participants).map(text).filter(Boolean),
      status: past ? "" : !running ? "settled" : story.status === "dormant" ? "quiet" : !open ? "open" : pressure >= TENSE ? "tense" : pressure < CALM ? "easing" : "open",
      question: open ? text(story.question) : "", state: open ? text(story.state) : "", unread,
      steps: read.map(({ event }) => ({ id: text(event.id), date: text(event.date), title: text(event.title) })),
      latest: read[0]?.index ?? -1,
    };
  }).filter((story) => story.steps.length)
    .sort((a, b) => Number(a.status === "settled") - Number(b.status === "settled") || b.latest - a.latest)
    .map(({ latest: _latest, ...story }) => story);
};

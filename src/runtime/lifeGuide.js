/*! Open Historia — how a life is told in a scenario, by whoever made it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeGuide.test.js
//
// "The prompts of the AI could be improved and customized the preset for the world" (a player, 2026-12-25). The prompts a scenario
// can change are those of a country's game (AI/promptGuidance.js); for somebody's life there were none. `world.lifeGuide` has one
// text for each of five things, in the author's words, and each goes to the requests that do that thing. Any scenario may have it.

export const GUIDE_PARTS = Object.freeze(["pages", "talk", "judge", "people", "paper"]);
export const GUIDE_MOST = 1600;
const FOR = Object.freeze({
  pages: ["personStories", "personOpening", "personScene", "personIdeas", "personEditor", "personPages"],
  talk: ["personTalk", "personScene", "personLines"],
  judge: ["personPlans", "personScene"],
  people: ["personBorn", "personOthers", "personMatter", "personNewsOf", "personNextWants"],
  paper: ["storyPaper"],
});
// What the scenario says of the time before round one: for those who set somebody into it.
const BEFORE = new Set(["personBorn", "personOpening"]);
const BEFORE_MOST = 1200;
const clean = (value, max) => String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);

export const normalizeLifeGuide = (raw) => Object.fromEntries(GUIDE_PARTS.map((part) => [part, clean(raw?.[part], GUIDE_MOST)]).filter(([, text]) => text));

export const withLifeGuide = (systemPrompt, world, taskKey) => {
  const guide = normalizeLifeGuide(world?.lifeGuide);
  const told = GUIDE_PARTS.filter((part) => guide[part] && FOR[part].includes(taskKey)).map((part) => guide[part]);
  const before = world?.life && BEFORE.has(taskKey) ? clean(world?.startingTimelineText, BEFORE_MOST) : "";
  return [systemPrompt, before && `[What lies behind this day]\n${before}`, told.length && `[How it is in this world, and how it is told]\n${told.join("\n")}`].filter(Boolean).join("\n\n");
};

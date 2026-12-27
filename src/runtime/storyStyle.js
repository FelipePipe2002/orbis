/*! Orbis — the player's choice of story style, AGPL-3.0-or-later (see LICENSE). */
// Store a choice, never prompt text. Old saves keep the scenario default.
export const STORY_STYLES = Object.freeze({
  comedy: "Comedy", mystery: "Mystery", adventure: "Adventure", everyday: "Everyday life", romance: "Romance",
});
export const styleOf = person => typeof person?.storyStyle === "string" && Object.hasOwn(STORY_STYLES, person.storyStyle)
  && (person.storyStyle !== "romance" || person.age >= 18) ? person.storyStyle : "";
export const styleLabel = person => STORY_STYLES[styleOf(person)] || "Scenario default";
const directions = {
  comedy: "Comedy. Let a small misunderstanding grow through what people actually do. Pay it off with an unexpected answer or a reversal. Play it straight.",
  mystery: "Mystery. Leave a concrete question unanswered, then let an ordinary detail change its meaning. Give a fair clue without revealing a hidden answer.",
  adventure: "Adventure. Give someone a destination, a practical obstacle and a choice with a cost. Leave the player's choice open.",
  everyday: "Everyday life. Draw interest from a familiar routine, the people doing it and one small change they notice. Let a quiet moment stand.",
  romance: "Romance. Only between consenting people already established as adults. When either age is unknown keep it platonic. Let small gestures and conversation show mutual interest. Leave the player's feelings and response to the player. Fade to black before intimacy.",
};
export const styleDirection = person => {
  const style = styleOf(person);
  return style ? `[The player's choice for these pages]\n${directions[style]} Keep the setting, calendar, facts and outcomes fixed. Use the tone where the story leaves room.` : "";
};

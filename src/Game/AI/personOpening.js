/*! Open Historia — the first scene of a life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personOpening.test.js
//
// "Maybe a starting scenario? so it starts the game and the AI knows where we are" (a player, 2026-12-25). What they wrote of where
// and how it begins becomes the first page of their diary, open for them to step into (personScene.js). It stops where they would act.

import { sceneAdvice } from "./sceneChecks.js";
import { OPENING_RULE, freshOptions, playerSpeaker, takesDecision, takesWish } from "./firstChoice.js";
import { animalInScene, silentNames } from "./personAnimals.js";
import { actsHere, fitsScene, introduction, namedLines, reactionsTo, sceneLore } from "./personPresence.js";
import { castTold, whoTold } from "./personChain.js";
import { asCalled, loreTold, nameTold, SECRETS_KEPT } from "../../runtime/lore.js";
import { OPENING_MOST, inTheirWords, splitWords } from "../../runtime/person.js";
import { addGameDays } from "../../runtime/gameDates.js";
import { storyDue } from "../../runtime/lifeWorld.js";
import { visibleSetup } from "../../runtime/storyAudience.js";
import { describeSkills } from "../../runtime/skills.js";
import { couldField, readCould } from "./personDeeds.js";
import { dayName, inLanguage, linesOf, pick, record, text, whole, words, worldLine } from "./personRequest.js";

export const PERSON_OPENING_TASK = "personOpening";
export const OPENING_ID = "life-opening";
const NOBODY = "nobody in particular";
// A single uninterrupted passage can fill the entire opening field.
export const openingWords = (opening, { visible = false } = {}) => splitWords(text(opening, OPENING_MOST), { most: OPENING_MOST })
  .filter(part => !visible || part.kind !== "note").map(part => part.text).join(" ");

// All three opening writers share the same view. A title, the prompt for
// the pause and the author's explanation can each give away the answer.
export function openingAhead(life, storyNow, person, date) {
  if (!life || !date) return [];
  const window = { from: addGameDays(date, -1) || date, to: addGameDays(date, 1) || date };
  return storyDue(life, storyNow, person, window).flatMap(point => {
    if (point.near === "far") return [];
    const { where, seen } = visibleSetup(life, point);
    return seen ? [[point.date + ".", where, seen].filter(Boolean).join(" ")] : [];
  });
}

// `named`: those of the scenario's cast whom the player puts there and does not know yet; `ahead`: what comes that day by itself.
export const buildOpeningRequest = (person, { named = [], ahead = [], lore = [], life, country = "", date = "", facts = "", rules = "", language = "" } = {}) => {
  const relevant = sceneLore(lore, life, { date, text: person.opening });
  const { name } = person;
  const mute = silentNames(person, named);
  const known = [...person.people, ...named];
  return {
    tool: { name: "submit_opening", description: "The first page.", schema: record({
      where: words(2, 80, `The town it begins in or nearest to, as "town, country".`),
      title: words(6, 80, "A headline for this page."),
      opens: words(160, 620, `Where ${name} is and what is seen, heard and smelled there, in three to five sentences, in the present tense and never as "I": ${name} is told of by name. All the player has written of it, and true details of the place and the day beside it.`),
      talk: { type: "array", minItems: 0, maxItems: 5, description: `What the others there say, in the order it goes. Empty where ${name} is alone. ${name} has not said a word yet: no line answers, thanks or agrees with ${name}.`, items: record({
        who: words(1, 40, `Who speaks, by the name given above, or by what they do there. Never ${name}.`), says: words(4, 240, "Their very words, without quotation marks."),
      }) },
      closes: words(20, 260, `The last thing that happens before ${name} would have to say or do something, as it is seen.`),
      who: pick([NOBODY, ...known.map((one) => one.name)], "Whom it is mostly with."),
      ...couldField(name, language),
    }) },
    systemPrompt: [
      `You write the first page of a life-simulation game. In whatever is told and is not said by somebody, ${name} is "you", in the present tense. A player is ${name}, and ${person.opening ? "has written where and how it begins. What the player wrote is so." : "has left it to you where and how it begins: in the middle of an ordinary hour of this very day, in a place that belongs to this life, a moment before something begins."}`, worldLine({ person, opening: true, country, date, facts, rules }), sceneAdvice(life, person, date, person.opening),
      [`[${name}]`, person.age ? `${person.age} years old.` : "", person.work ? `Work: ${person.work}` : "", inTheirWords(person), nameTold(person)].filter(Boolean).join(" "),
      describeSkills(person.skills, { least: 45 }).slice(0, 8).join("\n"),
      relevant.length ? `[Of the story behind ${name}, in the player's words: it is true]\n${loreTold(relevant).join("\n")}\n${SECRETS_KEPT}` : "",
      reactionsTo(person),
      person.people.length ? `[People ${name} knows]\n${person.people.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${one.manner.replace(/[.\s]*$/, ".")}` : ""}`).join("\n")}` : "",
      named.length ? `[Others who are named, and whom ${name} has not met yet]\n${named.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${one.manner}` : ""}${one.voice?.way ? ` Speaks ${one.voice.way}.` : ""}${one.note ? ` ${text(one.note, 640)}` : ""}`).join("\n")}` : "",
      ahead.length ? `[For you alone: what comes about by itself on this day or the next. It has not happened yet and nobody speaks of it; nothing you write goes against it, but for what the player wrote]\n${ahead.map((one) => `- ${text(one, 420)}`).join("\n")}` : "",
      mute.length ? mute.join(", ") + ": show their movement or sounds in the narration. Give them no dialogue." : "",
      OPENING_RULE,
      `Only those are there who belong there. People talk as people talk, each in their own way. Never what ${name} feels, thinks, answers or decides: that is the player's. Whoever has not met ${name} does not know the name.`, inLanguage(language),
    ].filter(Boolean).join("\n\n"),
    userMessage: `[Where and how it begins, on ${dayName(date)}, in the player's words, where "I" is ${name}]\n${openingWords(person.opening) || "(Nothing was written of it.)"}`,
  };
};

// So long, the player has written their first page themselves: it stands as it is, and what is told is what comes after its last sentence.
export const OPENING_LONG = 420;
export const isOwnPage = (opening) => (opening?.length ?? 0) > OPENING_LONG;
// (Told as any other page, with an incident thought up for it first, the stranger before a bear's den was forgotten over a grey stone that
// a bear cub collected. What the player's scene waits for is what has to come.)
const goesOnKnown = (person, { others = [], could = [], ahead = [], lore = [], life, country = "", date = "", facts = "", rules = "" }) => {
  const mute = silentNames(person, [...others, ...could]);
  const entry = { date, text: person.opening };
  const possible = life && !person.term ? could.filter(one => actsHere(entry, one)) : could;
  const relevant = sceneLore(lore, life, entry);
  return [
    worldLine({ person, opening: true, country, date, facts, rules }), sceneAdvice(life, person, date, person.opening), whoTold(person), castTold(person, others),
    possible.length ? `[Some people of this world. Only if one of them is whom the scene waits for do they come; else it is somebody else]\n${possible.map((one) => `- ${one.name}, ${one.is}.${one.manner ? ` ${text(one.manner, 110)}` : ""}`).join("\n")}` : "",
    relevant.length ? `[Of the story behind ${person.name}, in the player's words: it is true]\n${loreTold(relevant).join("\n")}\n${SECRETS_KEPT}` : "",
    reactionsTo(person),
    ahead.length ? `[For you alone: what comes about by itself on this day or the next. Nobody speaks of it yet]\n${ahead.map((one) => `- ${text(one, 420)}`).join("\n")}` : "",
    `Whoever has not met ${person.name} knows only what they can have heard. ${mute.length ? `${mute.join(", ")}: no word is ever said by ${mute.length > 1 ? "any of them" : "them"}; one sees and hears what they do.` : ""}`.trim(),
  ];
};
// Who or what the scene is waiting for, settled by itself before it is told. (Left to settle it while it told, the 35B sent a letter or a
// raven that spoke, though the player had seen a human come through the trees.)
export const buildComesRequest = (person, given = {}) => ({
  tool: { name: "submit_comes", description: "What the scene is waiting for.", schema: record({
    seen: words(4, 160, "What is coming or about to happen at the end of the scene, exactly as the player has seen or heard it so far."),
    who: words(3, 120, "Who or what that is: for a person their name and what they are; for anything else what it is. It is just what the player has seen, and nothing instead of it."),
    looks: words(6, 140, "One or two particular things about them that one would remember. Nothing about eyes, gaze or voice."),
    here: words(10, 220, "Why they are here today, grounded in this place, their own business and what they could notice. Keep their reasons local unless the player established another connection."),
    first: words(10, 220, "What they do first, with everybody there as the scene has them."),
    asks: words(4, 160, `What they come to ask of ${person.name} or tell them, in their very words, as they would say it to somebody like that.`),
  }) },
  systemPrompt: [`A player has written the first scene of a life game. You settle what comes next. It is you who decide who and why, as it fits this world, this life and the player's scene.`, ...goesOnKnown(person, given), OPENING_RULE, inLanguage(given.language)].filter(Boolean).join("\n\n"),
  userMessage: `[The first scene, on ${dayName(given.date)}, in the player's words, where "I" is ${person.name}]\n${openingWords(person.opening)}\n\nWhat is the scene waiting for, and who or what is it?`,
});
const ended = (line) => text(line, 230).replace(/[.\s]*$/, "");
export const readComes = (answer) => (text(answer?.who).length > 2 && text(answer?.first).length > 9
  ? `${ended(answer.who)}. ${text(answer.looks) ? `To be remembered by: ${ended(answer.looks)}. ` : ""}Why, and not all of it is said: ${ended(answer.here)}. First: ${ended(answer.first)}. What it comes to in the end: “${ended(answer.asks)}”` : "");

const goesOnAsked = (name, comes) => `What the scene is waiting for, for you to tell: ${comes}\n\nGo on from the last sentence of the scene, in the same place and the same minute. Everybody whom the scene has there does something. Nothing of the scene is told again, and ${name} does and says nothing beyond what the player wrote. It stops when something has been said or done that calls for an answer. Write the headline first, in one line that begins with "# 1. ", and then ONE paragraph of 110 to 160 words, with two to four lines of speech between “ and ”. Its sentences are of different length, and most of them have more than one thing in them.`;
// (Told in rules alone it had a silence "heavier than the snow", and eyes that pierced. Shown one of another life, it tells. Its people are
// those of the pages' own example, so that readPages finds them where they do not belong.)
const SHOWN = Object.freeze({
  scene: "It has been snowing for three days. I am alone in the hut below the pass, with the old dog and wood for one more night. I am counting the logs when the dog gets up and looks at the door. Nobody comes over the pass in January. Then somebody knocks, twice. I take the axe from the wall and wait.",
  comes: "Ilse, an old woman from the weather station. To be remembered by: a rope around her waist that goes out into the snow. Why, and not all of it is said: her colleague has broken his leg at the fence, and she had seen the smoke of the hut. First: she pushes a bottle of milk through the gap of the door. What it comes to in the end: “Are you going to use that axe on me or on the fence?”",
  title: "Two Knocks and a Sledge",
  text: "The door opens as far as the snow lets it, and a glove comes through the gap and puts a bottle of milk on your floor. “I am coming in after that,” says a woman, “so whatever you are holding, hold it lower.” She has to push twice. She is sixty at least, with a rope around her waist, and the rope goes out into the snow behind her. The dog walks once around her, sniffs at the bottle and sits down on her foot. “Ilse,” she says. “From the weather station. You had smoke until Tuesday, and then you had less smoke.” She looks at your logs and counts them, too, you can see her lips move. Then the rope goes tight and nearly pulls her off her feet. “That is Bruno on the other end, and his leg is broken,” she says. “I can't get him over your fence alone. Are you going to use that axe on me or on the fence?”",
});
export const buildGoesOnRequest = (person, { comes = "", ...given } = {}) => ({
  systemPrompt: [
    "A player has written the first scene of a life game, and you tell what comes next. The player is \"you\", and all of it is told in the present tense, in plain and quick words, the way somebody with a good eye for people tells it. What the player wrote is so, and the player's scene decides the tone: where it is tense, it stays tense. Every sentence is something that is done, seen or said: no light, air, smell or silence, nothing that is \"heavy\", nobody's voice or gaze described, and never what it means. (What was asked and answered first is of another life: its manner is yours here, its people and things are not.)",
    ...goesOnKnown(person, given), OPENING_RULE, inLanguage(given.language),
  ].filter(Boolean).join("\n\n"),
  userMessage: `[The first scene, on ${dayName(given.date)}, in the player's words, where "I" is ${person.name}]\n${openingWords(person.opening)}\n\n${goesOnAsked(person.name, comes)}`,
  shown: [{ me: true, text: `[The first scene, in the player's words, where "I" is the player]\n${SHOWN.scene}\n\n${goesOnAsked("the player", SHOWN.comes)}` }, { text: `# 1. ${SHOWN.title}\n${SHOWN.text}` }],
});

// { where, entry }, or null. (Nothing the player's person is made to say; and what somebody asks there is answered there: put beside the
// people to talk with, it was "a weird chat at the start, but we did not even start the year", a player, 2026-12-24.)
export const readOpening = (answer, person, { date = "", named = [], life, storyNow } = {}) => {
  if (animalInScene(answer, silentNames(person, named))) return null;
  const lines = linesOf({ ...answer, closes: text(answer?.closes, 300) }).filter(line => !playerSpeaker(person, line.who))
    .map((line) => (line.who ? { ...line, says: asCalled(person, person.people.find((one) => one.name === line.who) ?? { name: line.who }, line.says) } : line));
  if (text(answer?.opens).length < 40) return null;
  const who = [...person.people, ...named].some((one) => one.name === answer.who) ? answer.who : "";
  // (What is seen first is longer than a line of a scene.)
  lines[0] = { who: "", says: whole(answer.opens, 620, 700) };
  if (lines.some(line => line.who ? takesWish(line.says, person.opening) : takesDecision(line.says, person.opening, person))) return null;
  if (!fitsScene(lines, person, { date, text: person.opening }, { life, storyNow, there: named })) return null;
  const introduced = introduction(person, lines, { date, life, storyNow });
  return {
    where: text(answer.where, 80), ...(introduced ? { introduced } : {}),
    entry: { id: OPENING_ID, date, round: 0, kind: "opening", title: text(answer.title, 100) || "Where it begins", text: "", lines: namedLines(lines, introduced), could: freshOptions(readCould(answer.could), { lines }), ...(who ? { who } : {}) },
  };
};

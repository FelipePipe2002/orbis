/*! Open Historia — the hours of a day in somebody's life © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/lifeClock.test.js
//
// "We have dates now, the thing is that if I want to do multiple things in the same day I can't" (a player, 2026-12-24). The date of
// a game moves by whole days; inside of one a person's life has five parts. `person.clock` is the one they are in, and is only there
// while a day is being lived in parts: a day that has passed ends in the next morning, as it always has.

export const PARTS = Object.freeze(["morning", "midday", "afternoon", "evening", "night"]);
export const isPart = (value) => PARTS.includes(value);
export const partNow = (person) => (isPart(person?.clock) ? person.clock : PARTS[0]);
// Some hours on: the next part of the day, or, out of the night, the next morning.
export const partAfter = (person) => { const at = PARTS.indexOf(partNow(person)); return at === PARTS.length - 1 ? { part: PARTS[0], nextDay: true } : { part: PARTS[at + 1], nextDay: false }; };
// Whether what a day brings has come by then: with the evening, unless its author has said when.
export const hasCome = (part, by) => PARTS.indexOf(by) >= PARTS.indexOf(isPart(part) ? part : "evening");

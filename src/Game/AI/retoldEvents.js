/*! Open Historia — whether two events tell one story, by what they mean © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/retoldEvents.test.js
//
// Of a player's 113 events the G20 met near Miami three times in six weeks,
// Rwanda left the Congo twice and a raid in Mali was told in July and in August.
// The headlines share too few words for localConsequences.js sameStory, which
// found one of six (2026-12-24). A sentence embedding is nearly the same for all
// of them.
//
// Where the player's own server offers an embedding model (Local AI Studio runs
// them on the processor, beside the model that writes), that one is asked: with
// Qwen3-Embedding every retelling of that game stood at 0.92 or more, and every
// next step of a story ("columns cross the border", "columns advance deep into
// Darfur") at 0.893 or less. Else the small model the game carries, which mixes
// the two up below 0.96, and says so only from there. Without either the words
// of the headline decide alone, as before. Nothing here ever fails a turn.

import { diffGameDays } from "../../runtime/gameDates.js";
import { cosine } from "../../runtime/embeddingModels.js";
import { createVectorReader, inTime } from "./vectorReader.js";

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export { embeddingModelFrom } from "./vectorReader.js";

// What meets every year is told every year.
export const WITHIN_DAYS = 200;
const EARLIER_MOST = 160;
export const taleOf = (event) => [text(event?.title, 160), text(event?.description, 300)].filter(Boolean).join(". ");
// The events a new one could be telling again: the latest.
export const earlierOf = (events) => {
  const told = list(events).filter((event) => text(event?.title, 1));
  const last = told.at(-1)?.date;
  return told.filter((event) => (diffGameDays(event.date, last) ?? 0) <= WITHIN_DAYS).slice(-EARLIER_MOST);
};

// `reader`: vectorReader.js; `ask` and `carried` make one.
export const createTales = ({ ask, carried, reader = null, waitMs = 12000, log = () => {} }) => {
  const vectors = reader ?? createVectorReader({ ask, carried, log });
  // (event, other) => whether they tell one story, for the events given; always no where they could not be read.
  const compare = async (events, { signal } = {}) => {
    const texts = list(events).map(taleOf).filter(Boolean);
    try {
      const model = texts.length > 1 ? await inTime(vectors.read(texts, { signal }), waitMs) : null;
      if (!model) return () => false;
      const vectorOf = (event) => vectors.vectorOf(model, taleOf(event));
      return (one, other) => {
        const [a, b] = [vectorOf(one), vectorOf(other)];
        return Boolean(a && b) && Math.abs(diffGameDays(one.date, other.date) ?? 0) <= WITHIN_DAYS && cosine(a, b) >= model.same;
      };
    } catch (error) {
      if (!signal?.aborted) log("Events could not be compared by what they mean; the words of their headlines decide.", error);
      return () => false;
    }
  };
  return { compare };
};

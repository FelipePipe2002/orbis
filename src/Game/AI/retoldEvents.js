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

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// How alike two events of one story are, by the model. Another model's figures mean something else, so only
// those that were measured are used.
const MEASURED = Object.freeze([{ names: /qwen3[-_ ]?embedding/i, same: 0.905 }]);
const CARRIED = Object.freeze({ id: "carried", same: 0.96 });
export const embeddingModelFrom = (models) => {
  for (const { names, same } of MEASURED) {
    const found = list(models).find((entry) => entry?.type === "embedding" && names.test(entry.id));
    if (found) return { id: found.id, same };
  }
  return null;
};

// What meets every year is told every year.
export const WITHIN_DAYS = 200;
const EARLIER_MOST = 160;
const KEPT_MOST = 1200;
export const taleOf = (event) => [text(event?.title, 160), text(event?.description, 300)].filter(Boolean).join(". ");
// The events a new one could be telling again: the latest.
export const earlierOf = (events) => {
  const told = list(events).filter((event) => text(event?.title, 1));
  const last = told.at(-1)?.date;
  return told.filter((event) => (diffGameDays(event.date, last) ?? 0) <= WITHIN_DAYS).slice(-EARLIER_MOST);
};

// `ask(texts, { signal })`: { model: { id, same }, vectors } of the player's server, or null where it has none.
// `carried(texts)`: the vectors of the model the game carries.
export const createTales = ({ ask, carried, waitMs = 12000, log = () => {} }) => {
  const kept = new Map(); // "model\ntext" -> vector: an event is read once a session.
  const missing = (id, texts) => [...new Set(texts)].filter((one) => !kept.has(`${id}\n${one}`));
  const keep = (id, texts, vectors) => {
    if (list(vectors).length !== texts.length) throw new Error("Not every event was read.");
    texts.forEach((one, at) => kept.set(`${id}\n${one}`, vectors[at]));
    while (kept.size > KEPT_MOST) kept.delete(kept.keys().next().value);
  };
  let server = null; // The model the player's server answered with last.
  const read = async (texts, { signal } = {}) => {
    try {
      const lacking = server ? missing(server.id, texts) : [...new Set(texts)];
      if (lacking.length) {
        const answer = await ask(lacking, { signal });
        if (answer) {
          keep(answer.model.id, lacking, answer.vectors);
          server = answer.model;
        } else server = null;
      }
      if (server && !missing(server.id, texts).length) return server;
      if (server) return await read(texts, { signal });
    } catch (error) {
      if (signal?.aborted) throw error;
      server = null;
      log("The server's embedding model did not answer; the game's own compares the events.", error);
    }
    const lacking = missing(CARRIED.id, texts);
    if (lacking.length) keep(CARRIED.id, lacking, await carried(lacking));
    return CARRIED;
  };
  // (event, other) => whether they tell one story, for the events given; always no where they could not be read.
  const compare = async (events, { signal } = {}) => {
    const texts = list(events).map(taleOf).filter(Boolean);
    let timer = null;
    try {
      const model = texts.length > 1 ? await Promise.race([read(texts, { signal }), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("It took too long.")), waitMs); })]) : null;
      if (!model) return () => false;
      const vectorOf = (event) => kept.get(`${model.id}\n${taleOf(event)}`);
      return (one, other) => {
        const [a, b] = [vectorOf(one), vectorOf(other)];
        return Boolean(a && b) && Math.abs(diffGameDays(one.date, other.date) ?? 0) <= WITHIN_DAYS && cosine(a, b) >= model.same;
      };
    } catch (error) {
      if (!signal?.aborted) log("Events could not be compared by what they mean; the words of their headlines decide.", error);
      return () => false;
    } finally {
      clearTimeout(timer);
    }
  };
  return { compare };
};

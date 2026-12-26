/*! Open Historia — texts as vectors, by whichever embedding model there is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/retoldEvents.test.js src/Game/AI/personMemory.test.js
//
// The model of the player's own server where it offers one whose figures were
// measured (Local AI Studio runs it on the processor, beside the model that
// writes), else the small one the game carries. A text is read once a session,
// and the vectors of one model are never held against another's.

import { cosine } from "../../runtime/embeddingModels.js";

const list = (value) => (Array.isArray(value) ? value : []);
const KEPT_MOST = 2400;

// `same`: how alike two tellings of one event are (retoldEvents.js); `near`: from where a page has to do with what is asked,
// out of all, and out of those lived with one person, who is spoken to (personMemory.js; measured on a life of forty pages), `asks`: what stands before a question. Another model's figures mean something else.
const MEASURED = Object.freeze([{ names: /qwen3[-_ ]?embedding/i, same: 0.905, near: [0.38, 0.33], asks: (what) => `Instruct: ${what}\nQuery: ` }]);
export const CARRIED = Object.freeze({ id: "carried", same: 0.96, near: [0.4, 0.3], asks: () => "" });
export const embeddingModelFrom = (models) => {
  for (const { names, ...figures } of MEASURED) {
    const found = list(models).find((entry) => entry?.type === "embedding" && names.test(entry.id));
    if (found) return { id: found.id, ...figures };
  }
  return null;
};

// `ask(texts, { signal })`: { model, vectors } of the player's server, or null where it has none.
// `carried(texts)`: the vectors of the model the game carries.
export const createVectorReader = ({ ask, carried, log = () => {} }) => {
  const kept = new Map(); // "model\ntext" -> vector
  const missing = (id, texts) => [...new Set(texts)].filter((one) => !kept.has(`${id}\n${one}`));
  const keep = (id, texts, vectors) => {
    if (list(vectors).length !== texts.length) throw new Error("Not every text was read.");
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
      log("The server's embedding model did not answer; the game's own reads the texts.", error);
    }
    const lacking = missing(CARRIED.id, texts);
    if (lacking.length) keep(CARRIED.id, lacking, await carried(lacking));
    return CARRIED;
  };
  return { read, vectorOf: (model, one) => kept.get(`${model.id}\n${one}`) };
};

class ReadTimeout extends Error {}
// Whatever takes longer than `ms` is done without.
export const inTime = async (work, ms) => {
  let timer = null;
  try {
    return await Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => reject(new ReadTimeout("It took too long.")), ms); })]);
  } finally {
    clearTimeout(timer);
  }
};

const BEHIND = 0.07;
const wordsOf = (value) => new Set(String(value).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3));
// The nearest of `docs` ([{ text, … }]) to what is asked, the nearest first: by meaning, and a little by the words they share,
// for a name says more than its sense. [] where nothing is near, or nothing could be read.
export const nearestTo = async (reader, question, docs, { what = "", most = 2, narrow = false, above = 0, waitMs = 4000, signal, onTimeout, sharedDeadline = false } = {}) => {
  if (!docs.length || !String(question).trim()) return [];
  const start = Date.now();
  try {
    const model = await inTime(reader.read(docs.map((doc) => doc.text), { signal }), waitMs);
    const asked = `${model.asks(what)}${String(question).trim().slice(0, 600)}`;
    // Give a conversation one deadline, even when both the pages and the question are slow.
    const remaining = sharedDeadline ? waitMs - (Date.now() - start) : waitMs;
    if (remaining <= 0) throw new ReadTimeout();
    const other = await inTime(reader.read([asked], { signal }), remaining);
    if (other.id !== model.id) return [];
    const at = reader.vectorOf(model, asked);
    const said = wordsOf(question);
    const found = docs.map((doc) => ({ doc, score: cosine(at, reader.vectorOf(model, doc.text)) + 0.04 * Math.min(3, [...wordsOf(doc.text)].filter((word) => said.has(word)).length) }))
      .filter(({ score }) => score >= model.near[narrow ? 1 : 0] + above).sort((one, two) => two.score - one.score).slice(0, most);
    // (What is much further than the nearest is only there because something has to be second.)
    return found.filter(({ score }) => score >= found[0].score - BEHIND).map(({ doc, score }) => ({ ...doc, score }));
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ReadTimeout) onTimeout?.({ waitMs, count: docs.length });
    return [];
  }
};

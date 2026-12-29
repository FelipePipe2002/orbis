/*! Open Historia — texts as vectors, by whichever embedding model there is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/vectorReader.test.js src/Game/AI/retoldEvents.test.js src/Game/AI/personMemory.test.js
//
// Automatic uses a measured model on the player's server, else the small one
// the game carries. A player can also name their own embedding model per role.
// Even two servers offering the same name may have unrelated vector spaces.

import { cosine } from "../../runtime/embeddingModels.js";

const list = (value) => (Array.isArray(value) ? value : []);
const KEPT_MOST = 2400;

// `same`: how alike two tellings of one event are (retoldEvents.js); `near`: from where a page has to do with what is asked,
// out of all, and out of those lived with one person, who is spoken to (personMemory.js; measured on a life of forty pages), `asks`: what stands before a question. Another model's figures mean something else.
const MEASURED = Object.freeze([{ names: /qwen3[-_ ]?embedding/i, same: 0.905, near: [0.38, 0.33], asks: (what) => `Instruct: ${what}\nQuery: ` }]);
export const CARRIED = Object.freeze({ id: "carried", same: 0.96, near: [0.4, 0.3], asks: () => "" });
// Only an explicit choice can use a model we have not measured. In particular,
// keep the stricter threshold for throwing away a possible retelling.
export const embeddingModelFor = (id) => {
  const measured = MEASURED.find(({ names }) => names.test(id));
  const { same, near, asks } = measured ?? CARRIED;
  return { id, same, near, asks };
};
export const embeddingModelFrom = (models) => {
  for (const { names } of MEASURED) {
    const found = list(models).find((entry) => entry?.type === "embedding" && names.test(entry.id));
    if (found) return embeddingModelFor(found.id);
  }
  return null;
};

// The on-device model already returns unit vectors. Other servers may return
// unnormalised floats. Without this check a long vector wins every comparison.
const unitVectors = (vectors, count) => {
  const dims = vectors?.[0]?.length;
  if (!dims || list(vectors).length !== count) throw new Error("Missing embeddings.");
  return vectors.map((vector) => {
    if (vector?.length !== dims) throw new Error("Inconsistent embedding dimensions.");
    let sum = 0;
    for (const value of vector) sum += value * value;
    if (!Number.isFinite(sum) || sum <= 0) throw new Error("Invalid embedding.");
    const norm = Math.sqrt(sum);
    return Float32Array.from(vector, value => value / norm);
  });
};

// The network stays in main.jsx. Resolve a route once per read or index
// batch, so an edit while the request is running cannot relabel its answer.
export const createEmbeddingEngine = ({
  getEmbeddingRoute, embedWithServer, log,
  carried = async (texts) => (await import("../../runtime/embeddingModel.js")).embedTexts(texts),
}) => {
  const ask = async (texts, { route, signal }) => {
    if (!route || route.mode === "builtin") return null;
    const answer = await embedWithServer(texts, { route, signal, choose: embeddingModelFrom });
    if (!answer) return null;
    const id = answer.model?.id;
    if (!id || (route.mode === "server" && id !== route.model)) throw new Error("Unexpected embedding model.");
    return {
      model: { ...embeddingModelFor(id), id: JSON.stringify([route.id, id]) },
      vectors: unitVectors(answer.vectors, texts.length),
    };
  };
  return {
    reader: createVectorReader({ ask, carried, log, getEmbeddingRoute }),
    // Automatic keeps idle indexing on this device, as before. Only a named
    // local embedding model may read the archive in the background.
    indexFor(role) {
      const route = getEmbeddingRoute(role);
      if (route?.mode !== "server") return null;
      return {
        id: route.id,
        async embedTexts(texts, { signal } = {}) {
          const answer = await ask(texts, { signal, route });
          if (!answer) throw new Error("The selected embedding model is unavailable.");
          return answer.vectors;
        },
      };
    },
  };
};

// `ask(texts, { signal })`: { model, vectors } of the player's server, or null where it has none.
// `carried(texts)`: the vectors of the model the game carries.
export const createVectorReader = ({ ask, carried, log = () => {}, getEmbeddingRoute = () => null }) => {
  const kept = new Map(); // "model\ntext" -> vector
  const missing = (id, texts) => [...new Set(texts)].filter((one) => !kept.has(`${id}\n${one}`));
  const keep = (id, texts, vectors) => {
    if (list(vectors).length !== texts.length) throw new Error("Not every text was read.");
    texts.forEach((one, at) => kept.set(`${id}\n${one}`, vectors[at]));
    while (kept.size > KEPT_MOST) kept.delete(kept.keys().next().value);
  };
  const readCarried = async texts => {
    const lacking = missing(CARRIED.id, texts);
    if (lacking.length) keep(CARRIED.id, lacking, await carried(lacking));
    return CARRIED;
  };
  const servers = new Map(); // The last answer per route, never the last role's model.
  const read = async (texts, { signal, role, builtin = false, fallbackTexts = texts } = {}) => {
    if (builtin) return readCarried(texts);
    const route = getEmbeddingRoute(role);
    const key = route?.id ?? "";
    try {
      let server = servers.get(key);
      // If Automatic discovered a different model halfway through, one more
      // pass fills the missing vectors. Never loop on a constantly changing
      // server or a set of texts larger than the cache itself.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const lacking = server ? missing(server.id, texts) : [...new Set(texts)];
        if (!lacking.length) break;
        const answer = await ask(lacking, { signal, route });
        if (!answer) { server = null; break; }
        keep(answer.model.id, lacking, answer.vectors);
        server = answer.model;
      }
      if (server && !missing(server.id, texts).length) {
        servers.set(key, server);
        return server;
      }
      servers.delete(key);
    } catch (error) {
      if (signal?.aborted) throw error;
      servers.delete(key);
      log("The server's embedding model did not answer; the game's own reads the texts.", error);
    }
    return readCarried(fallbackTexts);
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
export const nearestTo = async (reader, question, docs, { role, what = "", most = 2, narrow = false, above = 0, waitMs = 4000, signal, onTimeout, sharedDeadline = false } = {}) => {
  if (!docs.length || !String(question).trim()) return [];
  const start = Date.now();
  try {
    const texts = docs.map(doc => doc.text);
    const plain = String(question).trim().slice(0, 600);
    let model = await inTime(reader.read(texts, { signal, role }), waitMs);
    let asked = `${model.asks(what)}${plain}`;
    // Give a conversation one deadline, even when both the pages and the question are slow.
    const remaining = sharedDeadline ? waitMs - (Date.now() - start) : waitMs;
    if (remaining <= 0) throw new ReadTimeout();
    // If the server fails on the question, re-read the pages with the plain
    // question in one batch, within the same deadline.
    const other = await inTime(reader.read([asked], {
      signal, role, builtin: model === CARRIED, fallbackTexts: [...texts, plain],
    }), remaining);
    if (other.id !== model.id) {
      if (other !== CARRIED) return [];
      model = other;
      asked = plain;
    }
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

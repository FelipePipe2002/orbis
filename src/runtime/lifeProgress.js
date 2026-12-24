/*! Open Historia — how far the writing of a life has come © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "I started a game and I see empty, also I can't write actions" (a player, 2026-12-24): it takes a model on somebody's own computer a
// minute or two to write who they are, and nothing said so. AI/gameplay.js bringPersonToLife says here what it is at; the screens of a
// person (GameUI/lifeProgress.jsx) show it.
import { useSyncExternalStore } from "react";

export const LIFE_STEPS = Object.freeze(["who", "skills", "story", "seems", "opening"]);
let now = null;
const listeners = new Set();
const tell = (next) => { now = next; for (const listener of [...listeners]) listener(); };

export const lifeProgress = () => now;
// `steps`: those of LIFE_STEPS there will be. Each `at` is begun when the one before it is done; `done` of `of` parts of it.
export const beginLifeProgress = (steps) => tell({ steps: LIFE_STEPS.filter((step) => steps.includes(step)), at: "who", done: 0, of: 0, since: Date.now() });
export const moveLifeProgress = (at, done = 0, of = 0) => { if (now && now.steps.includes(at)) tell({ ...now, at, done, of }); };
export const endLifeProgress = () => { if (now) tell(null); };
const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const useLifeProgress = () => useSyncExternalStore(subscribe, lifeProgress, lifeProgress);

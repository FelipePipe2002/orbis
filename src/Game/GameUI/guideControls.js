/*! Orbis — the controls on this visit to a panel, AGPL-3.0-or-later (see LICENSE). */
import { advisorControlGuide } from "./advisorControlGuide.js";
import { forcesControlGuide } from "./forcesControlGuide.js";
import { lifeControlGuide } from "./lifeControlGuide.js";
import { governmentControlGuide } from "./governmentControlGuide.js";
import { timeControlGuide } from "./timeControlGuide.js";
import { conversationControlGuide } from "./conversationControlGuide.js";

export const controlGuide = { ...advisorControlGuide, ...forcesControlGuide, ...lifeControlGuide, ...governmentControlGuide, ...timeControlGuide, ...conversationControlGuide };

// One entry per kind of control, even when a list contains hundreds of
// contacts or old rounds. The individual rows remain pickable in the panel.
export function controlPath(keys) {
    const all = [...new Set(keys)].filter(key => Object.hasOwn(controlGuide, key));
    const main = all.filter(id => !["shared-resize", "shared-help", "shared-close"].includes(id));
    const ordered = main.filter(key => Number.isFinite(controlGuide[key].order))
        .sort((a, b) => controlGuide[a].order - controlGuide[b].order);
    const stops = (ordered.length ? ordered : main).slice(0, 4);
    return { all: [...new Set([...stops, ...main, ...all])], stops };
}

export function challengeFor(keys, current) {
    const available = [...new Set(keys)];
    if (available.length < 2) return null;
    const questions = available.filter(key => controlGuide[key]?.challenge);
    return questions.find(key => key !== current) ?? questions[0] ?? null;
}

export function clipControl(rect, bounds) {
    const left = Math.max(rect.left, bounds.left);
    const top = Math.max(rect.top, bounds.top);
    const right = Math.min(rect.right, bounds.right);
    const bottom = Math.min(rect.bottom, bounds.bottom);
    if (right - left < 3 || bottom - top < 3) return null;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
}

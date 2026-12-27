/*! Orbis — the controls on this visit to a panel, AGPL-3.0-or-later (see LICENSE). */
import { advisorControlGuide } from "./advisorControlGuide.js";
import { forcesControlGuide } from "./forcesControlGuide.js";
import { lifeControlGuide, lifePanels } from "./lifeControlGuide.js";
import { governmentControlGuide, governmentPanels } from "./governmentControlGuide.js";
import { timeControlGuide, timePanels } from "./timeControlGuide.js";
import { conversationControlGuide } from "./conversationControlGuide.js";

export const controlGuide = { ...advisorControlGuide, ...forcesControlGuide, ...lifeControlGuide, ...governmentControlGuide, ...timeControlGuide, ...conversationControlGuide };

// A control can be absent until the player has something to act on. Use
// the lesson's catalog, never the player's data or a live panel, to find it.
const forLife = new Set(["time-few-hours", "time-needed", "time-schedule", "time-start-life", "time-mine", "time-world"]);
const forCountry = new Set(["time-six-hours", "time-auto", "time-orders", "time-start-country", "time-stories",
    "time-enter-moment", "time-resume", "time-play", "time-pass", "time-decide"]);
export function panelControls({ person, espionage }) {
    const panels = {};
    const add = (to, key) => (panels[to] ??= []).push(key);
    const role = person ? lifePanels : governmentPanels;
    for (const [to, entries] of Object.entries(role)) {
        if (to === "me" && !person) continue;
        for (const key of Object.keys(entries)) add(to, key);
    }
    for (const [to, entries] of Object.entries(timePanels)) {
        for (const key of Object.keys(entries)) {
            if (!(person ? forCountry : forLife).has(key)) add(to, key);
        }
    }
    if (person) {
        add("me", "shared-myself");
        add("results", "shared-outcome");
    } else {
        for (const key of Object.keys(advisorControlGuide)) add("advisor", key);
        for (const key of Object.keys(forcesControlGuide)) add("forces", key);
    }
    for (const key of Object.keys(conversationControlGuide)) {
        if (key.startsWith("social-")) add("social", key);
        else if (key === "shared-copy") add("chat", key);
        else if (key.startsWith("shared-") && key !== "shared-stop") continue;
        else if (!person && (espionage || !(key === "talk-spy" || key.startsWith("intel-")))) add("chat", key);
    }
    return panels;
}

export const prerequisites = {
    "life-end-scene": "Open My days after the turn ends. Choose a recent scene that is still open.",
    "gov-edit-goal": "Set a standing goal in Actions first. You can edit it between turns.",
    "time-return": "Select an earlier round number with a full save. You can review the changes before confirming.",
};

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

// Control IDs survive a reordering of the buttons. A missing control is
// different from moving back a chapter, which lands on its last stop.
export function guidePosition({ all, stops }, choice = {}) {
    const saved = choice.id && all.includes(choice.id);
    const index = saved ? stops.indexOf(choice.id) : -1;
    const position = choice.id && !saved ? 0 : choice.position ?? 0;
    const cursor = index >= 0 ? index : position === -1 ? stops.length - 1 : Math.min(position, stops.length - 1);
    return { cursor, id: saved ? choice.id : stops[cursor] };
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

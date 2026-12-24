/*! Open Historia — the plan still in its box © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What a person sets out to do is written under Actions, and time passes from the Timeline: what is still in the box when it does counts,
// as anyone would expect. So both can see it, and it becomes a plan at one place.
import { useSyncExternalStore } from "react";
import { PLANS_MOST } from "../../runtime/person.js";
import { changePerson } from "./life.jsx";

let written = "";
const heard = new Set();
const listen = (tell) => { heard.add(tell); return () => heard.delete(tell); };
const read = () => written;

export const setPlanDraft = (text) => { written = String(text ?? ""); for (const tell of heard) tell(); };
export const usePlanDraft = () => useSyncExternalStore(listen, read);

const planId = () => `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
// Throws where it could not be saved; then it stays in its box.
export const keepPlanDraft = async () => {
    const text = written.trim();
    if (!text) return;
    let kept = false;
    await changePerson((now) => {
        if ((now.plans?.length ?? 0) >= PLANS_MOST) return now;
        kept = true;
        return { ...now, plans: [...(now.plans ?? []), { id: planId(), text }] };
    });
    if (kept && written.trim() === text) setPlanDraft("");
};

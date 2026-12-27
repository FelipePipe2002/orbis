/*! Orbis — the government order still in the box, AGPL-3.0-or-later (see LICENSE). */
import { createContext, useContext, useSyncExternalStore } from "react";

// Scope the live draft to the mounted game. Late completions from a closed
// campaign cannot write into the next game's composer or timeline.
export function createOrderDraft() {
    let current = { value: "" };
    let sending = false;
    const listeners = new Set();
    const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
    const read = () => current.value;
    const write = text => {
        // Even if the player retypes the same words, it is a new draft.
        current = { value: String(text ?? "") };
        for (const listener of listeners) listener();
    };
    // A save can return late. A chat can be closed and reopened while the
    // send waits for its date. Hold only until the text enters the queue
    // or conversation, never while waiting for another government's reply.
    const submit = async send => {
        if (sending || !read().trim()) return;
        sending = true;
        const submitted = current;
        let accepted = false;
        const accept = () => {
            if (accepted) return;
            accepted = true;
            sending = false;
            if (current === submitted) write("");
        };
        try {
            return await send(submitted.value.trim(), accept);
        } finally {
            if (!accepted) sending = false;
        }
    };
    return { read, write, subscribe, submit };
}

export function threadDraft(drafts, id) {
    const key = String(id);
    if (!drafts.has(key)) drafts.set(key, createOrderDraft());
    return drafts.get(key);
}

export const OrderDraftContext = createContext(createOrderDraft());
export function useOrderDraft() {
    const draft = useContext(OrderDraftContext);
    return [useSyncExternalStore(draft.subscribe, draft.read), draft.write, draft];
}

/*! Orbis — the government order still in the box, AGPL-3.0-or-later (see LICENSE). */
import { createContext, useContext, useSyncExternalStore } from "react";

// Scope the live draft to the mounted game. Late completions from a closed
// campaign cannot write into the next game's composer or timeline.
export function createOrderDraft() {
    let value = "";
    const listeners = new Set();
    const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
    const read = () => value;
    const write = text => {
        value = String(text ?? "");
        for (const listener of listeners) listener();
    };
    return { read, write, subscribe };
}

export const OrderDraftContext = createContext(createOrderDraft());
export function useOrderDraft() {
    const draft = useContext(OrderDraftContext);
    return [useSyncExternalStore(draft.subscribe, draft.read), draft.write];
}

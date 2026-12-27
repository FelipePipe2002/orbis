/*! Orbis — choosing what to do when a backup is incomplete, AGPL-3.0-or-later (see LICENSE). */
import { useEffect, useRef, useState } from "react";
import { Dialog } from "./orbis/Dialog.jsx";
import { Body, Button } from "./orbis/parts.jsx";

// The library and Diagnostics both save game ZIPs. Closing either screen
// must never count as permission to leave the restore points behind.
export function useGameHistoryChoice() {
    const [open, setOpen] = useState(false);
    const pending = useRef(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            pending.current?.("cancel");
            pending.current = null;
        };
    }, []);
    const onHistoryError = () => new Promise(resolve => {
        if (!mounted.current || pending.current) return resolve("cancel");
        pending.current = resolve;
        setOpen(true);
    });
    const choose = choice => {
        pending.current?.(choice);
        pending.current = null;
        setOpen(false);
    };
    const historyDialog = open && (
        <Dialog title="Couldn’t read round history" icon="book" onClose={() => choose("cancel")}>
            <Body className="orb-scroll">
                <p>Try again to include saved rounds. Without them, the imported game will open at the current round and you won’t be able to undo earlier turns. Your original game stays unchanged.</p>
                <div style={{ display: "flex", gap: "var(--orb-2)", flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <Button quiet onClick={() => choose("cancel")}>Cancel</Button>
                    <Button onClick={() => choose("omit")}>Export without history</Button>
                    <Button primary onClick={() => choose("retry")}>Retry</Button>
                </div>
            </Body>
        </Dialog>
    );
    return { onHistoryError, historyDialog };
}

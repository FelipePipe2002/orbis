/*! Open Historia — the corner a left-hand panel is sized by © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import React, { useCallback, useState } from "react";
import { clampPanelSize, keyedPanelSize, readPanelSize, writePanelSize } from "./panelSize.js";

const browserStorage = () => { try { return window.localStorage; } catch { return null; } };
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const screenRem = () => ({ width: window.innerWidth / remPx(), height: window.innerHeight / remPx() });

// The size the player gave this panel (nulls: its default), and how to set it.
export const usePanelSize = (panel) => {
    const [size, setSize] = useState(() => readPanelSize(browserStorage(), panel));
    const commit = useCallback((next) => {
        setSize(next);
        writePanelSize(browserStorage(), panel, next);
    }, [panel]);
    return [size, commit];
};

// Drag the panel's top right corner; the arrow keys do the same, and a double
// click or Home puts the default back. `axis`: "width" for a panel whose height
// has a handle of its own. Drawn on the panel, whose `panelRef` it measures.
export const PanelCorner = ({ panelRef, size, onCommit, axis = "both", shown = true }) => {
    const measured = () => {
        const box = panelRef.current?.getBoundingClientRect();
        return { width: (box?.width ?? 0) / remPx(), height: (box?.height ?? 0) / remPx() };
    };
    const kept = (next) => (axis === "width" ? { ...next, height: size.height } : next);
    const begin = (event) => {
        if (event.button) return;
        event.preventDefault();
        const from = { x: event.clientX, y: event.clientY, ...measured() };
        const handle = event.currentTarget;
        handle.setPointerCapture(event.pointerId);
        let latest = null;
        const move = (moved) => {
            latest = kept(clampPanelSize({
                width: from.width + (moved.clientX - from.x) / remPx(),
                height: from.height - (moved.clientY - from.y) / remPx(),
            }, screenRem()));
            // Straight onto the element: a render per pointer move would redraw every event card.
            const panel = panelRef.current;
            if (!panel) return;
            panel.style.width = `${latest.width}rem`;
            if (axis !== "width") panel.style.height = `${latest.height}rem`;
        };
        const end = () => {
            handle.removeEventListener("pointermove", move);
            handle.removeEventListener("pointerup", end);
            handle.removeEventListener("pointercancel", end);
            if (latest) onCommit(latest);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", end);
        handle.addEventListener("pointercancel", end);
    };
    const reset = () => onCommit(kept({ width: null, height: null }));
    return (
        <button
        type="button"
        className="oh-panel-corner"
        aria-label="Resize this panel"
        title="Drag to resize. Double-click for the usual size."
        tabIndex={shown ? 0 : -1}
        onPointerDown={begin}
        onDoubleClick={reset}
        onKeyDown={(event) => {
            const next = keyedPanelSize(event.key, measured(), { shift: event.shiftKey, screen: screenRem() });
            if (!next) return;
            event.preventDefault();
            onCommit(kept(next));
        }}
        style={{
            alignItems: "flex-start", background: "none", border: "none", color: "rgba(255,255,255,0.45)", cursor: axis === "width" ? "ew-resize" : "nesw-resize",
            display: "flex", height: "1.5rem", justifyContent: "flex-end", padding: "0.3rem", position: "absolute", right: 0, top: 0, touchAction: "none", width: "1.5rem", zIndex: 2,
        }}
        >
        <svg width="9" height="9" viewBox="0 0 9 9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
        <path d="M1 1h7v7M4.5 4.5 8 1" />
        </svg>
        </button>
    );
};

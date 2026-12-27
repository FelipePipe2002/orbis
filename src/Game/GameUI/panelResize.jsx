/*! Open Historia — the corner a left-hand panel is sized by © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import React, { useCallback, useState } from "react";
import { clampPanelSize, keyedPanelSize, readPanelSize, writePanelSize } from "./panelSize.js";
import "./panelResize.css";

const browserStorage = () => { try { return window.localStorage; } catch { return null; } };
export const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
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

// The panel's free edges, its top and its right, and the corner between them: drag any of the three. The arrow keys do the same on the
// corner, and a double click or Home puts the usual size back. `axis`: "height" for a panel whose width follows it (Rostra's phone).
// `top`: false for a panel that draws a handle of its own there. `heightVar`: the variable its height is kept in, where that is not
// the height itself. Drawn on the panel, whose `panelRef` it measures.
export const PanelCorner = ({ panelRef, size, onCommit, axis = "both", top = true, heightVar = "", shown = true }) => {
    const measured = () => {
        const box = panelRef.current?.getBoundingClientRect();
        return { width: (box?.width ?? 0) / remPx(), height: (box?.height ?? 0) / remPx() };
    };
    // What this handle does not move stays as it was.
    const kept = (next, moves) => ({ width: moves === "height" ? size.width : next.width, height: moves === "width" ? size.height : next.height });
    const begin = (moves) => (event) => {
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
            }, screenRem()), moves);
            // Straight onto the element: a render per pointer move would redraw every event card.
            const panel = panelRef.current;
            if (!panel) return;
            if (moves !== "height") panel.style.width = `${latest.width}rem`;
            if (moves !== "width") panel.style.setProperty(heightVar || "height", `${latest.height}rem`);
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
    const reset = () => onCommit({ width: null, height: null });
    return (
        <>
        {top && axis === "both" && <div aria-hidden="true" className="oh-panel-edge is-top" onPointerDown={begin("height")} onDoubleClick={reset} />}
        {axis === "both" && <div aria-hidden="true" className="oh-panel-edge is-right" onPointerDown={begin("width")} onDoubleClick={reset} />}
        <button
        type="button"
        className={axis === "height" ? "oh-panel-corner is-top" : "oh-panel-corner"}
        aria-label="Resize this panel" data-guide-control="shared-resize"
        title="Drag to resize. Double-click for the usual size."
        tabIndex={shown ? 0 : -1}
        onPointerDown={begin(axis)}
        onDoubleClick={reset}
        onKeyDown={(event) => {
            const next = keyedPanelSize(event.key, measured(), { shift: event.shiftKey, screen: screenRem() });
            if (!next) return;
            event.preventDefault();
            onCommit(kept(next, event.key === "Home" ? "both" : ["ArrowLeft", "ArrowRight"].includes(event.key) ? "width" : "height"));
        }}
        style={{ cursor: axis === "height" ? "ns-resize" : "nesw-resize" }}
        >
        {axis === "height" ? <i /> : <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6.5 1.5h4v4M5.5 10.5h-4v-4M10.2 1.8 1.8 10.2" />
        </svg>}
        </button>
        </>
    );
};

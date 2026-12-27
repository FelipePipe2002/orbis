/*! Open Historia — how large a left-hand panel is, and the size its player drags it to © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/GameUI/panelSize.test.js
//
// The Events panel was as wide as the Timeline's buttons and half as tall as
// the screen, for a month of fourteen stories: "the events tab is small" (a
// player, 2026-12-22). Each panel has its own default, and a size dragged to is
// kept on this device, per panel. Sizes are kept in rem, so they follow the
// interface's own scale. Import-free; panelResize.jsx is the handle.

export const PANEL_LIMITS = Object.freeze({ minWidth: 22, maxWidth: 90, minHeight: 20 });
// The room the top bar and the dock need above and below a panel.
export const PANEL_CLEARANCE_REM = 9;
// An arrow key on the focused handle; with Shift, four times.
export const PANEL_STEP_REM = 1;

export const PANEL_DEFAULTS = Object.freeze({
    // Text to read: as tall as the screen allows, and never over half the map.
    events: { width: 44, height: null, share: 48 },
    viewer: { width: 49, height: null, share: 54 },
    // "Make them bigger at least, or let me resize them" (a player, 2026-12-24).
    timeline: { width: 34, height: null, share: 44 },
    actions: { width: 38, height: null, share: 44 },
    chat: { width: 58, height: null, share: 100 },
    rostra: { width: 40, height: null, share: 100 },
});

const keyOf = (panel) => `oh-panel-size-${panel}`;
const finite = (value) => (Number.isFinite(value) && value > 0 ? value : null);

export const readPanelSize = (storage, panel) => {
    try {
        const saved = JSON.parse(storage?.getItem(keyOf(panel)) ?? "null");
        return { width: finite(saved?.width), height: finite(saved?.height) };
    } catch {
        return { width: null, height: null };
    }
};

export const writePanelSize = (storage, panel, size) => {
    try {
        if (!finite(size?.width) && !finite(size?.height)) storage?.removeItem(keyOf(panel));
        else storage?.setItem(keyOf(panel), JSON.stringify({ width: finite(size?.width), height: finite(size?.height) }));
    } catch { /* private mode or blocked storage: it is only a preference */ }
};

const between = (value, low, high) => Math.round(Math.min(Math.max(value, Math.min(low, high)), high) * 100) / 100;

// A size the screen can hold, in rem. `screen`: { width, height } in rem.
export const clampPanelSize = (size, screen) => ({
    width: finite(size?.width) && between(size.width, PANEL_LIMITS.minWidth, Math.min(PANEL_LIMITS.maxWidth, screen.width - 1)),
    height: finite(size?.height) && between(size.height, PANEL_LIMITS.minHeight, screen.height - PANEL_CLEARANCE_REM),
});

// The size as CSS. A panel that is not `tall` is as high as what it holds, up to the room there is. A dragged size is kept as it is, but the screen still caps
// it, so a smaller window or a phone never cuts the panel off.
export const panelSizeCss = (panel, size, { appHeight = "100vh", tall = true } = {}) => {
    const base = PANEL_DEFAULTS[panel] ?? PANEL_DEFAULTS.timeline;
    const room = `calc(${appHeight} - ${PANEL_CLEARANCE_REM}rem)`;
    return {
        width: finite(size?.width)
            ? `min(${size.width}rem, calc(100vw - 1rem))`
            : `min(max(${PANEL_LIMITS.minWidth}rem, min(${base.width}rem, ${base.share}vw)), calc(100vw - 1rem))`,
        height: finite(size?.height) ? `min(${room}, ${size.height}rem)` : tall ? room : "auto",
    };
};

// What a key does to the size, or null. The handle is the panel's top right
// corner: right is wider, up is taller, Home the default again.
export const keyedPanelSize = (key, current, { shift = false, screen }) => {
    const step = PANEL_STEP_REM * (shift ? 4 : 1);
    if (key === "Home") return { width: null, height: null };
    const moved = {
        ArrowRight: { ...current, width: current.width + step },
        ArrowLeft: { ...current, width: current.width - step },
        ArrowUp: { ...current, height: current.height + step },
        ArrowDown: { ...current, height: current.height - step },
    }[key];
    return moved ? clampPanelSize(moved, screen) : null;
};

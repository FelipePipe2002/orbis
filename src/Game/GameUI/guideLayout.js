/*! Orbis — placing the first-round guide around a live panel, AGPL-3.0-or-later (see LICENSE). */

const length = value => Number.isFinite(value) ? Math.max(0, value) : 0;

function opening(rect, width, height) {
    const left = rect?.left ?? rect?.x;
    const top = rect?.top ?? rect?.y;
    const right = left + length(rect?.width);
    const bottom = top + length(rect?.height);
    // During a drawer's entrance, padding must not leave a bright strip
    // where a hidden or still offscreen panel is about to appear.
    if (!(Math.min(width, right) > Math.max(0, left) && Math.min(height, bottom) > Math.max(0, top))) {
        return { left: 0, top: 0, width: 0, height: 0 };
    }
    const x = Math.max(0, left - 4);
    const y = Math.max(0, top - 4);
    return { left: x, top: y, width: Math.min(width, right + 4) - x, height: Math.min(height, bottom + 4) - y };
}

const overlap = (a, sizeA, b, sizeB) => Math.max(0, Math.min(a + sizeA, b + sizeB) - Math.max(a, b));

export function guideLayout(viewport, rect, card) {
    const width = length(viewport.width);
    const height = length(viewport.height);
    const hole = opening(rect, width, height);
    const w = length(card.width);
    const h = length(card.height);
    const right = Math.max(0, width - w);
    const bottom = Math.max(0, height - h);

    // Try the two reading positions first. Yield the outer margin before
    // covering a panel. A full-screen panel may leave no clear corner.
    let best;
    let covered = Infinity;
    for (const margin of [24, 6, 0]) {
        const x = Math.min(margin, right / 2);
        const y = Math.min(margin, bottom / 2);
        const corners = [[x, y], [right - x, bottom - y], [right - x, y], [x, bottom - y]];
        for (const [left, top] of corners) {
            const area = overlap(left, w, hole.left, hole.width) * overlap(top, h, hole.top, hole.height);
            if (area < covered) {
                best = { left, top };
                covered = area;
            }
            if (!area) return { hole, card: best };
        }
    }
    return { hole, card: best };
}

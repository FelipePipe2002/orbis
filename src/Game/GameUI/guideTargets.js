/*! Orbis — measure the real controls without using translated text or player data, AGPL-3.0-or-later (see LICENSE). */
import { guideLayout } from "./guideLayout.js";
import { clipControl, controlGuide } from "./guideControls.js";

const subjects = {
    me: ".oh-country-dossier", country: ".oh-country-dossier",
    actions: ".orders-panel", results: ".orders-panel", going: ".orders-panel", projects: ".orders-panel",
    skip: '[data-panel="timeline"]', history: '[data-panel="events"]', chat: '[data-panel="chat"]',
    advisor: ".oh-advisor-drawer", forces: '[data-guide-panel="forces"]',
    viewer: '[data-panel="viewer"]', social: '[data-panel="rostra"]',
};

// Clip every target against the scrollers around it. In particular the
// hit area of a cut-off row must not extend across a fixed Send button.
function controlsIn(panel, hole) {
    const clips = new Map();
    const bounds = panel.getBoundingClientRect();
    const entries = [];
    for (const node of panel.querySelectorAll("[data-guide-control]")) {
        const key = node.dataset.guideControl;
        if (!Object.hasOwn(controlGuide, key) || !node.getClientRects().length ||
            getComputedStyle(node).visibility !== "visible") continue;
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        let rect = clipControl(box, bounds);
        for (let p = node.parentElement; rect && p && p !== panel; p = p.parentElement) {
            if (!clips.has(p)) {
                const style = getComputedStyle(p);
                const clipped = style.overflowX !== "visible" || style.overflowY !== "visible";
                clips.set(p, clipped ? p.getBoundingClientRect() : null);
            }
            if (clips.get(p)) rect = clipControl(rect, clips.get(p));
        }
        const area = rect && {
            left: rect.left - hole.left, top: rect.top - hole.top, width: rect.width, height: rect.height,
        };
        entries.push({ key, node, area, disabled: !node.closest("[data-guide-example]") && node.matches(":disabled, [aria-disabled=true]") });
    }
    return entries;
}

// Opening the guide never changes the saved size or placement. Also put
// scrollers back where we found them when leaving a preview.
export function watchPanel(dialog, topic, report) {
    const card = dialog.querySelector(".guide-card");
    const opening = dialog.querySelector(".guide-opening");
    const original = new Map();
    let subject;
    let frame;
    const measure = () => {
        frame = 0;
        const layout = guideLayout(dialog.getBoundingClientRect(), subject?.getBoundingClientRect(), card.getBoundingClientRect());
        const { hole } = layout;
        Object.assign(opening.style, {
            left: hole.left + "px", top: hole.top + "px", width: hole.width + "px", height: hole.height + "px",
        });
        card.style.left = layout.card.left + "px";
        card.style.top = layout.card.top + "px";
        dialog.toggleAttribute("data-waiting", !hole.width);
        const entries = hole.width ? controlsIn(subject, hole) : [];
        report({ topic, entries, ready: Boolean(hole.width) });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const size = new ResizeObserver(schedule);
    size.observe(dialog);
    size.observe(card);
    const clear = () => {
        if (!subject) return;
        size.unobserve(subject);
        subject.removeEventListener("scroll", schedule, true);
        subject.removeAttribute("data-guide-subject");
    };
    // Lazy panels arrive after the dialog. Ignore mutations to the guide
    // itself so drawing an outline never schedules another measurement.
    const locate = records => {
        if (subject?.isConnected) {
            if (records.some(record => subject.contains(record.target))) schedule();
            return;
        }
        clear();
        subject = document.querySelector(subjects[topic]);
        if (subject) {
            subject.setAttribute("data-guide-subject", topic);
            size.observe(subject);
            subject.addEventListener("scroll", schedule, true);
        }
        schedule();
    };
    const changes = new MutationObserver(locate);
    changes.observe(document.body, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ["hidden", "data-guide-control", "disabled", "open", "aria-expanded", "class"],
    });
    locate([]);
    const reveal = node => {
        if (!subject?.contains(node)) return;
        for (let p = node.parentElement; p; p = p.parentElement) {
            if (!original.has(p)) original.set(p, { left: p.scrollLeft, top: p.scrollTop });
            if (p === subject) break;
        }
        node.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        schedule();
    };
    const stop = () => {
        changes.disconnect();
        clear();
        size.disconnect();
        cancelAnimationFrame(frame);
        for (const [node, pos] of original) {
            if (node.isConnected) node.scrollTo({ ...pos, behavior: "instant" });
        }
    };
    return { stop, reveal };
}

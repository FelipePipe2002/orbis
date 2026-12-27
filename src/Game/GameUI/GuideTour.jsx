/*! Orbis — walk through the real game panels, AGPL-3.0-or-later (see LICENSE). */
import { useLayoutEffect, useRef } from "react";
import { Button, Icon, Label, Panel, Paper, Scroll } from "./orbis/parts.jsx";
import { guideLayout } from "./guideLayout.js";
import "./guideTour.css";

// Use structural selectors. The translated name, saved size and current
// position of a panel can all differ between players.
const subjects = {
    me: ".oh-country-dossier", country: ".oh-country-dossier",
    actions: ".orders-panel", results: ".orders-panel",
    skip: '[data-panel="timeline"]', history: '[data-panel="events"]', chat: '[data-panel="chat"]',
};

function focusPanel(dialog, topic) {
    const card = dialog.querySelector(".guide-card");
    const opening = dialog.querySelector(".guide-opening");
    let subject;
    const place = () => {
        const layout = guideLayout(dialog.getBoundingClientRect(), subject?.getBoundingClientRect(), card.getBoundingClientRect());
        const { hole } = layout;
        opening.style.left = hole.left + "px";
        opening.style.top = hole.top + "px";
        opening.style.width = hole.width + "px";
        opening.style.height = hole.height + "px";
        card.style.left = layout.card.left + "px";
        card.style.top = layout.card.top + "px";
        dialog.toggleAttribute("data-waiting", !hole.width);
    };
    const size = new ResizeObserver(place);
    size.observe(dialog);
    size.observe(card);
    const clear = () => {
        if (!subject) return;
        size.unobserve(subject);
        subject.removeAttribute("data-guide-subject");
    };
    // Country and Actions can be lazy. Find the mounted panel again after
    // a replacement, without polling the map each frame.
    const locate = () => {
        if (subject?.isConnected) return;
        clear();
        subject = document.querySelector(subjects[topic]);
        if (subject) {
            subject.setAttribute("data-guide-subject", topic);
            size.observe(subject);
        }
        place();
    };
    const changes = new MutationObserver(locate);
    changes.observe(document.body, { childList: true, subtree: true });
    locate();
    return () => {
        changes.disconnect();
        clear();
        size.disconnect();
    };
}

export function GuideTour({ person, lessons, index, onMove, onClose, onTools, onTry }) {
    const dialog = useRef(null);
    const step = lessons[index];
    const last = index === lessons.length - 1;
    useLayoutEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    useLayoutEffect(() => focusPanel(dialog.current, step.to), [step.to]);
    const keyDown = event => {
        // The panel below is a preview. Do not pass its shortcuts through.
        event.stopPropagation();
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === "ArrowRight" && !last) onMove(index + 1);
        if (event.key === "ArrowLeft" && index) onMove(index - 1);
    };
    return (
        <dialog className="guide-tour" ref={dialog} aria-label="How to play"
            onCancel={event => { event.preventDefault(); onClose(); }} onKeyDown={keyDown}>
            <div className="guide-opening" aria-hidden="true" />
            <Panel engraved className="play-guide guide-card">
                <header className="guide-bar">
                    <Icon name="book" />
                    <strong>First round</strong>
                    <Button quiet onClick={onTools}><Icon name="search" />Find a tool</Button>
                    <Button quiet onClick={onClose} aria-label="Close guide" title="Close guide"><Icon name="close" /></Button>
                </header>
                <nav className="guide-stops" aria-label="First round">
                    {lessons.map(({ to, icon, label }, n) => (
                        <button type="button" key={to} title={label} aria-label={label}
                            aria-current={n === index ? "step" : undefined} onClick={() => onMove(n)}>
                            <Icon name={icon} />
                        </button>
                    ))}
                </nav>
                <Scroll key={step.to} className="guide-lesson" aria-live="polite" aria-atomic="true">
                    <Label as="div">{person ? "Playing as a person" : "Running a government"} · {index + 1} / {lessons.length}</Label>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                    <Paper><Label as="div">Example</Label>{step.example}</Paper>
                    <div className="guide-try">
                        <strong><Icon name={step.icon} />{step.label}</strong>
                        <span role="status">Opening panel…</span>
                        <Button quiet onClick={onTry}>Try it<Icon name="go" /></Button>
                    </div>
                </Scroll>
                <footer>
                    <Button quiet disabled={!index} onClick={() => onMove(index - 1)}><Icon name="back" />Previous</Button>
                    <Button primary onClick={() => last ? onClose() : onMove(index + 1)}>
                        {last ? "Finish tour" : "Next step"}<Icon name={last ? "check" : "next"} />
                    </Button>
                </footer>
            </Panel>
        </dialog>
    );
}

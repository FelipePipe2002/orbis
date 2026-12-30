/*! Orbis — walk through the real game controls, AGPL-3.0-or-later (see LICENSE). */
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Icon, Label, Meta, Panel, Paper, Scroll } from "./orbis/parts.jsx";
import { modalKey } from "./orbis/panelKeys.js";
import { challengeFor, controlGuide, controlPath, guidePosition, prerequisites } from "./guideControls.js";
import { watchPanel } from "./guideTargets.js";
import "./guideTour.css";

// These targets belong to the modal. They can select an explanation even
// for a disabled button, but never dispatch a click to the actual game.
function Spotlight({ entries, current, onPick, practicing }) {
    return (
        <div className="guide-opening" aria-hidden="true">
            {current?.area && !practicing && <div className="guide-ring" style={current.area} />}
            {entries.map(({ key, node, area }, n) => area && (
                <button key={n} type="button" className="guide-hit" style={area} tabIndex={-1}
                    data-pick={key} onMouseDown={e => e.preventDefault()} title={controlGuide[key].label} onClick={() => onPick(key, node)} />
            ))}
        </div>
    );
}

function ButtonList({ options, onPick, practicing }) {
    return (
        <div className="guide-picker">
            <Icon name="search" />
            <select aria-label="Choose a control" value="" onChange={e => onPick(e.target.value)}>
                <option value="" disabled>{practicing ? "Choose an answer" : "All controls"} ({options.length})</option>
                {options.map(id => <option value={id} key={id}>{controlGuide[id].label}</option>)}
            </select>
        </div>
    );
}

export function GuideTour({ lessons, index, onMove, onClose, onTools, onTry, onFirst, target, initialControl, onStep }) {
    const dialog = useRef(null);
    const watcher = useRef(null);
    const step = lessons[index];
    const [panel, setPanel] = useState(null);
    const [choice, setChoice] = useState({ id: initialControl });
    const [quiz, setQuiz] = useState(null);
    const here = panel?.topic === step.to && panel.ready;
    const entries = here ? panel.entries : [];
    const { all, stops } = controlPath(entries.map(entry => entry.key));
    const { cursor, id: selectedId } = guidePosition({ all, stops }, choice);
    const id = target ?? selectedId;
    const candidates = entries.filter(entry => entry.key === id);
    const current = candidates.find(entry => entry.node === choice.node) ??
        candidates.find(entry => entry.area) ?? candidates[0];
    const item = controlGuide[id];
    const extra = item && !stops.includes(id);
    const challenge = challengeFor(entries.filter(e => e.area).map(e => e.key), id);
    const practicing = Boolean(quiz && all.includes(quiz.id));
    const nextPanel = index + 1 < lessons.length;
    const last = !nextPanel && cursor + 1 >= stops.length;

    useLayoutEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    useLayoutEffect(() => {
        watcher.current = watchPanel(dialog.current, step.to, setPanel);
        return watcher.current.stop;
    }, [step.to]);

    // The selected control may be below the fold in a short or resized
    // panel. Repeated controls prefer a row already visible to the player.
    const selected = current?.node;
    useLayoutEffect(() => {
        if (here && id) onStep?.(index, id);
    }, [here, id, index, onStep]);
    // The question and the answer have different lesson trees. Keep the
    // chooser reachable for another try, even after a correct answer.
    useLayoutEffect(() => {
        if (quiz || choice.solved) dialog.current.querySelector(".guide-picker select")?.focus();
    }, [quiz, choice.solved]);
    useLayoutEffect(() => {
        if (selected) watcher.current.reveal(selected);
    }, [selected]);

    const chapter = (n, position = 0) => {
        setQuiz(null);
        setChoice({ position });
        onMove(n);
    };
    const choose = (key, node, solved = false) => {
        const position = stops.indexOf(key);
        setChoice({ id: key, node, position: position < 0 ? cursor : position, solved });
        setQuiz(null);
    };
    const pick = (key, node) => {
        if (practicing && key !== quiz.id) setQuiz({ ...quiz, missed: key });
        else choose(key, node, Boolean(practicing));
    };
    const advance = delta => {
        if (practicing) { setQuiz(null); return; }
        if (extra) { setChoice({ position: cursor }); return; }
        const dest = cursor + delta;
        if (dest >= 0 && dest < stops.length) setChoice({ position: dest });
        else if (delta > 0 && last) onClose();
        else if (delta > 0 || index) chapter(index + delta, delta < 0 ? -1 : 0);
    };
    const keyDown = event => {
        if (event.key === "Escape") return modalKey(event);
        event.stopPropagation();
        if (target) return;
        if (event.metaKey || event.ctrlKey || event.altKey || event.target.tagName === "SELECT") return;
        if (event.key === "ArrowRight" && !last && !practicing) advance(1);
        if (event.key === "ArrowLeft" && !practicing) advance(-1);
    };
    const title = item?.label ?? step.title;
    return (
        <dialog className="guide-tour" ref={dialog} aria-label="How to play"
            onCancel={event => { event.preventDefault(); onClose(); }} onKeyDown={keyDown}>
            <Spotlight entries={target ? [] : entries} current={current} onPick={pick} practicing={practicing} />
            <Panel engraved className="play-guide guide-card">
                <header className="guide-bar">
                    <Icon name="book" />
                    {target ? <strong>{step.label}</strong> :
                        onFirst ? <Button quiet onClick={onFirst}>First round</Button> :
                        <Button quiet onClick={() => chapter(0)}>Start over</Button>}
                    <Button quiet onClick={onTools}><Icon name="search" />Find a tool</Button>
                    <Button quiet onClick={onClose} aria-label="Close guide" title="Close guide"><Icon name="close" /></Button>
                </header>
                {target ? <>
                    <Scroll className="guide-lesson" aria-live="polite">
                        <h3>{title}</h3>
                        <p>{item.text}</p>
                        {!here ? <Meta as="p" role="status">Opening panel…</Meta> :
                            (!current || current.disabled) && <Paper>{prerequisites[target] ?? "Unavailable right now."}</Paper>}
                    </Scroll>
                    <footer><Button primary onClick={onClose}>Back to the game<Icon name="check" /></Button></footer>
                </> : <>
                {!onFirst && <nav className="guide-stops" aria-label="First round">
                    {lessons.map(({ to, icon, label }, n) => (
                        <button type="button" key={to} title={label} aria-label={label}
                            aria-current={n === index ? "step" : undefined} onClick={() => chapter(n)}>
                            <Icon name={icon} />
                        </button>
                    ))}
                </nav>}
                <Scroll key={step.to + id + Boolean(practicing)} className="guide-lesson" aria-live="polite" aria-atomic="true">
                    <Label as="div">{step.label}{!onFirst && <> · {index + 1} / {lessons.length}</>}</Label>
                    {practicing ? <>
                        <h3>Find it</h3>
                        <Paper>{controlGuide[quiz.id].challenge}</Paper>
                        {quiz.missed
                            ? <p><strong>{controlGuide[quiz.missed].label}</strong> · {controlGuide[quiz.missed].text} <span>Try another control.</span></p>
                            : <p>Pick a control in the panel or choose an answer below. Nothing you pick here takes effect.</p>}
                    </> : <>
                        <h3>{choice.solved && <Icon name="check" />}{title}</h3>
                        {choice.solved && <strong className="guide-solved">You found it!</strong>}
                        <p>{item?.text ?? step.text}</p>
                        {(item?.example || !item && step.example) && <Paper>{item?.example ?? step.example}</Paper>}
                        {current?.disabled && <Meta as="p">Unavailable right now.</Meta>}
                        {item && <Meta as="p">Pick a control in the preview to see what it does.</Meta>}
                    </>}
                    {all.length > 0 && <div className="guide-options">
                        <ButtonList options={all} onPick={pick} practicing={practicing} />
                        {challenge && !practicing && <Button quiet title="Practice finding a control" onClick={() => setQuiz({ id: challenge })}>
                            <Icon name="search" />Find it
                        </Button>}
                    </div>}
                </Scroll>
                <div className="guide-try">
                    {practicing ? <Button quiet onClick={() => setQuiz(null)}>Leave challenge</Button> :
                        <Button quiet onClick={onTry}><Icon name={step.icon} />Try it<Icon name="go" /></Button>}
                    {!here && <span role="status">Opening panel…</span>}
                    {here && !practicing && !extra && stops.length > 1 &&
                        <nav aria-label="Controls in this panel" className="guide-progress">
                            {stops.map((key, n) => <button key={key} type="button"
                                aria-current={n === cursor ? "step" : undefined} onClick={() => choose(key)}
                                title={controlGuide[key].label} aria-label={controlGuide[key].label}>{n + 1}</button>)}
                        </nav>}
                </div>
                <footer>
                    {practicing ? <Button primary onClick={() => choose(quiz.id)}>Show me<Icon name="go" /></Button> :
                        extra ? <Button primary onClick={() => advance(1)}>Resume tour<Icon name="next" /></Button> : <>
                            <Button quiet disabled={!index && cursor <= 0} onClick={() => advance(-1)}><Icon name="back" />Previous</Button>
                            <Button primary onClick={() => advance(1)}>
                                {last ? "Finish tour" : cursor + 1 >= stops.length ? "Next panel" : "Next step"}<Icon name={last ? "check" : "next"} />
                            </Button>
                        </>}
                </footer>
                </>}
            </Panel>
        </dialog>
    );
}

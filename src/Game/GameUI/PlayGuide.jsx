/*! Orbis — a walk through the first round, AGPL-3.0-or-later (see LICENSE). */
import { useLayoutEffect, useState } from "react";
import { lookupLabel } from "../../runtime/translator.js";
import { useBackToClose } from "../../runtime/backToClose.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { GuideTour } from "./GuideTour.jsx";
import { controlGuide, prerequisites } from "./guideControls.js";
import { Dialog } from "./orbis/Dialog.jsx";
import { Button, Field, Icon, Label, Meta, Paper, Row, Scroll, Tab, Tabs } from "./orbis/parts.jsx";
import { findTools, firstRound, guidePage, guideTools } from "./playGuide.js";
import "./playGuide.css";

export function GuideInvitation({ person, onAnswer }) {
    const [skip, setSkip] = useState(false);
    const dismiss = () => onAnswer(false, skip);
    useBackToClose(true, dismiss);
    return (
        <Dialog className="guide-invitation" icon={person ? "person" : "flag"}
            title={person ? "Character tutorial" : "Government tutorial"} onClose={dismiss} closeLabel="Not now">
            <Scroll>
                <h3>Take a tour of your first round?</h3>
                <p>{person
                    ? "Learn how to meet people, make plans and step into a scene."
                    : "Learn how to give orders, advance time and check the results."}</p>
                <Meta as="p">You can always open How to play from the game menu.</Meta>
                <label>
                    <input type="checkbox" checked={skip} onChange={event => setSkip(event.target.checked)} />
                    {person ? "Don’t ask again for character games" : "Don’t ask again for government games"}
                </label>
            </Scroll>
            <footer>
                <Button quiet onClick={dismiss}>Not now</Button>
                <Button primary onClick={() => onAnswer(true, skip)}>Start tutorial</Button>
            </footer>
        </Dialog>
    );
}

function Tools({ tools, topic, onGo, query, setQuery, onShow, previews }) {
    const [expanded, setExpanded] = useState(null);
    const matches = findTools(tools, query, lookupLabel);
    const here = !query && matches.find(tool => tool.to === topic);
    const ordered = here ? [here, ...matches.filter(tool => tool !== here)] : matches;
    return <>
        <div className="guide-search">
            <Icon name="search" />
            <Field type="search" aria-label="Find a tool" value={query} placeholder="Search by name or task"
                onChange={event => { setQuery(event.target.value); setExpanded(null); }} />
        </div>
        <Scroll key={query} className="guide-list">
            {!ordered.length && <div role="status">
                <p>No tools match this search.</p>
                <Button onClick={() => setQuery("")}>Show all tools</Button>
            </div>}
            {ordered.map(tool => {
                const id = tool.control;
                const item = controlGuide[id];
                const show = item && previews.some(lesson => lesson.to === tool.to);
                const opened = item && expanded === id;
                const choose = () => {
                    if (!item) onGo(tool.to);
                    else if (show) onShow(tool);
                    else setExpanded(opened ? null : id);
                };
                return <Row key={id ?? tool.to} onClick={choose} aria-expanded={item && !show ? opened : undefined}>
                    <Icon name={tool.icon} />
                    <span>
                        <strong>{item?.label ?? tool.label}</strong>
                        <Meta as="span">{item ? tool.label : tool.text}</Meta>
                        {opened && <span>{prerequisites[id] ?? item.text}</span>}
                    </span>
                    <Icon name={opened ? "back" : "next"} />
                </Row>;
            })}
        </Scroll>
    </>;
}

// Keep the last lesson in the open game's UI. Nothing here goes into its
// save, or calls the storyteller, or marks an event as read.
export function PlayGuide({ person, social, fronts, espionage, topic, lastStep, lastControl, onStep, onClose, onGo, onPreview }) {
    const initial = guidePage(topic, person);
    const mobile = useIsMobile();
    const tools = guideTools({ person, social, fronts, espionage });
    // The help button on a secondary tab describes exactly the open tab.
    // It must not navigate away, clear a selection or reopen an inbox.
    const contextual = initial.directory && ["going", "projects", "results", "chat", "viewer", "social", "advisor", "forces"].includes(initial.topic)
        ? tools.find(tool => tool.to === initial.topic) : null;
    const [detail, setDetail] = useState(Boolean(contextual && !mobile));
    const [directory, setDirectory] = useState(initial.directory && !detail);
    const [query, setQuery] = useState("");
    const [found, setFound] = useState(null);
    const [index, setIndex] = useState(topic ? initial.step : lastStep);
    const lessons = firstRound(person);
    const step = lessons[index];
    const move = n => { setIndex(n); onStep(n); };
    const inspect = detail || (topic && !initial.directory && index === initial.step);
    const preview = mobile ? null : found?.to ?? (directory ? null : inspect ? "inspect" : step.to);
    useLayoutEffect(() => {
        onPreview(preview);
        return () => onPreview(null);
    }, [preview, onPreview]);
    useBackToClose(true, onClose);
    if (preview && found) {
        return <GuideTour key={found.control} lessons={[found]} index={0} target={found.control}
            onClose={onClose} onTools={() => setFound(null)} />;
    }
    if (preview) {
        return <GuideTour key={detail ? "context" : "round"} lessons={detail ? [contextual] : lessons}
            index={detail ? 0 : index} onMove={move} onClose={onClose}
            initialControl={!topic && index === lastStep ? lastControl : undefined}
            onStep={detail ? undefined : onStep}
            onFirst={detail ? () => setDetail(false) : null}
            onTools={() => { setDetail(false); setDirectory(true); }}
            onTry={inspect ? onClose : () => onGo(step.to)} />;
    }
    return (
        <Dialog title="How to play" icon="book" className="play-guide" onClose={onClose} closeLabel="Close guide">
            <Tabs role="group" aria-label="How to play">
                <Tab role="button" aria-pressed={!directory} onClick={() => setDirectory(false)}>First round</Tab>
                <Tab role="button" aria-pressed={directory} onClick={() => setDirectory(true)}>Find a tool</Tab>
            </Tabs>
            {directory ? <Tools tools={tools} topic={initial.topic} onGo={onGo} query={query} setQuery={setQuery}
                onShow={setFound} previews={mobile ? [] : lessons} /> : <>
                <nav className="guide-steps" aria-label="First round">
                    {lessons.map(({ label, icon, to }, n) => (
                        <button type="button" key={to} aria-current={n === index ? "step" : undefined}
                            onClick={() => move(n)}>
                            <Icon name={icon} /><span>{label}</span>
                        </button>
                    ))}
                </nav>
                <Scroll key={step.to} className="guide-lesson" aria-live="polite">
                    <Label>{person ? "Playing as a person" : "Running a government"} · {index + 1} / {lessons.length}</Label>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                    <Paper><Label as="div">Example</Label>{step.example}</Paper>
                    <Button onClick={() => onGo(step.to)}><Icon name={step.icon} />{step.label}<Icon name="go" /></Button>
                    <Meta as="p">Open the screen to try it. Return to this guide from the game menu.</Meta>
                </Scroll>
                <footer>
                    <Button quiet disabled={!index} onClick={() => move(index - 1)}><Icon name="back" />Previous</Button>
                    {index > 0 && <Button quiet onClick={() => move(0)}>Start over</Button>}
                    {index === lessons.length - 1
                        ? <Button onClick={onClose}>Back to the game<Icon name="check" /></Button>
                        : <Button onClick={() => move(index + 1)}>Next step<Icon name="next" /></Button>}
                </footer>
            </>}
        </Dialog>
    );
}

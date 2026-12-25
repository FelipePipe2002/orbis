/*! Open Historia — a life while it is being written © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What the AI is at, step by step, wherever there is nothing else to show yet (runtime/lifeProgress.js).
import { Icon, Scale } from "./orbis/parts.jsx";
import { useEffect, useState } from "react";
import "./journal.css";
import { useLifeProgress } from "../../runtime/lifeProgress.js";

const STEP_TOLD = Object.freeze({
    who: "Your work, your home and the people you know",
    skills: "What you are good at",
    story: "The story behind you, and who knows what",
    seems: "What strangers take you for",
    opening: "Your first scene",
});

export const LifeProgress = () => {
    const progress = useLifeProgress();
    const [seconds, setSeconds] = useState(0);
    const since = progress?.since ?? 0;
    useEffect(() => {
        if (!since) return undefined;
        const count = () => setSeconds(Math.max(0, Math.floor((Date.now() - since) / 1000)));
        count();
        const timer = setInterval(count, 1000);
        return () => clearInterval(timer);
    }, [since]);
    if (!progress) return <div role="status" className="journal-progress">Writing who you are…</div>;
    const at = progress.steps.indexOf(progress.at);
    return (
        <div data-life-progress={progress.at} className="journal-progress">
        <Scale count={progress.steps.length} current={at} />
        <ol>
        {progress.steps.map((step, index) => (
            <li key={step} className={index < at ? "is-done" : index === at ? "is-now" : ""} aria-current={index === at ? "step" : undefined}>
            <i aria-hidden="true">{index < at ? <Icon name="check" /> : index === at ? <Icon name="time" /> : null}</i>
            <span>{STEP_TOLD[step]}</span>
            {index === at && progress.of > 1 && <small data-no-translate>{progress.done} / {progress.of}</small>}
            </li>
        ))}
        </ol>
        <p><span>A model on your own computer needs a minute or two for this. You can look around meanwhile.</span>{" "}<span data-no-translate aria-hidden="true">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span></p>
        </div>
    );
};

/*! Open Historia — who a person is, written again © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Until their first day has passed, the player may change the words their person was made of, and have it all written anew
// (AI/gameplay.js bringPersonToLife): under Actions where the AI made it all up, and else in "Myself", with those words.
import { GuidePreview } from "./GuideButton.jsx";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { ABOUT_MOST } from "../../runtime/person.js";
import { useLifeProgress } from "../../runtime/lifeProgress.js";
import { bringPersonToLife } from "../AI/gameplayLazy.js";
import { openLife } from "./life.jsx";
import { LifeProgress } from "./lifeProgress.jsx";

export const useLifeWriting = () => {
    const [error, setError] = useState("");
    const [mine, setMine] = useState(false);
    const working = Boolean(useLifeProgress()) || mine;
    const write = useCallback(async (about) => {
        setMine(true);
        setError("");
        try {
            const written = await bringPersonToLife({ about });
            // (The life begins with it: there it is.)
            if (written?.diary?.at(-1)?.kind === "opening") openLife("history");
            return true;
        } catch (failure) {
            setError(failure?.message || "The AI could not tell who this is. Try again.");
            return false;
        } finally { setMine(false); }
    }, []);
    return { working, error, write };
};

// Whoever has not been written yet is written as soon as this is on the screen.
export const useFirstWriting = (person) => {
    const preview = useContext(GuidePreview);
    const writing = useLifeWriting();
    const asked = useRef(false);
    const { write } = writing;
    useEffect(() => {
        if (preview || person.ready || asked.current) return;
        asked.current = true;
        void write(person.about);
    }, [person.ready, person.about, write, preview]);
    return writing;
};

export const LifeRewrite = ({ about, writing, label = "Write it again", onDone }) => {
    const [words, setWords] = useState(about);
    const { working, error, write } = writing;
    return (
        <div className="oh-life-rewrite">
        <textarea data-guide-control="life-starting-story" aria-label="Who you are" value={words} maxLength={ABOUT_MOST} rows={7} disabled={working} onChange={(event) => setWords(event.target.value)} />
        {working ? <LifeProgress /> : <button data-guide-control="life-rewrite" type="button" className="oh-tap-row oh-life-main" onClick={async () => { if (await write(words)) onDone?.(); }}>{label}</button>}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </div>
    );
};

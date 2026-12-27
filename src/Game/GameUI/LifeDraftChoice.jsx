/*! Orbis — a suggestion should never erase the player's writing, AGPL-3.0-or-later (see LICENSE). */
import { useState } from "react";
import { Button, Meta } from "./orbis/parts.jsx";
import "./lifeChoices.css";

// A suggestion can come from another panel (Plan it or People) as well as
// the ideas beside this field. Only an empty field can take it immediately.
export function useDraftChoice(draft, setDraft, box) {
    const [choice, setChoice] = useState(null);
    const write = text => {
        setChoice(null);
        setDraft(text);
    };
    const fill = text => {
        write(text);
        window.requestAnimationFrame(() => box.current?.focus());
    };
    const offer = suggestion => {
        if (draft.trim() && draft !== suggestion) setChoice({ draft, suggestion });
        else fill(suggestion);
    };
    const prompt = choice && choice.draft === draft && (
        <div className="life-draft-choice" role="group" aria-label="Replace your draft?">
            <Meta as="p" role="status"><span>Replace your draft?</span>{" "}<span data-no-translate>{choice.suggestion}</span></Meta>
            <Button data-guide-control="life-keep-draft" onClick={() => fill(draft)}>Keep my draft</Button>
            <Button data-guide-control="life-replace-draft" risk onClick={() => fill(choice.suggestion)}>Replace draft</Button>
        </div>
    );
    return { write, offer, prompt };
}

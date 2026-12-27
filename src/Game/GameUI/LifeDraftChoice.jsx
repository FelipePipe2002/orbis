/*! Orbis — a suggestion should never erase the player's writing, AGPL-3.0-or-later (see LICENSE). */
import { useCallback, useState } from "react";
import { Button, Meta } from "./orbis/parts.jsx";
import "./lifeChoices.css";

// A suggestion can come from another panel (Plan it or People) as well as
// the ideas beside this field. Only an empty field can take it immediately.
export function useDraftChoice(draft, setDraft, box, onFill) {
    const [choice, setChoice] = useState(null);
    const write = useCallback(text => {
        setChoice(null);
        setDraft(text);
    }, [setDraft]);
    const fill = useCallback(text => {
        write(text);
        if (onFill) onFill();
        else window.requestAnimationFrame(() => box.current?.focus());
    }, [box, onFill, write]);
    const offer = useCallback(suggestion => {
        if (draft.trim() && draft !== suggestion) setChoice({ draft, suggestion });
        else fill(suggestion);
    }, [draft, fill]);
    // A delayed rewrite belongs beside the words in the box *now*. Even an
    // empty box can be a newer edit that the player chose to make.
    const compare = (current, suggestion) => {
        if (current !== suggestion) setChoice({ draft: current, suggestion });
    };
    const prompt = choice && choice.draft === draft && (
        <div className="life-draft-choice" role="group" aria-label="Replace your draft?">
            <Meta as="p" role="status"><span>Replace your draft?</span>{" "}<span data-no-translate>{choice.suggestion}</span></Meta>
            <Button data-guide-control="life-keep-draft" onClick={() => fill(draft)}>Keep my draft</Button>
            <Button data-guide-control="life-replace-draft" risk onClick={() => fill(choice.suggestion)}>Replace draft</Button>
        </div>
    );
    return { write, offer, compare, prompt };
}

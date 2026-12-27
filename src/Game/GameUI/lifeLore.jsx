/*! Open Historia — the story behind the player's person, and who knows it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// In "Myself" (lifeDossier.jsx): what the player wrote, passage by passage in their own words, with who may know
// each (runtime/lore.js): the AI sees to that, from the words and from whom it is told in play. More can be written at any time.
import { useState } from "react";
import { LORE_MOST } from "../../runtime/lore.js";
import { addLore, changeLore } from "../AI/gameplayLazy.js";
import { cardStyle } from "./statParts.jsx";

const FIELD = { background: "var(--orb-paper)", border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", boxSizing: "border-box", color: "var(--orb-ink)", fontFamily: "var(--orb-body)", fontSize: "var(--orb-read)", lineHeight: 1.5, padding: "0.5rem 0.6rem", width: "100%" };
const TEXT = { color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.55, margin: 0, overflowWrap: "anywhere" };
const LABEL = { color: "var(--orb-muted)", display: "block", fontSize: "var(--orb-small)", fontWeight: 700, margin: "0.6rem 0 0.25rem" };
const LINK = { background: "none", border: "none", color: "var(--orb-brass-lit)", cursor: "pointer", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 650, minHeight: "1.8rem", padding: 0 };

// Who knows it, as the player's person does: that somebody was told behind their back, they do not.
const Known = ({ one }) => {
    const told = (one.told ?? []).filter((entry) => !entry.quiet);
    const knowing = [...one.who, ...told.map((entry) => entry.who)];
    return (one.known === "all"
        ? <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontWeight: 700 }}>No secret</span>
        : <span style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)", fontWeight: 700 }}>{one.known === "none" && !told.length ? "Secret: only you know" : <>Secret, known to{": "}{one.family && <span>your family</span>}{one.family && knowing.length > 0 && ", "}<span data-no-translate>{knowing.join(", ")}</span></>}</span>);
};

const Passage = ({ one, disabled, onChange }) => {
    const [draft, setDraft] = useState(null);
    const parts = (one.told ?? []).filter((entry) => entry.part && !entry.quiet);
    if (draft === null) {
        return (
            <article data-life-lore={one.known} style={{ ...cardStyle, marginTop: "0.6rem" }}>
            <div style={{ alignItems: "baseline", display: "flex", flexWrap: "wrap", gap: "0.1rem 0.7rem", justifyContent: "space-between", marginBottom: "0.3rem" }}>
            <b data-no-translate style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)" }}>{one.title}</b><Known one={one} />
            </div>
            <p data-no-translate style={TEXT}>{one.text}</p>
            {parts.map((entry) => <p key={entry.who} style={{ ...TEXT, color: "var(--orb-muted)", fontSize: "var(--orb-small)", marginTop: "0.3rem" }}><span data-no-translate>{entry.who}</span>{" "}<span>knows only this:</span>{" "}<span data-no-translate>{entry.part}</span></p>)}
            <button data-guide-control="life-edit-story" type="button" className="oh-tap-row" style={LINK} disabled={disabled} onClick={() => setDraft(one.text)}>Change it</button>
            </article>
        );
    }
    const keep = async (text) => { if (await onChange({ id: one.id, text })) setDraft(null); };
    return (
        <article style={{ ...cardStyle, marginTop: "0.6rem" }}>
        <label><span style={{ ...LABEL, marginTop: 0 }}>In your words. Who knows a secret stands in it too.</span><textarea data-guide-control="life-story-text" value={draft} rows={5} maxLength={1200} disabled={disabled} style={{ ...FIELD, resize: "vertical" }} onChange={(event) => setDraft(event.target.value)} /></label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.2rem 1.1rem", marginTop: "0.7rem" }}>
        <button data-guide-control="life-save-story" type="button" className="oh-tap-row oh-life-main" disabled={disabled || !draft.trim()} onClick={() => (draft.trim() === one.text ? setDraft(null) : keep(draft))}>{disabled ? "Reading it…" : "Keep it"}</button>
        <button data-guide-control="life-cancel-story" type="button" className="oh-tap-row" style={LINK} disabled={disabled} onClick={() => setDraft(null)}>Cancel</button>
        <button data-guide-control="life-remove-story" type="button" className="oh-tap-row" style={{ ...LINK, color: "var(--orb-brass-bright)", marginLeft: "auto" }} disabled={disabled} onClick={() => keep("")}>Take it out</button>
        </div>
        </article>
    );
};

export const LifeLore = ({ person, disabled }) => {
    const [more, setMore] = useState("");
    const [writing, setWriting] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const lore = person.lore ?? [];
    const knowing = (person.nameTo ?? []).filter((entry) => !entry.quiet).map((entry) => entry.who);
    const change = async (next) => {
        setError("");
        setBusy(true);
        try {
            await changeLore(next);
            return true;
        } catch (failure) {
            console.warn("[life] the story could not be saved.", failure);
            setError("That could not be saved. Try again.");
            return false;
        } finally { setBusy(false); }
    };
    const add = async () => {
        setBusy(true);
        setError("");
        try { await addLore({ text: more }); setMore(""); setWriting(false); } catch (failure) { setError(failure?.message || "That could not be saved. Try again."); } finally { setBusy(false); }
    };
    return (
        <div style={{ padding: "0.2rem 0.25rem 0" }}>
        {person.trueName && <p style={{ ...TEXT, marginTop: "0.5rem" }}><span>Your real name, which few know:</span>{" "}<b data-no-translate>{person.trueName}</b>{knowing.length > 0 && <>{" "}<span>You have told it to:</span>{" "}<span data-no-translate>{knowing.join(", ")}</span></>}</p>}
        {person.seems && <p style={{ ...TEXT, color: "var(--orb-text)", marginTop: "0.5rem" }}><span style={{ color: "var(--orb-muted)" }}>What people take you for:</span>{" "}<span data-no-translate>{person.seems}</span></p>}
        {lore.map((one) => <Passage key={one.id} one={one} disabled={disabled || busy} onChange={change} />)}
        {writing ? (
            <div style={{ marginTop: "0.8rem" }}>
            <label><span style={LABEL}>Your family, your past, your secrets. Say who knows a secret.</span><textarea data-guide-control="life-new-story" value={more} rows={7} maxLength={LORE_MOST} disabled={busy} style={{ ...FIELD, resize: "vertical" }} onChange={(event) => setMore(event.target.value)} /></label>
            <div style={{ display: "flex", gap: "1.1rem", marginTop: "0.5rem" }}>
            <button data-guide-control="life-add-story" type="button" className="oh-tap-row oh-life-main" disabled={busy || disabled || !more.trim()} onClick={add}>{busy ? "Reading it…" : "Add it"}</button>
            <button data-guide-control="life-close-story" type="button" className="oh-tap-row" style={LINK} disabled={busy} onClick={() => setWriting(false)}>Cancel</button>
            </div>
            </div>
        ) : <button data-guide-control="life-open-story" type="button" className="oh-tap-row" style={{ ...LINK, marginTop: "0.4rem" }} disabled={disabled} onClick={() => setWriting(true)}>{lore.length ? "Write more of it" : "Write the story behind you"}</button>}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </div>
    );
};

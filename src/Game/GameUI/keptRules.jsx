/*! Open Historia — the player's own rules for a game © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What the AI is told every time it writes for this game, in the player's words, and the records it keeps where a rule
// asks for one (runtime/kept.js). In Settings for whoever governs, and in "Myself" for whoever lives as a person.
import { useState } from "react";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { RECORD_MOST, RULES_MOST, RULE_MOST } from "../../runtime/kept.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { addRules, changeRecord, changeRule } from "../AI/gameplayLazy.js";
import { cardStyle } from "./statParts.jsx";

const FIELD = { background: "var(--orb-paper)", border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", boxSizing: "border-box", color: "var(--orb-ink)", fontFamily: "var(--orb-body)", fontSize: "var(--orb-read)", lineHeight: 1.5, padding: "0.5rem 0.6rem", resize: "vertical", width: "100%" };
const TEXT = { color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.55, margin: 0, overflowWrap: "anywhere" };
const SOFT = { color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.45, margin: 0 };
const LABEL = { color: "var(--orb-muted)", display: "block", fontSize: "var(--orb-small)", fontWeight: 700, margin: "0.6rem 0 0.25rem" };
const LINK = { background: "none", border: "none", color: "var(--orb-brass-lit)", cursor: "pointer", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 650, minHeight: "1.8rem", padding: 0 };
const ROW = { display: "flex", flexWrap: "wrap", gap: "0.2rem 1.1rem", marginTop: "0.5rem" };
const selectRules = (world) => world?.kept?.rules ?? null;

const Rule = ({ one, disabled, attempt }) => {
    const [draft, setDraft] = useState(null);
    if (!draft) {
        return (
            <article data-kept-rule={one.record ? "record" : "rule"} style={{ ...cardStyle, marginTop: "0.6rem" }}>
            <p data-no-translate style={{ ...TEXT, color: "var(--orb-text)", fontWeight: 650 }}>{one.what}</p>
            {one.record && (
                <div style={{ borderLeft: "2px solid var(--orb-line-chosen)", marginTop: "0.5rem", paddingLeft: "0.65rem" }}>
                {one.now ? <p data-no-translate style={{ ...TEXT, whiteSpace: "pre-line" }}>{one.now}</p> : <p style={SOFT}>Nothing to write down yet.</p>}
                {one.now && one.date && <p style={{ ...SOFT, marginTop: "0.2rem" }}><span>Written down on</span>{" "}<span data-no-translate>{formatGameDateReadable(one.date, "D MMMM YYYY") || one.date}</span></p>}
                </div>
            )}
            {!one.sorted && <p role="status" style={{ ...SOFT, marginTop: "0.35rem" }}>The AI is going through it. It already counts.</p>}
            <button data-guide-control="life-edit-rule" type="button" className="oh-tap-row" style={LINK} disabled={disabled} onClick={() => setDraft({ what: one.what, now: one.now })}>Change it</button>
            </article>
        );
    }
    const keep = async (event) => {
        event.preventDefault();
        const [what, now] = [draft.what.trim(), draft.now.trim()];
        if (await attempt(async () => { if (one.record && now !== one.now) await changeRecord({ id: one.id, now }); if (what && what !== one.what) await changeRule({ id: one.id, what }); })) setDraft(null);
    };
    return (
        <form onSubmit={keep} style={{ ...cardStyle, marginTop: "0.6rem" }}>
        <label><span style={{ ...LABEL, marginTop: 0 }}>Your rule</span><textarea data-guide-control="life-rule-text" value={draft.what} rows={2} maxLength={RULE_MOST} style={FIELD} onChange={(event) => setDraft({ ...draft, what: event.target.value })} /></label>
        {one.record && <label><span style={LABEL}>What is written down</span><textarea data-guide-control="life-rule-record" value={draft.now} rows={5} maxLength={RECORD_MOST} style={FIELD} onChange={(event) => setDraft({ ...draft, now: event.target.value })} /></label>}
        <div style={ROW}>
        <button data-guide-control="life-save-rule" type="submit" className="oh-tap-row oh-life-main" disabled={disabled || !draft.what.trim()}>Keep it</button>
        <button data-guide-control="life-cancel-rule" type="button" className="oh-tap-row" style={LINK} onClick={() => setDraft(null)}>Cancel</button>
        <button data-guide-control="life-remove-rule" type="button" className="oh-tap-row" style={{ ...LINK, color: "var(--orb-brass-bright)", marginLeft: "auto" }} disabled={disabled} onClick={() => attempt(() => changeRule({ id: one.id, what: "" }))}>Take it out</button>
        </div>
        </form>
    );
};

export const RULES_EXAMPLE = "Keep a list of who knows my real name\nNever reveal anything about my family\nMagic always has a price";
export const RULES_TOLD = "One rule to a line. The AI holds to them in everything it writes: events, talks, and what it remembers of older days. Ask it to keep a list or a count, and it will.";

export const KeptRules = ({ disabled }) => {
    const rules = useRuntimeState("world", selectRules) ?? [];
    const [more, setMore] = useState("");
    const [writing, setWriting] = useState(false);
    const [error, setError] = useState("");
    const attempt = async (work) => {
        setError("");
        try { await work(); return true; } catch (failure) {
            console.warn("[rules] could not be saved.", failure);
            setError("That could not be saved. Try again.");
            return false;
        }
    };
    const open = writing || !rules.length;
    return (
        <div data-kept-rules={rules.length} style={{ padding: "0.2rem 0.25rem 0" }}>
        <p style={{ ...SOFT, marginTop: "0.35rem" }}>{RULES_TOLD}</p>
        {rules.map((one) => <Rule key={one.id} one={one} disabled={disabled} attempt={attempt} />)}
        {open ? (
            <div style={{ marginTop: "0.6rem" }}>
            <textarea data-guide-control="life-new-rule" aria-label="Your rules for this game" value={more} rows={3} maxLength={4000} placeholder={RULES_EXAMPLE} style={FIELD} onChange={(event) => setMore(event.target.value)} />
            <div style={ROW}>
            <button data-guide-control="life-add-rule" type="button" className="oh-tap-row oh-life-main" disabled={disabled || !more.trim()} onClick={async () => { if (await attempt(() => addRules({ text: more }))) { setMore(""); setWriting(false); } }}>Add it</button>
            {rules.length > 0 && <button data-guide-control="life-close-rule" type="button" className="oh-tap-row" style={LINK} onClick={() => setWriting(false)}>Cancel</button>}
            </div>
            </div>
        ) : rules.length < RULES_MOST && <button data-guide-control="life-open-rule" type="button" className="oh-tap-row" style={{ ...LINK, marginTop: "0.4rem" }} disabled={disabled} onClick={() => setWriting(true)}>Add a rule</button>}
        {error && <div role="alert" style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>{error}</div>}
        </div>
    );
};

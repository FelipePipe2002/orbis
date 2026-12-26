/*! Open Historia — a conversation that could not be loaded or saved © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The strip the Diplomacy panel and the advisor show above a conversation that
// could not be loaded (nothing is saved until it is: saving the short list
// would overwrite the real one) or whose latest save failed (it is kept in
// memory for the Retry). The two sentences come from the caller, whole.
import { Icon } from "./orbis/parts.jsx";
import React from "react";

export default function StorageProblemNotice({ title, detail, onRetry, retrying = false, retryIcon = null }) {
    return (
        <div role="alert" style={{ alignItems: "center", background: "var(--orb-risk-bg)", borderBottom: "1px solid var(--orb-risk-line)", display: "flex", flexShrink: 0, gap: "0.6rem", padding: "0.5rem 0.85rem" }}>
            <Icon name="alert" />
            <div style={{ overflowWrap: "anywhere", flex: 1, minWidth: 0 }}>
                <div style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700 }}>{title}</div>
                {detail && <div style={{ color: "var(--orb-text)", fontSize: "var(--orb-meta)", marginTop: "0.1rem" }}>{detail}</div>}
            </div>
            {onRetry && (
                <button type="button" className="oh-tap-row" onClick={onRetry} disabled={retrying}
                style={{ alignItems: "center", background: "var(--orb-risk-bg)", border: "1px solid var(--orb-risk-line)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: retrying ? "default" : "pointer", display: "flex", flexShrink: 0, fontFamily: "var(--orb-body)", fontSize: "var(--orb-small)", fontWeight: 600, gap: "0.3rem", padding: "0.3rem 0.6rem" }}>
                    {retryIcon}{retrying ? "Retrying…" : "Retry"}
                </button>
            )}
        </div>
    );
}

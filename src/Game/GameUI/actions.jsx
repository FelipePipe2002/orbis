/*! Open Historia — portions (panel sizing on small screens) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import "./orders.css";
import "./planIdeas.css";
import { Button, Field, Figure, Icon, Label, Meta, Panel, Tab, Tabs, Write } from "./orbis/parts.jsx";
import { DockButton } from "./orbis/Frame.jsx";
import { dismissOnEscape, usePanelKeys } from "./orbis/panelKeys.js";
import { GuideButton, GuidePreview } from "./GuideButton.jsx";
import React from "react";
import { APP_HEIGHT, APP_HEIGHT_VAR, SAFE_BOTTOM, SAFE_LEFT, SAFE_TOP, useTouchPrimary } from "../../runtime/mobileUi.js";
import { isComposerSendKey, isComposing } from "../../runtime/composerKeys.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import dayjs from "dayjs";
import advancedFormat from "dayjs/plugin/advancedFormat";
import { logDebugEvent } from "../../runtime/debugLog.js";
import { useCountryDisplayName } from "../../runtime/polityNames.js";
import { assessGoalProgress, generateActionSuggestions, refinePlayerAction } from "../AI/gameplayLazy.js";
import { revertUnitOrder } from "../Map/unitsController.js";
import {
    buildActionDisplayText,
    mutateActionsState,
    normalizeActionEntry,
    readWorldState,
    writeActionsState,
    writeWorldState,
} from "../../runtime/gameState.js";
import { PLAYER_GOAL_MAX_CHARS, playerGoalEntryOf, playerGoalOf, withPlayerGoal } from "../../runtime/playerGoal.js";
import { TURN_RUNNING_NOTE, assertNoTurnRunning, isSimulationBusy } from "../AI/simulationStatus.js";
import { editableOrder, editQueued } from "./queuedEdit.js";
import { playerOrders } from "./roundActions.js";
import { useTurnRunning } from "./useTurnRunning.js";
import { LET_TIME_PASS } from "./life.jsx";
import { orderStep } from "./governmentOrders.js";
import { authorityForOrder, decisionPlans } from "./orderAuthority.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { refreshRuntimeState, subscribeRuntime } from "../../runtime/runtimeStore.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { useOrderDraft } from "./orderDraft.js";
import { useDraftChoice } from "./LifeDraftChoice.jsx";
import { uiString } from "../../runtime/translator.js";
import { useFailureReportButton } from "../../runtime/saveDebugLog.js";
import { queuedActionIds, selectSavedSuggestions, suggestionsFellBack } from "./actionSuggestions.js";
import { DecisionCard, useOpenDecision } from "./decisionCard.jsx";
import { OrderResults } from "./orderResults.jsx";
import { useUnseenEventIds } from "./useUnseenEvents.js";
import { withoutUnseenProjects } from "../../runtime/unseenEvents.js";
import { ProjectsBoard, ProjectsTabIcon } from "./projects.jsx";
import {
    PANEL_HEIGHT_VAR,
    actionsLayoutReducer,
    clampPanelHeight,
    initialActionsLayout,
    keyedPanelHeight,
    openSectionOf,
    panelHeightCss,
    readGoalOpen,
    readPanelHeight,
    writeGoalOpen,
    writePanelHeight,
} from "./actionsPanelLayout.js";
import { panelSizeCss } from "./panelSize.js";
import { PanelCorner, remPx, usePanelSize } from "./panelResize.jsx";

dayjs.extend(advancedFormat);

// The only fields this panel reads, so nothing else in game.json re-renders it.
const selectGameHeader = (game) => ({
    country: game?.country || "",
    gameDate: game?.gameDate || "",
    round: Number(game?.round) || 0,
});

const ACTIONS_STYLE_ID = "actions-style";

export const ensureActionsStyles = () => {
    if (typeof document === "undefined" || document.getElementById(ACTIONS_STYLE_ID)) {
        return;
    }

    const style = document.createElement("style");
    style.id = ACTIONS_STYLE_ID;
    style.textContent = `
    @keyframes actions-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
    }

    `;
    document.head.appendChild(style);
};

export const SparkleIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2L13.5 9.5L21 11L13.5 12.5L12 20L10.5 12.5L3 11L10.5 9.5L12 2Z" />
    </svg>
);

const StopIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
);

const SendIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
    </svg>
);

const SpinnerRing = ({ size = 14, tone = "currentColor" }) => {
    React.useEffect(() => {
        ensureActionsStyles();
    }, []);

    return (
        <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        style={{ animation: "actions-spin 0.7s linear infinite" }}
        >
        <circle cx="12" cy="12" r="8" stroke="var(--orb-line)" strokeWidth="2.2" />
        <path d="M12 4a8 8 0 0 1 8 8" stroke={tone} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
    );
};

const saveActions = async (actions) => writeActionsState(actions);

// Saves the diagnostics log with an AI failure attached at the top, or copies
// the failure alone while logging is off (runtime/saveDebugLog.js), as the
// advisor's report button does.
const FailureReportButton = ({ buildIncident }) => {
    const { busy, label, loggingOn, onClick } = useFailureReportButton({ buildIncident, copyIdleLabel: "Copy for a bug report" });
    return (
        <button
        type="button"
        className="oh-tap-row"
        disabled={busy}
        data-guide-control="gov-report"
        onClick={onClick}
        title={loggingOn
            ? "Saves the diagnostics log as a file, with this error's details at the top. Attach the file to your bug report."
            : "Copies this error's details. Diagnostics logging is off — turn it on in Settings → Diagnostics to save the full log instead."}
        style={{ background: "none", border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-brass-bright)", cursor: busy ? "default" : "pointer", flexShrink: 0, fontSize: "var(--orb-small)", fontWeight: 600, padding: "0.2rem 0.5rem" }}
        >
        {label}
        </button>
    );
};

// An amber line saying an AI answer is not the model's, with the report button
// when there is something to report.
const AiFailureNote = ({ children, incident }) => (
    <div role="status" style={{ alignItems: "center", color: "var(--orb-brass-bright)", display: "flex", flexWrap: "wrap", fontSize: "var(--orb-small)", gap: "0.4rem", lineHeight: "1.45" }}>
    <span style={{ flex: "1 1 12rem", minWidth: 0 }}>{children}</span>
    {incident && <FailureReportButton buildIncident={() => incident} />}
    </div>
);

const aiFailureIncident = (kind, title, { reason = "", rawResponse = "" } = {}) => ({
    kind,
    title,
    fields: [
        ["Failure reason", reason || "(unknown)"],
        ...(rawResponse ? [["Raw model response", rawResponse]] : []),
    ],
});

// What the panel says when the queue could not be written.
const ORDER_NOT_SAVED = "Your order could not be saved, so the next time skip would not see it. Try again.";
const ORDER_NOT_REMOVED = "The order could not be removed, so the next time skip would still carry it out. Try again.";

const createManualAction = (input, authorization, country) =>
normalizeActionEntry({
    ...(authorization ? { authorization, ownerCode: country } : {}),
    kind: "action",
    rawInput: input,
    source: "manual",
    status: "planned",
    text: input,
    title: input,
});

const normalizeSuggestionAction = (action) =>
normalizeActionEntry({
    ...action,
    source: "suggested",
    status: "planned",
});

// A queued troop order whose deletion undoes what it did to the map (#368).
const movesUnit = (action) => Boolean(action?.unitRevert) && (action.status ?? "planned") === "planned";

// locked: an order that moved a unit on the map (unitRevert) cannot be deleted
// while a turn runs, because deleting it moves the unit back, and the turn's
// world write would put the unit where it was. Other orders can: the turn reads
// the queue again before it writes it.
// One order, or one plan of a person's (lifeActions.jsx): what it is, in the words it was given, and the ✕.
export const OrderRow = ({ title = "", note = "", children, locked = false, deleteTitle, deleteLabel, onDelete = null, person = false,
    entry, onEdit, editLocked = locked, footer = null }) => {
    const description = React.useId();
    const [edit, setEdit] = React.useState(null);
    const trigger = React.useRef(null);
    const editor = React.useRef(null);
    React.useLayoutEffect(() => {
        if (edit?.original) editor.current?.scrollIntoView({ block: "nearest" });
    }, [edit?.original]);
    const cancel = () => {
        setEdit(null);
        requestAnimationFrame(() => trigger.current?.focus());
    };
    const save = async () => {
        if (!edit || edit.saving || editLocked || !onEdit || !edit.text.trim() || edit.text.trim() === edit.original.text) return;
        setEdit({ ...edit, saving: true });
        try {
            assertNoTurnRunning();
            if (await onEdit(edit.original, edit.text) === null) throw new Error("Your edit was not saved. Check the queue or try again.");
            cancel();
        } catch (error) {
            console.warn("[actions] edit could not be saved.", error);
            setEdit({ ...edit, error: true, saving: false });
        }
    };
    if (edit) return (
        <div className="order-row order-edit" ref={editor} onKeyDown={event => dismissOnEscape(event, () => { if (!edit.saving) cancel(); })}>
            <Write autoFocus aria-label="Queued text" value={edit.text} rows={3} maxLength={person ? 300 : undefined}
                disabled={edit.saving || editLocked || !onEdit} data-guide-control={person ? "life-queued-text" : "gov-queued-text"}
                onChange={event => setEdit({ ...edit, text: event.target.value, error: false })}
                onKeyDown={event => {
                    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !isComposing(event)) { event.preventDefault(); void save(); }
                }} />
            {edit.error && <p role="alert">Your edit was not saved. Check the queue or try again.</p>}
            <div>
                <Button quiet disabled={edit.saving} onClick={cancel} data-guide-control={person ? "life-cancel-queued" : "gov-cancel-queued"}>Cancel</Button>
                <Button primary disabled={edit.saving || editLocked || !onEdit || !edit.text.trim() || edit.text.trim() === edit.original.text}
                    onClick={save} data-guide-control={person ? "life-save-queued" : "gov-save-queued"}>{edit.saving ? "Saving…" : "Save"}</Button>
            </div>
        </div>
    );
    return (
        <>
        <div className="order-row">
            <div id={description}>
                {title && <strong data-no-translate>{title}</strong>}
                <div data-no-translate>{children}</div>
                {note && <Meta>{note}</Meta>}
            </div>
            {onEdit && <Button quiet ref={trigger} aria-describedby={description} disabled={editLocked}
                data-guide-control={person ? "life-edit-queued" : "gov-edit-queued"}
                onClick={() => { if (!isSimulationBusy()) setEdit({ original: entry, text: entry.text }); }}>Edit</Button>}
            {onDelete && <Button quiet risk onClick={onDelete} disabled={locked} title={deleteTitle} aria-label={deleteLabel} aria-describedby={description} data-guide-control={person ? "life-remove" : "gov-remove"}>
                <Icon name="close" />
            </Button>}
        </div>
        {footer}
        </>
    );
};

const ORDER_TYPES = {
    plan: "Planning only",
    work: "Approve work only",
    payment: "Approve payments only",
    both: "Approve work and payments",
    rejected: "Reject the proposal",
    postponed: "Postpone the decision",
    paid: "Record a payment",
    breach: "Report unauthorized work",
    diversion: "Report unauthorized payment",
};

const planName = plan => [plan.title || plan.text, formatGameDateReadable(plan.result?.date || plan.authorization?.date, "D MMM YYYY")].filter(Boolean).join(" · ");
const authorityField = { flex: "1 1 12rem", minWidth: 0, textOverflow: "ellipsis" };
const OrderAuthority = ({ choice, onChange, plans, disabled }) => {
    const { kind, orderId } = choice || {};
    const linked = kind && kind !== "plan";
    const receipt = kind === "paid" || kind === "diversion";
    const incident = kind === "breach" || kind === "diversion";
    const field = (key, label, maxLength, guide) => (
        <Field style={key === "amount" ? { ...authorityField, flexBasis: "7rem" } : authorityField}
            aria-label={label} placeholder={label} disabled={disabled} data-guide-control={guide}
            value={choice[key] || ""} maxLength={maxLength}
            onChange={event => onChange({ ...choice, [key]: event.target.value })} />
    );
    return (
        <div role="group" aria-label="Order type" style={{ display: "flex", flexWrap: "wrap", gap: "var(--orb-1)", marginTop: "var(--orb-2)" }}>
            <Field as="select" style={authorityField} aria-label="Order type" data-guide-control="gov-order-type" disabled={disabled} value={kind || ""}
                onChange={event => onChange(event.target.value ? { kind: event.target.value } : null)}>
                <option value="">Regular order</option>
                {Object.entries(ORDER_TYPES).map(([key, label]) => (key === "plan" || plans.length > 0 || key === kind) &&
                    <option key={key} value={key}>{label}</option>)}
            </Field>
            {linked && <Field as="select" style={authorityField} aria-label="Choose a proposal" data-guide-control="gov-order-plan" disabled={disabled}
                value={orderId || ""} onChange={event => onChange({ kind, orderId: event.target.value })}>
                <option value="">Choose a proposal</option>
                {plans.map(plan => <option key={plan.id} value={plan.id} data-no-translate>{planName(plan)}</option>)}
            </Field>}
            {incident && field("actor", "Responsible person or office", 200, "gov-order-actor")}
            {kind === "breach" && field("evidence", "Evidence of the work", 500, "gov-order-evidence")}
            {receipt && field("amount", "Amount paid", 90, "gov-order-amount")}
            {receipt && field("reference", "Receipt reference", 400, "gov-order-receipt")}
            {kind && <Meta role="status" style={{ flexBasis: "100%", lineHeight: 1.5 }}>
                {kind === "plan" && <span>Planning can proceed. Work and payments need a later decision.</span>}
                {linked && !incident && !receipt && <span>Queue this only to record a decision you have made.</span>}
                {receipt && <span>Include a number in the amount and a name or code in the receipt reference.</span>}
                {" "}<span>Editing your order clears this choice.</span>
            </Meta>}
        </div>
    );
};

const ActionItem = ({ action, onDelete, country, turnRunning, plans }) => {
    const normalized = normalizeActionEntry(action);

    if (!normalized) {
        return null;
    }

    const label = buildActionDisplayText(normalized);
    const showTitle = normalized.title && normalized.title !== label;
    const locked = turnRunning && movesUnit(normalized);
    const scope = normalized.source === "manual" && normalized.authorization;
    const target = scope && plans.find(plan => plan.id === scope.orderId);
    const note = scope ? <>
        <span>{ORDER_TYPES[scope.kind]}</span>
        {target && <span data-no-translate>{" · "}{planName(target)}</span>}
    </> : normalized.kind === "chat" ? "Diplomatic message" : "";

    return (
        <OrderRow title={showTitle ? normalized.title : ""} note={note} locked={locked}
            entry={normalized} editLocked={turnRunning}
            onEdit={!scope && editableOrder(normalized, country) ? (original, text) => mutateActionsState(queue => editQueued(queue, original, text, { country })) : null}
            deleteTitle={locked ? TURN_RUNNING_NOTE : "Delete action"} deleteLabel="Delete action" onDelete={onDelete}>
        {label}
        </OrderRow>
    );
};

// The caret of every collapsible part of the panel (the two lists and the
// standing goal), so the three read as one family.
const SectionCaret = ({ open }) => <Icon name={open ? "down" : "next"} />;
const SECTION_TITLE_STYLE = { font: "600 var(--orb-small)/1.35 var(--orb-display)", color: "var(--orb-brass-lit)", letterSpacing: ".07em", textTransform: "uppercase" };
export const PanelHeading = ({ children }) => <Label>{children}</Label>;
export const PanelEmpty = ({ children }) => <p style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontStyle: "italic", margin: 0 }}>{children}</p>;

const SectionHeader = ({ title, count, open, onToggle }) => (
    <button
    type="button"
    className="oh-tap-row"
    aria-expanded={open}
    data-guide-control="gov-fold"
    onClick={onToggle}
    style={{
        alignItems: "center",
        background: "none",
        border: "none",
        color: "var(--orb-text)",
        cursor: "pointer",
        display: "flex",
        flexShrink: 0,
        gap: "0.5rem",
        padding: "0.3rem 0",
        textAlign: "start",
        width: "100%",
    }}
    >
    <SectionCaret open={open} />
    <span style={{ ...SECTION_TITLE_STYLE, flex: 1 }}>{title}</span>
    <span data-no-translate style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>{count}</span>
    </button>
);

// The same analysis can offer an editable personal draft or a government
// order. Only the latter is queued immediately, through the regular checks.
export const SuggestionCard = ({ topic, onPick, queuedIds, person = false, disabled = false }) => (
    <details className="action-topic" onToggle={event => {
        if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "nearest" });
    }}>
        <summary>
            <span data-no-translate>
                {topic.category && <span className="action-category">{topic.category}</span>}
                <strong>{topic.title}</strong>
            </span>
            <Icon name="down" />
        </summary>
        <div className="action-options">
            {topic.description && <p data-no-translate>{topic.description}</p>}
            <Label>Possible responses</Label>
            {topic.actions.map(action => {
                const queued = queuedIds?.has(person ? action.text : action.id);
                return (
                    <button key={action.id} type="button" disabled={disabled || queued}
                        data-guide-control={person ? "life-choose-plan" : "gov-pick"}
                        onClick={() => onPick(action)}>
                        <span data-no-translate><b>{action.title}</b><span>{action.text}</span></span>
                        {queued ? <span className="action-queued">Queued</span> : <Icon name={person ? "edit" : "go"} />}
                    </button>
                );
            })}
        </div>
    </details>
);

const goalButtonStyle = (enabled, tone = "neutral") => ({
    background: tone === "primary" ? (enabled ? "var(--orb-hover)" : "var(--orb-raised)") : "none",
    border: tone === "primary" ? "1px solid var(--orb-line)" : "1px solid var(--orb-line-soft)",
    borderRadius: "var(--orb-radius-in)",
    color: enabled ? "var(--orb-text)" : "var(--orb-muted)",
    cursor: enabled ? "pointer" : "not-allowed",
    fontFamily: "var(--orb-body)",
    fontSize: "var(--orb-small)",
    fontWeight: 600,
    padding: "0.3rem 0.7rem",
});

// How far the goal has come (gameplay.js assessGoalProgress): read on demand,
// since every reading is a request, and marked when a turn has passed since.
const GoalProgress = ({ country, round, turnRunning }) => {
    const stored = useRuntimeState("world", (world) => JSON.stringify(playerGoalEntryOf(world, country)?.progress ?? null), country);
    const progress = React.useMemo(() => JSON.parse(stored || "null"), [stored]);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState("");
    const [open, setOpen] = React.useState(false);

    const assess = async () => {
        if (busy || turnRunning) return;
        setBusy(true);
        setError("");
        try {
            const reading = await assessGoalProgress();
            logDebugEvent("action", `Goal progress assessed: ${reading?.progress ?? "?"}/100`);
        } catch (assessError) {
            console.error("Failed to assess goal progress:", assessError);
            setError(String(assessError?.message || "The goal could not be assessed. Try again."));
        } finally {
            setBusy(false);
        }
    };

    const muted = { color: "var(--orb-muted)", fontSize: "var(--orb-small)" };
    if (!progress) {
        return (
            <div style={{ alignItems: "center", display: "flex", gap: "0.5rem", justifyContent: "space-between" }}>
            <span style={muted}>{error || "How far has it come?"}</span>
            <button type="button" className="oh-tap-row" disabled={busy || turnRunning} data-guide-control="gov-assess" onClick={() => void assess()} style={goalButtonStyle(!busy && !turnRunning)}>
            {busy ? "Assessing…" : "Assess progress"}
            </button>
            </div>
        );
    }

    const change = Number.isFinite(progress.previous) ? progress.progress - progress.previous : 0;
    const stale = progress.round && round && round > progress.round;
    const list = (title, items) => items.length > 0 && (
        <div>
        <span style={{ ...muted, fontWeight: 700 }}>{title}</span>
        <ul style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: "1.45", margin: "0.15rem 0 0", paddingLeft: "1.1rem" }}>
        {items.map((item) => <li key={item}>{item}</li>)}
        </ul>
        </div>
    );
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
        <div style={{ alignItems: "center", display: "flex", gap: "0.5rem" }}>
        <div role="progressbar" aria-label="Goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.progress}
        style={{ background: "var(--orb-hover)", borderRadius: "var(--orb-radius-in)", flex: 1, height: "6px", overflow: "hidden" }}>
        <div style={{ background: "var(--orb-raised)", height: "100%", width: `${progress.progress}%` }} />
        </div>
        <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700 }}>{progress.progress}%</span>
        {change !== 0 && <span style={{ color: change > 0 ? "var(--orb-good)" : "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>{change > 0 ? `+${change}` : change}</span>}
        <button type="button" className="oh-tap" disabled={busy || turnRunning} data-guide-control="gov-assess" onClick={() => void assess()}
        title={turnRunning ? "A turn is running." : "Assess again"} aria-label="Assess progress again"
        style={{ background: "none", border: "none", color: "var(--orb-muted)", cursor: busy || turnRunning ? "not-allowed" : "pointer", fontSize: "var(--orb-small)", padding: 0 }}>
        {busy ? "…" : "↻"}
        </button>
        </div>
        <button type="button" className="oh-tap" data-guide-control="gov-progress" onClick={() => setOpen((value) => !value)} aria-expanded={open}
        style={{ background: "none", border: "none", color: "var(--orb-text)", cursor: "pointer", fontSize: "var(--orb-small)", lineHeight: "1.45", padding: 0, textAlign: "start" }}>
        {progress.summary}
        </button>
        {open && (
            <>
            {list("Reached", progress.achieved)}
            {list("In the way", progress.obstacles)}
            {list("Next steps", progress.nextSteps)}
            </>
        )}
        <span style={muted}>
        {error || `As of ${progress.asOf || "an earlier turn"}${stale ? " — a turn has passed since; ↻ to update" : ""}. ${open ? "" : "Click the summary for details."}`}
        </span>
        </div>
    );
};

// The player's standing goal (runtime/playerGoal.js): the direction behind the
// orders. The advisor, the time skip and the suggestions are told it; a foreign
// leader never is. Locked while a turn runs, because the turn writes the world
// it lives in.
//
// `open` and `onToggle`: the card minimizes to its header row (the goal on one
// line and how far it has come), and the panel minimizes it whenever one of
// the order lists opens (actionsPanelLayout.js). Writing the goal always shows
// the whole card.
const StandingGoal = ({ country, round, gameDate, isOpen, open = true, onToggle }) => {
    const goal = useRuntimeState("world", (world) => playerGoalOf(world, country), country);
    const percent = useRuntimeState("world", (world) => {
        const value = Number(playerGoalEntryOf(world, country)?.progress?.progress);
        return Number.isFinite(value) ? value : null;
    }, country);
    const turnRunning = useTurnRunning(isOpen);
    const [editing, setEditing] = React.useState(false);
    const [draft, setDraft] = React.useState("");
    const [saving, setSaving] = React.useState(false);
    const [error, setError] = React.useState("");
    const draftRef = React.useRef(null);
    const editGoal = React.useRef(null);
    const isTouch = useTouchPrimary();

    React.useEffect(() => {
        if (!isOpen) {
            setEditing(false);
            setError("");
        }
    }, [isOpen]);

    React.useEffect(() => {
        if (editing) draftRef.current?.focus();
    }, [editing]);

    if (!country) return null;

    const lockedNote = "A turn is running. The goal can be changed once it ends.";

    const startEditing = () => {
        if (turnRunning) return;
        setDraft(goal);
        setError("");
        setEditing(true);
    };

    const save = async (text) => {
        if (saving) return;
        if (isSimulationBusy()) {
            setError(lockedNote);
            return;
        }
        setSaving(true);
        setError("");
        try {
            const current = await readWorldState({ force: true });
            await writeWorldState(withPlayerGoal(current, country, text, { round, date: gameDate }));
            const wording = String(text || "").trim();
            logDebugEvent("action", wording ? `Standing goal set: ${wording}` : "Standing goal cleared");
            setEditing(false);
        } catch (saveError) {
            console.error("Failed to save the standing goal:", saveError);
            setError("The goal could not be saved. Try again.");
        } finally {
            setSaving(false);
        }
    };

    const canSave = !saving && !turnRunning && draft.trim() !== goal;

    const handleKeyDown = (event) => {
        if (isComposerSendKey(event, { touch: isTouch })) {
            event.preventDefault();
            if (canSave) void save(draft);
        }
    };
    const cancelGoal = () => {
        if (saving) return;
        setEditing(false);
        setError("");
        requestAnimationFrame(() => editGoal.current?.focus());
    };

    const label = (
        <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
        Standing goal
        </span>
    );

    if (editing) {
        return (
            <div onKeyDown={event => dismissOnEscape(event, cancelGoal)} style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", display: "flex", flexDirection: "column", gap: "0.45rem", padding: "0.6rem 0.75rem" }}>
            {label}
            <Write ref={draftRef} className="actions-composer orders-goal"
            data-guide-control="gov-goal-text"
            aria-label="Standing goal"
            maxLength={PLAYER_GOAL_MAX_CHARS}
            placeholder="What is your government steering toward? e.g. Keep out of the war and grow the economy"
            rows={2}
            value={draft}
            enterKeyHint="enter"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            />
            <div style={{ alignItems: "center", display: "flex", gap: "0.4rem", justifyContent: "flex-end" }}>
            {goal && (
                <button type="button" className="oh-tap-row" disabled={saving || turnRunning} data-guide-control="gov-clear-goal" onClick={() => void save("")} style={{ ...goalButtonStyle(!saving && !turnRunning), marginRight: "auto" }}>
                Clear goal
                </button>
            )}
            <button type="button" className="oh-tap-row" data-guide-control="gov-cancel-goal" onClick={cancelGoal} style={goalButtonStyle(true)}>
            Cancel
            </button>
            <button type="button" className="oh-tap-row" disabled={!canSave} data-guide-control="gov-save-goal" onClick={() => void save(draft)} style={goalButtonStyle(canSave, "primary")}>
            {saving ? "Saving…" : "Save"}
            </button>
            </div>
            {(error || turnRunning) && (
                <span style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>{error || lockedNote}</span>
            )}
            </div>
        );
    }

    if (!goal) {
        return (
            <button
            type="button"
            className="orb-button orders-set-goal"
            disabled={turnRunning}
            data-guide-control="gov-set-goal"
            ref={editGoal}
            onClick={startEditing}
            title={turnRunning ? lockedNote : "Your advisor, the time skip and the AI suggestions steer by it. Foreign leaders never see it."}
            >
            <Icon name="flag" /> Set a standing goal
            </button>
        );
    }

    return (
        <div style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", display: "flex", flexDirection: "column", flexShrink: 0, gap: "0.3rem", padding: open ? "0.55rem 0.75rem" : "0.35rem 0.75rem" }}>
        <div style={{ alignItems: "center", display: "flex", gap: "0.5rem" }}>
        {/* The header row, the whole of the card when it is minimized. */}
        <button
        type="button"
        className="oh-tap-row"
        aria-expanded={open}
        data-guide-control="gov-show-goal"
        onClick={onToggle}
        title={open ? undefined : goal}
        style={{ alignItems: "center", background: "none", border: "none", color: "var(--orb-text)", cursor: "pointer", display: "flex", flex: 1, fontFamily: "var(--orb-body)", gap: "0.5rem", minWidth: 0, padding: "0.15rem 0", textAlign: "start" }}
        >
        <SectionCaret open={open} />
        <span style={{ ...SECTION_TITLE_STYLE, flexShrink: 0 }}>Standing goal</span>
        {!open && (
            <span data-no-translate style={{ color: "var(--orb-text)", flex: 1, fontSize: "var(--orb-small)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{goal}</span>
        )}
        {!open && percent !== null && (
            <span data-no-translate style={{ color: "var(--orb-muted)", flexShrink: 0, fontSize: "var(--orb-small)", fontWeight: 700, marginLeft: "auto" }}>{`${percent}%`}</span>
        )}
        </button>
        <button
        type="button"
        className="oh-tap"
        disabled={turnRunning}
        data-guide-control="gov-edit-goal"
        ref={editGoal}
        onClick={startEditing}
        title={turnRunning ? lockedNote : "Change or clear the goal"}
        style={{ background: "none", border: "none", color: turnRunning ? "var(--orb-muted)" : "var(--orb-muted)", cursor: turnRunning ? "not-allowed" : "pointer", flexShrink: 0, fontFamily: "var(--orb-body)", fontSize: "var(--orb-small)", padding: 0 }}
        >
        Edit
        </button>
        </div>
        {open && (
            <>
            <span title={goal} style={{ color: "var(--orb-text)", display: "-webkit-box", fontSize: "var(--orb-small)", lineHeight: "1.45", overflow: "hidden", WebkitBoxOrient: "vertical", WebkitLineClamp: 3 }}>
            {goal}
            </span>
            <GoalProgress country={country} round={round} turnRunning={turnRunning} />
            </>
        )}
        </div>
    );
};

// The panel's two tabs: the orders for this round, and the Projects &
// Operations board (projects.jsx), which had a launcher of its own until
// 2026-11-02: "on beta add the projects menu as a tab in the actions menu" (the
// owner). The tab strip is the diplomacy panel's (chat.jsx).
const ACTIONS_TABS = [
    ["actions", "Actions"],
    // What came of the orders the time skips have answered (orderResults.jsx).
    ["results", "Results"],
    ["projects", "Projects"],
];

const selectProjects = (world) => (Array.isArray(world?.projects) ? world.projects : []);

export const ResultsTabIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7l2 2 3.5-4M4 16l2 2 3.5-4M13 7h7M13 16h7" />
    </svg>
);

export const OrdersTabIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z" />
    <path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z" />
    </svg>
);

// The window the panel stands in. By default it has all the height the top bar leaves it. Dragged by its top edge, between 20rem and the
// screen's height. Never past the 9rem the top UI needs (so it can't
// overflow up) either way (actionsPanelLayout.js panelHeightCss). In
// a variable, which the Projects tab sizes its tag menu by.
const actionsPanelStyle = ({ isOpen, panelHeight = null, width = panelSizeCss("actions", null).width }) => ({
    [PANEL_HEIGHT_VAR]: panelHeightCss(panelHeight, APP_HEIGHT),
    height: `var(${PANEL_HEIGHT_VAR})`,
    maxHeight: `calc(${APP_HEIGHT} - 9rem - ${SAFE_TOP} - ${SAFE_BOTTOM})`,
    left: `calc(0.5rem + ${SAFE_LEFT})`,
    bottom: `calc(4.9rem + ${SAFE_BOTTOM})`,
    width,
    display: isOpen ? "flex" : "none",
});

// Keep the top-edge resize control available in both modes.
// The same tab bar serves two roles. Use its stable keys, independent of
// translated labels and badges. An empty Results tab still explains when
// the player can expect to see an outcome.
const planTabs = { actions: "life-actions", ideas: "life-plan-ideas", results: "life-results", going: "life-going" };
const orderTabs = { actions: "gov-actions", results: "gov-results", projects: "gov-projects" };
const tabControl = (person, key, tab) => {
    if (person) return planTabs[key];
    if (key === "results" && key === tab) return "gov-check-results";
    if (key === "projects" && tab === "results") return "gov-ongoing";
    return orderTabs[key];
};

export const PanelTabs = ({ tabs, tab, onTab, onClose, closeLabel, person = false }) => (
    <header className="orders-head">
        {person && <h2><Icon name="orders" />Actions</h2>}
        <Tabs role="group" aria-label={person ? "Actions" : "Orders"}>
            {tabs.map(([key, label, icon, count]) => (
                <Tab role="button" key={key} aria-pressed={tab === key} onClick={() => onTab(key)} data-guide-control={tabControl(person, key, tab)}>
                    <span aria-hidden="true">{icon}</span>
                    {label}
                    {count > 0 && <Figure>{count}</Figure>}
                </Tab>
            ))}
        </Tabs>
        <GuideButton topic={tab === "ideas" ? "actions" : tab} />
        <Button quiet onClick={onClose} title={closeLabel} aria-label={closeLabel} data-guide-control="shared-close"><Icon name="close" /></Button>
    </header>
);

export const PanelButton = ({ children, strong = false, ...rest }) => (
    <Button className="orders-tool" quiet={!strong} {...rest}>{children}</Button>
);

const browserStorage = () => {
    try {
        return typeof window === "undefined" ? null : window.localStorage;
    } catch {
        return null;
    }
};

// The visible height (mobileUi.js APP_HEIGHT, which follows a phone's address
// bar and keyboard) and the root font size, in px, for the drag.
const screenMetrics = () => {
    if (typeof window === "undefined") return { viewport: 800, rem: 16 };
    const root = document.documentElement;
    const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
    const viewport = parseFloat(root.style.getPropertyValue(APP_HEIGHT_VAR)) || window.innerHeight || 800;
    return { viewport, rem };
};

// The panel's top edge, the one that is free: the panel stands on the dock at
// the bottom of the screen, on a phone too. Drag it (mouse, finger or pen), or
// focus it and use the arrow keys (Shift for bigger steps, Home and End for the
// smallest and the tallest); a double-click or Enter gives back the default
// height. The grip is the advisor's and the country panel's edge (advisor.jsx),
// turned on its side. Pointer capture keeps the drag alive off the thin strip.
const PanelResizeHandle = ({ panelRef, height, onCommit, touch, shown = true }) => {
    const [dragging, setDragging] = React.useState(false);
    const [hover, setHover] = React.useState(false);
    const [focused, setFocused] = React.useState(false);
    const currentHeight = () => panelRef.current?.clientHeight || 0;

    const handlePointerDown = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const target = event.currentTarget;
        try { target.setPointerCapture(event.pointerId); } catch { /* optional */ }
        const startY = event.clientY;
        const startHeight = currentHeight();
        const metrics = screenMetrics();
        let latest = null;
        setDragging(true);
        // Straight onto the panel while the pointer moves, and into React (and
        // storage) once, when it lets go.
        const onMove = (moveEvent) => {
            latest = clampPanelHeight(startHeight + (startY - moveEvent.clientY), metrics);
            panelRef.current?.style.setProperty(PANEL_HEIGHT_VAR, `${latest}px`);
        };
        const onUp = () => {
            setDragging(false);
            target.removeEventListener("pointermove", onMove);
            target.removeEventListener("pointerup", onUp);
            target.removeEventListener("pointercancel", onUp);
            if (latest !== null) onCommit(latest);
        };
        target.addEventListener("pointermove", onMove);
        target.addEventListener("pointerup", onUp);
        target.addEventListener("pointercancel", onUp);
    };

    const handleKeyDown = (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            onCommit(null);
            return;
        }
        const next = keyedPanelHeight(event.key, { current: currentHeight(), shift: event.shiftKey, ...screenMetrics() });
        if (next === null) return;
        event.preventDefault();
        onCommit(next);
    };

    const lit = dragging || focused;
    return (
        <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize the Actions panel"
        aria-valuenow={height ?? undefined}
        tabIndex={shown ? 0 : -1}
        title="Drag to resize. Double-click for the default height."
        onPointerDown={handlePointerDown}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onDoubleClick={() => onCommit(null)}
        onKeyDown={handleKeyDown}
        // Lit for the keyboard's focus, not for the click that starts a drag.
        onFocus={(event) => {
            let keyboard = true;
            try { keyboard = event.currentTarget.matches(":focus-visible"); } catch { /* older engine: show it */ }
            setFocused(keyboard);
        }}
        onBlur={() => setFocused(false)}
        style={{
            alignItems: "center",
            cursor: "ns-resize",
            display: "flex",
            height: touch ? "10px" : "8px",
            justifyContent: "center",
            left: 0,
            outline: "none",
            position: "absolute",
            right: 0,
            top: 0,
            touchAction: "none",
            zIndex: 30,
        }}
        >
        <div style={{
            backgroundColor: lit || hover ? "var(--orb-brass-lit)" : "var(--orb-brass-deep)",
            borderRadius: "var(--orb-radius-in)",
            height: "3px",
            transition: "background-color 0.15s",
            width: "42px",
        }} />
        </div>
    );
};

// The Actions panel's window and its handles, a country's and a person's alike: the size the player dragged it to (null: the usual one)
// is one size for both.
export const useActionsPanel = ({ isOpen, isTouch }) => {
    const panelRef = React.useRef(null);
    const [panelSize, setPanelSize] = usePanelSize("actions");
    const [panelHeight, setPanelHeight] = React.useState(() => readPanelHeight(browserStorage()));
    const commitPanelHeight = React.useCallback((px) => {
        setPanelHeight(px);
        writePanelHeight(browserStorage(), px);
    }, []);
    const commit = (next) => {
        setPanelSize({ width: next.width, height: null });
        commitPanelHeight(next.height ? Math.round(next.height * remPx()) : null);
    };
    return {
        panelRef,
        panelStyle: actionsPanelStyle({ isOpen, panelHeight, width: panelSizeCss("actions", isTouch ? null : panelSize).width }),
        grips: (
            <>
            <PanelResizeHandle panelRef={panelRef} height={panelHeight} onCommit={commitPanelHeight} touch={isTouch} shown={isOpen} />
            {!isTouch && <PanelCorner panelRef={panelRef} size={{ width: panelSize.width, height: panelHeight ? panelHeight / remPx() : null }} onCommit={commit} top={false} heightVar={PANEL_HEIGHT_VAR} shown={isOpen} />}
            </>
        ),
    };
};

// `requestedTab`: { tab } from outside (the advisor's board card opens the
// Projects tab); a new object each time, so the same tab can be asked for twice.
const ActionsPanel = ({ isOpen, onClose, onOpenAdvisor, mapRef, requestedTab = null }) => {
    const [selectedTab, setTab] = React.useState("actions");
    const preview = React.useContext(GuidePreview);
    const tab = preview === "actions" || preview === "results" ? preview : selectedTab;
    // The board is drawn from the first time its tab is opened and then kept,
    // so its search and its ticked tags survive a look at the orders.
    const [boardOpened, setBoardOpened] = React.useState(false);
    const savedProjects = useRuntimeState("world", selectProjects);
    const unseen = useUnseenEventIds();
    const projects = React.useMemo(() => withoutUnseenProjects(savedProjects, unseen), [savedProjects, unseen]);
    const projectCount = projects.length;
    React.useEffect(() => {
        if (ACTIONS_TABS.some(([key]) => key === requestedTab?.tab)) setTab(requestedTab.tab);
    }, [requestedTab]);
    React.useEffect(() => {
        if (tab === "projects") setBoardOpened(true);
    }, [tab]);
    const decision = useOpenDecision();
    const [actions, setActions] = React.useState([]);
    const [inputValue, setInputValue, orderDraft] = useOrderDraft();
    const game = useRuntimeState("game", selectGameHeader);
    const [choice, setChoice] = React.useState(null);
    const plans = React.useMemo(() => decisionPlans(actions, game.country, unseen), [actions, game.country, unseen]);
    const authorization = authorityForOrder(choice, inputValue.trim(), game, plans);
    // A rewrite or a fresh order must never inherit a vote, even if the text
    // is cleared and then retyped exactly as it was.
    React.useEffect(() => orderDraft.subscribe(() => setChoice(null)), [orderDraft]);
    React.useEffect(() => { setChoice(null); }, [orderDraft, game.country, game.gameDate, game.round]);
    const country = game.country || "your nation";
    // Full display name for the header, never the code.
    const countryDisplayName = useCountryDisplayName(country);
    const gameDate = game.gameDate
        ? formatGameDateReadable(game.gameDate, "MMMM Do, YYYY") || dayjs(game.gameDate).format("MMMM Do, YYYY")
        : "the current date";
    // The suggestions the game saved on the world (a time skip clears them), so
    // reopening the panel shows them again without spending a request.
    const suggestions = useRuntimeState("world", selectSavedSuggestions);
    const [hasRequestedSuggestions, setHasRequestedSuggestions] = React.useState(false);
    // Why the last press of the suggestions button got no list at all, and, when
    // it got the canned one instead, what the AI did (for the report button).
    const [suggestionError, setSuggestionError] = React.useState("");
    const [suggestionFallback, setSuggestionFallback] = React.useState(null);
    // Why the last Improve left the text as typed: { reason, rawResponse }.
    const [improveFailure, setImproveFailure] = React.useState(null);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const turnRunning = useTurnRunning(isOpen);
    // Why the last change to the queue was not saved, until one is.
    const [saveError, setSaveError] = React.useState("");
    const [isImproving, setIsImproving] = React.useState(false);
    // Holds the in-flight improve's AbortController so the button can stop it,
    // the same shape as the timeline jump's cancel (time.jsx jumpAbortRef).
    const improveAbortRef = React.useRef(null);
    const [isSuggesting, setIsSuggesting] = React.useState(false);
    const suggestionRequest = React.useRef(null);
    React.useEffect(() => () => suggestionRequest.current?.abort(), [game.country, game.gameDate, game.round, turnRunning]);
    // Which order list is open, and whether the standing goal card is: one
    // state, because opening a list minimizes the card (actionsPanelLayout.js).
    // The card's state is kept for the next opening of the panel.
    const [layout, dispatchLayout] = React.useReducer(actionsLayoutReducer, undefined, () => initialActionsLayout(readGoalOpen(browserStorage())));
    React.useEffect(() => {
        writeGoalOpen(browserStorage(), layout.goalOpen);
    }, [layout.goalOpen]);
    const showSuggested = hasRequestedSuggestions || isSuggesting || suggestions.length > 0;
    const inputRef = React.useRef(null);
    const { write, compare, prompt } = useDraftChoice(inputValue, setInputValue, inputRef);
    const lastRoundRef = React.useRef(null);
    const isMobile = useIsMobile();
    const isTouch = useTouchPrimary();
    const { panelRef, panelStyle, grips } = useActionsPanel({ isOpen, isTouch });
    const panelKey = usePanelKeys(panelRef, isOpen, onClose);
    // On a phone, either way up, the body scrolls as one. With only the orders
    // list scrolling, everything above it kept its full height and the list got
    // what was left: on a short screen, with suggestions showing, nothing.
    // So it does while a decision is open, which would leave the rest no room.
    const scrollAsOne = isMobile || isTouch || Boolean(decision);

    React.useEffect(() => {
        if (!isOpen) {
            return undefined;
        }

        let cancelled = false;
        ensureActionsStyles();
        setHasRequestedSuggestions(false);
        setSuggestionError("");
        setSaveError("");

        // Actions created/edited from OUTSIDE this panel (the advisor, chatting in
        // its own drawer) used to be invisible here until the panel was closed and
        // reopened. The store publishes those writes. Signature-gated so a
        // republish with no real change doesn't reset hover state on every row.
        const actionsSignature = (list) => JSON.stringify(list);
        const unsubscribe = subscribeRuntime("actions", (saved) => {
            if (cancelled || !Array.isArray(saved)) return;
            setActions((prev) => (actionsSignature(saved) === actionsSignature(prev) ? prev : saved));
        });

        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [isOpen]);

    // After a jump, applySimulationResult re-marks last round's actions
    // "resolved" (submittedActions filters those out). The first value only
    // seeds the ref; a freshly queued next-turn action is already persisted, so
    // the reload keeps it.
    React.useEffect(() => {
        if (!isOpen || !game.round) return;
        if (lastRoundRef.current !== null && game.round !== lastRoundRef.current) {
            void refreshRuntimeState(["actions"]);
        }
        lastRoundRef.current = game.round;
    }, [isOpen, game.round]);

    // Saves the list and says whether it was saved. The panel shows the new list
    // only once it is: the time skip reads actions.json, not this panel, so an
    // order shown as queued but never written would be dropped without a word.
    // On a failure nothing is put back from this closure, because nothing was
    // changed: the list on screen is still what the store holds, including
    // anything the advisor or a unit move wrote meanwhile.
    const persistActions = async (nextActions, failureNote = ORDER_NOT_SAVED) => {
        try {
            await saveActions(nextActions);
        } catch (error) {
            console.error("Failed to save actions:", error);
            setSaveError(failureNote);
            return false;
        }
        setActions(nextActions);
        setSaveError("");
        return true;
    };

    // A card's order already in the queue shows as queued, restored cards too.
    const queuedSuggestionIds = React.useMemo(() => queuedActionIds(actions), [actions]);

    const submittedActions = React.useMemo(() => [...playerOrders(actions, game.country)], [actions, game.country]);

    const handleSubmit = () => orderDraft.submit(async (trimmed, accept) => {
        if (!trimmed || isSubmitting || isImproving) {
            return;
        }
        dispatchLayout({ type: "open", section: "submitted", showSuggested });

        const authority = authorityForOrder(choice, trimmed, game, plans);
        if (choice && !authority) return;
        const nextAction = createManualAction(trimmed, authority, game.country);
        if (!nextAction) {
            return;
        }

        setIsSubmitting(true);
        try {
            // Not saved: the order stays in the box to try again.
            if (!(await persistActions([...actions, nextAction]))) return;
            // What the player told their country to do is half of "the series of
            // events they did" — a turn that goes wrong usually goes wrong
            // BECAUSE of an order, and the diagnostics log is unreadable without
            // them. The text is short and the player wrote it, so it goes in
            // whole rather than as a length.
            logDebugEvent("action", `Order queued: ${nextAction.title || nextAction.text || "(untitled)"}`, {
                queued: actions.length + 1,
            });
            accept();
            setImproveFailure(null);
        } finally {
            setIsSubmitting(false);
        }
    });

    const handleImprove = async () => {
        const trimmed = inputValue.trim();
        if (!trimmed || isImproving || isSubmitting) {
            return;
        }

        setIsImproving(true);
        setImproveFailure(null);
        const controller = new AbortController();
        improveAbortRef.current = controller;
        try {
            const refined = await refinePlayerAction(trimmed, { persist: false, signal: controller.signal });
            // The canned template is no improvement on what the player wrote:
            // their text stays, and the panel says the AI failed.
            if (refined?.source === "fallback") {
                setImproveFailure({ reason: refined.fallbackReason, rawResponse: refined.rawResponse });
                return;
            }
            const improvedText = refined?.action?.text || buildActionDisplayText(refined?.action) || trimmed;
            if (!controller.signal.aborted) compare(orderDraft.read(), improvedText);
        } catch (error) {
            // Stopping on purpose is not a failure, and it must leave the text the
            // player typed exactly as it was.
            if (error?.name !== "AbortError") {
                console.error("Failed to improve action:", error);
                setImproveFailure({ reason: error?.message || String(error) });
            }
        } finally {
            improveAbortRef.current = null;
            setIsImproving(false);
        }
    };

    const handleStopImprove = () => {
        improveAbortRef.current?.abort(new DOMException("Improve cancelled.", "AbortError"));
    };

    const handleDelete = async (index) => {
        const removed = actions[index];
        if (movesUnit(removed) && isSimulationBusy()) return;
        // Removed from the queue first: undoing the unit's move while the order
        // stays in actions.json would leave the skip acting on a move the map no
        // longer shows.
        if (!(await persistActions(actions.filter((_, actionIndex) => actionIndex !== index), ORDER_NOT_REMOVED))) return;
        // Deleting a queued troop order also undoes what it did to the map —
        // otherwise a manual move/deploy stays in place while the AI is never
        // told about it (#368). Only planned orders carry a revert; anything
        // already resolved by a jump keeps its outcome.
        if (removed?.unitRevert && (removed.status ?? "planned") === "planned") {
            try {
                await revertUnitOrder(removed.unitRevert);
            } catch (error) {
                console.warn("[actions] could not revert the unit order:", error);
            }
        }
        logDebugEvent("action", `Order removed: ${removed?.title || removed?.text || "(untitled)"}`, {
            reverted: Boolean(removed?.unitRevert && (removed.status ?? "planned") === "planned"),
        });
    };

    const handleQueueSuggestion = async (action) => {
        const queuedAction = normalizeSuggestionAction(action);
        if (!queuedAction) {
            // Malformed AI suggestion — say so instead of doing nothing.
            console.warn("[actions] suggestion could not be queued (no usable text):", action);
            return;
        }

        if (!(await persistActions([...actions, queuedAction]))) {
            // Not saved: the card stays unqueued, so it can be tried again.
            return;
        }
        // Visible click feedback: the suggestion button flips to "✓ Queued"
        // (queuedSuggestionIds, from the saved queue).
        logDebugEvent("action", `Suggested order queued: ${queuedAction.title || queuedAction.text || "(untitled)"}`);
    };

    const refreshSuggestions = async () => {
        if (suggestionRequest.current) {
            suggestionRequest.current.abort();
            return;
        }
        if (isSimulationBusy()) return;
        const controller = new AbortController();
        suggestionRequest.current = controller;
        setHasRequestedSuggestions(true);
        dispatchLayout({ type: "open", section: "suggested", showSuggested });
        setIsSuggesting(true);
        setSuggestionError("");
        try {
            // Saved on the world, which is where the list above reads it from.
            const result = await generateActionSuggestions({ force: true, signal: controller.signal });
            if (controller.signal.aborted) return;
            setSuggestionFallback(result?.source === "fallback"
                ? { reason: result.fallbackReason, rawResponse: result.rawResponse }
                : null);
        } catch (error) {
            if (controller.signal.aborted) return;
            console.error("Failed to generate suggestions:", error);
            setSuggestionError(error?.message || String(error));
        } finally {
            suggestionRequest.current = null;
            setIsSuggesting(false);
        }
    };

    const handleKeyDown = (event) => {
        if (isComposerSendKey(event, { touch: isTouch })) {
            event.preventDefault();
            handleSubmit();
        }
    };

    const suggestionButtonLabel = isSuggesting ? "Stop" : "AI Suggestions";
    const step = orderStep({ draft: inputValue, queued: submittedActions.length, busy: isSubmitting, improving: isImproving, turnRunning, saveError });
    const tryExample = () => {
        // An example only fills an empty draft. It must never spend a request
        // or turn into an order until the player chooses to queue it.
        setInputValue(uiString("Ask local leaders which road most needs repairs and what the work would cost."));
        inputRef.current?.focus();
    };

    return (
        <Panel as="section" engraved aria-label="Actions" className="orders-panel" ref={panelRef} style={panelStyle}
            inert={!isOpen} onKeyDown={panelKey}>
        {grips}
        <PanelTabs
        tabs={ACTIONS_TABS.map(([key, label]) => [key, label, key === "projects" ? <ProjectsTabIcon key={key} /> : key === "results" ? <ResultsTabIcon key={key} /> : <OrdersTabIcon key={key} />, key === "projects" ? projectCount : key === "actions" ? submittedActions.length : 0])}
        tab={tab} onTab={setTab} onClose={onClose} closeLabel="Close actions" isTouch={isTouch}
        />

        {/* The Projects & Operations board, under the same header (projects.jsx). */}
        {boardOpened && (
            <div style={{ display: tab === "projects" ? "flex" : "none", flex: 1, flexDirection: "column", minHeight: 0 }}>
            <ProjectsBoard projects={projects} isOpen={isOpen && tab === "projects"} onOpenAdvisor={onOpenAdvisor} mapRef={mapRef} />
            </div>
        )}

        {tab === "results" && <OrderResults isOpen={isOpen} />}

        {tab === "actions" && (
        <>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem", padding: "0.875rem 1.25rem", flex: 1, minHeight: 0, ...(scrollAsOne ? { overflowY: "auto", scrollbarWidth: "thin" } : { overflowY: "auto" }) }}>

        {decision && <DecisionCard decision={decision} />}
        <StandingGoal country={game.country} round={game.round} gameDate={game.gameDate} isOpen={isOpen} open={layout.goalOpen} onToggle={() => dispatchLayout({ type: "goal" })} />

        {/* Brainstorm and AI Suggestions side by side, to leave the room to the
            submitted actions (the owner, 2026-10-14). */}
        <div style={{ display: "flex", flexShrink: 0, gap: "0.5rem" }}>
        {/* Opens the Advisor primed with a starter message (in its input box, not
            auto-sent) rather than blank — the advisor can create/edit/remove
            queued actions right from that conversation (see advisor.jsx), so this
            is the more direct route into the same plan-the-turn workflow the AI
            suggestions above offer. */}
        <PanelButton strong data-guide-control="gov-brainstorm" onClick={() => onOpenAdvisor(uiString("Let's brainstorm a plan of concrete actions for this round. Ask me what I'm trying to accomplish, then propose specific ones we can queue."))}>Brainstorm</PanelButton>
        <PanelButton data-guide-control="gov-suggest" onClick={refreshSuggestions} disabled={turnRunning && !isSuggesting} aria-busy={isSuggesting}>
        {isSuggesting && <SpinnerRing size={14} />}
        <span>{suggestionButtonLabel}</span>
        </PanelButton>
        </div>

        {(() => {
            const suggestedOpen = openSectionOf(layout.section, showSuggested) === "suggested";
            const submittedOpen = !suggestedOpen;
            const sectionStyle = (open) => ({
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
                ...(scrollAsOne ? { flexShrink: 0 } : open ? { flex: 1, overflow: "hidden" } : { flexShrink: 0 }),
            });
            const listStyle = {
                display: "flex",
                flexDirection: "column",
                gap: "0.4rem",
                ...(scrollAsOne ? null : { flex: 1, minHeight: 0, overflowY: "auto", scrollbarWidth: "thin" }),
            };
            return (
                <>
                {showSuggested && (
                    <div style={sectionStyle(suggestedOpen)}>
                    <SectionHeader title="Suggested Actions" count={suggestions.length} open={suggestedOpen} onToggle={() => dispatchLayout({ type: "toggle", showSuggested })} />
                    {suggestedOpen && (
                        <div style={{ ...listStyle, gap: "0.5rem" }}>
                        {suggestionError && !isSuggesting && (
                            <AiFailureNote incident={aiFailureIncident("suggestions-error", "AI suggestions failed", { reason: suggestionError })}>
                            {`The AI suggestions could not be generated: ${suggestionError}`}
                            </AiFailureNote>
                        )}
                        {!suggestionError && hasRequestedSuggestions && !isSuggesting && suggestions.length === 0 && (
                            <p style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontStyle: "italic", margin: 0 }}>
                            No AI suggestions generated yet.
                            </p>
                        )}
                        {suggestionsFellBack(suggestions) && !isSuggesting && (
                            <AiFailureNote incident={suggestionFallback ? aiFailureIncident("suggestions-fallback", "AI suggestions fell back", suggestionFallback) : null}>
                            The AI gave no usable suggestions, so these are generic ones.
                            </AiFailureNote>
                        )}
                        {suggestions.map((topic) => (
                            <SuggestionCard key={topic.id} topic={topic} onPick={handleQueueSuggestion} disabled={turnRunning} queuedIds={queuedSuggestionIds} />
                        ))}
                        </div>
                    )}
                    </div>
                )}

                <div style={sectionStyle(submittedOpen)}>
                {showSuggested ? (
                    <SectionHeader title="Queued actions" count={submittedActions.length} open={submittedOpen} onToggle={() => dispatchLayout({ type: "toggle", showSuggested })} />
                ) : (
                    <PanelHeading>Queued actions</PanelHeading>
                )}
                {submittedOpen && (
                    <div style={listStyle}>
                    {submittedActions.length === 0 && (
                        <p style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontStyle: "italic", margin: 0 }}>
                        Write what your government should do and why. Queue the action, let time pass, then check Results.
                        </p>
                    )}
                    {submittedActions.length === 0 && actions.some((action) => action?.status === "resolved") && (
                        <button type="button" className="oh-tap-row" data-guide-control="gov-open-results" onClick={() => setTab("results")} style={{ alignSelf: "flex-start", background: "none", border: "none", color: "var(--oh-ui-accent)", cursor: "pointer", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 650, padding: "0.15rem 0" }}>
                        See what came of your orders
                        </button>
                    )}
                    {submittedActions.map(({ order, index }) => (
                        <ActionItem key={order.id || index} action={order} country={game.country} plans={plans} turnRunning={turnRunning} onDelete={() => handleDelete(index)} />
                    ))}
                    </div>
                )}
                </div>
                </>
            );
        })()}
        </div>

        {improveFailure && (
            <div style={{ padding: "0 1.25rem 0.5rem" }}>
            <AiFailureNote incident={aiFailureIncident("improve-failed", "Improve action failed", improveFailure)}>
            {improveFailure.reason
                ? `Improve failed, so your text was left as you wrote it: ${improveFailure.reason}`
                : "Improve failed, so your text was left as you wrote it."}
            </AiFailureNote>
            </div>
        )}

        {saveError && (
            <div role="alert" style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)", lineHeight: "1.45", padding: "0 1.25rem 0.5rem" }}>
            {saveError}
            </div>
        )}

        {prompt}
        <OrderComposer
        boxRef={inputRef} value={inputValue} onChange={write} onKeyDown={handleKeyDown} isTouch={isTouch}
        // A phone's keyboard has no Shift+Enter to speak of.
        placeholder={isTouch ? "Enter your action…" : "Enter your action…  (Shift+Enter for a new line)"}
        helping={isImproving} onHelp={isImproving ? handleStopImprove : !choice && step === "improve" ? handleImprove : null} helpTitle={isImproving ? "Stop generating" : "Improve action text"}
        busy={isSubmitting} submitLabel="Queue action" onSubmit={handleSubmit}
        canSubmit={!choice || Boolean(authorization)}
        details={inputValue.trim() && (
            <OrderAuthority choice={choice} disabled={isSubmitting || isImproving} plans={plans}
                onChange={next => setChoice(next && { ...next, ...game, text: inputValue.trim() })} />
        )}
        extraTool={step === "example" ? (
            <Button quiet data-guide-control="gov-example" onClick={tryExample}><Icon name="orders" />Use an example</Button>
        ) : null}
        nextStep={step === "time" ? (
            <>
                <Meta role="status">Add another action or choose how much time passes.</Meta>
                <Button primary data-guide-control="gov-duration" onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS))}><Icon name="time" />Choose duration</Button>
            </>
        ) : null}
        />
        </>
        )}
        </Panel>
    );
};

// The box an order is written in, the AI's help in its corner where there is some, and the button that gives it.
export const OrderComposer = ({ boxRef, value, onChange, onKeyDown, isTouch = false, placeholder, helping = false, onHelp = null, helpTitle, busy = false, disabled = false, maxLength, submitLabel, onSubmit, extraTool = null, nextStep = null, person = false, details = null, canSubmit = true }) => {
    const ready = Boolean(value.trim()) && !busy && !helping && !disabled && canSubmit;
    return (
        <div className="order-editor">
            <Write ref={boxRef} className="actions-composer" value={value} placeholder={placeholder}
                aria-label={submitLabel} data-guide-control={person ? "life-write" : "gov-write"} maxLength={maxLength} disabled={disabled}
                enterKeyHint="enter" rows={isTouch ? 2 : 3}
                onChange={(event) => onChange(event.target.value)} onKeyDown={onKeyDown} />
            {details}
            <div className="order-send">
                {extraTool}
                {onHelp && (
                    <Button quiet onClick={onHelp} title={helpTitle} aria-label={helpTitle} data-guide-control={helping ? "gov-stop" : "gov-improve"}>
                        {helping ? <StopIcon /> : <SparkleIcon />} {helpTitle}
                    </Button>
                )}
                {maxLength && <Meta><Figure>{value.length}/{maxLength}</Figure></Meta>}
                {nextStep ?? <Button primary onClick={onSubmit} disabled={!ready} aria-label={submitLabel} data-guide-control={person ? "life-submit" : "gov-submit"}>
                    {submitLabel} {busy ? <SpinnerRing size={14} /> : <SendIcon />}
                </Button>}
            </div>
        </div>
    );
};

const Actions = ({ onOpenAdvisor, mapRef, requestedTab = null, isOpen, onToggle }) => {
    const [hasOpened, setHasOpened] = React.useState(false);
    // A decision waits for the player (decisionCard.jsx).
    const waiting = Boolean(useOpenDecision());

    React.useEffect(() => {
        if (isOpen) {
            setHasOpened(true);
        }
    }, [isOpen]);

    return (
        <>
        {hasOpened && (
            <ActionsPanel
            isOpen={isOpen}
            onClose={onToggle}
            onOpenAdvisor={onOpenAdvisor}
            mapRef={mapRef}
            requestedTab={requestedTab}
            />
        )}
        <DockButton title={waiting ? "Actions and Projects: a decision waits for you" : "Actions and Projects"}
            icon="orders" label="Actions" active={isOpen} onClick={onToggle} badge={waiting && "!"} />
        </>
    );
};

export { Actions };

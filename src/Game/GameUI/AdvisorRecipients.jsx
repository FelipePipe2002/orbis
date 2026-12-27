import { Icon } from "./orbis/parts.jsx";
import React, { useState } from "react";
import { ADVISOR_PERSONALITY_MAX_CHARS, ADVISOR_RECIPIENT_TYPES, ADVISOR_RECIPIENT_TYPE_LABELS, CHIEF_ADVISOR_THREAD, advisorRecipientType } from "../../runtime/advisorThreads.js";

const field = {
  background: "var(--orb-paper)", border: "1px solid var(--orb-line-chosen)",
  borderRadius: "var(--orb-radius-in)", boxSizing: "border-box", color: "var(--orb-ink)",
  fontFamily: "inherit", fontSize: "var(--orb-read)", padding: "0.45rem", width: "100%",
};
const subtle = { color: "var(--orb-brass-lit)", fontSize: "var(--orb-meta)" };
const button = {
  background: "var(--orb-raised)", border: "1px solid var(--orb-line-chosen)",
  borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer",
  fontFamily: "inherit", fontSize: "var(--orb-small)", padding: "0.4rem 0.55rem",
};
const blank = () => ({ name: "", title: "", personality: "", recipientType: ADVISOR_RECIPIENT_TYPES.MINISTER, binding: null, officeKey: "" });

export default function AdvisorRecipients({
  contacts, activeId, chiefProfile, offices, statusOf, busy = false, onSelect, onCreate, onRevise, onArchive, onSaveChief, onResetChief,
}) {
  const [expanded, setExpanded] = useState(false);
  const [editor, setEditor] = useState(null);
  const [draft, setDraft] = useState(blank);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = contacts.find((item) => item.id === activeId);
  const chiefName = chiefProfile?.name || "Chief advisor";
  const chiefTitle = chiefProfile?.title || "Chief advisor";
  const visible = contacts.filter((item) => !item.archived || showArchived || item.id === activeId);
  const openEditor = (contact = null) => {
    if (busy || saving) return;
    setEditor(contact?.id || "new");
    setDraft(contact ? { name: contact.name, title: contact.title, personality: contact.personality || "", recipientType: advisorRecipientType(contact) || "", binding: contact.binding || null, officeKey: "" } : blank());
    setConfirmArchive("");
    setError("");
    setExpanded(true);
  };
  const openChiefEditor = () => {
    if (busy || saving) return;
    setEditor("chief");
    setDraft({
      name: chiefName, title: chiefTitle, personality: chiefProfile?.personality || "",
      binding: null, officeKey: "",
    });
    setConfirmArchive("");
    setError("");
    setExpanded(true);
  };
  const chooseOffice = (key) => {
    const chosen = offices.find((item) => item.binding.office === key);
    if (!chosen) {
      setDraft((prev) => ({ ...prev, binding: null, officeKey: "" }));
    } else {
      setDraft((prev) => ({ ...prev, name: chosen.name, title: chosen.title, binding: chosen.binding, officeKey: key }));
    }
  };
  const submit = async () => {
    if (busy || saving) return;
    setSaving(true);
    setError("");
    try {
      if (editor === "new") await onCreate(draft);
      else if (editor === "chief") await onSaveChief(draft);
      else await onRevise(editor, draft);
      setEditor(null);
    } catch (caught) {
      setError(String(caught?.message || caught));
    } finally {
      setSaving(false);
    }
  };
  const retire = async (contact, archived) => {
    if (busy || saving || (archived && confirmArchive !== contact.id)) return;
    setSaving(true);
    setError("");
    try {
      await onArchive(contact.id, archived);
      setConfirmArchive("");
      if (editor === contact.id) setEditor(null);
    } catch (caught) {
      setError(String(caught?.message || caught));
    } finally {
      setSaving(false);
    }
  };
  const resetChief = async () => {
    if (busy || saving) return;
    setSaving(true);
    setError("");
    try {
      await onResetChief();
      setEditor(null);
    } catch (caught) {
      setError(String(caught?.message || caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="oh-advisor-recipients" aria-label="Advisor conversations">
      <div className="oh-advisor-recipient-top">
        <button type="button" className="oh-advisor-recipient-trigger" aria-expanded={expanded} data-guide-control="advisor-recipient" onClick={() => setExpanded((old) => !old)}>
          <span className="oh-advisor-recipient-trigger-name">{selected ? selected.name : chiefName}</span>
          {selected?.archived && <span style={subtle}>(retired)</span>}
          <span className="oh-advisor-recipient-chevron" aria-hidden="true"><Icon name={expanded ? "up" : "down"} /></span>
        </button>
        <button type="button" className="oh-advisor-add-contact" disabled={busy || saving} data-guide-control="advisor-add" onClick={() => openEditor()} title="Add an official or advisor" aria-label="Add advisor recipient">+ Contact</button>
      </div>
      {(selected || chiefProfile) && <div className="oh-advisor-recipient-title">{selected ? selected.title : chiefTitle}{selected?.binding ? " · Political World" : ""}</div>}
      {selected && advisorRecipientType(selected) !== ADVISOR_RECIPIENT_TYPES.MINISTER && (
        <div role="status" style={{ ...subtle, marginTop: 5 }}>
          This character uses only the public scenario timeline and their own conversation history. Private government records and diplomacy are not shared.
        </div>
      )}
      {expanded && (
        <div className="oh-advisor-contact-list">
          <div className="oh-advisor-contact-row">
            <button type="button" className="oh-advisor-contact-select" aria-current={activeId === CHIEF_ADVISOR_THREAD ? "true" : undefined} disabled={busy || saving} data-guide-control="advisor-chief" onClick={() => { onSelect(CHIEF_ADVISOR_THREAD); setEditor(null); setConfirmArchive(""); setExpanded(false); }}>
              <span className="oh-advisor-contact-name">{chiefName} <span style={subtle}>· Original conversation</span></span>
              {chiefProfile && <span className="oh-advisor-contact-detail">{chiefTitle}</span>}
            </button>
            <button type="button" className="oh-advisor-contact-action" disabled={busy || saving} data-guide-control="advisor-edit-chief" title="Edit chief advisor" onClick={openChiefEditor}>Edit</button>
          </div>
          {visible.map((contact) => {
            const officeStatus = statusOf(contact);
            return (
              <div key={contact.id}>
                <div className="oh-advisor-contact-row">
                  <button type="button" className="oh-advisor-contact-select" aria-current={activeId === contact.id ? "true" : undefined} disabled={busy || saving} data-guide-control="advisor-contact" onClick={() => { onSelect(contact.id); setEditor(null); setConfirmArchive(""); setExpanded(false); }}>
                    <span className="oh-advisor-contact-name">{contact.name} {contact.archived ? "· Retired" : ""}</span>
                    <span className="oh-advisor-contact-detail">{contact.title} · {ADVISOR_RECIPIENT_TYPE_LABELS[advisorRecipientType(contact)] || "Unsupported recipient type"}{["changed", "vacant"].includes(officeStatus) ? " · No longer in office" : ""}</span>
                  </button>
                  <button type="button" className="oh-advisor-contact-action" disabled={busy || saving} data-guide-control="advisor-edit" title={"Edit " + contact.name} onClick={() => openEditor(contact)}>Edit</button>
                  <button type="button" className="oh-advisor-contact-action" disabled={busy || saving} data-guide-control={contact.archived ? "advisor-restore" : "advisor-retire"} title={contact.archived ? "Restore contact" : "Retire contact"} onClick={() => contact.archived ? retire(contact, false) : (setConfirmArchive(contact.id), setError(""))}>
                    {contact.archived ? "Restore" : "Retire"}
                  </button>
                </div>
                {confirmArchive === contact.id && !contact.archived && (
                  <div role="alertdialog" aria-label={`Retire ${contact.name}?`} style={{ border: "1px solid var(--orb-risk-line)", borderRadius: "var(--orb-radius-in)", padding: 10, background: "var(--orb-risk-bg)", display: "flex", flexDirection: "column", gap: 7 }}>
                    <strong style={{ fontSize: "var(--orb-small)" }}>Retire {contact.name}?</strong>
                    <div style={subtle}>The conversation and personality will be preserved. You can restore this contact later.</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                      <button type="button" disabled={busy || saving} data-guide-control="advisor-retire-cancel" onClick={() => { setConfirmArchive(""); setError(""); }} style={button}>Cancel</button>
                      <button type="button" disabled={busy || saving} data-guide-control="advisor-retire-confirm" onClick={() => retire(contact, true)} style={{ ...button, borderColor: "var(--orb-risk-line)", color: "var(--orb-brass-bright)" }}>Retire contact</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {contacts.some((contact) => contact.archived) && (
            <button type="button" data-guide-control="advisor-archived" onClick={() => setShowArchived((old) => !old)} style={{ ...button, alignSelf: "flex-start" }}>
              {showArchived ? "Hide retired contacts" : "Show retired contacts"}
            </button>
          )}
          {editor && (
            <div className="oh-advisor-contact-editor" key={editor}>
              <strong style={{ fontSize: "var(--orb-small)" }}>{editor === "new" ? "Add recipient" : editor === "chief" ? "Edit chief advisor" : "Edit recipient"}</strong>
              {editor !== "chief" && (
                <label style={subtle}>Recipient type
                  <select style={field} value={draft.recipientType} disabled={busy || saving || Boolean(draft.binding)} data-guide-control="advisor-type" onChange={(event) => setDraft((old) => ({
                    ...old, recipientType: event.target.value, binding: null, officeKey: "",
                  }))}>
                    {!ADVISOR_RECIPIENT_TYPE_LABELS[draft.recipientType] && <option value="">Unsupported recipient type</option>}
                    {Object.entries(ADVISOR_RECIPIENT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              )}
              {editor !== "chief" && editor !== "new" && (
                <div style={subtle}>Recipient type can only change before conversation history exists.</div>
              )}
              {editor === "new" && draft.recipientType === ADVISOR_RECIPIENT_TYPES.MINISTER && (
                <label style={subtle}>Link to Political World (optional)
                  <select style={field} value={draft.officeKey || ""} disabled={busy || saving} data-guide-control="advisor-office" onChange={(event) => chooseOffice(event.target.value)}>
                    <option value="">Independent / custom official</option>
                    {offices.map((office) => <option key={office.binding.office} value={office.binding.office}>{office.title}: {office.name}</option>)}
                  </select>
                </label>
              )}
              <label style={subtle}>Name
                <input autoFocus style={field} maxLength={100} readOnly={Boolean(draft.binding)} data-guide-control="advisor-name" title={draft.binding ? "Linked officeholder identity is fixed" : undefined} value={draft.name} onChange={(event) => setDraft((old) => ({ ...old, name: event.target.value }))} />
              </label>
              <label style={subtle}>{editor === "chief" ? "Position / title" : draft.recipientType === ADVISOR_RECIPIENT_TYPES.MINISTER ? "Government position" : "Position / role"}
                <input style={field} maxLength={120} value={draft.title} data-guide-control="advisor-title" onChange={(event) => setDraft((old) => ({ ...old, title: event.target.value }))} />
              </label>
              <label style={subtle}>Personality and principles
                <textarea style={{ ...field, minHeight: 64, resize: "vertical" }} maxLength={ADVISOR_PERSONALITY_MAX_CHARS} value={draft.personality} data-guide-control="advisor-personality" onChange={(event) => setDraft((old) => ({ ...old, personality: event.target.value }))} placeholder="e.g. meticulous, cautious with public spending, willing to disagree" />
                <div data-no-translate style={{ color: draft.personality.length >= ADVISOR_PERSONALITY_MAX_CHARS ? "var(--orb-risk)" : "var(--orb-muted)", fontSize: "var(--orb-small)", marginTop: "0.25rem", textAlign: "end" }}>
                  {draft.personality.length}/{ADVISOR_PERSONALITY_MAX_CHARS}
                </div>
              </label>
              {draft.binding && <div style={subtle}>Linked to {draft.binding.office === "headOfGovernment" ? "head of government" : "head of state"}: {draft.binding.name}. A replacement will not inherit this conversation.</div>}
              {editor !== "chief" && draft.recipientType !== ADVISOR_RECIPIENT_TYPES.MINISTER && (
                <div style={subtle}>You can speak with this character without a Political World office. Only public scenario information is available to them.</div>
              )}
              {error && <div role="alert" style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>{error}</div>}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                <button type="button" disabled={busy || saving || !draft.name.trim() || !draft.title.trim()} data-guide-control="advisor-save" onClick={submit} style={button}>{saving ? "Saving…" : editor === "chief" ? "Save chief advisor" : "Save recipient"}</button>
                <button type="button" disabled={saving} data-guide-control="advisor-cancel-contact" onClick={() => { setEditor(null); setError(""); }} style={button}>Cancel</button>
                {editor === "chief" && chiefProfile && (
                  <button type="button" disabled={busy || saving} data-guide-control="advisor-reset" onClick={resetChief} style={button}>Restore scenario defaults</button>
                )}
              </div>
            </div>
          )}
          {!editor && error && <div role="alert" style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>{error}</div>}
        </div>
      )}
    </section>
  );
}

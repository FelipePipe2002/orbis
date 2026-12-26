/*! Open Historia — the notice that the map fell back to simpler borders © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// When the boundary worker cannot run (a WebView without module workers) or
// fails twice (a low-memory phone), the map shows canonical fills with the
// simpler labels and no derived borders. Without a word about it, that reads
// as a broken game. Shown once the map has settled (runtime/mapReadiness.js
// records the failure only when no retry is left), until dismissed; this UI is
// remounted per game, so each game says it once.

import { Icon } from "./orbis/parts.jsx";
import React, { useEffect, useState } from "react";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import {
  MAP_IDLE_EVENT,
  MAP_POLITIES_READY_EVENT,
  politiesFailed,
  politiesSettled,
} from "../../runtime/mapReadiness.js";

const noticeStyle = {
  position: "fixed",
  top: "4.25rem",
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 9999,
  display: "flex",
  alignItems: "flex-start",
  gap: "0.6rem",
  maxWidth: "min(34rem, calc(100vw - 2rem))",
  padding: "0.6rem 0.8rem",
  borderRadius: "var(--orb-radius-in)",
  border: "1px solid color-mix(in srgb, var(--orb-brass-lit) 32%, transparent)",
  backgroundColor: "var(--orb-panel)",
  boxSizing: "border-box",
  maxHeight: "min(65dvh, 30rem)",
  overflowY: "auto",
  overflowWrap: "anywhere",
  boxShadow: "var(--orb-shadow)",
  color: "var(--orb-text)",
  fontFamily: "var(--orb-body)",
  fontSize: "var(--orb-base)",
  lineHeight: 1.45,
  pointerEvents: "auto",
};

// As fallbackSwitchNotice.jsx: as wide as its words on a phone, below the
// game-menu button.
const phoneNoticeStyle = {
  top: "4.75rem",
  width: "max-content",
};

export const BordersFallbackNotice = () => {
  const [failed, setFailed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    const check = () => setFailed(politiesSettled() && politiesFailed());
    window.addEventListener(MAP_POLITIES_READY_EVENT, check);
    window.addEventListener(MAP_IDLE_EVENT, check);
    check();
    return () => {
      window.removeEventListener(MAP_POLITIES_READY_EVENT, check);
      window.removeEventListener(MAP_IDLE_EVENT, check);
    };
  }, []);

  if (!failed || dismissed) return null;
  return (
    <div role="status" aria-live="polite" style={{ ...noticeStyle, ...(isMobile ? phoneNoticeStyle : null) }}>
      <Icon name="alert" />
      <span style={{ flex: 1 }}>Borders and labels could not be drawn in full on this device, so the map shows a simpler version.</span>
      <button
        type="button"
        className="oh-tap"
        aria-label="Dismiss"
        onClick={() => setDismissed(true)}
        style={{ display: "grid", placeItems: "center", minWidth: "2rem", minHeight: "2rem", background: "transparent", border: "none", color: "var(--orb-muted)", cursor: "pointer", fontSize: "var(--orb-base)", lineHeight: 1, padding: 0 }}
      >
        <Icon name="close" />
      </button>
    </div>
  );
};

export default BordersFallbackNotice;

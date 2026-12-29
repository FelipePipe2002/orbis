/*! Open Historia — standalone country panel */
import { Button, Icon, Panel, Tab, Tabs } from "./orbis/parts.jsx";
import React, { useCallback, useEffect, useState } from "react";
import { GuideButton, GuidePreview } from "./GuideButton.jsx";
import StatsPane from "./stats.jsx";
import { PersonDossier } from "./lifeDossier.jsx";
import { livesAsPerson } from "../../runtime/person.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import "./countryDossier.css";
import { ADVISOR_SLIDE } from "./advisorSlide.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from "../../runtime/mobileUi.js";

const COUNTRY_PANEL_WIDTH = "min(27rem, calc(100vw - 1rem))";
const MYSELF_PANEL_WIDTH = "min(44rem, max(27rem, 47vw), calc(100vw - 1rem))";

const CountryPanel = ({ open, onClose, width, onResize, onResizeEnd, mapRef, requestedTarget = "", onConsumeTarget, showMyself = 0 }) => {
  const [isResizing, setIsResizing] = useState(false);

  const isMobile = useIsMobile();
  // Where the player is one person the panel is theirs first, and their country's a tab away.
  const life = useRuntimeState("world", livesAsPerson) === true;
  const [about, setAbout] = useState("me");
  const [lastSelf, setLastSelf] = useState(showMyself);
  if (showMyself !== lastSelf) { setLastSelf(showMyself); setAbout("me"); }
  const preview = React.useContext(GuidePreview);
  const shown = preview === "me" ? "me" : life && !requestedTarget ? about : "country";
  useEffect(() => { if (requestedTarget) setAbout("country"); }, [requestedTarget]);

  const handleResizeStart = useCallback((event) => {
    if (typeof onResize !== "function") return;
    event.preventDefault();
    const target = event.currentTarget;
    try { target.setPointerCapture(event.pointerId); } catch { /* optional */ }
    setIsResizing(true);
    const onMove = (moveEvent) => onResize(window.innerWidth - moveEvent.clientX);
    const onUp = () => {
      setIsResizing(false);
      onResizeEnd?.();
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onUp);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onUp);
  }, [onResize, onResizeEnd]);

  return (
    <Panel as="aside" engraved={!isMobile} className="oh-country-dossier" inert={!open} aria-label="Country" style={{
      // Pinned to the top and the bottom, as the advisor is (advisor.jsx): a
      // 100vh drawer anchored at the bottom ran off the top of a phone's
      // screen while its address bar showed, and took the ✕ with it.
      position: "fixed",
      top: 0,
      bottom: 0,
      right: 0,
      transform: open ? "translateX(0)" : "translateX(100%)",
      // A phone: the whole screen, clear of the notch and the home indicator.
      // Otherwise a drawer, grown by a right-hand notch's inset and padded
      // clear of it (every inset is 0 on a desktop).
      ...(isMobile
        ? { left: 0, paddingTop: SAFE_TOP, paddingBottom: SAFE_BOTTOM, paddingLeft: SAFE_LEFT, paddingRight: SAFE_RIGHT, boxSizing: "border-box" }
        : { width: `calc(${width || (life ? MYSELF_PANEL_WIDTH : COUNTRY_PANEL_WIDTH)} + ${SAFE_RIGHT})`, paddingTop: SAFE_TOP, paddingBottom: SAFE_BOTTOM, paddingRight: SAFE_RIGHT, boxSizing: "border-box", borderLeft: "1px solid var(--orb-line-soft)" }),
      zIndex: isMobile ? 10040 : 9997,
      boxShadow: open ? "var(--orb-shadow)" : "none",
      transition: `transform ${ADVISOR_SLIDE}, box-shadow ${ADVISOR_SLIDE}`,
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}>
      {/* Not on a phone, where it is the whole screen. */}
      {typeof onResize === "function" && !isMobile && (
        <div className="dossier-resize" onPointerDown={handleResizeStart}
          data-dragging={isResizing} title="Drag to resize" role="separator" tabIndex={0}
          aria-label="Resize country panel" aria-orientation="vertical"
          onKeyDown={event => {
            if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
            event.preventDefault();
            const change = event.key === "ArrowLeft" ? 24 : -24;
            onResize(event.currentTarget.parentElement.clientWidth + change);
            onResizeEnd?.();
          }}
        />
      )}

      <div className="oh-country-dossier-toolbar">
        <Icon name={shown === "me" ? "person" : "flag"} />
        {life ? (
          <Tabs role="group" aria-label="What the panel shows">
            {[["me", "Myself"], ["country", "My country"]].map(([key, label]) => (
              <Tab role="button" key={key} aria-pressed={shown === key} data-guide-control={key === "me" ? "shared-myself" : "shared-country"} onClick={() => setAbout(key)}>{label}</Tab>
            ))}
          </Tabs>
        ) : <strong>Country</strong>}
        <GuideButton topic={life ? "me" : "country"} />
        <Button quiet className="oh-tap" onClick={onClose} title="Close country panel" aria-label="Close country panel" data-guide-control="shared-close"><Icon name="close" /></Button>
      </div>

      <div style={{ display: "flex", flex: 1, flexDirection: "column", minHeight: 0 }}>
        {shown === "me" && <PersonDossier active={open} onClose={onClose} />}
        {shown !== "me" && <StatsPane active={open} mapRef={mapRef} requestedTarget={requestedTarget} onConsumeTarget={onConsumeTarget} />}
      </div>
    </Panel>
  );
};

export { CountryPanel };

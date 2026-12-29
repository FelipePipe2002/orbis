/*! Orbis — movable panels above the map, AGPL-3.0-or-later (see LICENSE). */
import React, { useEffect, useRef } from "react";
import { APP_HEIGHT, SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, SAFE_TOP, useTouchPrimary } from "../../../runtime/mobileUi.js";
import { useIsMobile } from "../../../runtime/useIsMobile.js";
import { PanelCorner, usePanelSize } from "../panelResize.jsx";
import { PANEL_CLEARANCE_REM, panelSizeCss } from "../panelSize.js";
import { Button, Head, Icon, Meta, Panel, Scroll } from "./parts.jsx";
import { GuideButton } from "../GuideButton.jsx";
import "./mapPanel.css";

// The stored size belongs to this device. A temporary move should never put
// the title out of reach after a resize or a rotation, so clamp the offsets
// in CSS against the current plate size, including while its corner moves.
export function usePanelMove(ref) {
  const move = (x, y) => {
    ref.current.style.setProperty("--move-x", x + "px");
    ref.current.style.setProperty("--move-y", y + "px");
  };
  const position = () => {
    const box = ref.current.getBoundingClientRect();
    return [box.left - ref.current.offsetLeft, box.top - ref.current.offsetTop];
  };
  return {
    onPointerDown(event) {
      if (event.button || event.target.closest("button")) return;
      const handle = event.currentTarget;
      const [x, y] = position();
      const startX = event.clientX;
      const startY = event.clientY;
      handle.setPointerCapture(event.pointerId);
      const drag = e => move(x + e.clientX - startX, y + e.clientY - startY);
      handle.addEventListener("pointermove", drag);
      handle.addEventListener("lostpointercapture", () => handle.removeEventListener("pointermove", drag), { once: true });
    },
    onDoubleClick: () => move(0, 0),
    onKeyDown(event) {
      if (event.target !== event.currentTarget) return;
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Home: [0, 0] }[event.key];
      if (!delta) return;
      event.preventDefault();
      if (event.key === "Home") return move(0, 0);
      const [x, y] = position();
      const by = event.shiftKey ? 40 : 10;
      move(x + delta[0] * by, y + delta[1] * by);
    },
  };
}

export function MapPanel({ children, icon, isOpen, title, subtitle, onClose, closeLabel = "Close panel", sizeKey, headerStatus, headerTools, footer, bodyKey, bodyRef, onKeyDown, tall = true }) {
  const panel = useRef(null);
  const close = useRef(null);
  const [size, setSize] = usePanelSize(sizeKey);
  const mobile = useIsMobile();
  const touch = useTouchPrimary();
  const move = usePanelMove(panel);
  const dimensions = panelSizeCss(sizeKey, touch ? null : size, { appHeight: APP_HEIGHT, tall });
  const height = `calc(${APP_HEIGHT} - ${PANEL_CLEARANCE_REM}rem - ${SAFE_TOP} - ${SAFE_BOTTOM})`;
  const reserve = sizeKey === "chat" && !mobile ? "var(--oh-right-drawer-safe-offset, 0px)" : "0px";
  const width = `calc(100vw - 1rem - ${SAFE_LEFT} - ${SAFE_RIGHT} - ${reserve})`;

  useEffect(() => {
    if (!isOpen) return;
    // Only transfer keyboard focus from a launcher. Do not steal it from a
    // writing field when the simulation brings up another panel.
    const from = document.activeElement;
    const plate = panel.current;
    if (from?.matches("button:focus-visible")) close.current?.focus({ preventScroll: true });
    return () => {
      if (from?.isConnected && (document.activeElement === document.body || plate?.contains(document.activeElement))) {
        from.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  return (
    <Panel as="section" ref={panel} engraved={!mobile} className="orb-map-panel" aria-label={title}
      data-panel={sizeKey} hidden={!isOpen} inert={!isOpen} onKeyDown={onKeyDown} style={{
        "--room-width": width, "--room-height": height,
        bottom: `calc(4.9rem + ${SAFE_BOTTOM})`, left: `calc(0.5rem + ${SAFE_LEFT})`,
        width: mobile ? width : dimensions.width, height: mobile ? height : dimensions.height,
      }}>
      {!touch && !mobile && <PanelCorner panelRef={panel} size={size} onCommit={setSize} shown={isOpen} />}
      <Head title={title} icon={icon}
        {...(!mobile ? { ...move, tabIndex: 0, hint: "Drag to move. Use the arrow keys to move or Home to reset." } : {})}>
        {headerStatus}
        <GuideButton topic={sizeKey} />
        <Button quiet ref={close} className="oh-tap" aria-label={closeLabel} data-guide-control="shared-close" onClick={onClose}>
          <Icon name="close" />
        </Button>
      </Head>
      {headerTools && <div className="orb-map-tools">{headerTools}</div>}
      {subtitle && <Meta as="div" className="orb-map-subtitle">{subtitle}</Meta>}
      <Scroll ref={bodyRef} className="orb-map-body" key={bodyKey}>{children}</Scroll>
      {footer && <footer className="orb-map-foot">{footer}</footer>}
    </Panel>
  );
}

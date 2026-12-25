/*! Orbis — the small plates around the map, AGPL-3.0-or-later (see LICENSE). */
import React from "react";
import { SAFE_BOTTOM } from "../../../runtime/mobileUi.js";
import { useRuntimeState } from "../../../runtime/useRuntimeState.js";
import { Button, Icon, Meta, Panel } from "./parts.jsx";
import "./frame.css";

const playerName = world => world?.person?.name || "";

export function Session({ country, game, summary }) {
  const name = useRuntimeState("world", playerName);
  return (
    <Panel className="orb-session" title={summary}>
      <svg aria-hidden="true" viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor">
        <circle cx="16" cy="16" r="12" />
        <path d="m7 7 18 18M7 25 25 7" opacity=".6" />
        <path d="M16 1 19 13 31 16 19 19 16 31 13 19 1 16 13 13Z" fill="var(--orb-sunken)" />
        <path d="M16 1v15l3-3ZM31 16H16l3 3ZM16 31V16l-3 3ZM1 16h15l-3-3Z" fill="currentColor" />
      </svg>
      <div>
        <strong>Orbis</strong>
        <Meta as="div" data-no-translate>{[name || game, country].filter(Boolean).join(" · ")}</Meta>
      </div>
    </Panel>
  );
}

export function DockButton({ title, label, icon, active, badge, onClick, ...props }) {
  return (
    <Button quiet title={title} aria-label={title} aria-expanded={active} onClick={onClick} className="orb-launch" {...props}>
      {typeof icon === "string" ? <Icon name={icon} /> : icon}
      <span className="orb-launch-label">{label ?? title}</span>
      {badge ? <span className="orb-count" aria-hidden="true" data-no-translate>{badge}</span> : null}
    </Button>
  );
}

export function Tool({ className = "", icon, label, children, ...props }) {
  return (
    <Panel as="button" type="button" className={"orb-tool " + className} {...props}>
      {icon && <Icon name={icon} />}
      {children}
      {label && <span>{label}</span>}
    </Panel>
  );
}

export function ModeSwitch({ dockStyle, isMobile, isDiplo, setMode, showLegend, setShowLegend, items }) {
  return (
    <div className="orb-modes" style={{ ...dockStyle, bottom: `calc(0.5rem + ${SAFE_BOTTOM})` }}>
      {isDiplo && showLegend && (
        <Panel className="orb-legend">
          <div>
            <strong>Diplomacy</strong>
            <Button quiet onClick={() => setShowLegend(false)} aria-label="Close legend" title="Close legend"><Icon name="close" /></Button>
          </div>
          {items.map(item => (
            <div key={item.label}><i style={{ backgroundColor: item.color }} />{item.label}</div>
          ))}
        </Panel>
      )}
      <Panel className="orb-tools">
        <Button quiet onClick={() => setMode("political")} title="Political map mode" aria-label="Political map mode" aria-pressed={!isDiplo} data-oh-theme-hud="">
          <Icon name="map" />{!isMobile && <span>Political</span>}
        </Button>
        <Button quiet onClick={() => { setMode("diplomatic"); setShowLegend(true); }} title="Diplomatic map mode" aria-label="Diplomatic map mode" aria-pressed={isDiplo} data-oh-theme-hud="">
          <Icon name="globe" />{!isMobile && <span>Diplomatic</span>}
        </Button>
      </Panel>
    </div>
  );
}

export function DatePlate({ style, country, date, countryOpen, onCountry, openPanel, onEvents, onTime, busy }) {
  const Identity = onCountry ? "button" : "div";
  return (
    <Panel className="orb-calendar" style={style}>
      <Button quiet className="oh-tap" title="Events" aria-label="Events" aria-expanded={openPanel === "history"} onClick={onEvents}>
        <Icon name="back" /><span>Events</span>
      </Button>
      <Identity className="orb-today" {...(onCountry ? { type: "button", onClick: onCountry, "aria-expanded": countryOpen } : {})}>
        {country && <Meta data-no-translate title={country}>{country}</Meta>}
        <time>{date}</time>
      </Identity>
      <Button quiet className="oh-tap" title="Timeline" aria-label="Timeline" aria-expanded={openPanel === "skip"} aria-busy={busy} onClick={onTime}>
        <span>Timeline</span><Icon name={busy ? "time" : "next"} />
      </Button>
    </Panel>
  );
}

/*! Open Historia — the detailed maps offered when a scenario is installed © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A scenario may name several detailed maps (docs/adr/0007). Installing it from
// the hub lists every one the player could download, with its size, the one
// the scenario starts on ticked; the others can be had later by picking them in
// Settings → Map. One detailed map, the starting one, keeps the plain offer
// (TiledBasemapOffer.jsx, atInstall).
// A game's Settings → Map shows the same list, with its own `title` and
// `intro`.
// `offers`: { id, version, name, bytes, starting, have?, ticked? }
// (detailedMapOffers.js); ticked at first: `ticked`, else the starting one.
import React, { useEffect, useRef, useState } from "react";
import { formatBytes, installOfficialBasemap } from "../../runtime/tiledBasemaps.js";

const panel = {
  boxSizing: "border-box",
  padding: "1rem",
  fontFamily: "var(--orb-body)",
  overflowWrap: "anywhere",
  maxHeight: "min(36rem, 75dvh)",
  overflowY: "auto",
  borderRadius: "var(--orb-radius-in)",
  background: "var(--orb-panel)",
  border: "1px solid var(--orb-line)",
  color: "var(--orb-text)",
  fontSize: "var(--orb-base)",
  lineHeight: 1.4,
  marginBottom: "0.9rem",
};
const button = {
  padding: "6px 12px",
  minHeight: 36,
  fontFamily: "inherit",
  borderRadius: "var(--orb-radius-in)",
  border: "1px solid var(--orb-line)",
  background: "var(--orb-hover)",
  color: "inherit",
  fontSize: "var(--orb-small)",
  cursor: "pointer",
};
const keyOf = (offer) => `${offer.id}@${offer.version}`;

const DEFAULT_INTRO = "Large terrain maps, sharp up close. Tick the ones to download now; you can get the others later by picking them in Settings → Map. Without one, you see the drawn map under it. Each downloads once, and every scenario on it shares it.";

export default function DetailedMapsInstallOffer({ offers, onDone, title = "This scenario has detailed maps", intro = DEFAULT_INTRO }) {
  const [ticked, setTicked] = useState(() => new Set(offers.filter((offer) => offer.ticked ?? offer.starting).map(keyOf)));
  const [downloading, setDownloading] = useState(null); // { name, percent }
  const [error, setError] = useState("");
  const controllerRef = useRef(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const chosen = offers.filter((offer) => ticked.has(keyOf(offer)));
  const total = chosen.reduce((sum, offer) => sum + (Number(offer.bytes) || 0), 0);
  const toggle = (offer) => setTicked((current) => {
    const next = new Set(current);
    if (next.has(keyOf(offer))) next.delete(keyOf(offer));
    else next.add(keyOf(offer));
    return next;
  });

  const start = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setError("");
    try {
      for (const offer of chosen) {
        setDownloading({ name: offer.name, percent: null });
        await installOfficialBasemap({
          id: offer.id,
          version: offer.version,
          signal: controller.signal,
          onProgress: ({ received, total: size }) => setDownloading({ name: offer.name, percent: size ? Math.round((received / size) * 100) : null }),
        });
      }
      setDownloading(null);
      onDone?.();
    } catch (caught) {
      if (caught?.name !== "AbortError") setError(caught?.message || "The download failed.");
      setDownloading(null);
    } finally {
      controllerRef.current = null;
    }
  };

  if (downloading) {
    return (
      <div role="status" aria-live="polite" style={panel}>
        <div style={{ font: "600 var(--orb-read)/1.3 var(--orb-display)", marginBottom: 8 }}>
          Downloading <span data-no-translate>{downloading.name}</span>…{downloading.percent !== null ? ` ${downloading.percent}%` : ""}
        </div>
        <button type="button" className="oh-tap-row" style={button} onClick={() => controllerRef.current?.abort()}>Cancel</button>
      </div>
    );
  }
  return (
    <div role="status" aria-live="polite" style={panel}>
      <div style={{ font: "600 var(--orb-read)/1.3 var(--orb-display)", marginBottom: 4 }}>{title}</div>
      <div style={{ color: "var(--orb-muted)", marginBottom: 10 }}>{intro}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
        {offers.map((offer) => (
          <label key={keyOf(offer)} style={{ display: "flex", alignItems: "center", minHeight: "2.75rem", flexWrap: "wrap", gap: 8, borderBlockEnd: "1px solid var(--orb-line-soft)", cursor: "pointer" }}>
            <input type="checkbox" style={{ accentColor: "var(--orb-brass-lit)" }} checked={ticked.has(keyOf(offer))} onChange={() => toggle(offer)} />
            <span data-no-translate style={{ fontWeight: 600 }}>{offer.name}</span>
            <span style={{ color: "var(--orb-muted)" }}>{formatBytes(offer.bytes)}</span>
            {offer.starting && <span style={{ color: "var(--orb-muted)" }}>the starting map</span>}
            {offer.have ? <span style={{ color: "var(--orb-muted)" }}>an update</span> : null}
          </label>
        ))}
      </div>
      {error && <div style={{ color: "var(--orb-brass-bright)", marginBottom: 8 }}>{error}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="oh-tap-row" style={button} onClick={() => onDone?.()}>Not now</button>
        <button
          type="button"
          disabled={!chosen.length}
          className="oh-tap-row" style={{ ...button, background: "var(--orb-act)", color: "var(--orb-act-ink)", borderColor: "var(--orb-act-edge)", opacity: chosen.length ? 1 : 0.5 }}
          onClick={start}
        >
          {total ? `Download ${formatBytes(total)}` : "Download"}
        </button>
      </div>
    </div>
  );
}

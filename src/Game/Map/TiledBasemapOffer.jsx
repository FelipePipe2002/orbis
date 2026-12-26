/*! Open Historia — offer to download a scenario's Tiled Basemap © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Shown over the map when the scenario names a Tiled Basemap the player does not
// have, or has an older version of than the official list
// (docs/adr/0005-tiled-basemaps-stream-to-disk.md, docs/adr/0006-official-basemap-list.md).
// The map meanwhile shows the scenario's basemap (or the version the player
// has), so nothing waits on this: it is an offer, with its size, progress and a
// way to cancel. When the download lands, the map switches to it by itself
// (useCustomBackground listens for it).
// The hub shows the same offer as part of installing a scenario (`atInstall`),
// in the flow of the page, so most players never see the banner over the map.
import React, { useEffect, useRef, useState } from "react";
import { formatBytes, installOfficialBasemap } from "../../runtime/tiledBasemaps.js";
import { tiledBasemapWording } from "./tiledBasemapWording.js";

const panel = {
  position: "absolute",
  top: 14,
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 6,
  width: "28rem",
  maxWidth: "calc(100vw - 32px)",
  boxSizing: "border-box",
  padding: "1rem",
  fontFamily: "var(--orb-body)",
  overflowWrap: "anywhere",
  maxHeight: "min(36rem, 75dvh)",
  overflowY: "auto",
  borderRadius: "var(--orb-radius-in)",
  background: "var(--orb-panel)",
  border: "1px solid var(--orb-line)",
  boxShadow: "var(--orb-shadow)",
  color: "var(--orb-text)",
  fontSize: "var(--orb-base)",
  lineHeight: 1.4,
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

const atInstallPanel = {
  ...panel,
  position: "static",
  transform: "none",
  width: "auto",
  maxWidth: "none",
  marginBottom: "0.9rem",
  boxShadow: "none",
};

// `moreDetailedMaps`: how many other detailed maps the scenario has, which
// are offered when the player picks one (docs/adr/0007).
export default function TiledBasemapOffer({ basemap, atInstall = false, onDone, onDismiss, moreDetailedMaps = 0 }) {
  const [phase, setPhase] = useState("offer"); // offer | downloading | failed | dismissed
  const [progress, setProgress] = useState({ received: 0, total: basemap?.bytes || null });
  const [error, setError] = useState("");
  const controllerRef = useRef(null);

  // Leaving (another scenario, or the Basemap arrived) stops a download in
  // flight. World.jsx keys this on the map and version, so a different one
  // starts over with fresh state.
  useEffect(() => () => controllerRef.current?.abort(), []);

  if (!basemap || phase === "dismissed") return null;
  const name = basemap.name || "its detailed map";
  const words = tiledBasemapWording(basemap, { atInstall });
  const canDownload = Boolean(words.accept && basemap.id && basemap.version);

  const start = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setPhase("downloading");
    setError("");
    try {
      await installOfficialBasemap({
        id: basemap.id,
        version: basemap.version,
        signal: controller.signal,
        onProgress: (next) => setProgress((prev) => ({ received: next.received, total: next.total || prev.total })),
      });
      // The map switches to the relief on its own; this banner goes with it.
      // The hub, which has no map to switch, is told instead.
      onDone?.();
    } catch (caught) {
      if (caught?.name === "AbortError") {
        setPhase("offer");
        return;
      }
      setError(caught?.message || "The download failed.");
      setPhase("failed");
    }
  };

  const percent = progress.total ? Math.min(100, Math.round((progress.received / progress.total) * 100)) : null;

  return (
    <div role="status" aria-live="polite" style={atInstall ? atInstallPanel : panel}>
      {phase === "downloading" ? (
        <>
          <div style={{ font: "600 var(--orb-read)/1.3 var(--orb-display)", marginBottom: 8 }}>Downloading {name}…</div>
          <div style={{ height: 4, borderRadius: "var(--orb-radius-in)", background: "var(--orb-hover)", overflow: "hidden", marginBottom: 8 }}>
            <div style={{ height: "100%", width: `${percent ?? 8}%`, borderRadius: "var(--orb-radius-in)", background: "var(--orb-brass-lit)", transition: "width 200ms ease-out" }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ color: "var(--orb-muted)" }}>
              {formatBytes(progress.received) || "0 KB"}{progress.total ? ` of ${formatBytes(progress.total)}` : ""}
            </span>
            <button type="button" className="oh-tap-row" style={button} onClick={() => controllerRef.current?.abort()}>Cancel</button>
          </div>
        </>
      ) : (
        <>
          <div style={{ font: "600 var(--orb-read)/1.3 var(--orb-display)", marginBottom: 4 }}>{words.title}</div>
          <div style={{ color: "var(--orb-muted)", marginBottom: 10 }}>{words.body}</div>
          {moreDetailedMaps > 0 && (
            <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", marginBottom: 10 }}>
              {moreDetailedMaps === 1
                ? "This scenario has 1 more detailed map; get it by picking it in Settings → Map."
                : `This scenario has ${moreDetailedMaps} more detailed maps; get them by picking one in Settings → Map.`}
            </div>
          )}
          {phase === "failed" && <div style={{ color: "var(--orb-brass-bright)", marginBottom: 8 }}>{error}</div>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="oh-tap-row" style={button} onClick={() => { setPhase("dismissed"); onDismiss?.(); }}>{words.decline}</button>
            {canDownload && (
              <button type="button" className="oh-tap-row" style={{ ...button, background: "var(--orb-act)", color: "var(--orb-act-ink)", borderColor: "var(--orb-act-edge)" }} onClick={start}>
                {phase === "failed" ? "Try again" : words.accept}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

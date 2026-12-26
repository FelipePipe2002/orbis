/*! Open Historia — portions (loading-screen cycling + creator credit) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { Scale } from "../Game/GameUI/orbis/parts.jsx";
import { reduceMotionEnabled } from "./mapSettings.js";
import "./loading.css";
import React, { useEffect, useState } from "react";
// Cinzel + EB Garamond from the bundle rather than Google Fonts: no request to
// Google on every start, and the right faces with no network.
import "../assets/fonts/fonts.css";
import { APP_HEIGHT, SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from "./mobileUi.js";
import { translateNow } from "./translator.js";
// Loading-screen artwork. The first is the original; the rest cycle in once the
// files exist in /public. Missing files are skipped (see the preload check), so
// the screen never flashes a broken image.
const LOADING_IMAGES = [
  "/loading_screen.jpg",
  "/loading_screen_2.jpg",
  "/loading_screen_3.jpg",
  "/loading_screen_4.jpg",
  "/loading_screen_5.webp",
];
const IMAGE_ROTATE_MS = 4500;

const formatBytes = (bytes) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
};

const StartupScreen = ({
  loadedBytes = 0,
  progress = 0,
  stage = "Warming world textures",
  steps = [],
  timedOut = false,
}) => {
  const activeStep = steps.find((s) => s.status === "active");
  const doneCount = steps.filter((s) => s.status === "done").length;

  // Only cycle through artwork that actually loads, so absent files are skipped
  // rather than flashing a broken background.
  // Show all artwork immediately, starting on a RANDOM one so short (warm-cache)
  // loads still surface the new images rather than always the first. Any file that
  // fails to load is pruned so it never shows a broken background.
  const [availableImages, setAvailableImages] = useState(LOADING_IMAGES);
  const [bgIndex, setBgIndex] = useState(() => Math.floor(Math.random() * LOADING_IMAGES.length));

  useEffect(() => {
    let cancelled = false;
    const ok = [];
    let pending = LOADING_IMAGES.length;
    for (const src of LOADING_IMAGES) {
      const img = new Image();
      const settle = (good) => {
        if (cancelled) return;
        if (good) ok.push(src);
        pending -= 1;
        if (pending === 0) {
          const loaded = LOADING_IMAGES.filter((s) => ok.includes(s));
          if (loaded.length) setAvailableImages(loaded);
        }
      };
      img.onload = () => settle(true);
      img.onerror = () => settle(false);
      img.src = src;
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (availableImages.length <= 1 || reduceMotionEnabled() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = setInterval(
      () => setBgIndex((i) => (i + 1) % availableImages.length),
      IMAGE_ROTATE_MS,
    );
    return () => clearInterval(timer);
  }, [availableImages]);

  const currentBg = bgIndex % availableImages.length;

  // In the player's language from the first frame the pack is in: looked up
  // here (translateNow), because the DOM translator leaves this screen alone
  // until it is gone. Each string whole, so the packs can hold it.
  const title = translateNow(timedOut ? "Continuing…" : "Preparing the World");
  const stepName = translateNow(activeStep ? activeStep.label : stage);
  const stepCounter = translateNow(`${doneCount} of ${steps.length} complete`);
  const cached = loadedBytes > 0 ? translateNow(`${formatBytes(loadedBytes)} cached so far`) : "";

  const percent = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className="ss-shell" data-startup-screen="" data-no-translate="" style={{ height: APP_HEIGHT }}>
      {availableImages.map((src, index) => (
        <div key={src} aria-hidden="true" className="ss-bg"
          style={{ backgroundImage: `url('${src}')`, opacity: index === currentBg ? 1 : 0 }} />
      ))}
      <div className="ss-copyright" style={{ top: `calc(12px + ${SAFE_TOP})`, right: `calc(12px + ${SAFE_RIGHT})` }}>
        Image © 2026 Nicholas Krol
      </div>
      <div className="ss-hud" style={{ padding: `20px calc(5vw + ${SAFE_RIGHT}) calc(20px + ${SAFE_BOTTOM}) calc(5vw + ${SAFE_LEFT})` }}>
        <div className="ss-title">
          <img src="/logo.png" alt="Orbis" width="54" height="54" />
          <span>{title}</span>
        </div>
        <div className="ss-meter" role="progressbar" aria-label={title} aria-valuenow={percent} aria-valuetext={stepName}>
          <div className="ss-head"><span>{stepName}</span><strong>{percent}%</strong></div>
          <Scale count={steps.length > 1 ? steps.length : 20}
            current={steps.length > 1 ? doneCount : Math.floor(percent / 5)}>
            {steps.length > 1 && <span>{stepCounter}</span>}
            {cached && <span>{cached}</span>}
          </Scale>
        </div>
      </div>
    </div>
  );
};

export default StartupScreen;

/*! Open Historia — portions (standalone map-editor mode) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { FLY_TO, flyTo } from "./runtime/flyTo.js";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { MAP_SETTING_KEYS, useMotionSetting } from "./runtime/mapSettings.js";
import UI from "./Game/GameUI/main.jsx";

// Lazy so OpenLayers is only fetched when the editor is actually opened.
const MapEditor = lazy(() => import("./Editor/MapEditor.jsx"));
// Lazy too: the map and MapLibre with it (over 1 MB) are fetched and parsed
// only when a game is opened (runtime/gameEntry.js), never for the main menu,
// and the editor never loads them. Nothing outside Game/Map imports maplibre-gl.
const WorldMap = lazy(() => import("./Game/Map/World.jsx"));
// What the update brings (Game/GameUI/updates/): loaded only when there is one to show.
const UpdateNotice = lazy(() => import("./Game/GameUI/updates/UpdateNotice.jsx"));
// The first-time setup (language, then theme): once a device.
const FirstSetup = lazy(() => import("./Game/GameUI/FirstSetup.jsx"));
import StartupScreen from "./runtime/StartupScreen.jsx";
import ErrorBoundary from "./runtime/ErrorBoundary.jsx";
import AppUpdateBanner from "./runtime/AppUpdateBanner.jsx";
import {
  STARTUP_TIME_BUDGET_MS,
  createMenuStartupState,
  runStartupPreload,
} from "./runtime/preload.js";
import { ensureLibraryCatalog, useLibraryState } from "./runtime/library.js";
import { hasEnteredGame, useGameEntered } from "./runtime/gameEntry.js";
import { buildShowsUpdateNotices, pendingUpdates, previewedUpdates, rememberUpdate } from "./Game/GameUI/updates/updateNotices.js";
import { firstSetupDue } from "./runtime/firstSetupDue.js";
import { announceMapRerender } from "./runtime/mapReadiness.js";
import { prefetchGameplay } from "./Game/AI/gameplayLazy.js";
import { isConstrainedDevice } from "./runtime/deviceProfile.js";

const WorldShell = {
  backgroundColor: "#000",
  position: "fixed",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  overflow: "hidden",
  touchAction: "none",
};

function GameApp() {
  const idleOff = useMotionSetting(MAP_SETTING_KEYS.disableIdleRotation);
  const cameraOff = useMotionSetting(MAP_SETTING_KEYS.disableEventCamera);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-orb-still", idleOff && cameraOff);
  }, [idleOff, cameraOff]);

  const mapRef = useRef(null);
  const worldIdleRef = useRef(false);
  const [startupState] = useState(createMenuStartupState);
  const [isReady, setIsReady] = useState(false);
  // A page of somebody's days asks the map to go where it is. (Asked while the game was still opening, it is gone to once that has.)
  const flyWanted = useRef(null);
  useEffect(() => {
    const go = (event) => { if (!worldIdleRef.current || !flyTo(mapRef.current, event.detail)) flyWanted.current = event.detail; };
    window.addEventListener(FLY_TO, go);
    return () => window.removeEventListener(FLY_TO, go);
  }, []);
  // The page starts on the main menu with no game loaded behind it: no map,
  // none of a game's regions, tiles, borders or labels. The map is mounted when
  // the player opens a game (runtime/gameEntry.js says who counts as opening
  // one) and unmounted when they leave it for the main menu.
  const gameEntered = useGameEntered();
  useEffect(() => {
    if (gameEntered) return;
    worldIdleRef.current = false;
    flyWanted.current = null;
  }, [gameEntered]);
  // The first-time setup (GameUI/FirstSetup.jsx), once a device: on a new install and the first time a build with it runs.
  // Behind it, and at every other opening, is the main menu at once. (There was a vault door over it, to be opened by its wheel: "remove the
  // start animation so that we save a click before starting", a player, 2026-12-25.)
  const [setupDue, setSetupDue] = useState(() => firstSetupDue());
  // What the update brings (Game/GameUI/updates/notes.js): each new update once a device,
  // over the menu. ?updateNotice=<id> shows
  // one whatever was seen, and keeps nothing. The website shows none (buildShowsUpdateNotices).
  const [notice, setNotice] = useState(() => {
    const asked = typeof window === "undefined" ? null : previewedUpdates(window.location.search);
    if (asked) return { updates: asked, preview: true };
    return { updates: buildShowsUpdateNotices(import.meta.env) ? pendingUpdates() : [], preview: false };
  });
  const closeNotice = useCallback(() => setNotice((now) => ({ updates: [], preview: now.preview })), []);
  const [isGlobeEnabled, setIsGlobeEnabled] = useState(() => {
    const saved = localStorage.getItem("Globe");
    return saved !== null ? JSON.parse(saved) : false;
  });
  const [isTerrainEnabled, setIsTerrainEnabled] = useState(() => {
    const saved = localStorage.getItem("Terrain");
    if (saved !== null) return JSON.parse(saved);
    // Terrain is the map's most memory-hungry option: off to start with on the
    // devices the rest of the map treats as short of memory (deviceProfile.js).
    return !isConstrainedDevice();
  });
  // Key the map/UI on the active GAME id, not the library token. The token also
  // bumps on scenario/asset writes, so Apply & Play (which saves the scenario and
  // uploads several assets before activating the new game) would otherwise remount
  // the map ~8 times — the repeated flashing/reloading. The game id changes once,
  // when the new game activates, so the map remounts exactly once.
  const { activeGameId } = useLibraryState();

  // Switching the globe on or off replaces the map instance (World.jsx keys it
  // on the projection): a full redraw of the world, covered by the same opening
  // screen a game gets. Announced BEFORE the state changes, so the new
  // instance's readiness marks land after the reset rather than under it.
  const globeRef = useRef(isGlobeEnabled);
  useEffect(() => {
    globeRef.current = isGlobeEnabled;
  }, [isGlobeEnabled]);
  const setGlobeEnabled = useCallback((next) => {
    const value = typeof next === "function" ? next(globeRef.current) : Boolean(next);
    // Switched from the main menu's Settings before any game was opened, there
    // is no map to redraw and nothing for the opening screen to cover.
    if (value !== globeRef.current && hasEnteredGame()) announceMapRerender();
    setIsGlobeEnabled(value);
  }, []);

  useEffect(() => {
    localStorage.setItem("Globe", JSON.stringify(isGlobeEnabled));
  }, [isGlobeEnabled]);

  useEffect(() => {
    localStorage.setItem("Terrain", JSON.stringify(isTerrainEnabled));
  }, [isTerrainEnabled]);

  // The startup screen ends when the main menu has what it needs, which is the
  // list of games and scenarios and nothing else. It used to wait for the
  // active game's warm-ups and for its world to be drawn as well; no world is
  // drawn at startup any more. A catalog that cannot be read ends it too (the
  // menu says so, and asks again), and so does the time budget, should the
  // request never answer.
  useEffect(() => {
    let isActive = true;
    const ceiling = setTimeout(() => {
      if (isActive) setIsReady(true);
    }, STARTUP_TIME_BUDGET_MS);

    ensureLibraryCatalog()
      .catch((error) => {
        console.warn("Failed to load library catalog at startup:", error);
      })
      .finally(() => {
        if (isActive) setIsReady(true);
      });

    return () => {
      isActive = false;
      clearTimeout(ceiling);
    };
  }, []);

  // A game's warm-ups (runtime/preload.js: its documents, the first map
  // textures, the city and border archives) start with the first game opened
  // rather than with the page, once a page. Nothing waits for them and nothing
  // shows them: the cover a game opens under is held by the map itself
  // (runtime/mapReadiness.js), which draws correctly with or without a warm-up.
  useEffect(() => {
    if (!gameEntered) return;
    runStartupPreload().catch((error) => {
      console.warn("The game's preload failed:", error);
    });
  }, [gameEntered]);

  const menuReady = isReady;
  const setupShown = menuReady && setupDue;
  const setupDone = useCallback(() => setSetupDue(false), []);
  // What the update brings is shown once the menu is ready and the setup is done; it is kept as shown the
  // moment it is shown, not when it is closed, so a page closed on it does not show it again.
  const noticeShown = menuReady && !setupDue && notice.updates.length > 0;
  useEffect(() => {
    if (noticeShown && !notice.preview) rememberUpdate(notice.updates[0].id);
  }, [noticeShown, notice]);

  const handleFirstWorldIdle = () => {
    if (worldIdleRef.current) return;
    worldIdleRef.current = true;
    if (flyWanted.current) { flyTo(mapRef.current, flyWanted.current); flyWanted.current = null; }

    // Warm the AI chunk now that the map has settled, so the player's first turn
    // pays for the turn and not for the download too.
    prefetchGameplay();
  };

  return (
    <>
    <div style={WorldShell}>
    {gameEntered && (
      <Suspense fallback={null}>
      <WorldMap
      key={`map-${activeGameId || "default"}`}
      mapRef={mapRef}
      projection={isGlobeEnabled ? "globe" : "mercator"}
      terrainEnabled={isTerrainEnabled}
      onInitialIdle={handleFirstWorldIdle}
      />
      </Suspense>
    )}
    </div>
    {/* Leaving play keeps the last game id for Resume, but none of its
        panels, shortcuts or prompts should follow the player to the menu. */}
    {menuReady && (
      <UI
      key={`ui-${activeGameId || "default"}-${gameEntered ? "play" : "menu"}`}
      isGlobeEnabled={isGlobeEnabled}
      isTerrainEnabled={isTerrainEnabled}
      mapRef={mapRef}
      setIsGlobeEnabled={setGlobeEnabled}
      setIsTerrainEnabled={setIsTerrainEnabled}
      />
    )}
    {noticeShown && (
      <Suspense fallback={null}>
      <UpdateNotice updates={notice.updates} onClose={closeNotice} />
      </Suspense>
    )}
    {setupShown && (
      <Suspense fallback={<div style={{ background: "#0f0f11", inset: 0, position: "fixed", zIndex: 2147482500 }} />}>
      <FirstSetup onDone={setupDone} />
      </Suspense>
    )}
    {!menuReady && <StartupScreen {...startupState} />}
    </>
  );
}

// Standalone modes are isolated behind URL flags so the real game is untouched:
//   ?editor=1  -> the OpenLayers map editor (author custom maps)
// Flags are read once at render time, so hook order stays consistent.
function App() {
  const params =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  if (params.has("editor")) {
    return (
      <Suspense fallback={<div style={{ position: "fixed", inset: 0, background: "#111113" }} />}>
        <MapEditor />
      </Suspense>
    );
  }
  // Wrap the game view (not the editor route, which has its own Suspense fallback)
  // so a render/lifecycle throw in the map, UI or panels shows a recoverable Reload
  // screen instead of unmounting to a blank page. Wrapping <GameApp/> at this level
  // (rather than inside GameApp's return) also catches GameApp's own render throws.
  return (
    <>
      <AppUpdateBanner />
      <ErrorBoundary>
        <GameApp />
      </ErrorBoundary>
    </>
  );
}

export default App;

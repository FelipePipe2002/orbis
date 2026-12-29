/*! Open Historia — portions (mobile HUD wiring + advisor/forces launchers) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { Dialog } from "./orbis/Dialog.jsx";
import { Button, Head, Scroll } from "./orbis/parts.jsx";
import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { GenerationRatingToast } from "./generationRatingToast.jsx";
import { SettingsButton, SettingsMenu } from "./settings";
import { Presence } from "./presence.jsx";
import { LibraryTopBar, TOP_BAR_OFFSET, goToMenuPlace, isMainMenuOpen, openGameFromAddress, openLibraryTab, useMainMenuOpen } from "./libraryBar";
import { panelsWaitingFor, useAppRoute } from "./appRouteSync.js";
import { FOOT_PANELS } from "../../runtime/appRoute.js";
import { openingGameId, openingMark } from "../../runtime/mapReadiness.js";
import { ApiSetupPrompt } from "./apiSetupPrompt.jsx";
import { GameLoadingScreen, LOADING_CEILING_MS, useGameLoading } from "./gameLoadingScreen.jsx";
import { setOpenGameCountry, useLibraryState } from "../../runtime/library.js";
import { livesAsPerson } from "../../runtime/person.js";
import { playerAtWar } from "../../runtime/playerAtWar.js";
import { enterGame, useGameEntered } from "../../runtime/gameEntry.js";
import { useActiveFeatures, activeWars, isFeatureEnabled } from "../../runtime/gameFeatures.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { Tool } from "./orbis/Frame.jsx";
import { fightingIn, playerFrontsKey } from "./warRoomData.js";
import { presenceFor, useDiscordPresence } from "../../runtime/discordPresence.js";
import { musicSceneOf, noteGameDrawn, reopensDrawnGame, setMusicScene } from "../../runtime/ambientMusic.js";
import { followScenarioMusic } from "../../runtime/scenarioMusic.js";
import { useScenarioLanguagePack } from "../../runtime/useScenarioLanguagePack.js";
import { useWarRoom } from "../Map/warRoomStore.js";
import { DISCORD_URL, GITHUB_URL, REDDIT_URL } from "../../runtime/communityLinks.js";
import { useCountryDisplayName } from "../../runtime/polityNames.js";
import { DateWidget } from "./time";
import { createOrderDraft, OrderDraftContext } from "./orderDraft.js";
import { Other } from "./other";
import { Toolbar } from "./chat";
import { LIFE_OPEN, openLife } from "./life.jsx";
import { GuideContext, GuidePreview } from "./GuideButton.jsx";
import { GuideInvitation, PlayGuide } from "./PlayGuide.jsx";
import { guidePreferences, guideReady, invitations } from "./guideInvitation.js";
import { OPEN_PERSON } from "../Map/PersonMarker.jsx";
import MapModeSelector from "./MapModeSelector.jsx";
import { Search } from "./search";
import { ForcesPanel } from "./forces";
import { ADVISOR_SLIDE } from "./advisorSlide.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { useBackToClose } from "../../runtime/backToClose.js";
import { NewsButton, OPEN_NEWS } from "./newspaper.jsx";
import { MAP_CARD_OPENED, SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT } from "../../runtime/mobileUi.js";
import { DOCK_BOTTOM_REM, DOCK_HEIGHT_REM, DOCK_LEFT_REM, WAR_ROOM_BUTTON_REM, useDockGeometry } from "./hudDock.js";
import { showEveryTroop } from "../Map/troopDetail.js";
import { dismissRegionPopup } from "../Selection/Regions.jsx";
import { dismissUnitPopup } from "../Selection/Units.jsx";
import { dismissFeaturePopup } from "../Selection/Features.jsx";
import { OPEN_COUNTRY_STATS_EVENT, openCountryPanel } from "../Selection/CountryPanel.jsx";
import { logDebugEvent, logSettingChange } from "../../runtime/debugLog.js";
import {
  describeProviderSetupNeed,
  getProviderMeta,
  getResolvedFallbackList,
  isFallbackListConfigured,
  syncAiDebugContext,
} from "../AI/providerConfig.js";
import { FallbackSwitchNotice } from "./fallbackSwitchNotice.jsx";
import { AgentWaitingNotice } from "./agentWaitingNotice.jsx";
import { BordersFallbackNotice } from "./bordersFallbackNotice.jsx";
import { PromptLimitNotice } from "./promptLimitNotice.jsx";
import { PLAYER_ACTIVITY_EVENTS, createPlayerActivity } from "../../runtime/playerActivity.js";
import { MAP_SETTING_KEYS, useMapSettingDefaultOn } from "../../runtime/mapSettings.js";

// Whether anything in the Fallback list has what its provider needs, and the
// top entry's provider for the start-of-game prompt's wording. Re-read whenever
// the list or a Connection changes (providerConfig.js announces it).
const readAiSetup = () => {
  const [top] = getResolvedFallbackList();
  return { ready: isFallbackListConfigured(), provider: top?.provider ?? "gemini" };
};

// The advisor drawer is user-resizable — drag its left edge (see advisor.jsx).
// Width is kept in px so the drag maps 1:1 to the pointer, persisted in
// localStorage, and clamped to a readable min and a max that keeps the HUD
// in view.
const ADVISOR_WIDTH_VAR = "--oh-advisor-width";
const RIGHT_DRAWER_SAFE_OFFSET_VAR = "--oh-right-drawer-safe-offset";
const ADVISOR_MIN_WIDTH = 280;
const ADVISOR_DEFAULT_WIDTH = 432; // Room for four readable dossier tabs on desktop.
// The drawer may cover the map but not the HUD on its left. The tightest fit is
// the top edge: the 18rem date widget moves left with the drawer and must stop
// short of the 4rem game-menu button at 0.5rem. 0.5 + 4 + 0.5 gap + 18 + 0.5 =
// 23.5rem, which also clears the bottom-left toolbar and search button.
const ADVISOR_LEFT_CLEARANCE_REM = 23.5;
const clampAdvisorWidth = (px) => {
  const viewport = typeof window !== "undefined" ? window.innerWidth : 1280;
  const rem = typeof document !== "undefined"
    ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    : 16;
  // A window too narrow to leave that room (a phone) still gets the default width.
  const max = Math.max(
    viewport - ADVISOR_LEFT_CLEARANCE_REM * rem,
    Math.min(ADVISOR_DEFAULT_WIDTH, viewport - 16),
  );
  return Math.round(Math.min(Math.max(px, Math.min(ADVISOR_MIN_WIDTH, max)), max));
};
const readAdvisorWidth = (life = false) => {
  try {
    const saved = Number(localStorage.getItem(life ? "oh-life-width" : "oh-advisor-width"));
    if (Number.isFinite(saved) && saved > 0) return clampAdvisorWidth(saved);
  } catch { /* private-mode storage — fall through to default */ }
  const desktop = typeof window === "undefined" ? 1280 : window.innerWidth;
  return clampAdvisorWidth(life ? Math.min(704, Math.max(ADVISOR_DEFAULT_WIDTH, desktop * .47)) : ADVISOR_DEFAULT_WIDTH);
};
const LazyAdvisorPanel = lazy(() =>
  import("./advisor").then((module) => ({ default: module.AdvisorPanel })),
);
const LazyCountryPanel = lazy(() =>
  import("./countryPanel.jsx").then((module) => ({ default: module.CountryPanel })),
);
// The war room (warRoom.jsx): nothing of it loads until there is a war and the
// player opens it.
// A war's after-action report, put before the player once a battlefield of theirs closes (afterAction.jsx).
const LazyAfterActionReports = lazy(() =>
  import("./afterAction.jsx").then((module) => ({ default: module.AfterActionReports })),
);
const LazyWarRoomPanel = lazy(() =>
  import("./warRoom.jsx").then((module) => ({ default: module.WarRoomPanel })),
);
const LazyCheatsPanel = lazy(() =>
  import("./cheats").then((module) => ({ default: module.CheatsPanel })),
);
// The AI debug console (telemetry review) is a lazy chunk like the cheats
// panel: most sessions never open it.
const LazyDebugConsole = lazy(() =>
  import("./debugConsole.jsx").then((module) => ({ default: module.DebugConsole })),
);
// Interactive events (interactive.jsx): nothing of them loads until the player takes one up.
const LazyInteractivePanel = lazy(() =>
  import("./interactive.jsx").then((module) => ({ default: module.InteractivePanel })),
);

const checkWebGL = () => {
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
};

const WebGLWarningPopup = () => (
  <Dialog title="WebGL Not Available" header={<Head title="WebGL Not Available" icon="alert" />}>
    <Scroll style={{ padding: "var(--orb-4)", lineHeight: 1.55 }}>
      <p style={{ marginTop: 0 }}>The map needs WebGL. Orbis will try again automatically.</p>
      <p>Check that hardware acceleration is turned on in your browser settings. Updating your graphics drivers or opening the game in another browser may also help.</p>
      <Button primary onClick={() => window.location.reload()}>Reload</Button>
    </Scroll>
  </Dialog>
);

// Continuance's advisor glyph, drawn like the other HUD icons.
const AdvisorButton = ({ isAdvisorOpen, isMobile, dockStyle, onToggle }) => (
  <Tool
    className="orb-right" icon="person" label="Advisor" title="Advisor" aria-label="Advisor"
    aria-expanded={isAdvisorOpen} data-oh-theme-hud="" onClick={onToggle}
    style={{ ...dockStyle, bottom: `calc(${isMobile ? "3.6rem" : "3rem"} + ${SAFE_BOTTOM})` }}
  />
);

// How far in from the corner it stands while the war room is open: clear of the frame's strips.
const WAR_ROOM_OPEN_INSET_REM = 1.1;
const WarRoomButton = ({ open, isMobile, onToggle }) => {
  const buttonSize = isMobile ? "3rem" : `${WAR_ROOM_BUTTON_REM}rem`;
  const dock = useDockGeometry();
  return (
  <Tool
    icon="swords"
    title="War room"
    aria-label="War room"
    aria-pressed={open}
    data-oh-war-room-button=""
    onClick={onToggle}
    style={{
      // While the war room is open the dock it stood beside is out of sight, so
      // it goes to the corner of the screen, inside the frame round the map.
      left: `calc(${open ? `${WAR_ROOM_OPEN_INSET_REM}rem` : isMobile ? `${DOCK_LEFT_REM}rem` : dock.besideDockLeft} + ${SAFE_LEFT})`,
      bottom: `calc(${open ? WAR_ROOM_OPEN_INSET_REM : isMobile ? DOCK_BOTTOM_REM + DOCK_HEIGHT_REM + 0.35 : DOCK_BOTTOM_REM}rem + ${SAFE_BOTTOM})`,
      height: buttonSize, width: buttonSize,
      // Under an open Actions, Projects or Diplomacy panel (9998), as the
      // advisor's button is: on a phone it stands where their foot is, over the
      // Submit button ("it covers the submit action button in the action tab",
      // a player, 2026-10-28). Over everything while the war room is open.
      zIndex: open ? 9999 : 9997,
    }}
  />
  );
};

// The wrapper round the HUD's own controls: nothing of its own to lay out
// while they show, and all of them gone with it while the war room is open.
const HUD_IN_SIGHT = Object.freeze({ display: "contents" });
const HUD_OUT_OF_SIGHT = Object.freeze({ display: "none" });

// The country a game's own record names, or null while there is no record yet.
const selectPlayedCountry = (game) => (game ? String(game.country ?? "").trim() : null);

const Main = ({
  mapRef,
  isGlobeEnabled,
  isTerrainEnabled,
  setIsGlobeEnabled,
  setIsTerrainEnabled,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Which workspace section the menu opens on; null is the quick menu. Set by
  // the AI setup prompt's Configure button, cleared whenever the menu closes.
  const [settingsInitialSection, setSettingsInitialSection] = useState(null);
  // The main menu's Settings are for every game; a game's ☰ adds its own.
  const [settingsScope, setSettingsScope] = useState("game");
  const [isCheatsOpen, setIsCheatsOpen] = useState(false);
  const [shouldLoadCheats, setShouldLoadCheats] = useState(false);
  const [isDebugConsoleOpen, setIsDebugConsoleOpen] = useState(false);
  const [shouldLoadDebugConsole, setShouldLoadDebugConsole] = useState(false);
  const [isInteractiveOpen, setIsInteractiveOpen] = useState(false);
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false);
  const [isCountryOpen, setIsCountryOpen] = useState(false);
  const [isWarRoomOpen, setIsWarRoomOpen] = useState(false);
  const [shouldLoadWarRoom, setShouldLoadWarRoom] = useState(false);
  const [countryWidth, setCountryWidth] = useState(readAdvisorWidth);
  const [personWidth, setPersonWidth] = useState(() => readAdvisorWidth(true));
  // A starter message queued for the advisor's input box — set when something
  // OUTSIDE the advisor panel (the Actions panel's "Help brainstorm actions"
  // button) opens it wanting to prime the conversation, rather than opening it
  // blank. Consumed (cleared) once AdvisorPanel has placed it in its input.
  const [pendingAdvisorPrompt, setPendingAdvisorPrompt] = useState("");
  // The polity a map card's Stats button asked the Country drawer to show.
  // Consumed (cleared) once the drawer's Stats pane has taken it, so the flag
  // button still opens the drawer on the player's own country.
  const [pendingCountryTarget, setPendingCountryTarget] = useState("");
  // Stable, so the memoized StatsPane still skips this component's re-renders.
  const consumeCountryTarget = useCallback(() => setPendingCountryTarget(""), []);
  const [isForcesOpen, setIsForcesOpen] = useState(false);
  const [activeBottomPanel, setActiveBottomPanel] = useState(null);
  const [guideTopic, setGuideTopic] = useState(null);
  const [preview, setPreview] = useState(null);
  const [lesson, setLesson] = useState(null);
  const [showMyself, requestMyself] = useState(0);
  // Which tab the Actions panel is asked to show (actions.jsx): Projects &
  // Operations is its second tab, which the advisor's board card opens. A new
  // object each time, so asking twice for the same tab still switches to it.
  const [actionsTab, setActionsTab] = useState(null);
  const [shouldLoadAdvisor, setShouldLoadAdvisor] = useState(false);
  // The diplomacy and advisor drawers normally stay mounted when closed.
  // Their incremental merges would keep replies, notifications and active
  // recipients from the discarded future. Start both from the restored files.
  const [restoreCount, setRestoreCount] = useState(0);
  const [orderDraft, setOrderDraft] = useState(createOrderDraft);
  useEffect(() => {
    const afterReturn = () => {
      setPendingAdvisorPrompt("");
      setOrderDraft(createOrderDraft());
      setRestoreCount((count) => count + 1);
    };
    window.addEventListener("oh:round-restored", afterReturn);
    return () => window.removeEventListener("oh:round-restored", afterReturn);
  }, []);
  const [shouldLoadCountry, setShouldLoadCountry] = useState(false);
  const [isFullscreenEnabled, setIsFullscreenEnabled] = useState(false);
  const [showWebGLWarning, setShowWebGLWarning] = useState(false);

  const [aiSetup, setAiSetup] = useState(readAiSetup);
  const { activeGame, games, loaded, runtimeScenario } = useLibraryState();
  // The page starts on the main menu with no game loaded behind it, and this
  // UI is what draws that menu. Until the player opens a game
  // (runtime/gameEntry.js) the library's active game is only the one last
  // played: none of the game's own controls is mounted, and nothing here reads
  // it, reports it or runs anything for it.
  const gameEntered = useGameEntered();
  const offer = useSyncExternalStore(invitations.subscribe, invitations.get, invitations.get);
  const invitation = offer && offer.gameId === activeGame?.id ? offer.mode : null;
  const openGuide = useCallback((topic = "") => {
    invitations.take(activeGame?.id);
    setGuideTopic(topic);
  }, [activeGame?.id]);
  // Which country the open game is played as, from the game's own record: the
  // library's list has it as it stood when the list was last read, and it
  // changes in play (the Play As Country cheat first of all). Told to the
  // library, so everything that reads the list's entry, here and elsewhere,
  // names the country the game is really played as. Null until the record is
  // read; a game with no country says so with an empty name.
  const playedCountry = useRuntimeState("game", selectPlayedCountry);
  useEffect(() => {
    if (gameEntered && activeGame?.id && playedCountry !== null) setOpenGameCountry(activeGame.id, playedCountry);
  }, [gameEntered, activeGame?.id, playedCountry]);
  // The game menu names the campaign the way the library does. (Not before a
  // game is opened: looking the name up reads the game's world and the country
  // tiles.)
  const activeCountryName = useCountryDisplayName(activeGame?.country || "", { wait: !gameEntered });
  // No games -> nothing to simulate (the main menu covers the empty world).
  const hasNoGames = loaded && (games?.length ?? 0) === 0;

  // Starting a game with nothing to call the AI with: a prompt, once per game
  // per session, offering the AI settings. It goes away the moment a key is
  // typed into the settings, because every edit announces itself.
  const mainMenuOpen = useMainMenuOpen();
  useEffect(() => {
    if (mainMenuOpen && invitation) invitations.take(activeGame.id);
  }, [mainMenuOpen, invitation, activeGame]);
  // The menu was closed to open the page's first game, and that game has not
  // landed yet (the library enters it when it has; a flow that fails opens the
  // menu again). There is no game to show under the closed menu, so the cover
  // is up from the press itself.
  const awaitingGame = !gameEntered && !mainMenuOpen;
  // And it does not stay up over nothing: should the game never land and the
  // menu never come back, the game the library holds is entered once the
  // cover's own ceiling has passed.
  useEffect(() => {
    if (!awaitingGame) return undefined;
    const timer = setTimeout(enterGame, LOADING_CEILING_MS);
    return () => clearTimeout(timer);
  }, [awaitingGame]);
  // The screen a game opens under, until the map has drawn it (this UI is
  // remounted per game, so it starts over with every game opened).
  const gameLoading = useGameLoading();
  const showGameLoading = awaitingGame || (gameLoading.active && Boolean(activeGame?.id));
  // Discord's "Playing Open Historia", with who, where and when under it
  // (runtime/discordPresence.js; the desktop app and the local server only).
  useDiscordPresence(presenceFor({
    activeGame,
    playerName: activeCountryName || activeGame?.country || "",
    scenarioName: runtimeScenario?.name || "",
    inMenu: mainMenuOpen || hasNoGames || !gameEntered,
  }));
  const providerReady = aiSetup.ready;
  const [apiPromptAnsweredFor, setApiPromptAnsweredFor] = useState(() => {
    try { return sessionStorage.getItem("oh:api-setup-answered") || ""; } catch { return ""; }
  });
  const answerApiPrompt = () => {
    const id = String(activeGame?.id || "");
    setApiPromptAnsweredFor(id);
    try { sessionStorage.setItem("oh:api-setup-answered", id); } catch { /* the prompt just shows again next time */ }
  };
  const showApiPrompt = loaded && Boolean(activeGame?.id) && !mainMenuOpen && !providerReady
    && apiPromptAnsweredFor !== String(activeGame?.id) && !isSettingsOpen && !showGameLoading;

  // Asked again while the warning is up. WebGL is refused for a moment while
  // the system's graphics process is being started again (a laptop changing
  // graphics card, a driver reset, a wake from sleep), and the one check made
  // at start left the warning on a game that could draw its map a second later.
  useEffect(() => {
    if (checkWebGL()) return undefined;
    setShowWebGLWarning(true);
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (checkWebGL()) {
        clearInterval(timer);
        // The map was created without a context: only a fresh page gives it one.
        window.location.reload();
      } else if (tries >= 20) clearInterval(timer);
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  // Where the player was looking, in detailed mode only.
  //
  // One effect over every panel flag rather than a call inside each handler:
  // these panels are opened from a dozen places (the toolbar, the advisor's own
  // buttons, a keyboard shortcut), and a per-handler call would miss most of
  // them the day it was written. The timeline's own panels log themselves in
  // time.jsx, which owns them.
  useEffect(() => {
    const open = [
      activeBottomPanel && `bottom:${activeBottomPanel}`,
      isSettingsOpen && "settings",
      isCheatsOpen && "cheats",
      isAdvisorOpen && "advisor",
      isCountryOpen && "country",
      isForcesOpen && "forces",
    ].filter(Boolean);
    logDebugEvent("ui", `Open panels: ${open.length ? open.join(", ") : "(none)"}`, undefined, { verbose: true });
  }, [activeBottomPanel, isSettingsOpen, isCheatsOpen, isAdvisorOpen, isCountryOpen, isForcesOpen]);

  // Idle diplomacy drip: each real-world minute the game is open (and has a
  // running game), there is a small chance a polity messages the player's
  // inbox unprompted. Everything that could break it is guarded inside
  // maybeSendIdleDiplomacy — it skips entirely while a time skip, game-master
  // command, or interactive event stage is in flight, never overlaps itself, and stays
  // silent on any failure. Hidden tabs don't roll the dice, and neither does a
  // window nobody has touched for ten minutes (runtime/playerActivity.js): each
  // attempt is a request, and a window left open while the player was away
  // spent them on notes nobody was there to read. Nothing is scheduled while
  // the player has "Countries write to me between time skips" off (Settings →
  // AI → AI requests); on, the background daily cap does not stop it
  // (AI/requestBudget.js UNCAPPED_BACKGROUND_TASKS).
  const idleDiplomacyOn = useMapSettingDefaultOn(MAP_SETTING_KEYS.idleDiplomacy);
  useEffect(() => {
    // The main menu owns Scenario Workshop / Map Editor as overlays while the
    // previously active campaign may still exist underneath. Idle diplomacy is
    // gameplay activity, not background app activity, so do not let a country
    // message the player while they are browsing/editing outside the campaign.
    // Nor for a game that has not been opened: the menu is closed for a moment
    // while the page's first game is on its way, and the active game is still
    // the one last played.
    if (hasNoGames || mainMenuOpen || !gameEntered) return undefined;
    // The player's switch is off: no pulse is scheduled.
    if (!idleDiplomacyOn) return undefined;
    const activity = createPlayerActivity();
    const listenerOptions = { capture: true, passive: true };
    for (const type of PLAYER_ACTIVITY_EVENTS) window.addEventListener(type, activity.note, listenerOptions);
    const iv = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (!activity.isPresent()) return;
      import("../AI/gameplay.js")
        .then(({ maybeSendIdleDiplomacy }) => maybeSendIdleDiplomacy())
        .catch(() => {});
    }, 60000);
    return () => {
      clearInterval(iv);
      for (const type of PLAYER_ACTIVITY_EVENTS) window.removeEventListener(type, activity.note, listenerOptions);
    };
  }, [idleDiplomacyOn, hasNoGames, mainMenuOpen, gameEntered]);

  // Spy reports, on the same rhythm and with the same guards: a roll each
  // minute the tab is visible, at odds that work out to roughly one report
  // every twenty minutes per deployed agent. Agents also report with time
  // skips (agentReports.js: in the skip's own answer, never a request of their
  // own); this is what makes
  // them tick while the player is simply playing, and it is why there is no
  // Gather button — an agent is a trickle of intelligence, not a thing to farm.
  // Not in the main menu or the Workshop: each report is an AI request, spent
  // on a campaign the player has not entered.
  useEffect(() => {
    if (hasNoGames || mainMenuOpen || !gameEntered) return undefined;
    const iv = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      import("../AI/gameplay.js")
        .then(({ maybeGatherIntelligence }) => maybeGatherIntelligence())
        .catch(() => {});
    }, 60000);
    return () => clearInterval(iv);
  }, [hasNoGames, mainMenuOpen, gameEntered]);

  useEffect(() => {
    if (isAdvisorOpen) setShouldLoadAdvisor(true);
  }, [isAdvisorOpen]);

  useEffect(() => {
    if (isCountryOpen) setShouldLoadCountry(true);
  }, [isCountryOpen]);

  // The report header names the top of the Fallback list from the moment the
  // game loads; every later change to the list keeps it in step.
  useEffect(() => {
    syncAiDebugContext();
    const refresh = () => setAiSetup(readAiSetup());
    window.addEventListener("ai:fallback-changed", refresh);
    return () => window.removeEventListener("ai:fallback-changed", refresh);
  }, []);

  const toggleFullscreen = (shouldBeFull) => {
    // Mobile Safari (iOS/iPad) exposes the Fullscreen API webkit-prefixed, and
    // iPhone Safari doesn't support element fullscreen at all — so probe for the
    // right methods and never call an undefined one (which threw before, so the
    // button silently failed on mobile).
    const el = document.documentElement;
    const fsElement = document.fullscreenElement || document.webkitFullscreenElement;
    const request = el.requestFullscreen || el.webkitRequestFullscreen;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      if (shouldBeFull) {
        if (!fsElement && request) {
          const result = request.call(el);
          if (result && typeof result.catch === "function") {
            result.catch((error) => console.error("Error with fullscreen", error));
          }
        }
      } else if (fsElement && exit) {
        exit.call(document);
      }
    } catch (error) {
      console.error("Error with fullscreen", error);
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () =>
      setIsFullscreenEnabled(!!(document.fullscreenElement || document.webkitFullscreenElement));
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
    };
  }, []);

  const openAdvisor = useCallback((seedPrompt) => {
    setIsCountryOpen(false);
    setIsAdvisorOpen(true);
    if (typeof seedPrompt === "string" && seedPrompt) setPendingAdvisorPrompt(seedPrompt);
  }, []);

  const asPerson = useRuntimeState("world", livesAsPerson) === true && gameEntered;
  const advisorWidth = asPerson ? personWidth : countryWidth;
  // The drawer's width and the offset of the HUD beside it both read one CSS
  // variable, so they are always laid out from the same number in the same
  // frame. React state holds the width at rest; a drag writes the variable
  // directly and commits to state when it ends, so no pointermove re-renders
  // the game UI.
  useLayoutEffect(() => {
    document.documentElement.style.setProperty(ADVISOR_WIDTH_VAR, `${advisorWidth}px`);
  }, [advisorWidth]);

  // The width the current drag has reached, committed when it ends.
  const draggedAdvisorWidthRef = useRef(null);

  // Called on every pointermove while the user drags the advisor's edge.
  const handleAdvisorResize = useCallback((px) => {
    const w = clampAdvisorWidth(px);
    draggedAdvisorWidthRef.current = w;
    document.documentElement.style.setProperty(ADVISOR_WIDTH_VAR, `${w}px`);
  }, []);

  // Committed and saved once, when the drag ends. The variable already holds
  // it, so nothing moves on release.
  const handleAdvisorResizeEnd = useCallback(() => {
    const w = draggedAdvisorWidthRef.current;
    draggedAdvisorWidthRef.current = null;
    if (w === null) return;
    if (asPerson) setPersonWidth(w);
    else setCountryWidth(w);
    try { localStorage.setItem(asPerson ? "oh-life-width" : "oh-advisor-width", String(w)); } catch { /* ignore */ }
  }, [asPerson]);

  // Keep the saved width valid if the window shrinks below it.
  useEffect(() => {
    const onResize = () => {
      setCountryWidth(w => clampAdvisorWidth(w));
      setPersonWidth(readAdvisorWidth(true));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const advisorCssWidth = `var(${ADVISOR_WIDTH_VAR}, ${advisorWidth}px)`;
  // Where the HUD beside the drawer (date widget, flag, advisor button) sits.
  // It is always placed at the drawer's edge, and pushed back to the screen
  // edge while the drawer is shut by the same transform the drawer uses: the
  // same distance (the drawer's width), duration and easing, started in the
  // same frame and run by the compositor, so opening and closing move them as
  // one. A drag changes only the width, which `right` follows with no
  // transition at all. (Easing `right` instead made the HUD cover less
  // distance than the drawer in the same time, on the busy main thread.)
  //
  // Not on a phone. There the advisor is the whole screen (advisor.jsx), so
  // nothing rides beside it and the HUD stays at the edge. A phone-wide drawer
  // used to carry the advisor button off the left of the screen, leaving the
  // drawer's own ✕ as the only way back.
  const isMobile = useIsMobile();
  // (Either way it keeps clear of a notch or rounded corner on the right, like
  // the drawer; the inset is 0 on a desktop.)
  const rightDrawerOpen = isAdvisorOpen || isCountryOpen || isWarRoomOpen;
  // The diplomacy toasts (chat.jsx) sit left of the open drawer rather than
  // over the reply the player is reading in it; following the width variable
  // keeps them there through a drag. Not on a phone, where the drawer is the
  // whole screen.
  //
  // The same value serves the fixed workspaces that need to coexist with the
  // drawer (the diplomacy workspace in chat.jsx). It points at
  // --oh-advisor-width rather than copying pixels, so dragging the
  // Advisor/Country edge updates consumers in the same frame without a React
  // render.
  const rightDrawerSafeOffset = rightDrawerOpen && !isMobile
    ? `var(${ADVISOR_WIDTH_VAR}, ${advisorWidth}px)`
    : "0px";
  useLayoutEffect(() => {
    document.documentElement.style.setProperty(RIGHT_DRAWER_SAFE_OFFSET_VAR, rightDrawerSafeOffset);
    return () => document.documentElement.style.removeProperty(RIGHT_DRAWER_SAFE_OFFSET_VAR);
  }, [rightDrawerSafeOffset]);
  // The country badge opens the drawer; on a phone, where the badge is hidden,
  // the country name in the date widget does.
  const toggleCountry = () => {
    setIsWarRoomOpen(false);
    setIsAdvisorOpen(false);
    setIsCountryOpen((open) => !open);
  };
  // The war room's button is there while the player's troops are on a
  // battlefield where a war is being fought or is frozen by a ceasefire, or
  // are built up on a border in peace (warRoomData.js), and fronts are
  // switched on for this game.
  const features = useActiveFeatures();
  // Nobody is playing a game that has not been opened: no country, so no war.
  const playerCountry = gameEntered ? activeGame?.country || "" : "";
  const warFronts = useRuntimeState("world", (world) => playerFrontsKey(world?.battlefields, playerCountry, world?.wars), playerCountry);
  // Where the player is one person (runtime/person.js), what a government commands is out of sight: the
  // forces, the war room and the cabinet's advisor. Their life opens with the game.
  const rememberLesson = useCallback((index, control) => {
    setLesson({ gameId: activeGame?.id, person: asPerson, index, control });
  }, [activeGame?.id, asPerson]);
  const currentLesson = lesson?.gameId === activeGame?.id && lesson?.person === asPerson ? lesson : null;
  const personName = useRuntimeState("world", world => world?.person?.name || "");
  // Their days open with the game; who has not said yet who they are says it under Actions (life.jsx).
  const born = useRuntimeState("world", (world) => world?.person?.ready === true) === true;
  // (Not over what is open already, or was when the page was left; and it is the game that opens them, which is no step to go back over.)
  const openedByGame = useRef(false);
  useEffect(() => { if (asPerson && !mainMenuOpen) setActiveBottomPanel((now) => { if (now || panelsWaitingFor(activeGame?.id)?.length) return now; openedByGame.current = true; return born ? "history" : "actions"; }); /* (Not again when they are born: they go on from there.) */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asPerson, mainMenuOpen]);
  useEffect(() => {
    const showMe = () => {
      setIsAdvisorOpen(false);
      setPendingCountryTarget("");
      requestMyself(n => n + 1);
      setIsCountryOpen(true);
    };
    const go = (event) => {
      const panel = event?.detail?.panel;
      if (panel === "me") showMe();
      else if (panel) {
        // The same panel can already be open underneath a phone drawer.
        if (isMobile) setIsCountryOpen(false);
        setActiveBottomPanel(panel);
      }
    };
    window.addEventListener(LIFE_OPEN, go);
    window.addEventListener(OPEN_PERSON, showMe);
    return () => { window.removeEventListener(LIFE_OPEN, go); window.removeEventListener(OPEN_PERSON, showMe); };
  }, [isMobile]);
  const hasFronts = Boolean(warFronts) && activeWars().battlefields && !asPerson;
  // (Forces built up in peace are no war: the music does not go to war for them.)
  const atWar = hasFronts && fightingIn(warFronts);
  // For the music, at war is wider than the war room's button: the player's
  // country on a side of a war being fought (the war ledger), whether or not
  // there is a battlefield for it or fronts are switched on.
  const inWar = useRuntimeState("world", (world) => playerAtWar(world?.wars, playerCountry), playerCountry);
  // The music plays the open game's scenario's own tracks where the scenario
  // names any (runtime/scenarioMusic.js). Told again only when the record
  // itself changes, since the library hands out a new object on every refresh;
  // and told before the scene below, so a game opening starts on the right
  // music rather than changing to it. No game is open before one is entered:
  // the game last played has no say in the music, and nothing of its
  // scenario's is asked of the hub.
  const scenarioMusicKey = JSON.stringify((gameEntered && activeGame?.id && runtimeScenario?.music) || null);
  useEffect(() => { followScenarioMusic(JSON.parse(scenarioMusicKey)); }, [scenarioMusicKey]);
  // The scenario's own text in the player's language, from the pack it ships
  // (runtime/useScenarioLanguagePack.js), when it has one for that language.
  useScenarioLanguagePack(activeGame?.id ? runtimeScenario : null);
  // And it follows where the player is (runtime/ambientMusic.js): the menu, a
  // game opening under its cover, the game, the game with the player at war,
  // and the war room or a battlefield being shown, which the war room's own
  // store knows.
  const battlefieldShown = useWarRoom((room) => room.open || Boolean(room.battlefield));
  // The game open behind the menu opens again at once: no build-up for it.
  // Another game being opened from this screen gets its build.
  const reopening = reopensDrawnGame(activeGame?.id, gameLoading.opening);
  useEffect(() => {
    if (gameEntered && activeGame?.id && !showGameLoading) noteGameDrawn(activeGame.id);
  }, [gameEntered, activeGame?.id, showGameLoading]);
  const musicScene = musicSceneOf({ inMenu: mainMenuOpen || hasNoGames, loading: showGameLoading && !reopening, atWar: atWar || inWar, war: battlefieldShown });
  useEffect(() => { setMusicScene(musicScene); }, [musicScene]);
  const closeWarRoomPanel = useCallback(() => setIsWarRoomOpen(false), []);
  const toggleWarRoom = () => {
    setShouldLoadWarRoom(true);
    setIsAdvisorOpen(false);
    setIsCountryOpen(false);
    setIsWarRoomOpen((open) => !open);
  };
  const advisorDockStyle = useMemo(() => (isMobile
    ? { right: `calc(0.5rem + ${SAFE_RIGHT})`, transform: "none", transition: `transform ${ADVISOR_SLIDE}` }
    : {
      right: `calc(${advisorCssWidth} + 0.5rem + ${SAFE_RIGHT})`,
      transform: rightDrawerOpen ? "none" : `translateX(${advisorCssWidth})`,
      transition: `transform ${ADVISOR_SLIDE}`,
    }), [advisorCssWidth, rightDrawerOpen, isMobile]);
  const toggleBottomPanel = useCallback((panelName) => {
    setActiveBottomPanel((currentPanel) => (
      currentPanel === panelName ? null : panelName
    ));
  }, []);

  // Help leaves the current panel and any draft in place until the player
  // chooses a destination. Go through each panel's normal opening path.
  const visit = (to) => {
    setGuideTopic(null);
    if (to === "news") { window.dispatchEvent(new Event(OPEN_NEWS)); return; }
    if (to === "general" || to === "ai") {
      setSettingsScope("game");
      setSettingsInitialSection(to);
      setIsSettingsOpen(true);
      return;
    }
    setIsForcesOpen(to === "forces");
    setIsAdvisorOpen(false);
    setIsCountryOpen(false);
    if (["map", "forces", "advisor", "country", "me", "war-room"].includes(to)) {
      setActiveBottomPanel(null);
      if (to === "me") openLife("me");
      if (to === "country") {
        setPendingCountryTarget(playerCountry);
        setIsCountryOpen(true);
      }
      if (to === "advisor") openAdvisor();
      if (to === "war-room" && hasFronts) toggleWarRoom();
      return;
    }
    if (["actions", "results", "projects", "going"].includes(to)) {
      if (asPerson) openLife("actions", { tab: to });
      else { setActionsTab({ tab: to }); setActiveBottomPanel("actions"); }
      return;
    }
    if (asPerson && to === "history") openLife("history");
    else setActiveBottomPanel(to);
  };

  // While the Events panel is open the map shows every troop of a battlefield
  // from far off, as the war room does (Map/troopDetail.js): what happened is
  // read in the panel, and where it happened is looked for on the map.
  const eventsOpen = activeBottomPanel === "history";
  useEffect(() => {
    showEveryTroop("events", eventsOpen);
    return () => showEveryTroop("events", false);
  }, [eventsOpen]);

  // On a phone, Back closes the panel on top instead of leaving the game
  // (runtime/backToClose.js; with a mouse nothing changes).
  // Chat registers its list and conversation together in WorkspaceHeader.
  useBackToClose(Boolean(activeBottomPanel) && activeBottomPanel !== "chat", () => setActiveBottomPanel(null));
  useBackToClose(isAdvisorOpen, () => setIsAdvisorOpen(false));
  useBackToClose(isCountryOpen, () => setIsCountryOpen(false));
  useBackToClose(isWarRoomOpen, () => setIsWarRoomOpen(false));
  useBackToClose(isForcesOpen, () => setIsForcesOpen(false));
  useBackToClose(isCheatsOpen, () => setIsCheatsOpen(false));
  useBackToClose(isDebugConsoleOpen, () => setIsDebugConsoleOpen(false));
  useBackToClose(isInteractiveOpen, () => setIsInteractiveOpen(false));
  useBackToClose(isSettingsOpen, () => {
    setSettingsInitialSection(null);
    setIsSettingsOpen(false);
  });

  // Every screen has an address, so that a reload stays where it was and Back and Forward go where they say (appRouteSync.js).
  // The library's game is the one on the screen where this UI was made for it (with the menu shut), and otherwise where nothing else
  // has begun to open since: while another is fetched the old one is still there, and its map says that it is drawn.
  const madeForGame = useRef(!isMainMenuOpen());
  const openedAs = useRef("");
  useEffect(() => { if (mainMenuOpen) madeForGame.current = false; }, [mainMenuOpen]);
  const gameOnScreen = gameEntered && !mainMenuOpen && (madeForGame.current || openingMark() === openedAs.current || (!gameLoading.active && openingGameId() === String(activeGame?.id ?? "")));
  useEffect(() => { if (gameOnScreen) openedAs.current = openingMark(); }, [gameOnScreen]);
  const showPanels = (names) => {
    const foot = Object.keys(FOOT_PANELS).find((name) => names.includes(name));
    setActiveBottomPanel(foot ? FOOT_PANELS[foot] : null);
    setIsAdvisorOpen(names.includes("advisor"));
    setIsCountryOpen(names.includes("country"));
    setIsForcesOpen(names.includes("forces"));
    setGuideTopic(now => names.includes("guide") ? now ?? "" : null);
    setShouldLoadWarRoom((loadedOnce) => loadedOnce || names.includes("war-room"));
    setIsWarRoomOpen(names.includes("war-room"));
    if (names.includes("settings") !== isSettingsOpen) { setSettingsScope("game"); setSettingsInitialSection(null); setIsSettingsOpen(names.includes("settings")); }
  };
  // The panels a game was left with, where opening it has made this UI anew.
  useEffect(() => {
    const names = gameEntered && !isMainMenuOpen() ? panelsWaitingFor(activeGame?.id) : null;
    if (names?.length) showPanels(names);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameEntered, activeGame?.id]);

  useAppRoute({
    ready: loaded,
    menuOpen: mainMenuOpen,
    gameId: gameEntered ? activeGame?.id ?? "" : "",
    settled: gameOnScreen,
    panels: [Object.keys(FOOT_PANELS).find((name) => FOOT_PANELS[name] === activeBottomPanel), isAdvisorOpen && "advisor", isCountryOpen && "country", isWarRoomOpen && "war-room", isForcesOpen && "forces", isSettingsOpen && "settings", guideTopic !== null && "guide"].filter(Boolean),
    quietly: openedByGame,
    onMenu: (route) => { setIsSettingsOpen(false); return goToMenuPlace(route); },
    onGame: openGameFromAddress,
    onPanels: showPanels,
  });
  // On a phone a map card and a bottom panel take turns (runtime/mobileUi.js):
  // both sit at the bottom of the screen, and a card opened by a tap on the
  // strip of map above an open panel came up underneath it, unseen. A panel
  // opening also puts away the screen-sized sheets (the advisor, the country
  // drawer, a country's panel): a diplomacy toast, which shows above them,
  // opens the chat, and
  // the chat came up underneath them.
  useEffect(() => {
    if (!isMobile || !activeBottomPanel) return undefined;
    dismissRegionPopup();
    dismissUnitPopup();
    dismissFeaturePopup();
    openCountryPanel(null);
    setIsAdvisorOpen(false);
    setIsCountryOpen(false);
    const onCardOpened = () => setActiveBottomPanel(null);
    window.addEventListener(MAP_CARD_OPENED, onCardOpened);
    return () => window.removeEventListener(MAP_CARD_OPENED, onCardOpened);
  }, [isMobile, activeBottomPanel]);

  useEffect(() => {
    const openCountryStats = (event) => {
      const country = String(event?.detail?.country || "").trim();
      if (!country) return;
      setIsAdvisorOpen(false);
      setPendingCountryTarget(country);
      setIsCountryOpen(true);
    };
    window.addEventListener(OPEN_COUNTRY_STATS_EVENT, openCountryStats);
    return () => window.removeEventListener(OPEN_COUNTRY_STATS_EVENT, openCountryStats);
  }, []);

  // An interactive event opens from the card of the event a time skip offered,
  // and from the time panel's note while one is offered or in progress (time.jsx
  // dispatches this).
  useEffect(() => {
    const openInteractive = () => setIsInteractiveOpen(true);
    window.addEventListener("oh:open-interactive-event", openInteractive);
    return () => window.removeEventListener("oh:open-interactive-event", openInteractive);
  }, []);

  // While the war room is open it is the whole of the screen's business: every
  // other control is put out of sight, the bar across the top with the game's
  // name and the way out of it, the date, the launchers, Search, the forces,
  // the country badge, the advisor and the menu. Out of sight, not unmounted:
  // the date widget goes on running the game. They come back when it is shut.
  const warRoomShown = isWarRoomOpen && !mainMenuOpen && !hasNoGames;
  const hudStyle = warRoomShown ? HUD_OUT_OF_SIGHT : HUD_IN_SIGHT;

  // Only the rendered panels follow the lesson. History, the map, and the
  // user's open panels keep their place until the user chooses Try it.
  const touring = guideTopic !== null && gameEntered && !mainMenuOpen && !isSettingsOpen && !warRoomShown;
  // The new game's mode comes from the picker. The world can arrive later,
  // and a new character needs a finished life before the lessons make sense.
  const askAboutGuide = guideReady(invitation, asPerson, born) && loaded && gameOnScreen
    && !showGameLoading && !showApiPrompt && !showWebGLWarning && !isSettingsOpen
    && !warRoomShown && !isCheatsOpen && !isDebugConsoleOpen && guideTopic === null;
  const focus = touring ? preview : null;
  const dossier = focus === "me" || focus === "country";
  return (
    <GuideContext.Provider value={openGuide}>
    <GuidePreview.Provider value={focus}>
      {showWebGLWarning && <WebGLWarningPopup />}
      <div data-oh-hud="" style={hudStyle}>
        <LibraryTopBar settingsOpen={isSettingsOpen} onOpenSettings={() => {
          setSettingsScope("app");
          setSettingsInitialSection("general");
          setIsSettingsOpen(true);
        }} />
        {/* The game's own controls, and with them everything they run (the
            date widget runs the game), are mounted when a game is opened and
            not before: at startup the menu above is all there is. */}
        {gameEntered && (
          <>
            <OrderDraftContext.Provider value={orderDraft}>
            <DateWidget
              activePanel={activeBottomPanel}
              onOpenActions={() => { setActionsTab({ tab: "actions" }); setActiveBottomPanel("actions"); }}
              onOpenEvents={() => setActiveBottomPanel("history")}
              mapRef={mapRef}
              onSetPanel={setActiveBottomPanel}
              onTogglePanel={toggleBottomPanel}
              dockStyle={advisorDockStyle}
              topOffset={TOP_BAR_OFFSET}
              onToggleCountry={toggleCountry}
              countryOpen={isCountryOpen}
            />
            <Toolbar
              key={`toolbar-${restoreCount}`}
              onOpenAdvisor={openAdvisor}
              activePanel={activeBottomPanel}
              onTogglePanel={toggleBottomPanel}
              mapRef={mapRef}
              actionsTab={actionsTab}
            />
            </OrderDraftContext.Provider>
            <MapModeSelector dockStyle={advisorDockStyle} />
            <Other
              personName={asPerson ? personName : ""}
              dockStyle={advisorDockStyle}
              active={isCountryOpen}
              onToggle={toggleCountry}
            />
            <NewsButton dockStyle={advisorDockStyle} />
            <Search mapRef={mapRef} besideWarRoom={hasFronts} />
            {!asPerson && <ForcesPanel
              mapRef={mapRef}
              topOffset={TOP_BAR_OFFSET}
              open={isForcesOpen}
              onToggle={() => setIsForcesOpen((v) => !v)}
            />}
            {!asPerson && <AdvisorButton
              isAdvisorOpen={isAdvisorOpen}
              isMobile={isMobile}
              dockStyle={advisorDockStyle}
              onToggle={() => {
                setIsWarRoomOpen(false);
                setIsCountryOpen(false);
                setIsAdvisorOpen((open) => !open);
              }}
            />}
          </>
        )}
      </div>
      {(hasFronts || isWarRoomOpen) && (
        <WarRoomButton open={warRoomShown} isMobile={isMobile} onToggle={toggleWarRoom} />
      )}
      <Suspense fallback={null}>
        <LazyAfterActionReports />
      </Suspense>
      <Suspense fallback={null}>
        {shouldLoadWarRoom && (
          <LazyWarRoomPanel
            open={warRoomShown}
            onClose={closeWarRoomPanel}
            width={advisorCssWidth}
            onResize={handleAdvisorResize}
            onResizeEnd={handleAdvisorResizeEnd}
          />
        )}
      </Suspense>
      <Suspense fallback={null}>
        {shouldLoadAdvisor && (
          <LazyAdvisorPanel
            key={`advisor-${restoreCount}`}
            isAdvisorOpen={isAdvisorOpen}
            mapRef={mapRef}
            onClose={() => setIsAdvisorOpen(false)}
            width={advisorCssWidth}
            onResize={handleAdvisorResize}
            onResizeEnd={handleAdvisorResizeEnd}
            // A phone's advisor covers the screen, so it steps aside for the
            // panel it opens.
            onOpenActions={() => { setActionsTab({ tab: "actions" }); setActiveBottomPanel("actions"); if (isMobile) setIsAdvisorOpen(false); }}
            onOpenProjects={() => { setActionsTab({ tab: "projects" }); setActiveBottomPanel("actions"); if (isMobile) setIsAdvisorOpen(false); }}
            requestedPrompt={pendingAdvisorPrompt}
            onConsumeRequest={() => setPendingAdvisorPrompt("")}
          />
        )}
      </Suspense>
      <Suspense fallback={null}>
        {(shouldLoadCountry || dossier) && (
          <LazyCountryPanel
            open={dossier || isCountryOpen}
            showMyself={showMyself}
            onClose={() => setIsCountryOpen(false)}
            requestedTarget={pendingCountryTarget}
            onConsumeTarget={consumeCountryTarget}
            width={advisorCssWidth}
            onResize={handleAdvisorResize}
            onResizeEnd={handleAdvisorResizeEnd}
            mapRef={mapRef}
          />
        )}
      </Suspense>
      <Suspense fallback={null}>
        <Presence open={isCheatsOpen}>
          <LazyCheatsPanel open={isCheatsOpen} onClose={() => setIsCheatsOpen(false)} onOpenForces={() => { setIsCheatsOpen(false); setIsForcesOpen(true); }} />
        </Presence>
      </Suspense>
      <Suspense fallback={null}>
        <Presence open={isDebugConsoleOpen}>
          <LazyDebugConsole open={isDebugConsoleOpen} onClose={() => setIsDebugConsoleOpen(false)} />
        </Presence>
      </Suspense>
      <Suspense fallback={null}>
        <Presence open={isInteractiveOpen}>
          <LazyInteractivePanel
            open={isInteractiveOpen}
            onClose={() => setIsInteractiveOpen(false)}
            onOpenTimeline={() => { setIsInteractiveOpen(false); setActiveBottomPanel("history"); }}
          />
        </Presence>
      </Suspense>
      <GenerationRatingToast />
      <Presence open={showGameLoading} leaveMs={450}>
        <GameLoadingScreen
          gameName={activeGame?.name || ""}
          scenarioName={runtimeScenario?.name || ""}
          countryName={activeCountryName || activeGame?.country || ""}
          // The game's own cover when it uploaded one, else its scenario's
          // (the server already folds the two into the game's coverImageUrl).
          coverUrl={activeGame?.coverImageUrl || runtimeScenario?.coverImageUrl || ""}          phase={gameLoading.phase}
        />
      </Presence>
      <Presence open={showApiPrompt}>
        <ApiSetupPrompt
          providerLabel={getProviderMeta(aiSetup.provider)?.label || "the selected provider"}
          missing={describeProviderSetupNeed(aiSetup.provider)}
          onDismiss={answerApiPrompt}
          onConfigure={() => {
            answerApiPrompt();
            setSettingsScope("game");
            setSettingsInitialSection("ai");
            setIsSettingsOpen(true);
          }}
        />
      </Presence>
      {gameEntered && !mainMenuOpen && <SettingsButton
        topOffset={TOP_BAR_OFFSET}
        hidden={isSettingsOpen || warRoomShown}
        onToggle={() => {
          setSettingsScope("game");
          setSettingsInitialSection(null);
          setIsSettingsOpen(!isSettingsOpen);
        }}
      />}
      <Presence open={isSettingsOpen} leaveMs={260}>
        <SettingsMenu
          discordUrl={DISCORD_URL}
          redditUrl={REDDIT_URL}
          githubUrl={GITHUB_URL}
          reportBugUrl={`${GITHUB_URL}/issues/new`}
          context={{
            gameName: activeGame?.name || "",
            scenarioName: runtimeScenario?.name || "",
            personName: asPerson ? personName : "",
            countryName: activeCountryName || activeGame?.country || "",
            date: activeGame?.currentDate || "",
          }}
          initialSection={settingsInitialSection}
          scope={settingsScope}
          onClose={() => {
            setSettingsInitialSection(null);
            setIsSettingsOpen(false);
          }}
          onOpenGameManagement={() => openLibraryTab("games")}
          onOpenGuide={gameEntered && !mainMenuOpen ? openGuide : null}
          onOpenTimeline={() => setActiveBottomPanel("viewer")}
          onOpenCheats={() => {
            setShouldLoadCheats(true);
            setIsCheatsOpen(true);
            setIsSettingsOpen(false);
          }}
          onOpenDebugConsole={() => {
            setShouldLoadDebugConsole(true);
            setIsDebugConsoleOpen(true);
            setIsSettingsOpen(false);
          }}
          topOffset={TOP_BAR_OFFSET}
          isFullscreenEnabled={isFullscreenEnabled}
          isGlobeEnabled={isGlobeEnabled}
          isTerrainEnabled={isTerrainEnabled}
          onToggleFullscreen={() => {
            const newState = !isFullscreenEnabled;
            setIsFullscreenEnabled(newState);
            toggleFullscreen(newState);
            logSettingChange("Fullscreen", newState);
          }}
          onToggleGlobe={() => {
            setIsGlobeEnabled(!isGlobeEnabled);
            logSettingChange("3D Globe", !isGlobeEnabled);
          }}
          onToggleTerrain={() => {
            setIsTerrainEnabled(!isTerrainEnabled);
            logSettingChange("3D Terrain", !isTerrainEnabled);
          }}
        />
      </Presence>
      {/* Same place on screen: the lasting borders note goes first so a
          passing fallback-switch notice draws over it, not under it. */}
      <BordersFallbackNotice />
      <PromptLimitNotice />
      <FallbackSwitchNotice />
      <AgentWaitingNotice />
      {askAboutGuide &&
        <GuideInvitation person={asPerson} onAnswer={(start, skip) => {
          if (skip) guidePreferences.stopAsking(invitation);
          if (start) openGuide();
          else invitations.take(activeGame.id);
        }} />}
      {touring &&
        <PlayGuide key={activeGame?.id} topic={guideTopic} person={asPerson}
          social={isFeatureEnabled(features, "socialMedia")} fronts={hasFronts} espionage={features.espionage?.enabled !== false}
          lastStep={currentLesson?.index ?? 0} lastControl={currentLesson?.control}
          onStep={rememberLesson}
          onClose={() => setGuideTopic(null)} onGo={visit} onPreview={setPreview} />}
    </GuidePreview.Provider>
    </GuideContext.Provider>
  );
};

export default Main;

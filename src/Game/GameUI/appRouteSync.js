/*! Open Historia — the address follows the screens, and the screens the address © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// (What an address looks like: runtime/appRoute.js.) Used once, by the UI's root (main.jsx).
import { useEffect, useRef } from "react";
import { formatRoute, gameRoute, howToWrite, isSamePlace, parseRoute, writeRoute } from "../../runtime/appRoute.js";
import { openBackSteps } from "../../runtime/backToClose.js";
import { useMenuPlace } from "../../runtime/menuPlace.js";
import { isTouchPrimary } from "../../runtime/mobileUi.js";

// Whether anything has been written since the page was loaded: the first is no step.
let written = false;
// The panels a game is to open with, while it is on its way: opening one makes this UI anew.
let waiting = null;
export const panelsWaitingFor = (gameId) => { const found = waiting && waiting.id === String(gameId ?? "") ? waiting.panels : null; return found; };

// `menuOpen`, `gameId`: what is on the screen; `settled`: the game on it is the one that was asked for, and there is no cover over it;
// `panels`: the names of those open; `quietly`: a ref, true where the game has just opened one by itself.
// `onMenu(route)`, `onGame(id)`, `onPanels(panels)` put them there. onMenu returns false where the player stays.
export const useAppRoute = ({ ready, menuOpen, gameId, settled, panels, quietly, onMenu, onGame, onPanels }) => {
  const place = useMenuPlace();
  const now = !ready ? null : menuOpen ? place : gameId && settled ? gameRoute(gameId, panels) : null;
  const address = now ? formatRoute(now) : "";
  const latest = useRef(null);
  latest.current = { now, menuOpen, gameId, settled, onMenu, onGame, onPanels };

  const goTo = (route) => {
    const { menuOpen: onTheMenu, gameId: open, settled: there, onMenu: toMenu, onGame: toGame, onPanels: withPanels } = latest.current;
    if (!route || route.place === "menu") { waiting = null; return toMenu(route ?? parseRoute("#/games")); }
    waiting = { id: route.id, panels: route.panels };
    if (route.id === open && there && !onTheMenu) return withPanels(route.panels);
    const went = toGame(route.id);
    if (route.id === open) withPanels(route.panels);
    return went;
  };

  const opening = useRef(false);
  // What the page was opened on.
  const begun = useRef(false);
  useEffect(() => {
    if (!ready || begun.current) return;
    begun.current = true;
    if (written) return;
    const route = parseRoute(window.location.hash);
    if (route && formatRoute(route) !== (latest.current.now ? formatRoute(latest.current.now) : "")) void goTo(route);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!address) return;
    const from = parseRoute(window.location.hash);
    const { now: to } = latest.current;
    // (An editor the page was opened on is still being fetched: the tab under it is no place of its own.)
    if (!written && from?.work && to.place === "menu" && !to.work && from.tab === to.tab) return;
    // (The panels it was left with are being opened: that is no step either.)
    if (to.place === "game" && waiting?.id === to.id) {
      const came = formatRoute(gameRoute(to.id, waiting.panels)) === address;
      if (!came && waiting.panels.length && !waiting.tried) { waiting = { ...waiting, tried: true }; return; }
      waiting = null;
      opening.current = true;
    }
    writeRoute(to, howToWrite(from, to, { touch: isTouchPrimary(), steps: openBackSteps(), first: !written, quiet: quietly?.current === true || (opening.current && isSamePlace(from, to)) }));
    opening.current = false;
    written = true;
    if (quietly) quietly.current = false;
  }, [address, quietly]);

  useEffect(() => {
    const moved = (event) => {
      // (After the panels of a phone have had their turn: a step of theirs is not one of these.)
      setTimeout(async () => {
        if (event?.ohBackTaken) return;
        const route = parseRoute(window.location.hash);
        const went = await goTo(route);
        if (went !== false && went !== null) return;
        // They stay, over work they have not saved, or because the game is gone: so does the address.
        const { now: here } = latest.current;
        if (here) writeRoute(here, went === null ? "replace" : "push");
      }, 0);
    };
    window.addEventListener("popstate", moved);
    return () => window.removeEventListener("popstate", moved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};

/*! Open Historia — where the player is in the main menu © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The menu (GameUI/libraryBar.jsx) says here which tab is open, and what is worked on in it, for the address (appRoute.js). Kept
// outside of it, because the whole UI is made anew when a game is opened, and the menu would begin on Games again.
import { useSyncExternalStore } from "react";
import { menuRoute, parseRoute } from "./appRoute.js";

const start = typeof window === "undefined" ? null : parseRoute(window.location?.hash);
let place = start?.place === "menu" ? menuRoute({ tab: start.tab }) : menuRoute();
const listeners = new Set();

export const menuPlace = () => place;
export const setMenuPlace = (next) => {
  const route = menuRoute(next);
  if (JSON.stringify(route) === JSON.stringify(place)) return;
  place = route;
  for (const listener of [...listeners]) listener();
};
const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const useMenuPlace = () => useSyncExternalStore(subscribe, menuPlace, menuPlace);

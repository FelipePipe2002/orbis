/*! Open Historia — an address for every screen © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/appRoute.test.js
//
// "Everything lives in / so I can't go back or forward, like I want to reload in a game and it takes me to the initial screen" (a player,
// 2026-12-25). Where somebody is stands behind the # of the address, which every place the game runs in leaves alone (the desktop app,
// the website's folder, the phone app), and which no server has to know:
//
//   #/games  #/scenarios  #/community               the main menu
//   #/scenarios/<id>/new                            its new-game form
//   #/scenarios/<id>/edit/<section>                 its editor (and #/games/<id>/edit/<section>)
//   #/game/<id>                                     a game
//   #/game/<id>/events+country                      with these panels open
//
// The screens keep their state as they always have; GameUI/appRouteSync.js writes it into the address and, when the player goes back,
// forward or reloads, puts it back.

export const MENU_TAB_IDS = Object.freeze(["games", "scenarios", "community"]);
// The names in the address, and the panel each stands for (GameUI/main.jsx). One of the first can be open at a time.
export const FOOT_PANELS = Object.freeze({ events: "history", timeline: "viewer", time: "skip", actions: "actions", chat: "chat", social: "social" });
export const SIDE_PANELS = Object.freeze(["advisor", "country", "war-room", "forces", "settings", "guide"]);

const part = (value) => { try { return decodeURIComponent(value); } catch { return ""; } };
const word = (value) => (/^[a-z][a-z-]{0,30}$/.test(value ?? "") ? value : "");

export const menuRoute = ({ tab = "games", work = "", id = "", section = "" } = {}) => ({ place: "menu", tab: MENU_TAB_IDS.includes(tab) ? tab : "games", work: id && ["new", "edit"].includes(work) ? work : "", id: work ? String(id) : "", section: work === "edit" ? word(section) : "" });
export const gameRoute = (id, panels = []) => ({ place: "game", id: String(id), panels: [...Object.keys(FOOT_PANELS).filter((name) => panels.includes(name)).slice(0, 1), ...SIDE_PANELS.filter((name) => panels.includes(name))] });

// Where an address leads; null where it says nothing (the page as it was first opened).
export const parseRoute = (hash) => {
  const parts = String(hash ?? "").replace(/^#\/?/, "").split("/").map(part);
  if (parts[0] === "game" && parts[1]) return gameRoute(parts[1], (parts[2] ?? "").split("+"));
  if (!MENU_TAB_IDS.includes(parts[0])) return null;
  const [tab, id, work, section] = parts;
  if (!id || (work === "new" ? tab !== "scenarios" : work !== "edit" || tab === "community")) return menuRoute({ tab });
  return menuRoute({ tab, id, work, section });
};
export const formatRoute = (route) => (route.place === "game"
  ? `#/game/${encodeURIComponent(route.id)}${route.panels.length ? `/${route.panels.join("+")}` : ""}`
  : `#/${route.tab}${route.work ? `/${encodeURIComponent(route.id)}/${route.work}${route.section ? `/${route.section}` : ""}` : ""}`);
// Whether going from one to the other is going somewhere else, and not only opening a panel there.
export const isSamePlace = (one, other) => Boolean(one && other) && one.place === other.place && (one.place === "game" ? one.id === other.id : one.tab === other.tab && one.work === other.work && one.id === other.id);

// The game the page was opened on, if its address names one.
export const gameInAddress = (win = typeof window === "undefined" ? null : window) => { const route = parseRoute(win?.location?.hash); return route?.place === "game" ? route.id : ""; };

// How a move is written: "push", a step the player can go back over, "replace", or "" where the address says it already.
//   touch   a phone, where every open panel has a step of its own already (backToClose.js, `steps` of them): only a place is one here
//   first   nothing has been written yet; quiet: the game moved, not the player
export const howToWrite = (from, to, { touch = false, steps = 0, first = false, quiet = false } = {}) => {
  if (from && formatRoute(from) === formatRoute(to)) return "";
  if (first || quiet || !from) return "replace";
  return touch && (steps > 0 || isSamePlace(from, to)) ? "replace" : "push";
};
export const writeRoute = (route, how, win = window) => {
  if (!how) return;
  try { win.history[how === "push" ? "pushState" : "replaceState"](how === "push" ? { ohRoute: true } : win.history.state, "", `${win.location.pathname}${win.location.search}${formatRoute(route)}`); } catch { /* A frame without a history: the address stays as it is. */ }
};

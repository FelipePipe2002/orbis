# An address for every screen

"Everything lives in `/`, so I can't go back or forward; I want to reload in a game and it takes me to the initial screen" (a player, 2026-12-24). Where the player is stands behind the `#` of the address, so no server has to know of it, and it works in the desktop app, in the website's folder and in the phone app alike.

| Address | Screen |
|---|---|
| `#/games`, `#/scenarios`, `#/community` | the main menu |
| `#/scenarios/<id>/new` | a scenario's new-game form |
| `#/scenarios/<id>/edit/<section>`, `#/games/<id>/edit/<section>` | an editor |
| `#/game/<id>` | a game |
| `#/game/<id>/events+country` | a game with these panels open (`FOOT_PANELS`, `SIDE_PANELS`) |

- **The screens keep their own state.** `runtime/appRoute.js` reads and writes addresses and touches nothing else. `GameUI/appRouteSync.js` (`useAppRoute`, used once, in `GameUI/main.jsx`) writes what is on the screen into the address, and on Back, Forward or a reload puts it back by the same ways the buttons use (`goToMenuPlace`, `openGameFromAddress` in `libraryBar.jsx`). The menu's place is kept in `runtime/menuPlace.js`, because the whole UI is made anew when a game opens.
- **What is a step.** Whatever the player does. Not what the game does by itself (it opens Events when a life opens), and not while a game is still under its cover: until it has landed, the old one is on the screen.
- **On a phone** every open panel has a step of its own already (`runtime/backToClose.js`). There only a change of place is one more; a step that was a panel's is marked, and the address leaves it alone.
- **Whoever stays, stays.** Back out of an editor with work not saved asks first; if the player stays, the address does too. A game that is gone leads to the menu.
- **A bare address** opens the menu and loads no game, as before (`runtime/gameEntry.js`). A game's own address opens that game at once, without the vault door.

A new panel that should survive a reload: give it a name in `appRoute.js`, and add it to `panels` and `showPanels` in `main.jsx`.

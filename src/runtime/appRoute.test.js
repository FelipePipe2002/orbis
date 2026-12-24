/*! Open Historia — tests for an address for every screen © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { formatRoute, gameInAddress, gameRoute, howToWrite, menuRoute, parseRoute, writeRoute } from "./appRoute.js";

test("an address is read back as it was written", () => {
  for (const address of ["#/games", "#/scenarios", "#/community", "#/scenarios/wizarding-world/new", "#/scenarios/wizarding-world/edit", "#/scenarios/wizarding-world/edit/prompts", "#/games/my-game/edit/world", "#/game/my-game", "#/game/my-game/events", "#/game/my-game/actions+country", "#/game/my-game/advisor+settings", "#/game/A%20game%2Fwith%20a%20slash/chat"]) assert.equal(formatRoute(parseRoute(address)), address);
});

test("what an address does not say is not guessed", () => {
  for (const address of ["", "#", "#/", "#/nowhere", "#games-of-old"]) assert.equal(parseRoute(address), null, address);
  assert.equal(formatRoute(parseRoute("#/community/x/new")), "#/community");
  assert.equal(formatRoute(parseRoute("#/games/x/new")), "#/games", "a game is made of a scenario");
  assert.equal(formatRoute(parseRoute("#/scenarios/x/edit/<script>")), "#/scenarios/x/edit");
  assert.equal(formatRoute(parseRoute("#/game/x/events+actions+nothing+country")), "#/game/x/events+country", "one panel at the foot, and those there are");
  assert.equal(parseRoute("#/game/%E0%A4%A/events"), null);
  assert.equal(gameInAddress({ location: { hash: "#/game/x/events" } }), "x");
  assert.equal(gameInAddress({ location: { hash: "#/games" } }), "");
});

test("a move is a step to go back over, but for the first, and for what the game does by itself", () => {
  const [menu, shelf, game, events] = [menuRoute(), menuRoute({ tab: "scenarios" }), gameRoute("x"), gameRoute("x", ["events"])];
  assert.equal(howToWrite(null, menu, { first: true }), "replace");
  assert.equal(howToWrite(menu, menu), "");
  assert.deepEqual([howToWrite(menu, shelf), howToWrite(menu, game), howToWrite(game, events), howToWrite(events, game)], ["push", "push", "push", "push"]);
  assert.equal(howToWrite(game, events, { quiet: true }), "replace");
  // On a phone the panels have steps of their own.
  assert.deepEqual([howToWrite(game, events, { touch: true }), howToWrite(menu, game, { touch: true }), howToWrite(game, menu, { touch: true, steps: 1 })], ["replace", "push", "replace"]);
});

test("it is written behind the #, and leaves the rest of the address alone", () => {
  const written = [];
  const win = { location: { pathname: "/play/", search: "?updateNotice=x" }, history: { state: { ohBack: true }, pushState: (...args) => written.push(["push", ...args]), replaceState: (...args) => written.push(["replace", ...args]) } };
  writeRoute(gameRoute("x"), "push", win);
  writeRoute(gameRoute("x", ["events"]), "replace", win);
  writeRoute(gameRoute("x"), "", win);
  assert.deepEqual(written, [["push", { ohRoute: true }, "", "/play/?updateNotice=x#/game/x"], ["replace", { ohBack: true }, "", "/play/?updateNotice=x#/game/x/events"]]);
});

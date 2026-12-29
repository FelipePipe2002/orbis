/*! Orbis — opening the Windows checkout, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

// As in desktopPageGone.test.js, exercise the shipped callbacks without
// starting Electron, touching a real user profile or installing a build.
const source = fs.readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
// The server module may finish importing before its listener is bound. The
// fake listener lets us hold that gap open without taking a machine's port.
const startup = source.slice(source.indexOf("const startServer ="), source.indexOf("const runsTranslocated ="))
  .replace(/await import\([^\n]+\);/, "await loadServer();");
const startServer = new Function("loadServer", "require", "fs", "findFreePort", "process", "DATA_DIR", "ASSETS_DIR",
  "let requestedPort;\n" + startup + "\nreturn startServer;");

test("navigation waits for the listener even after the server module returns", async () => {
  const httpServer = new EventEmitter();
  const launch = startServer(() => ({ httpServer }), createRequire(import.meta.url), { mkdirSync() {} },
    port => port, { env: {} }, "", "");
  let started = false;
  const opening = launch().then(() => { started = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(started, false);
  httpServer.emit("listening");
  await opening;
  assert.equal(started, true);
  httpServer.listening = true;
  await launch();
});

const reveal = source.slice(source.indexOf("const revealWhenReady ="), source.indexOf("// --- boot "));
function opening(local) {
  const calls = [];
  const win = new EventEmitter();
  win.webContents = new EventEmitter();
  win.isDestroyed = () => false;
  win.show = () => calls.push("show");
  const globals = {
    __ohPayload: { confirm: () => calls.push("confirm") },
    __ohLocalDesktop: local ? { start: () => calls.push("scan") } : undefined,
  };
  const attach = new Function("globalThis", "localLauncher", "currentDisplayMode", "quitting", "logMain",
    reveal + "\nreturn revealWhenReady;")(globals, local, "windowed", false, () => {});
  attach(win);
  return { win, calls };
}

test("the checkout starts scanning only after the game shows, whichever readiness signal wins", () => {
  for (const firstPaint of [true, false]) {
    const { win, calls } = opening(true);
    assert.deepEqual(calls, []);
    if (firstPaint) win.emit("ready-to-show");
    else win.webContents.emit("did-finish-load");
    assert.deepEqual(calls, ["show", "confirm", "scan"]);
    win.emit("ready-to-show");
    win.webContents.emit("did-finish-load");
    assert.deepEqual(calls, ["show", "confirm", "scan"]);
  }
});

test("an installed app still waits for first paint and a closed window confirms nothing", () => {
  const { win, calls } = opening(false);
  win.webContents.emit("did-finish-load");
  assert.deepEqual(calls, []);
  win.emit("ready-to-show");
  assert.deepEqual(calls, ["show", "confirm"]);
  const closed = opening(true);
  closed.win.isDestroyed = () => true;
  closed.win.emit("ready-to-show");
  assert.deepEqual(closed.calls, []);
});

// Orbis local checkout launcher, AGPL-3.0-or-later (see LICENSE).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { folders, isInput, slots } from "./prepare.mjs";

// Only the local EXE starts this watcher. The main process owns one short-lived
// build worker at a time, including when a checkout changes during a build.
export function watchCheckout({ app, launcher, log }) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const { dir } = JSON.parse(fs.readFileSync(path.join(root, "node_modules/.cache/orbis-local.json"), "utf8"));
  if (!slots.includes(dir)) throw new Error("No local Orbis build");
  const watchers = [];
  let worker, timer, dirty = false, stopping = false, started = false;
  let state = "idle";
  const warn = error => log("warn", "local.update", String(error));

  function schedule(delay = 5000) {
    if (!started || stopping) return;
    dirty = true;
    if (state === "ready") state = "idle";
    clearTimeout(timer);
    timer = setTimeout(check, delay);
  }

  function check() {
    if (stopping || worker) return;
    // A build and a language model on the same PC can run it out of memory, and then the model stops in the middle of a turn.
    if (os.freemem() < 5 * 1024 ** 3) return schedule(60_000);
    dirty = false;
    let result = "error";
    let detail = "";
    worker = fork(path.join(root, "tools/local-desktop/prepare.mjs"), [dir], {
      cwd: root, execPath: process.env.ORBIS_NODE || "node", execArgv: [],
      env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
      silent: true, windowsHide: true, timeout: 600_000,
    });
    worker.stdout.resume();
    worker.stderr.on("data", chunk => { detail = (detail + chunk).slice(-3000); });
    worker.on("message", message => {
      if (message === "building") state = "building";
      if (message === "idle" || message === "ready") result = message;
    });
    worker.on("error", warn);
    worker.on("close", code => {
      worker = null;
      if (stopping) return;
      if (dirty) return schedule();
      state = code === 0 ? result : "error";
      if (state === "error") warn(detail || "The local build stopped.");
      if (state === "ready") log("info", "local.update", "A local update is ready.");
    });
  }

  for (const folder of ["", ...folders]) {
    try {
      const listener = fs.watch(path.join(root, folder), { recursive: Boolean(folder) }, (_, name) => {
        if (!name || isInput(folder ? folder + "/" + name.replaceAll("\\", "/") : name)) schedule();
      });
      listener.on("error", warn);
      watchers.push(listener);
    } catch (error) { warn(error); }
  }
  // Check edits made while closed or asleep, and on a second launch.
  const rescan = () => schedule(0);
  app.on("second-instance", rescan);
  app.once("before-quit", () => {
    stopping = true;
    clearTimeout(timer);
    worker?.kill();
    for (const watcher of watchers) watcher.close();
  });
  return {
    dist: path.join(root, dir),
    // Reading the whole checkout competes with Chromium and the server for
    // disk on a cold start. One scan after the window appears also catches
    // edits made before the watcher started.
    start() {
      if (started || stopping) return;
      started = true;
      rescan();
    },
    status: () => ({ local: true, state }),
    download: rescan,
    restart() {
      if (state !== "ready" || stopping) return;
      if (!fs.existsSync(launcher)) {
        state = "error";
        return warn("The desktop launcher has moved.");
      }
      state = "restarting";
      app.relaunch({ execPath: launcher, args: [] });
      app.quit();
    },
  };
}

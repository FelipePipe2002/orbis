// Orbis local checkout launcher tests, AGPL-3.0-or-later (see LICENSE).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

// The worker resolves the checkout relative to itself and changes cwd. Run a
// copy in a tiny checkout, with no access to the real build or npm installer.
function checkout(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "orbis-launch-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const read = file => fs.readFileSync(path.join(root, file), "utf8");
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  const worker = "tools/local-desktop/prepare.mjs";
  write(worker, fs.readFileSync(new URL("./prepare.mjs", import.meta.url)));
  write("tools/local-desktop/watch.mjs", fs.readFileSync(new URL("./watch.mjs", import.meta.url)));
  write("package.json", "{}");
  write("package-lock.json", "{}");
  write("src/main.js", "first");
  write("node_modules/express/package.json", "{}");
  write("node_modules/electron/install.js", "");
  write("node_modules/vite/bin/vite.js", "");
  write("node_modules/vite/package.json", '{"type":"module","main":"index.js"}');
  write("node_modules/vite/index.js", `
    import fs from "node:fs";
    export function build({ build: { outDir } }) {
      const source = fs.readFileSync("src/main.js", "utf8");
      fs.appendFileSync("builds", source + " ");
      fs.mkdirSync(outDir + "/assets", { recursive: true });
      fs.writeFileSync(outDir + "/index.html", source);
      if (source === "broken") throw new Error("Simulated build failure");
      fs.writeFileSync(outDir + "/assets/main.js", source);
    }
  `);
  write("stub.mjs", `
    import childProcess from "node:child_process";
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    childProcess.spawnSync = (_, args) => {
      if (process.argv[2] || args[0] !== "node_modules/electron/install.js")
        throw new Error("Unexpected install: " + args);
      fs.appendFileSync("checks", "install ");
      return { status: 0 };
    };
    syncBuiltinESMExports();
    process.send = state => console.log("status=" + state);
  `);
  const run = (...args) => spawnSync(process.execPath, ["--import", "./stub.mjs", worker, ...args],
    { cwd: root, encoding: "utf8", timeout: 10000, windowsHide: true });
  const prepare = (...args) => {
    const { status, stderr, stdout } = run(...args);
    assert.equal(status, 0, stderr);
    return stdout.trim().split("status=").at(-1);
  };
  const latest = () => JSON.parse(read("node_modules/.cache/orbis-local.json")).dir;
  prepare();
  return { root, read, write, run, prepare, latest, running: latest() };
}

test("launch skips the installer only for a matching Windows runtime on disk", t => {
  const { read, write, prepare } = checkout(t);
  write("node_modules/electron/package.json", '{"version":"42.1.0"}');
  write("node_modules/electron/dist/version", "v42.1.0");
  write("node_modules/electron/path.txt", "electron.exe");
  assert.equal(prepare(), "idle"); // no binary yet
  assert.equal(read("checks"), "install install ");
  write("node_modules/electron/dist/electron.exe", "binary");
  assert.equal(prepare(), "idle");
  assert.equal(read("checks"), "install install ");
  write("node_modules/electron/dist/version", "42.0.0");
  assert.equal(prepare(), "idle");
  assert.equal(read("checks"), "install install install ");
});

test("the window gets the last build before the first scan, then updates still run", async t => {
  const { root, running, read, write, latest } = checkout(t);
  const { watchCheckout } = await import(pathToFileURL(path.join(root, "tools/local-desktop/watch.mjs")));
  write("src/main.js", "changed-before-first-paint");
  const app = new EventEmitter();
  t.mock.method(os, "freemem", () => 8 * 1024 ** 3);
  // Observe the scheduling boundary without relying on an elapsed delay.
  const schedule = t.mock.method(global, "setTimeout", () => {});
  const ready = (level, event) => { if (level === "info" && event === "local.update") app.emit("built"); };
  const watcher = watchCheckout({ app, launcher: "", log: ready });
  try {
    assert.equal(watcher.dist, path.join(root, running));
    app.emit("second-instance");
    assert.equal(schedule.mock.callCount(), 0);
    schedule.mock.restore();
    const done = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("No automatic update after launch")), 10000);
      app.once("built", () => { clearTimeout(timeout); resolve(); });
    });
    watcher.start();
    watcher.start();
    await done;
    assert.deepEqual(watcher.status(), { local: true, state: "ready" });
    assert.equal(read("builds"), "first changed-before-first-paint ");
    assert.notEqual(latest(), running);
    assert.equal(read(running + "/index.html"), "first");
  } finally {
    app.emit("before-quit");
  }
});

test("a failed background build preserves both the running and pending versions", t => {
  const { read, write, run, prepare, latest, running } = checkout(t);
  write("src/main.js", "second");
  assert.equal(prepare(running), "ready");
  const pending = latest();
  assert.notEqual(pending, running);
  assert.equal(prepare(running), "ready");
  write("src/main.js", "broken");
  const failure = run(running);
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /Simulated build failure/);
  assert.equal(read(running + "/index.html"), "first");
  assert.equal(read(pending + "/index.html"), "second");
  assert.equal(latest(), pending);
  // Even with a broken edit on disk, the next launch opens the last success.
  assert.equal(prepare(), "idle");
  assert.equal(latest(), pending);
  assert.equal(read("builds"), "first second broken ");
});

test("unchanged inputs, saves, seeds, map tiles and tests do not rebuild", t => {
  const { read, write, prepare, running } = checkout(t);
  assert.equal(prepare(running), "idle");
  for (const file of ["server/data/save.json", "server/seed/map.json", "public/map.pmtiles", "src/main.test.js"]) {
    write(file, "changed");
  }
  assert.equal(prepare(running), "idle");
  assert.equal(read("builds"), "first ");
});

test("dependency changes wait for a restart without installing or rebuilding in use", t => {
  const { read, write, prepare, latest, running } = checkout(t);
  write("package-lock.json", '{"lockfileVersion":3}');
  assert.equal(prepare(running), "ready");
  assert.equal(latest(), running);
  assert.equal(read("builds"), "first ");
});

test("a cold launch replaces a damaged cached build", t => {
  const { read, write, prepare, latest, running } = checkout(t);
  write(running + "/index.html", "truncated");
  assert.equal(prepare(), "ready");
  assert.notEqual(latest(), running);
  assert.equal(read(latest() + "/index.html"), "first");
  assert.equal(read("builds"), "first first ");
});

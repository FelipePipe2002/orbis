// Orbis local checkout launcher, AGPL-3.0-or-later (see LICENSE).
// The EXE checks for a playable build. Electron prepares changes off the UI
// thread, in a different folder. Neither changes Git or the checkout's manifests.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const stamp = "node_modules/.cache/orbis-local.json";
// One slot for the running window, one for a pending update, one for a build
// in progress. Never clear dist/ or a running game's lazy-loaded files.
export const slots = ["a", "b", "c"].map(name => "node_modules/.cache/orbis-local/" + name);

function fingerprint(files) {
  const hash = createHash("sha256");
  for (const file of files.sort()) {
    hash.update(file).update("\0");
    hash.update(createHash("sha256").update(fs.readFileSync(file)).digest());
  }
  return hash.digest("hex");
}

export const folders = ["src", "public", "server", "electron", "tools/local-desktop"];
export function isInput(file) {
  if (!file.includes("/")) return /^(index\.html|package(?:-lock)?\.json|vite\.config\..+|tsconfig.*\.json|\.env(?:\.local|\.production(?:\.local)?)?)$/.test(file);
  // Tiles are streamed from disk, and writes to a save must never trigger a build.
  return !/^server\/(data|seed)(\/|$)/.test(file) && !file.endsWith(".pmtiles") && !file.includes(".test.");
}

export function buildInputs(dir = ".") {
  const files = [];
  function visit(folder) {
    for (const entry of fs.readdirSync(path.join(dir, folder), { withFileTypes: true })) {
      const file = folder ? folder + "/" + entry.name : entry.name;
      if (!isInput(file)) continue;
      if (entry.isDirectory() && folder) visit(file);
      else if (entry.isFile()) files.push(file);
    }
  }
  visit("");
  for (const folder of folders) if (fs.existsSync(path.join(dir, folder))) visit(folder);
  return files;
}

function run(...args) {
  const result = spawnSync(process.execPath, args, { windowsHide: true, stdio: "inherit", timeout: 600_000 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Could not finish " + args.join(" "));
}

export function playable(previous) {
  if (!slots.includes(previous?.dir) || !Array.isArray(previous.output) || !previous.output.length) return false;
  const index = previous.dir + "/index.html";
  return fs.existsSync(index) && previous.index === fingerprint([index]) &&
    previous.output.every(file => fs.existsSync(file));
}

// The installer loads the download client even to decide that an installed
// runtime is current. Check the Windows runtime the EXE actually launches
// first. A missing or mismatched installation still goes through install.js.
function electronReady() {
  const read = file => fs.readFileSync("node_modules/electron/" + file, "utf8");
  try {
    return read("path.txt") === "electron.exe" &&
      read("dist/version").replace(/^v/, "") === JSON.parse(read("package.json")).version &&
      fs.existsSync("node_modules/electron/dist/electron.exe");
  } catch { return false; }
}

export async function prepare(running) {
  process.chdir(root);
  const npm = path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js");
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const dependencies = fingerprint(["package-lock.json"]) + JSON.stringify([
    pkg.dependencies, pkg.devDependencies, pkg.optionalDependencies, pkg.overrides,
  ]);
  let previous = {};
  try { previous = JSON.parse(fs.readFileSync(stamp, "utf8")); } catch { /* First launch or interrupted write. */ }
  const install = (previous.dependencies && previous.dependencies !== dependencies) ||
      !["vite/bin/vite.js", "electron/install.js", "express/package.json"].every(file => fs.existsSync("node_modules/" + file));
  if (running) {
    // The installed Electron binary is in use. Only the EXE, after this
    // window has closed, may replace dependencies.
    if (install) return "ready";
  } else {
    if (install) {
      console.log("Installing dependencies.");
      run(npm, "install", "--no-save", "--include=dev", "--include=optional", "--no-audit", "--no-fund");
    }
    console.log("Checking Electron.");
    if (!electronReady()) run("node_modules/electron/install.js");
    if (previous.dependencies === dependencies && playable(previous)) {
      console.log("Opening the last complete build.");
      return "idle";
    }
  }
  const source = fingerprint(buildInputs());
  if (running && dependencies === previous.dependencies && source === previous.source && playable(previous)) {
    console.log("Orbis is current.");
    return previous.dir === running ? "idle" : "ready";
  }
  process.send?.("building");
  console.log("Building Orbis from local files.");
  const dir = slots.find(slot => slot !== previous.dir && slot !== running);
  // Run Vite in this worker so quitting Orbis also stops a background build.
  const { build } = await import("vite");
  await build({
    define: { "import.meta.env.VITE_ORBIS_LOCAL": JSON.stringify("1") },
    build: { outDir: dir, emptyOutDir: true, reportCompressedSize: false },
  });
  const output = fs.readdirSync(dir + "/assets").filter(f => /\.(js|css)$/.test(f)).map(f => dir + "/assets/" + f);
  const next = { dir, dependencies, source, index: fingerprint([dir + "/index.html"]), output };
  if (!playable(next)) throw new Error("Incomplete Orbis build");
  fs.mkdirSync(path.dirname(stamp), { recursive: true });
  fs.writeFileSync(stamp + ".tmp", JSON.stringify(next));
  fs.renameSync(stamp + ".tmp", stamp);
  return "ready";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await prepare(process.argv[2]);
  process.send?.(result);
}

// Orbis local checkout launcher, AGPL-3.0-or-later (see LICENSE).
// The desktop EXE calls this on each cold start. Never pull, switch branches
// or write a checkout's manifests. A developer's uncommitted work counts too.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const stamp = "node_modules/.cache/orbis-local.json";

function fingerprint(files) {
  const hash = createHash("sha256");
  for (const file of files.sort()) {
    hash.update(file).update("\0");
    hash.update(createHash("sha256").update(fs.readFileSync(file)).digest());
  }
  return hash.digest("hex");
}

export function buildInputs(dir = ".") {
  const files = [];
  function visit(folder) {
    for (const entry of fs.readdirSync(path.join(dir, folder), { withFileTypes: true })) {
      const file = folder ? folder + "/" + entry.name : entry.name;
      if (entry.isDirectory()) {
        if (!folder && !["src", "public", "server"].includes(file)) continue;
        if (file !== "server/data" && file !== "server/seed") visit(file);
      } else if (entry.isFile()) {
        if (!folder && !/^(index\.html|package\.json|vite\.config\..+|tsconfig.*\.json|\.env(?:\.local|\.production(?:\.local)?)?)$/.test(file)) continue;
        // Map tiles are streamed directly from disk. Some server modules,
        // however, are also imported by the client and compiled by Vite.
        if (!file.endsWith(".pmtiles") && !file.endsWith(".test.js")) files.push(file);
      }
    }
  }
  visit("");
  return files;
}

function run(...args) {
  const result = spawnSync(process.execPath, args, { windowsHide: true, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Could not finish " + args.join(" "));
}

export function prepare() {
  process.chdir(root);
  const npm = path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js");
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const dependencies = fingerprint(["package-lock.json"]) + JSON.stringify([
    pkg.dependencies, pkg.devDependencies, pkg.optionalDependencies, pkg.overrides,
  ]);
  let previous = {};
  try { previous = JSON.parse(fs.readFileSync(stamp, "utf8")); } catch { /* First launch or interrupted write. */ }
  if ((previous.dependencies && previous.dependencies !== dependencies) ||
      !["vite/bin/vite.js", "electron/install.js", "express/package.json"].every(file => fs.existsSync("node_modules/" + file))) {
    run(npm, "install", "--no-save", "--include=dev", "--include=optional", "--no-audit", "--no-fund");
  }
  // Electron's npm package may be present without the Windows binary.
  run("node_modules/electron/install.js");
  const source = fingerprint(buildInputs());
  const index = "dist/index.html";
  if (dependencies === previous.dependencies && source === previous.source &&
      fs.existsSync(index) && previous.index === fingerprint([index]) &&
      previous.output.every(file => fs.existsSync(file))) {
    console.log("Orbis is current.");
    return;
  }
  console.log("Building Orbis from local files.");
  run(npm, "run", "build");
  const output = fs.readdirSync("dist/assets").filter(f => /\.(js|css)$/.test(f)).map(f => "dist/assets/" + f);
  const next = { dependencies, source, index: fingerprint([index]), output };
  fs.mkdirSync(path.dirname(stamp), { recursive: true });
  fs.writeFileSync(stamp + ".tmp", JSON.stringify(next));
  fs.renameSync(stamp + ".tmp", stamp);
}

if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) prepare();

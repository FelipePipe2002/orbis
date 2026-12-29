import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { scenarios } from "./scenes.mjs";
import { transferCases } from "./transfer.mjs";
import { pageCases } from "./pages.mjs";

const scenes = new Map([...scenarios(), ...transferCases(), ...pageCases()].map(c => [c.id, c]));
for (const file of process.argv.slice(2)) {
  const counts = new Map();
  function score(key, ok) {
    const pair = counts.get(key) ?? [0, 0];
    pair[0] += Number(ok);
    pair[1]++;
    counts.set(key, pair);
  }
  const seen = new Set();
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    const { raw, id, seed, finish } = JSON.parse(line);
    const sample = id + "/" + seed;
    if (seen.has(sample)) throw Error("Repeated sample " + sample);
    seen.add(sample);
    const scene = scenes.get(id);
    const { accepted, checks } = scene.evaluate(raw);
    const done = finish === "stop";
    score("complete", done);
    score(scene.kind + ".read", accepted);
    for (const [name, ok] of Object.entries(checks)) score(name === "cue" ? id : name, ok);
    if (scene.kind === "government") score("allOrderChecks", done && accepted && Object.values(checks).every(Boolean));
  }
  console.log(basename(file), [...counts].map(([key, pair]) => key + "=" + pair.join("/")).join(" "));
}

import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { extendTemplate } from "./direction.mjs";
import { scenarios } from "./scenes.mjs";
import { messages } from "./run.mjs";

const [, , source, out] = process.argv;
if (!source || !out) throw Error("Specify the original Qwen template and a new output path.");
const original = readFileSync(source, "utf8");
if (createHash("sha256").update(original).digest("hex") !== "e84f32a23fdda27689f868aa4a1a5621f41133e51a48d7f3efcbea2839574259") {
  throw Error("Use the original Qwen3.6-35B-A3B chat template.");
}
const page = scenarios().find(c => c.kind === "page");
writeFileSync(out, extendTemplate(original, messages(page.request).slice(1, -1)), { flag: "wx" });

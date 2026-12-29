import { examples } from "./examples.mjs";
import { messages } from "./run.mjs";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Only the final assistant turn is supervised. Keep the game's few-shot page demonstration in the prompt.
export function trainingSet() {
  return examples().map(({ id, request, answer }) => ({
    id, messages: [...messages(request), { role: "assistant", content: answer }],
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error("Specify a new .jsonl output path.");
  const data = trainingSet();
  writeFileSync(process.argv[2], data.map(row => JSON.stringify(row)).join("\n") + "\n", { flag: "wx" });
  console.log(data.length, "records including", data.filter(row => row.id.startsWith("val-")).length, "validation scenes");
}

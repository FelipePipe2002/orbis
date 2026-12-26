/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "They look very different … reuse the diplomacy chat, and add things to it for the player" (a player,
// 2026-12-24): a person's screens are drawn with the country's own parts, so that they cannot drift apart.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const taken = (source, from) => (new RegExp(`import \\{([^}]*)\\} from "\\./${from.replace(".", "\\.")}"`).exec(source)?.[1] ?? "").split(",").map((name) => name.trim()).filter(Boolean);

test("the chat, Actions and Myself take their parts from the country's screens, which use them too", () => {
  const chat = read("./chat.jsx"), actions = read("./actions.jsx");
  const [talks, plans, dossier] = [read("./lifeChat.jsx"), read("./lifeActions.jsx"), read("./lifeDossier.jsx")];
  for (const part of ["MessageBubble", "ThreadRow", "ConversationBar", "WorkspaceHeader", "Composer", "FilterPill"]) {
    assert.ok(taken(talks, "chat.jsx").includes(part) && talks.includes(`<${part}`), `the talks use ${part}`);
    assert.ok(chat.includes(`export const ${part} = `) && chat.split(`<${part}`).length > 1, `diplomacy uses ${part}`);
  }
  for (const part of ["OrderRow", "OrderComposer", "PanelTabs", "PanelButton"]) {
    assert.ok(taken(plans, "actions.jsx").includes(part) && plans.includes(`<${part}`), `the plans use ${part}`);
    assert.ok(actions.includes(`export const ${part} = `) && actions.split(`<${part}`).length > 1, `orders use ${part}`);
  }
  for (const [part, from] of [["StandingCard", "homeFront.jsx"], ["EconomyCard", "stats.jsx"], ["statsSubtabStyle", "stats.jsx"], ["Bar", "statParts.jsx"]]) assert.ok(taken(dossier, from).includes(part), `Myself uses ${part}`);
  assert.match(dossier, /className="oh-country-hero"/);
  assert.match(dossier, /className="oh-country-dossier-tabs"/);
});

test("what others are good at is not shown", () => {
  for (const file of ["./lifeDossier.jsx", "./lifeChat.jsx", "./skills.jsx"]) assert.doesNotMatch(read(file), /one\.skills|teacherOf|SkillsOf/, file);
});

test("a person's roster shows direct requests and known news without exposing hidden motives or news", () => {
  const source = read("./lifeDossier.jsx");
  assert.match(source, /person\.asks\.findLast\(ask => ask\.who === one\.name\)/);
  assert.match(source, /one\.own\.findLast\(\(entry\) => entry\.known && !entry\.secret\)/);
  assert.doesNotMatch(source, /one\.(?:wants|matter|memory)\b/);
});

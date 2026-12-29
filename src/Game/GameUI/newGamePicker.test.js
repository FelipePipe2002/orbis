/*! Orbis — a new game's character and group, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lifeDraft, lifePatch } from "../../runtime/lifeEditor.js";
import { backdropMayClose, countryForPerson, creatorDrafts, lifeForPicker } from "./newGamePicker.js";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildSync } from "esbuild";

// Render the forms with their real data helpers. Leave the editor, map, AI
// and live campaign behind their module boundaries.
const require = createRequire(import.meta.url);
const { outputFiles } = buildSync({
  stdin: {
    contents: [
      'export { default as Person } from "./PersonCreator.jsx";',
      'export { default as Cast } from "./CastPicker.jsx";',
      'export { default as Group } from "./FactionCreator.jsx";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL(".", import.meta.url)),
  },
  logOverride: { "empty-import-meta": "silent" },
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  loader: { ".css": "empty" },
  define: { "import.meta.env": JSON.stringify({ MODE: "test", BASE_URL: "/" }) },
  external: ["react", "react-dom", "../AI/gameplayLazy.js", "../../runtime/useRuntimeState.js", "./CountryPickerMap.jsx", "../../Editor/FlagPicker.jsx"],
});
const module = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(
  id => id.startsWith(".") ? {} : require(id), module, module.exports,
);
const { Person, Cast, Group } = module.exports;
const countryOptions = [{ code: "AL", name: "Alder" }, { code: "BR", name: "Briar" }];
const render = (type, props) => renderToStaticMarkup(createElement(type, { countryOptions, ...props }));

const ready = html => {
  const button = html.match(/<button[^>]*>Begin this life/);
  assert.ok(button);
  return !button[0].includes("disabled");
};
const from = "2026-04-01";
const cast = [{ id: "cast-1", value: { name: "Rae", is: "clerk", play: { town: "Port", age: 27 } } }];
const { life } = lifePatch(undefined, { cast, story: [] }, from);

test("desktop opens Somebody new alongside the cast while a phone asks whom to play first", () => {
  const desktop = render(Cast, { life, isMobile: false });
  const phone = render(Cast, { life, isMobile: true });
  for (const [html, selected] of [[desktop, true], [phone, false]]) {
    const create = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)?.find(button => button.includes("Somebody new"));
    assert.ok(create);
    assert.ok(create.includes(`aria-pressed="${selected}"`));
    assert.match(html, /data-cast="cast-1"/);
  }
  assert.match(desktop, /<form\b[\s\S]*Your name/);
  assert.equal(ready(desktop), false);
  assert.doesNotMatch(phone, /<form\b|data-cast-detail|Begin this life/);
});

test("a world without playable characters goes straight to the editor on either screen", () => {
  for (const isMobile of [false, true]) {
    for (const cast of [{}, { guide: { name: "Marin", is: "guide" } }]) {
      const html = render(Cast, { life: { ...life, cast }, isMobile });
      assert.match(html, /<form\b[\s\S]*Your name/);
      assert.equal(ready(html), false);
      assert.doesNotMatch(html, /Somebody new|data-cast-list|data-cast-detail|Marin/);
    }
  }
});

test("a cast with several playable characters offers search alongside the choices", () => {
  const several = structuredClone(life);
  several.cast["cast-2"] = { ...several.cast["cast-1"], name: "Marin" };
  for (const isMobile of [false, true]) {
    assert.doesNotMatch(render(Cast, { life, isMobile }), /<input\b[^>]*type="search"/);
    const html = render(Cast, { life: several, isMobile });
    assert.match(html, /<input\b[^>]*type="search"/);
    assert.match(html, /data-cast="cast-1"/);
    assert.match(html, /data-cast="cast-2"/);
  }
});

test("a school already named in the stage appears once while a distinct detail stays visible", () => {
  const school = structuredClone(life);
  school.stages = { day: "04-01", names: ["first year at River College"] };
  school.sheet = [{ key: "School" }, { key: "Course" }];
  Object.assign(school.cast["cast-1"].play, { entered: from, sheet: { School: "River College", Course: "Navigation" } });
  const draft = new Map([["selected", "cast-1"]]);
  const detail = () => render(Cast, { life: school, draft, isMobile: true });
  const html = detail();
  assert.match(html, /First year at River College/);
  assert.equal(html.match(/River College/gi)?.length, 1);
  school.sheet.reverse();
  assert.match(detail(), /First year at River College · Navigation/);
});

test("starting stats preserve an explicit zero beside other numeric ratings", () => {
  const gauges = [{ name: "Focus", usual: 0 }, { name: "Stamina", usual: 73 }];
  const html = render(Person, { life: { ...life, gauges } });
  assert.match(html, /class="creator-stats"/);
  assert.match(html, /Focus[\s\S]*\b0\/100\b/);
  assert.match(html, /Stamina[\s\S]*\b73\/100\b/);
});

test("an editor life without a country lets either kind of person choose from the scenario", () => {
  assert.equal(lifeForPicker({ life }), life);
  for (const isMobile of [false, true]) {
    for (const [selected, key] of [["cast-1", "castCountry"], ["new", "country"]]) {
      const draft = new Map([["selected", selected], ["name", "Val"]]);
      const show = (options = countryOptions) => render(Cast, { life, draft, isMobile, countryOptions: options });
      assert.match(show(), /Your country/);
      assert.equal(ready(show()), false);
      assert.equal(ready(show([])), false);
      assert.match(show([]), /No countries found/);
      assert.equal(ready(show([countryOptions[0]])), true);
      draft.set(key, "BR");
      assert.equal(ready(show()), true);
      assert.match(show(), /<option value="BR"[^>]*selected/);
      assert.equal(ready(show([])), false);
    }
  }
});

test("the picker keeps an authored age and avoids repeating the job or offering a year when there is no choice", () => {
  const draft = new Map([["selected", "cast-1"]]);
  const card = render(Cast, { life, draft, isMobile: true });
  assert.match(card, /27 · clerk/);
  assert.equal(card.match(/clerk/g)?.length, 1);
  assert.doesNotMatch(render(Cast, { life, draft }), /the year you choose/);
  const expanded = structuredClone(life);
  expanded.cast["cast-1"].play.about = "Keeps the ferry running";
  assert.match(render(Cast, { life: expanded, draft }), /Keeps the ferry running/);
});

test("a fixed world or cast country wins and the choice of dates is independent", () => {
  const starts = [{ date: from, says: "Early" }, { date: "2026-05-01", says: "Late" }];
  const draft = new Map([["selected", "new"], ["name", "Val"], ["country", "BR"], ["start", starts[1].date]]);
  const flexible = render(Cast, { life: { ...life, starts }, draft });
  assert.match(flexible, /Your country/);
  assert.match(flexible, /the year you choose/);
  assert.match(flexible, /<option value="2026-05-01"[^>]*selected/);
  const fixed = { ...life, country: "Old port", starts };
  for (const selected of ["new", "cast-1"]) {
    draft.set("selected", selected);
    const html = render(Cast, { life: fixed, draft, countryOptions: [] });
    assert.equal(ready(html), true);
    assert.doesNotMatch(html, /Your country/);
  }
  assert.equal(countryForPerson({ life: fixed, options: [], country: "BR" }), "Old port");
  assert.equal(countryForPerson({ life: fixed, play: { country: "Highlands" }, options: [] }), "Highlands");
});

test("removing the last saved editor entries brings back country play without disabling authored lives", () => {
  const story = [{ id: "first", date: "2026-04-03", title: "The port opens", seen: "The gates open." }];
  for (const saved of [life, { story }, { ...life, story }]) {
    assert.equal(lifeForPicker({ life: saved }), saved);
    const cleared = lifePatch(saved, lifeDraft(), from);
    assert.ok(cleared.life);
    assert.equal(lifeForPicker(cleared), null);
    assert.equal(lifeForPicker({ life: { ...cleared.life, things: ["footbridge"] } }), null);
  }
  for (const authored of [{ cast: {}, country: "Alder" }, { story: [], starts: [{ date: from }] }]) {
    assert.equal(lifeForPicker({ life: authored }), authored);
  }
});

test("switching modes restores the right fields and private notes stay inside their opening", () => {
  const drafts = creatorDrafts();
  assert.equal(backdropMayClose(drafts, null), true);
  assert.equal(backdropMayClose(drafts, { countryCode: "AL" }), false);
  const values = { name: "Val", country: "BR", trueName: "A private name", town: "Port", pay: "71", unit: "coins",
    opening: "By the pier", rules: "Keep the weather", loreText: "First line\nSecond line", pasted: "Text in progress",
    skills: [{ name: "Bookbinding", custom: true, value: 33 }] };
  for (const [key, value] of Object.entries(values)) drafts.person.set(key, value);
  assert.equal(backdropMayClose(drafts, null), false);
  const group = render(Group, { draft: drafts.group, mode: "group" });
  assert.doesNotMatch(group, /Val|A private name|Text in progress/);
  drafts.group.set("name", "Port union");
  drafts.group.set("lore", "We run the ferry");
  assert.match(render(Group, { draft: drafts.group, mode: "group" }), /Port union[\s\S]+We run the ferry/);
  const html = render(Person, { draft: drafts.person });
  for (const value of ["Val", "A private name", "First line\nSecond line", "Bookbinding", "Text in progress", "By the pier", "Keep the weather", "coins"]) assert.ok(html.includes(value), value);
  assert.equal(ready(html), true);
  assert.doesNotMatch(html, /Port union/);
  const next = creatorDrafts();
  assert.doesNotMatch(render(Person, { draft: next.person }), /A private name|Bookbinding|Text in progress/);
  next.group.set("name", "A different group");
  assert.equal(backdropMayClose(next, null), false);
});

test("the new-game window owns the drafts across tabs and guards only the backdrop", () => {
  const ui = readFileSync(new URL("./libraryBar.jsx", import.meta.url), "utf8");
  assert.match(ui, /useMemo\(\(\) => countryPicker && creatorDrafts\(\), \[countryPicker\]\)/);
  assert.match(ui, /if \(backdropClick && !backdropMayClose\(drafts, difficultyPick\)\) return;/);
  assert.equal(ui.match(/onClick=\{closeCountryPicker\}/g)?.length, 1);
  assert.match(ui, /onClick=\{\(\) => closeCountryPicker\(\)\}/);
  assert.match(ui, /<CastPicker[^>]+draft=\{drafts\?\.person\}[^>]+countryOptions=\{countryOptions\}/);
  assert.match(ui, /<PersonCreator\s+draft=\{drafts\?\.person\}/);
  assert.equal(ui.match(/<FactionCreator\s+draft=\{drafts\?\.group\}/g)?.length, 2);
  assert.match(ui, /onCancel=\{\(\) => \{ closeCountryPicker\(\)/);
});

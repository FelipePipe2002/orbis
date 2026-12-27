/*! Orbis — a lesson may read existing records without creating new ones, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = name => readFileSync(new URL(name, import.meta.url), "utf8");

test("country lessons use existing sheets and bypass assessment, ratings and history migration", () => {
    const stats = read("stats.jsx");
    const body = stats.slice(stats.indexOf("const StatsPaneBody"));
    const effect = body.slice(body.indexOf("if (!active || !targetCountry || !statSheetDefinitionReady)"));
    assert.match(body, /const preview = Boolean\(useContext\(GuidePreview\)\)/);
    assert.match(effect, /if \(preview\) \{\s+void loadSheet\(\{ generate: false \}\);\s+return undefined;\s+\}\s+let cancelled = false;\s+if \(statsView === "economy"\)/);
    assert.match(body, /if \(!active \|\| preview \|\| !advancedOpen \|\| !targetCountry\) return undefined/);
    assert.match(stats, /const unrated = !preview && Boolean\(profile\)/);
    assert.match(stats, /const everyCountry = preview \|\| definition\?\.custom \? ""/);
    assert.match(stats, /if \(preview \|\| metric\?\.key !== "military" \|\| !ranking\) return \[\]/);
});

test("a character lesson or a hidden sheet cannot start backfill or send the map to a diary entry", () => {
    const life = read("life.jsx");
    const gifts = life.slice(life.indexOf("export const useGifts"), life.indexOf("export const Words"));
    const days = life.slice(life.indexOf("export const LifeDays"));
    assert.match(gifts, /const preview = useContext\(GuidePreview\)/);
    assert.match(gifts, /const lacking = Boolean\(!preview && person\?\.ready/);
    assert.match(read("lifeDossier.jsx"), /useGifts\(active \? person : null, turnRunning\)/);
    assert.match(read("lifeChat.jsx"), /useGifts\(person, turnRunning \|\| !isOpen\)/);
    assert.match(days, /const readingNow = active && !past && !preview/);
    assert.match(days, /const lost = Boolean\(readingNow && person\?\.ready/);
    assert.match(days, /const place = readingNow && current\?\.at/);
});

test("an Actions lesson cannot start a new life or turn reading Events into a simulation", () => {
    assert.match(read("lifeRewrite.jsx"), /if \(preview \|\| person.ready \|\| asked.current\) return/);
    const time = read("time.jsx");
    assert.match(time, /const openPanel = typeof onSetPanel === "function" \? activePanel : localOpenPanel/);
    assert.match(time, /isOpen=\{openPanel === "history" \|\| guidePanel === "history"\}/);
    assert.match(time, /isOpen=\{openPanel === "skip" \|\| guidePanel === "skip"\}/);
});

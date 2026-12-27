/*! Orbis — players can finish either tutorial in a shipped language, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { catalogText, extractFromSource } from "../../../scripts/i18n/extractStrings.mjs";
import { SHIPPED_PACK_LANGUAGES } from "../../runtime/i18n.js";
import { controlGuide, prerequisites } from "./guideControls.js";
import { firstRound, guideTools } from "./playGuide.js";

const read = file => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const pack = code => JSON.parse(read("../../../public/lang/" + code + ".json"));

function tutorialStrings() {
    // Include the Help menu and hints in the real panels behind the first lessons.
    const keys = new Set([
        "How to play", "Your first day, conversations and plans", "Your first round, orders and diplomacy",
        "Offer the tutorial in new games", "Character games", "Government games",
        "What you set out to do", "Ask my boss for a raise, visit my mother on Sunday…",
        "Ask the AI for ideas", "You will be there",
        "Write what your government should do and why. Queue the action, let time pass, then check Results.",
        ...Object.values(prerequisites),
    ]);
    // Include controls that depend on an action or conversation already in progress.
    const collect = ({ label, title, text, example, challenge }) => {
        for (const value of [label, title, text, example, challenge]) if (value) keys.add(value);
    };
    Object.values(controlGuide).forEach(collect);
    for (const person of [true, false]) {
        firstRound(person).forEach(collect);
        for (const espionage of [true, false]) {
            for (const social of [true, false]) {
                for (const fronts of [true, false]) {
                    guideTools({ person, espionage, social, fronts }).forEach(collect);
                }
            }
        }
    }
    // The invitation, navigation, practice questions and phone view also contain JSX
    // text, including counters with dynamically named placeholders.
    for (const file of ["GuideButton.jsx", "GuideTour.jsx", "PlayGuide.jsx"]) {
        const { exact, patterns, error } = extractFromSource(read(file), "src/Game/GameUI/" + file,
            { jsx: true, catchAll: true, messages: true });
        assert.ifError(error ?? null);
        for (const raw of [...exact.keys(), ...patterns.keys()]) {
            const key = catalogText(raw);
            if (key) keys.add(key);
        }
    }
    return [...keys];
}

// Text inside {directions} and *actions* is translated. Preserve the delimiters,
// the agent command and each named placeholder, including repeated occurrences.
function markers(text) {
    return (text.match(/\{\{[^{}]+\}\}|\$\{[^{}]+\}|[{}*]|\/answer\b/g) ?? []).sort().join(" ");
}

test("both tutorials, the tool finder and the invitation are complete in every shipped pack", () => {
    const keys = tutorialStrings();
    const catalog = new Set(pack("catalog-en"));
    assert.deepEqual(keys.filter(key => !catalog.has(key)), [], "Guide entries missing from the English catalog");
    for (const code of SHIPPED_PACK_LANGUAGES) {
        const entries = pack(code);
        const problems = [];
        for (const key of keys) {
            const value = entries[key];
            if (typeof value !== "string" || !value.trim() || value.includes("\uFFFD")) problems.push("Missing or corrupt · " + key);
            else if (markers(key) !== markers(value)) problems.push("Changed placeholders or example markup · " + key);
            else if (key === value && /[.?]$/.test(key)) problems.push("English sentence · " + key);
        }
        assert.deepEqual(problems.slice(0, 10), [], code + " has " + problems.length + " guide translation problems");
    }
});

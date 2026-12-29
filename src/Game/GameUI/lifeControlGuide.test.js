/*! Orbis — controls in a person's guide, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "@babel/parser";
import { lifeControlGuide } from "./lifeControlGuide.js";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");

test("the controls and the person's explanations agree, including alternate states", () => {
    const keys = new Set();
    const files = ["life", "lifeActions", "lifeChat", "lifeComing", "lifeDossier", "lifeRecap", "LifeDraftChoice",
        "lifeLore", "lifeRewrite", "lifeTime", "skills", "keptRules", "actions", "chat"];
    const collect = node => {
        if (node.type === "StringLiteral" && node.value.startsWith("life-")) keys.add(node.value);
        if (node.type === "JSXAttribute" && node.name.name === "data-guide-control") {
            const expression = node.value.expression;
            if (expression?.type === "TemplateLiteral") {
                const prefix = expression.quasis[0].value.cooked;
                if (prefix === "life-sheet-") for (const tab of ["life", "attributes", "skills", "people", "money", "knowledge", "background", "rules"]) keys.add(prefix + tab);
                if (prefix === "life-practice-") for (const level of ["none", "some", "daily", "all"]) keys.add(prefix + level);
            }
        }
    };
    const visit = (node, reading = false) => {
        if (node.type === "JSXAttribute") reading = ["data-guide-control", "guide"].includes(node.name.name);
        if (node.type === "VariableDeclarator" && node.id.name === "planTabs") reading = true;
        if (reading) collect(node);
        for (const child of Object.values(node)) {
            if (Array.isArray(child)) child.forEach(item => { if (item?.type) visit(item, reading); });
            else if (child?.type) visit(child, reading);
        }
    };
    for (const file of files) visit(parse(read(file + ".jsx"), { sourceType: "module", plugins: ["jsx"] }));
    assert.deepEqual(keys, new Set(Object.keys(lifeControlGuide)));
    for (const [id, hint] of Object.entries(lifeControlGuide)) {
        assert.ok(hint.label && hint.text.trim(), id);
        if (hint.challenge) assert.ok(hint.order > 0 && hint.challenge.endsWith("?"), id);
    }
});

test("challenges have a target in each lesson and Talk can start without a contact", () => {
    for (const id of ["life-sheet-money", "life-submit", "life-step-in", "life-contact"]) {
        assert.ok(lifeControlGuide[id].challenge, id);
    }
    assert.ok(lifeControlGuide["life-meet-people"].order > 0);
    assert.ok(lifeControlGuide["life-show-everyone"].order > 0);
});

test("only a wide read-only guide can show a sample talk, using the filtered contacts", () => {
    const source = read("lifeChat.jsx");
    const hook = source.slice(source.indexOf("function useGuideContact"), source.indexOf("export const LifeChat"));
    assert.match(hook, /GuidePreview\) === "chat" && isOpen && !selected/);
    assert.match(hook, /entry\.contentRect\.width > 47 \* rem/);
    assert.match(read("conversation.css"), /@container chats \(max-width: 47rem\)/);
    assert.match(hook, /touring && wide \? groups\[0\]\?\.people\[0\] : null/);
    assert.doesNotMatch(hook, /setWho|setDraft|talkWith|suggestLines/);
    assert.match(source, /example && <Talk .* example disabled .*draft=""/);
    assert.match(source, /one && <Talk .*drafts\.get\(one\.name\)/s);
});

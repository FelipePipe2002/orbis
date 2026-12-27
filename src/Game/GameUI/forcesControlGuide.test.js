/*! Orbis — guidance for Forces, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "@babel/parser";
import { forcesControlGuide as guide } from "./forcesControlGuide.js";

const code = readFileSync(new URL("forces.jsx", import.meta.url), "utf8");

test("Forces opens its own lesson and gives every field and action a guide target", () => {
    assert.match(code, /\{open && \(\s*<div data-guide-panel="forces"/);
    assert.match(code, /<GuideButton topic="forces" \/>/);
    const keys = [];
    function visit(node) {
        if (node.type === "JSXOpeningElement" && ["button", "input", "select"].includes(node.name.name)) {
            const key = node.attributes.find(a => a.name?.name === "data-guide-control")?.value.value;
            assert.ok(key, "missing control at line " + node.loc.start.line);
            keys.push(key);
        }
        for (const child of Object.values(node)) {
            if (Array.isArray(child)) child.forEach(item => { if (item?.type) visit(item); });
            else if (child?.type) visit(child);
        }
    }
    visit(parse(code, { sourceType: "module", plugins: ["jsx"] }));
    assert.deepEqual(keys.sort(), [...Object.keys(guide), "shared-close"].sort());
});

test("the short path distinguishes pending deployments from direct changes", () => {
    const stops = Object.keys(guide).filter(key => guide[key].order)
        .sort((a, b) => guide[a].order - guide[b].order);
    assert.deepEqual(stops, ["forces-type", "forces-strength", "forces-place", "forces-locate"]);
    assert.match(guide["forces-place"].text, /queue the deployment/);
    assert.match(guide["forces-place"].text, /Cancel/);
    assert.match(guide["forces-save"].text, /immediately/);
    assert.match(guide["forces-move"].text, /without a movement order/);
    assert.ok(guide["forces-strength"].challenge && guide["forces-place"].challenge);
});

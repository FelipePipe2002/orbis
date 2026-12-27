/*! Orbis — government walkthrough coverage, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "@babel/parser";
import { governmentControlGuide as guide } from "./governmentControlGuide.js";

const source = file => readFileSync(new URL(file, import.meta.url), "utf8");
const controls = new Set(["button", "Button", "Tab", "PanelButton", "Write", "Field", "select", "input", "textarea", "Chip"]);
const panels = ["countryPanel.jsx", "stats.jsx", "PoliticalOverview.jsx", "actions.jsx", "orderResults.jsx", "projects.jsx"];

test("government controls have help, including conditional actions and every priority", () => {
    const ids = new Set();
    for (const file of panels) {
        const ast = parse(source(file), { sourceType: "module", plugins: ["jsx"] });
        function visit(node) {
            // Tab and priority selectors keep their keys in maps outside the JSX.
            if (node.type === "StringLiteral" && /^(gov-|shared-(myself|country|outcome)$)/.test(node.value)) {
                ids.add(node.value);
            }
            if (node.type === "JSXOpeningElement") {
                const tag = node.name.name;
                const props = node.attributes;
                const attr = name => props.find(prop => prop.name?.name === name);
                // PanelButton receives the annotation on each use and forwards it via rest.
                const forwarding = tag === "Button" && props.some(prop => prop.type === "JSXSpreadAttribute" && prop.argument.name === "rest");
                if (!forwarding && (controls.has(tag) || attr("role")?.value?.value === "button")) {
                    assert.ok(attr(tag === "Chip" ? "guide" : "data-guide-control"), file + " line " + node.loc.start.line);
                }
            }
            for (const child of Object.values(node)) {
                if (Array.isArray(child)) child.forEach(item => { if (item?.type) visit(item); });
                else if (child?.type) visit(child);
            }
        }
        visit(ast);
    }
    assert.deepEqual(ids, new Set(Object.keys(guide)));
    for (const [key, item] of Object.entries(guide)) {
        assert.ok(item.label.trim() && item.text.trim(), key);
        if (item.challenge) assert.ok(item.challenge.endsWith("?"), key);
    }
});

test("the first round keeps a short path even with a custom sheet, a full queue or no results", () => {
    for (const keys of [
        ["politics", "diplomacy", "economy", "ranking"],
        ["politics", "diplomacy", "national", "ranking"],
        ["write", "example", "submit"],
        ["write", "duration"],
        ["check-results", "ongoing"],
    ]) {
        const path = keys.map(key => guide["gov-" + key]);
        assert.ok(path.some(step => step.challenge));
        assert.ok(path.every((step, i) => step.order > (path[i - 1]?.order ?? 0)));
    }
    assert.match(guide["gov-example"].text, /costs no AI request/);
    assert.match(guide["gov-submit"].text, /next round/);
    assert.match(guide["gov-rebuild"].text, /one request.*replace/);
    assert.match(guide["gov-confirm-abandon"].text, /Closed/);
});

test("shared controls keep a personal plan distinct from a government order", () => {
    const orders = source("actions.jsx");
    const life = source("lifeActions.jsx");
    for (const component of ["OrderRow", "PanelTabs", "OrderComposer"]) {
        assert.match(life, new RegExp("<" + component + "\\b[^>]*\\bperson\\b"));
    }
    for (const action of ["write", "submit", "remove", "actions", "results"]) {
        for (const role of ["life", "gov"]) assert.ok(orders.includes('"' + role + "-" + action + '"'));
    }
});

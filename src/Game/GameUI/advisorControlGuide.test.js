/*! Orbis — Advisor walkthrough coverage, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "@babel/parser";
import { advisorControlGuide as guide } from "./advisorControlGuide.js";

test("every Advisor control has a guide entry, including alternate states", () => {
    const ids = new Set();
    const controls = new Set(["Button", "button", "input", "textarea", "select", "summary"]);
    function record(value) {
        if (value.type === "JSXExpressionContainer") return record(value.expression);
        if (value.type === "ConditionalExpression") {
            record(value.consequent);
            record(value.alternate);
            return;
        }
        assert.equal(value.type, "StringLiteral");
        ids.add(value.value);
    }
    for (const file of ["advisor.jsx", "AdvisorRecipients.jsx", "AdvisorMic.jsx"]) {
        const source = readFileSync(new URL(file, import.meta.url), "utf8");
        const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
        function visit(node) {
            if (node.type === "JSXOpeningElement") {
                const prop = name => node.attributes.find(attr => attr.name?.name === name);
                if (controls.has(node.name.name) || prop("role")?.value?.value === "separator") {
                    const key = prop("data-guide-control");
                    assert.ok(key, file + " line " + node.loc.start.line);
                    record(key.value);
                }
            }
            for (const child of Object.values(node)) {
                if (Array.isArray(child)) child.forEach(item => { if (item?.type) visit(item); });
                else if (child?.type) visit(child);
            }
        }
        visit(ast);
    }
    assert.deepEqual(ids, new Set([...Object.keys(guide), "shared-close"]));
    for (const [id, item] of Object.entries(guide)) {
        assert.ok(item.label.trim() && item.text.trim(), id);
        if (item.challenge) assert.ok(item.challenge.endsWith("?"), id);
    }
});

test("the Advisor tour works before the first reply or microphone permission", () => {
    const stops = Object.keys(guide).filter(id => guide[id].order).sort((a, b) => guide[a].order - guide[b].order);
    assert.deepEqual(stops, ["advisor-recipient", "advisor-add", "advisor-write", "advisor-send"]);
    assert.ok(stops.some(id => guide[id].challenge));
    assert.match(guide["advisor-mic"].text, /silence.*send/i);
    assert.match(guide["advisor-discuss"].text, /out of the queue/i);
    assert.match(guide["advisor-confirm-clear"].text, /erase/i);
});

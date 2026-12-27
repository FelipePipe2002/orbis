/*! Orbis — guidance for the time chooser and both readers, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "@babel/parser";
import { timeControlGuide as guide } from "./timeControlGuide.js";

const sources = ["time.jsx", "EventViewer.jsx", "storylines.jsx", "decisionCard.jsx"];
const source = file => readFileSync(new URL(file, import.meta.url), "utf8");

// Inspect the JSX, including buttons that appear only for a held turn or
// during a return. The check never invokes an order, skip or restore.
test("each button and field in the time panels is a guide target with an explanation", () => {
    const controls = new Set(["button", "Button", "Tab", "Row", "Field", "select"]);
    const keys = new Set();
    function collect(value) {
        if (value?.type === "StringLiteral" && value.value.startsWith("time-")) keys.add(value.value);
        if (value?.type === "JSXExpressionContainer") collect(value.expression);
        if (value?.type === "ConditionalExpression") {
            collect(value.consequent);
            collect(value.alternate);
        }
    }
    for (const file of sources) {
        const code = source(file);
        const ast = parse(code, { sourceType: "module", plugins: ["jsx"] });
        function visit(node) {
            if (node.type === "JSXOpeningElement" && controls.has(node.name.name)) {
                const tag = node.attributes.find(a => a.name?.name === "data-guide-control");
                assert.ok(tag, file + " line " + node.loc.start.line);
            }
            // Presets and tabs keep their guide keys in the option list.
            if (node.type === "JSXAttribute" && node.name.name === "data-guide-control") collect(node.value);
            if (node.type === "ObjectProperty" && node.key.name === "control") collect(node.value);
            if (node.type === "ArrayExpression") collect(node.elements[2]);
            for (const child of Object.values(node)) {
                if (Array.isArray(child)) child.forEach(item => { if (item?.type) visit(item); });
                else if (child?.type) visit(child);
            }
        }
        visit(ast);
    }
    assert.deepEqual(keys, new Set(Object.keys(guide)));
    for (const [key, hint] of Object.entries(guide)) {
        assert.ok(hint.label.trim() && hint.text.trim(), key);
        if (hint.challenge) assert.ok(hint.challenge.endsWith("?"), key);
    }
});

test("both first rounds teach the short choice before starting, with different draft rules", () => {
    for (const [short, start] of [["few-hours", "start-life"], ["six-hours", "start-country"]]) {
        const steps = [guide["time-" + short], guide["time-day"], guide["time-" + start]];
        assert.deepEqual(steps.map(step => step.order), [10, 20, 30]);
        assert.ok(steps[0].challenge && steps[2].challenge);
    }
    assert.match(guide["time-start-life"].text, /counts as a plan/);
    assert.match(guide["time-start-country"].text, /draft .* stays behind/);
    assert.match(guide["time-amount"].text, /Enter.*starts the round/);
});

test("practice distinguishes safe previews from stopping or discarding a round", () => {
    assert.match(guide["time-intervene"].text, /before deciding/);
    assert.match(guide["time-stop"].text, /unseen ones never happen/);
    assert.match(guide["time-return"].text, /nothing changes until you confirm/);
    assert.match(guide["time-confirm"].text, /lose every later change/);
    assert.match(guide["time-branch"].text, /without losing your later rounds/);
    assert.match(guide["time-branch-confirm"].text, /separate game.*earlier history/);
    for (const key of ["stop", "discard", "discard-parked", "rollback", "undo", "confirm", "branch-confirm"]) {
        assert.equal(guide["time-" + key].challenge, undefined);
        assert.equal(guide["time-" + key].order, undefined);
    }
});

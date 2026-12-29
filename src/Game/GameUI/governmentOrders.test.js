/*! Orbis — choosing an order and finding a project, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { orderStep } from "./governmentOrders.js";
import { projectRecovery } from "./projectView.js";
import { filterProjects, isProjectClosed } from "../../runtime/projects.js";

test("the empty government composer has a local example, then the clock only for saved orders", () => {
    const empty = { draft: " ", queued: 0 };
    const ready = { ...empty, queued: 2 };
    assert.equal(orderStep(empty), "example");
    assert.equal(orderStep(ready), "time");
    for (const option of ["busy", "improving", "turnRunning", "saveError"]) {
        assert.equal(orderStep({ ...ready, [option]: true }), null);
    }
    for (const state of [empty, ready]) {
        assert.equal(orderStep({ ...state, draft: "Open a school." }), "improve");
    }
});

test("an example writes only a draft, and choosing time opens the ordinary duration picker", () => {
    const source = readFileSync(new URL("./actions.jsx", import.meta.url), "utf8");
    const example = source.slice(source.indexOf("const tryExample"), source.indexOf('aria-label="Actions" className="orders-panel"'));
    assert.match(example, /setInputValue\(uiString\(/);
    assert.match(example, /inputRef\.current\?\.focus\(\)/);
    assert.doesNotMatch(example, /handleSubmit|persistActions|refinePlayerAction|generateActionSuggestions|dispatchEvent/);
    assert.match(source, /onClick=\{\(\) => window\.dispatchEvent\(new CustomEvent\(LET_TIME_PASS\)\)\}/);
    // Personal ideas share the plan guide. Every government tab still opens its own topic.
    assert.match(source, /<GuideButton topic=\{tab === "ideas" \? "actions" : tab\} \/>/);
    assert.match(source, /Choose duration/);
});

test("actions stay above the dock even if the common panel styles load last", () => {
    const css = readFileSync(new URL("./orders.css", import.meta.url), "utf8");
    assert.match(css, /\.orb-panel\.orders-panel\s*\{\s*position:\s*fixed/);
});

test("clearing an empty project search preserves the current owner and status if possible", () => {
    const projects = [{ status: "completed", ownerCode: "East" }, { status: "active" }];
    assert.equal(projectRecovery([], {}), null);
    assert.deepEqual(projectRecovery(projects, { owner: "foreign", playerCountry: "West", showClosed: true }),
        { owner: "foreign", showClosed: true, label: "Clear search and tags" });
    assert.deepEqual(projectRecovery(projects, { owner: "mine", playerCountry: "West", showClosed: true }),
        { owner: "mine", showClosed: false, label: "Show running projects" });
});

test("every empty project view has a one-click way to a nonempty list, including closed foreign work", () => {
    const entries = [
        { ownerCode: "West", status: "active" }, { status: "cancelled" },
        { ownerCode: "East", status: "active" }, { ownerCode: "East", status: "completed" },
    ];
    for (let mask = 1; mask < 16; mask++) {
        const projects = entries.filter((_, i) => mask & (1 << i));
        for (const owner of ["mine", "foreign", "all"]) {
            for (const showClosed of [true, false]) {
                const result = projectRecovery(projects, { owner, playerCountry: "West", showClosed });
                const selected = filterProjects(projects, { owner: result.owner, playerCountry: "West" });
                assert.ok(selected.some(item => isProjectClosed(item) === result.showClosed));
            }
        }
    }
});

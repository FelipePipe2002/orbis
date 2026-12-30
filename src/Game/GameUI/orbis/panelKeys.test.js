/*! Orbis — keyboard navigation within a map panel, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { dismissOnEscape, focusPanel, modalKey } from "./panelKeys.js";

function surface() {
  const doc = { body: {} };
  const control = (inside, match = "") => ({
    focus() { doc.activeElement = this; },
    isConnected: true, matches: selector => selector === match, inside,
    closest: () => null,
  });
  const opener = control(false, "button:focus-visible"), close = control(true), field = control(true);
  opener.focus();
  const panel = { ownerDocument: doc, querySelector: () => close, contains: el => el?.inside, closest: () => null };
  const press = (extra = {}) => ({
    target: doc.activeElement, currentTarget: panel, key: "Escape", nativeEvent: {},
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    isPropagationStopped() { return this.stopped; },
    ...extra,
  });
  return { doc, control, opener, close, field, panel, press };
}

test("a single Escape backs out of an editor or conversation before returning to the launcher", () => {
  const { doc, opener, close, field, panel, press } = surface();
  const restore = focusPanel(panel);
  assert.equal(doc.activeElement, close);
  field.focus();
  let open = true, editing = true;
  const dismiss = () => { open = false; restore(); };
  const first = press();
  dismissOnEscape(first, () => { editing = false; close.focus(); });
  dismissOnEscape(first, dismiss);
  assert.equal(editing, false);
  assert.equal(open, true);
  assert.equal(first.defaultPrevented, true);
  assert.equal(first.stopped, true);
  dismissOnEscape(press({ repeat: true }), dismiss);
  assert.equal(open, true);
  dismissOnEscape(press(), dismiss);
  assert.equal(open, false);
  assert.equal(doc.activeElement, opener);
});

test("only the focused panel can dismiss, and never through a portal, modal, menu or active search", () => {
  const { control, close, field, press } = surface();
  const unexpected = () => assert.fail("closed the wrong panel");
  dismissOnEscape(press({ target: close }), unexpected);
  field.focus();
  for (const extra of [{ key: "Enter" }, { key: "Home" }, { target: control(false) }, { defaultPrevented: true },
    { stopped: true }, { target: { ...control(true), closest: () => ({}) } }]) dismissOnEscape(press(extra), unexpected);
  const search = control(true, 'input[type="search"]');
  search.value = "unfinished";
  search.focus();
  dismissOnEscape(press(), unexpected);
  search.value = "";
  let closed = false;
  dismissOnEscape(press(), () => { closed = true; });
  assert.ok(closed);
});

test("canceling a composition or holding Escape cannot dismiss even a native dialog", () => {
  const { close, press } = surface();
  close.focus();
  for (const flags of [{ isComposing: true }, { keyCode: 229 }, { nativeEvent: { isComposing: true } },
    { nativeEvent: { keyCode: 229 } }, { repeat: true }]) {
    const key = press(flags);
    dismissOnEscape(key, () => assert.fail("typing dismissed a panel"));
    modalKey(key);
    assert.equal(key.stopped, true);
    assert.equal(key.defaultPrevented, true);
  }
  const plain = press();
  modalKey(plain);
  assert.equal(plain.stopped, true);
  assert.ok(!plain.defaultPrevented, "leave normal Escape to the native cancel event");
});

test("simulation panels do not take focus from a draft or restore over another panel", () => {
  const { doc, control, panel, opener } = surface();
  const draft = control(false);
  draft.focus();
  const restore = focusPanel(panel);
  assert.equal(doc.activeElement, draft);
  opener.focus();
  restore();
  assert.equal(doc.activeElement, opener);
  const closing = focusPanel(panel);
  draft.focus();
  closing();
  assert.equal(doc.activeElement, draft);
});

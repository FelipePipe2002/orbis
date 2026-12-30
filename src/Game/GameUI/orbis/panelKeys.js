/*! Orbis — one Escape, one step, AGPL-3.0-or-later (see LICENSE). */
import { useLayoutEffect } from "react";
import { isComposing } from "../../../runtime/composerKeys.js";

// Listen on the surface, never on the window. Let the focused control
// and then its editor go first. Portals can bubble through React even
// when their elements belong to a different panel.
export function dismissOnEscape(event, dismiss) {
  if (!dismiss || event.key !== "Escape" || event.defaultPrevented || event.isPropagationStopped?.()
    || event.repeat || isComposing(event)) return;
  const { target, currentTarget } = event;
  if (!currentTarget.contains(target) || !currentTarget.contains(currentTarget.ownerDocument.activeElement)) return;
  if (target.closest('dialog[open]') !== currentTarget.closest('dialog[open]')) return;
  // Browsers clear a search field first. A combobox can close a list.
  if ((target.matches('input[type="search"]') && target.value) || target.closest('[role="combobox"][aria-expanded="true"]')) return;
  event.preventDefault();
  event.stopPropagation();
  dismiss();
}

// Native dialogs handle focus and Escape via 'cancel'. A composing key or
// a held key must not reach that default action or an underlying panel.
export function modalKey(event) {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  if (event.repeat || isComposing(event)) event.preventDefault();
}

export function focusPanel(plate) {
  if (!plate) return;
  const doc = plate.ownerDocument, from = doc.activeElement;
  // Transfer keyboard focus from a launcher without interrupting someone
  // whose writing field was active when the simulation opened a panel.
  if (from?.matches("button:focus-visible") && !plate.contains(from)) {
    plate.querySelector('[data-guide-control="shared-close"]')?.focus({ preventScroll: true });
  }
  return () => {
    if (from?.isConnected && (doc.activeElement === doc.body || plate.contains(doc.activeElement))) {
      from.focus({ preventScroll: true });
    }
  };
}

export function usePanelKeys(panel, open, dismiss) {
  useLayoutEffect(() => open ? focusPanel(panel.current) : undefined, [panel, open]);
  return event => { if (open) dismissOnEscape(event, dismiss); };
}

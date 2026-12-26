/*! Orbis — keyboard and focus handling shared by the update readers. */
import React, { useLayoutEffect, useRef } from "react";
import "./reader.css";

// A banner opened from history is a second modal. Closing just that banner
// gives focus back to its View button and leaves the list where it was.
export function Reader({ onClose, panelRef, children, ...props }) {
  const localRef = useRef(null);
  const ref = panelRef || localRef;
  useLayoutEffect(() => {
    const panel = ref.current;
    panel.showModal();
    return () => panel.close();
  }, [ref]);
  return (
    <dialog {...props} data-orb-reader="" ref={ref}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}

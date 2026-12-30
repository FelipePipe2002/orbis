/*! Orbis — a modal plate, AGPL-3.0-or-later (see LICENSE). */
import React, { useLayoutEffect, useRef } from "react";
import { APP_HEIGHT, SAFE_BOTTOM, SAFE_TOP, SAFE_LEFT, SAFE_RIGHT } from "../../../runtime/mobileUi.js";
import { Button, Head, Icon, Panel } from "./parts.jsx";
import { modalKey } from "./panelKeys.js";
import "./dialog.css";

// Let the browser keep focus inside the topmost modal and return it to
// the opener. Close while the node is still attached.
function useModal() {
    const dialog = useRef(null);
    useLayoutEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    return dialog;
}

// Some full-window pickers have their own plate and scrim. A second step
// hides the original form in place. Remember exactly which button or field
// led there, including a form submitted with Enter from the keyboard.
export function ModalLayer({ children, onDismiss, secondStep = false, ...props }) {
    const dialog = useModal();
    const previous = useRef(null);
    const wasSecond = useRef(false);
    useLayoutEffect(() => {
        if (!secondStep && wasSecond.current && previous.current?.isConnected) previous.current.focus({ preventScroll: true });
        wasSecond.current = secondStep;
    }, [dialog, secondStep]);
    return (
        <dialog {...props} ref={dialog} className="orb-modal-layer" onKeyDown={modalKey}
            onFocusCapture={event => { if (!secondStep) previous.current = event.target; }}
            onCancel={event => { event.preventDefault(); onDismiss(event); }}>
            {children}
        </dialog>
    );
}

// Escape is the same as the heading's close button, never a submit.
export function Dialog({ title, icon, onClose, children, className = "", header, closeLabel = "Close panel", closeHint }) {
    const dialog = useModal();
    return (
        <Panel as="dialog" ref={dialog} engraved className={`orb-dialog ${className}`} aria-label={title}
            onCancel={event => { event.preventDefault(); onClose?.(); }}
            onKeyDown={modalKey}
            style={{
                "--dialog-height": `calc(${APP_HEIGHT} - 2rem - ${SAFE_TOP} - ${SAFE_BOTTOM})`,
                "--dialog-width": `calc(100vw - 2rem - ${SAFE_LEFT} - ${SAFE_RIGHT})`,
            }}>
            {header ?? <Head title={title} icon={icon}>
                <Button quiet aria-label={closeLabel} title={closeHint || closeLabel} onClick={onClose}>
                    <Icon name="close" />
                </Button>
            </Head>}
            {children}
        </Panel>
    );
}

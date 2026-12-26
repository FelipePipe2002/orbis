/*! Orbis — a modal plate, AGPL-3.0-or-later (see LICENSE). */
import React, { useLayoutEffect, useRef } from "react";
import { APP_HEIGHT, SAFE_BOTTOM, SAFE_TOP, SAFE_LEFT, SAFE_RIGHT } from "../../../runtime/mobileUi.js";
import { Button, Head, Icon, Panel } from "./parts.jsx";
import "./dialog.css";

// Let the browser keep keyboard focus inside a modal and restore it to the
// opener. Escape is the same as the heading's close button, never a submit.
export function Dialog({ title, icon, onClose, children, className = "", header, closeLabel = "Close panel", closeHint }) {
    const dialog = useRef(null);
    // Close while the node is still attached so focus returns to the opener.
    useLayoutEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    return (
        <Panel as="dialog" ref={dialog} engraved className={`orb-dialog ${className}`} aria-label={title}
            onCancel={event => { event.preventDefault(); onClose?.(); }}
            onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}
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

import React from "react";
import { Icon, Meta, Paper, Prose, Row } from "./parts.jsx";

// The caller passes only documents already delivered to this player.
export function Report({ report, playerCountry, open, onToggle, children }) {
    const held = report.visibleTo?.some(name => String(name).toLowerCase() === String(playerCountry).toLowerCase());
    return (
        <div className="orb-report">
            <Row onClick={onToggle} current={open} aria-expanded={open}>
                <Icon name="news" />
                <span>
                    <strong>{report.title}</strong>
                    <Meta style={{ display: "block" }}>
                        {(report.dateline || report.createdDate) && <span data-no-translate>{report.dateline || report.createdDate} · </span>}
                        <span>{report.from ? `From ${report.from} · ` : ""}
                        {report.visibleTo === null ? "published" : held ? "held by your government" : "intercepted copy"}</span>
                    </Meta>
                </span>
                <Icon name={open ? "up" : "down"} />
            </Row>
            {open && <Paper><Prose>{children}</Prose></Paper>}
        </div>
    );
}

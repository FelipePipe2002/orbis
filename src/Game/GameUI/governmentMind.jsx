/*! Open Historia — another government's mind, as far as the player knows it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What a government wants and fears, how it speaks of the player's country, what
// it will not forget, and those of its secrets that have come out
// (runtime/courts.js courtForPlayer, which never hands over one that has not).
// In a country's Diplomacy view (stats.jsx) and in Intelligence (chat.jsx).
import React from "react";
import { courtForPlayer, knownPlans } from "../../runtime/courts.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";

const FAINT = "var(--orb-muted)";
const BODY = { color: "var(--orb-text)", fontSize: "var(--orb-base)", lineHeight: 1.5, margin: "0.1rem 0 0" };
const LABEL = { color: FAINT, fontSize: "var(--orb-meta)", fontWeight: 600 };
const onDay = (date) => (date ? formatGameDateReadable(date, "D MMMM YYYY") || date : "");

// (A stance and what a leader says are kept as the middle of a sentence.)
const asSentence = (said) => said.charAt(0).toUpperCase() + said.slice(1);

const Line = ({ label, children }) => (children ? (
    <div>
    <div style={LABEL}>{label}</div>
    <p data-no-translate style={BODY}>{asSentence(String(children))}</p>
    </div>
) : null);

export const hasGovernmentMind = (world, country) => Boolean(courtForPlayer(world, country));

const Plan = ({ secret, country, onOpen }) => (
    <div style={{ background: "var(--orb-watch-bg)", border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", padding: "0.55rem 0.65rem", overflowWrap: "anywhere" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: ".5rem", flexWrap: "wrap" }}>
            <strong style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>
                {country && <span data-no-translate>{country} · </span>}<span>{secret.title}</span>
            </strong>
            {country && <button type="button" className="oh-tap-row" onClick={() => onOpen(country)}
                style={{ color: "var(--orb-text)", fontFamily: "inherit", fontSize: "var(--orb-small)", cursor: "pointer",
                    border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", padding: ".3rem .65rem", background: "var(--orb-raised)" }}>Dossier</button>}
        </div>
        <p data-no-translate style={BODY}>{secret.text}</p>
        <div style={{ color: FAINT, fontSize: "var(--orb-meta)", marginTop: "0.2rem" }}>
            <span>{secret.found}</span>{secret.knownDate ? " · " : ""}<span>{onDay(secret.knownDate)}</span>{" · "}<span>{secret.status === "running" ? "Still going on" : "It has ended"}</span>
        </div>
        {secret.outcome && <p data-no-translate style={BODY}>{onDay(secret.outcome.date)} · {secret.outcome.title}</p>}
        {secret.lastUse && <Line label="Last cited in an order">{`${onDay(secret.lastUse.date)} · ${secret.lastUse.title}`}</Line>}
    </div>
);

export const DiscoveredPlans = ({ world, onOpen }) => {
    const plans = knownPlans(world);
    if (!plans.length) return null;
    return (
        <section data-discovered-plans="" style={{ display: "grid", gap: ".5rem" }}>
            <div style={{ display: "flex", gap: ".45rem", alignItems: "baseline", color: "var(--orb-brass-bright)" }}>
                <strong>Discovered plans</strong><span style={LABEL}>{plans.length}</span>
            </div>
            {plans.map(({ country, secret }, index) => (
                <Plan key={`${country}-${secret.id || index}`} {...{ country, secret, onOpen }} />
            ))}
        </section>
    );
};

export const GovernmentMind = ({ world, country, onlySecrets = false }) => {
    const mind = courtForPlayer(world, country);
    if (!mind || (onlySecrets && !mind.secrets.length)) return null;
    const secrets = [...mind.secrets].reverse();
    return (
        <div data-government-mind={mind.name} style={{ display: "grid", gap: "0.6rem", padding: "0.6rem 0.25rem" }}>
        {!onlySecrets && (
            <>
            <Line label="What it wants">{mind.wants}</Line>
            <Line label="What it fears">{mind.fears}</Line>
            <Line label="How it speaks of you">{mind.sees}</Line>
            <Line label="On your war">{mind.stance}</Line>
            {mind.memory.length > 0 && (
                <div>
                <div style={LABEL}>What it remembers of you</div>
                <ul style={{ margin: "0.1rem 0 0", padding: 0 }}>
                {[...mind.memory].reverse().map((entry, index) => (
                    <li key={`${entry.date}-${index}`} style={{ ...BODY, listStyle: "none" }}>
                    <span data-no-translate>{entry.text}</span>{" "}
                    <span style={{ color: FAINT, fontSize: "var(--orb-meta)", whiteSpace: "nowrap" }}>{onDay(entry.date)}</span>
                    </li>
                ))}
                </ul>
                </div>
            )}
            </>
        )}
        {secrets.map((secret) => <Plan key={secret.id} secret={secret} />)}
        </div>
    );
};

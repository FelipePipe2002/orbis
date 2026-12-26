/*! Open Historia — how things stand at home © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The forces the player's government lives with (runtime/homePolitics.js): how
// much patience each has left, what it wants and what it said last; how the
// voters stand; and the next election with the result of the last. On the
// player's own Politics page (stats.jsx).
import React from "react";
import { compareGameDates, diffGameDays, formatGameDateReadable } from "../../runtime/gameDates.js";
import { governmentStanding, normalizeHome } from "../../runtime/homePolitics.js";

const FAINT = "var(--orb-muted)";
const BODY = { color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.45, margin: 0 };
const LABEL = { color: FAINT, fontSize: "var(--orb-meta)", fontWeight: 650 };
const CARD = { background: "var(--orb-sunken)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", padding: "0.55rem 0.65rem" };
const onDay = (date) => (date ? formatGameDateReadable(date, "D MMMM YYYY") || date : "");
const MOODS = [[20, "Out of patience", "var(--orb-risk)"], [40, "Close to breaking", "var(--orb-watch)"], [60, "Restless", "var(--orb-watch)"], [80, "Bears with you", "var(--orb-rare)"], [101, "Stands by you", "var(--orb-good)"]];
const moodOf = (patience) => MOODS.find(([most]) => patience < most);
const NAMES = { street: "The streets", army: "The army", opposition: "The opposition" };

const Bar = ({ value, color, label }) => (
    <div role="img" aria-label={label} style={{ background: "var(--orb-hover)", borderRadius: "var(--orb-radius-in)", height: "0.36rem", overflow: "hidden" }}>
    <div style={{ background: color, height: "100%", width: `${Math.max(2, Math.min(100, value))}%` }} />
    </div>
);

// Somebody the player has to live with: their name, how they stand to the player, and what they want.
export const StandingCard = ({ name, plain = false, note = null, mood, color, value, wants = "", because = "", children = null, ...rest }) => (
    <div {...rest} style={{ ...CARD, display: "grid", gap: "0.32rem" }}>
    <div style={{ alignItems: "baseline", display: "flex", flexWrap: "wrap", gap: "0.1rem 0.5rem", justifyContent: "space-between" }}>
    <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700 }}>
    {plain ? <span>{name}</span> : <span data-no-translate>{name}</span>}
    {note && <span style={{ ...LABEL, marginLeft: "0.4rem" }}>{note}</span>}
    </span>
    <span style={{ color, fontSize: "var(--orb-small)", fontWeight: 700 }}>{mood}</span>
    </div>
    <Bar value={value} color={color} label={mood} />
    {wants && <p style={BODY}><span style={LABEL}>Wants: </span><span data-no-translate>{wants}</span></p>}
    {because && <p data-no-translate style={{ ...BODY, color: "var(--orb-muted)" }}>{because}</p>}
    {children}
    </div>
);

const Force = ({ force }) => {
    const [, mood, color] = moodOf(force.patience);
    const own = force.name === NAMES[force.kind];
    const note = !own && force.kind === "opposition" ? "Opposition" : force.kind === "partner" ? "Governs with you" : null;
    return <StandingCard data-home-force={force.id} name={force.name} plain={own} note={note} mood={mood} color={color} value={force.patience} wants={force.wants} because={force.because} />;
};

export const hasHomeFront = (world, country) => normalizeHome(world?.home)?.country === country;

export const HomeFront = ({ world, country, gameDate = "" }) => {
    const home = normalizeHome(world?.home);
    if (!home || home.country !== country) return null;
    const { voters, seats } = governmentStanding(world, country);
    const { election, lastElection } = home;
    const ahead = election && (!gameDate || compareGameDates(election.date, gameDate) > 0) ? diffGameDays(gameDate, election.date) : null;
    // The least patient first: that is where the next trouble comes from.
    const forces = [...home.forces].sort((one, other) => one.patience - other.patience);
    return (
        <div data-home-front={country} style={{ display: "grid", gap: "0.6rem", padding: "0.6rem 0.25rem" }}>
        {(election || voters !== null) && (
            <div style={{ ...CARD, display: "grid", gap: "0.4rem" }}>
            {election && (
                <div>
                <div style={LABEL}>{election.early ? "Early election" : election.elects === "legislature" ? "Next election, for the legislature" : "Next election"}</div>
                <div style={{ color: "var(--orb-text)", fontSize: "var(--orb-base)", fontWeight: 700 }}>
                <span>{onDay(election.date)}</span>
                {ahead > 0 && ahead < 366 && <span style={{ color: ahead <= 90 ? "var(--orb-brass-bright)" : FAINT, fontSize: "var(--orb-small)", fontWeight: 650, marginLeft: "0.5rem" }}>{`in ${ahead} days`}</span>}
                </div>
                </div>
            )}
            {voters !== null && (
                <div style={{ display: "grid", gap: "0.25rem" }}>
                <div style={LABEL}>{`Voters behind the government: ${voters}%`}</div>
                <Bar value={voters} color={voters >= 50 ? "var(--orb-good)" : voters >= 35 ? "var(--orb-brass-bright)" : "var(--orb-brass-bright)"} label={`Voters behind the government: ${voters}%`} />
                {seats !== null && <div style={LABEL}>{`Seats of the government: ${seats}%`}</div>}
                </div>
            )}
            </div>
        )}
        {forces.map((force) => <Force key={force.id} force={force} />)}
        {lastElection && (
            <div style={{ ...CARD, display: "grid", gap: "0.3rem" }}>
            <div style={LABEL}>Last election</div>
            <div style={{ color: lastElection.kept ? "var(--orb-good)" : "var(--orb-brass-bright)", fontSize: "var(--orb-small)", fontWeight: 700 }}>
            <span>{lastElection.kept ? "The government held" : "The government lost"}</span>
            <span style={{ color: FAINT, fontWeight: 600, marginLeft: "0.5rem" }}>{onDay(lastElection.date)}</span>
            </div>
            {lastElection.shares.slice(0, 5).map((share) => (
                <div key={share.party} style={{ ...BODY, display: "flex", gap: "0.5rem", justifyContent: "space-between" }}>
                <span data-no-translate style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{share.party}</span>
                <span style={{ color: FAINT, flex: "0 0 auto", fontVariantNumeric: "tabular-nums" }}>{share.percent}%{share.seats === undefined ? "" : ` · ${share.seats}`}</span>
                </div>
            ))}
            </div>
        )}
        </div>
    );
};

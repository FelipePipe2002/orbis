/*! Orbis — the public record on either side of a round, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, formatGameDateReadable } from "../../runtime/gameDates.js";
import { livesAsPerson, sceneClosed } from "../../runtime/person.js";
import { documentsReadableBy, isDocumentExchange } from "../../runtime/reportDelivery.js";
import { normalizeIntercepts } from "../../runtime/spycraft.js";
import { changedRows, visibleRecord } from "./roundRows.js";

const list = value => Array.isArray(value) ? value : [];
const text = value => typeof value === "string" ? value.trim() : "";
const join = (...parts) => parts.filter(Boolean).join(" · ");
const visible = (item, country) => visibleRecord(item)
    && (!item.player || item.player === country)
    && (!item.audience?.length || list(item.audience).includes(country));

// The viewer stops at the first unrevealed event of a turn. Keep that
// boundary even if a partial bookmark names only the first unread event.
function hiddenIds(world, unseen) {
    const hidden = new Set(unseen);
    for (const turn of list(world.simulationHistory)) {
        let pending = false;
        for (const id of list(turn?.eventIds)) {
            pending ||= hidden.has(id);
            if (pending) hidden.add(id);
        }
    }
    return hidden;
}

function entries(state, unseen, diary) {
    const rows = new Map();
    const hidden = hiddenIds(state.world, unseen);
    const source = diary ? state.world.person.diary : state.events;
    for (const item of list(source)) {
        if (!visible(item, state.game.country) || !text(item.title)
            || hidden.has(item.id) || hidden.has(item.eventId) || hidden.has(item.sourceEventId)) continue;
        if (item.round > state.game.round || (item.date && state.game.gameDate && compareGameDates(item.date, state.game.gameDate) > 0)) continue;
        const date = formatGameDateReadable(item.date, "D MMM YYYY");
        // Never compare an unrevealed outcome (hangs), private impacts,
        // author notes or a model request as though they were a visible edit.
        const content = diary
            ? [item.text, item.turned, item.at?.name, item.went, item.what,
                list(item.lines).map(line => [line?.who, line?.says, line?.me])]
            : [item.description ?? item.summary ?? item.text, item.quote?.text];
        const closed = diary && sceneClosed(item);
        rows.set(item.id || JSON.stringify([item.date, item.title]), {
            label: item.title,
            value: join(date, closed && "Scene ended") || (diary ? "Diary" : "Event"),
            signature: JSON.stringify(content),
        });
    }
    return rows;
}

function formations({ world, game }) {
    const rows = new Map();
    for (const unit of list(world.units)) {
        if (!visible(unit, game.country) || unit.ownerCode !== game.country || !text(unit.name)) continue;
        const position = Number.isFinite(unit.lat) && Number.isFinite(unit.lng)
            ? unit.lat.toFixed(3) + "°, " + unit.lng.toFixed(3) + "°" : "";
        rows.set(unit.id || unit.name, {
            label: unit.name,
            value: join(text(unit.type), Number.isFinite(unit.strength) && unit.strength + "%",
                text(unit.posture) || text(unit.status), position) || "Unit",
            signature: JSON.stringify([unit.status, unit.composition, unit.note]),
        });
    }
    return rows;
}

// These maps are sparse. A missing entry means the scenario decides.
// Never invent a base owner or publish a raw region key as a place name.
function mapChanges(from, to) {
    const rows = [];
    const country = from.game.country;
    const control = owner => !owner ? "Scenario map" : owner === country ? "Your country" : "Foreign";
    for (const [key, label] of [["regionOwnershipOverrides", "Control"], ["regionSovereigntyOverrides", "Sovereignty"]]) {
        const a = from.world[key] ?? {};
        const b = to.world[key] ?? {};
        const groups = new Map();
        for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
            if (a[id] === b[id] || (a[id] !== country && b[id] !== country)) continue;
            const before = control(a[id]);
            const after = control(b[id]);
            const group = before + "/" + after;
            if (!groups.has(group)) groups.set(group, { before, after, count: 0 });
            groups.get(group).count++;
        }
        for (const { before, after, count } of groups.values()) {
            rows.push({ label: join(label, count === 1 ? "1 region" : count + " regions"), before, after });
        }
    }
    for (const [key, label] of [["flags", "Flag"], ["colors", "Color"]]) {
        const a = from[key]?.[country];
        const b = to[key]?.[country];
        if (JSON.stringify(a) !== JSON.stringify(b)) {
            rows.push({ label, before: a ? "Custom" : "Scenario map", after: b ? a ? "Changed" : "Custom" : "Scenario map" });
        }
    }
    return rows;
}

// The government's files can include sealed intercepts. Count readable
// records, including replacements at the same size, without naming a target.
function reports(state) {
    const country = state.game.country;
    const papers = documentsReadableBy(state.world.reports, country).filter(item => visible(item, country)).slice(0, 36);
    const files = Object.values(normalizeIntercepts(state.intercepts));
    const assessments = files.filter(file => file.politicalAssessment);
    // Intercepted papers already appear under Documents.
    const copies = files.flatMap(file => file.exchanges).filter(item => !isDocumentExchange(item));
    const counts = new Map();
    for (const [label, records] of [["Documents", papers], ["Intercepts", copies], ["Political assessments", assessments]]) {
        const ids = records.map(item => item.id || item.reportId).sort();
        counts.set(label, { label, value: String(records.length), signature: JSON.stringify(ids) });
    }
    return counts;
}

export function roundWorldChanges(from, to, { unseen = new Set() } = {}) {
    const result = { diary: [], events: [], map: [], units: [], reports: [] };
    const life = livesAsPerson(from.world);
    if (from.game.country !== to.game.country || life !== livesAsPerson(to.world)) return result;
    result.events = changedRows(entries(from, unseen, false), entries(to, unseen, false));
    if (life) {
        result.diary = changedRows(entries(from, unseen, true), entries(to, unseen, true));
    } else if (from.game.country && !unseen?.size) {
        result.map = mapChanges(from, to);
        result.units = changedRows(formations(from), formations(to));
        result.reports = changedRows(reports(from), reports(to));
    }
    return result;
}

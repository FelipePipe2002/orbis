/*! Orbis — rounds and the events between them, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates } from "../../runtime/gameDates.js";
import { eventRounds } from "./eventRounds.js";
import { roundPoint } from "../../runtime/roundRestore.js";
import { withApproach } from "./roundRows.js";

const list = (value) => Array.isArray(value) ? value : [];
const text = (value) => typeof value === "string" ? value.trim() : "";

// Orders are saved on arrival, but were issued at departure. A carried
// order, or an order from the cabinet, is not another player action.
const ordersOf = (orders, country) => {
    const seen = new Set();
    const words = [];
    for (const order of orders) {
        if (!order || order.overdue || order.source === "cabinet" || (order.ownerCode && order.ownerCode !== country)) continue;
        if (order.id && seen.has(order.id)) continue;
        if (order.id) seen.add(order.id);
        const line = order.kind === "chat" && order.chatStarter
            ? [order.title, order.chatStarter].filter(Boolean).join(": ")
            : text(order) || text(order.text) || text(order.rawInput) || text(order.title);
        if (line) words.push(line);
    }
    return words;
};

// Each numbered stop is a day on which the player could give orders.
// Each smaller stop is one completed skip, including skips of a few hours.
// No date bucketing: several of them can begin and end on the very same day.
export function timelineNodes({ game, history, person, actions, eventLookup, unseen, snapshots, campaignId }) {
    const current = Number(game?.round) || 1;
    const pages = new Map();
    for (const page of list(person?.diary)) {
        const n = Number(page.round) || 0;
        if (!pages.has(n)) pages.set(n, []);
        pages.get(n).push(page);
    }
    const periods = new Map();
    const dates = new Map([[current, game?.gameDate]]);
    // The world has a short rolling log. Complete restore points retain
    // the older links without loading every prior world's contents.
    const records = [...list(history)];
    const present = new Set(records.filter(entry => entry.mode !== "game-master").map(entry => entry.round));
    const points = list(snapshots).filter(point => point?.timeline && point.round < current
        && (!campaignId || point.campaignId === campaignId));
    const byRound = new Map();
    for (const point of points) {
        if (!byRound.has(point.round)) byRound.set(point.round, []);
        byRound.get(point.round).push(point);
        const round = point.round + 1;
        if (!present.has(round)) records.push({ ...point.timeline, round, fromDate: point.fromDate, toDate: point.toDate });
    }
    records.sort((a, b) => b.round - a.round);
    // An opening precedes round one. A game-master correction can add
    // events to a round without advancing the clock or issuing orders.
    for (const span of eventRounds(records, person?.diary).reverse()) {
        const saved = span.index === null ? null : records[span.index];
        const round = span.diaryRound === 0 ? 1 : span.round || Math.max(1, current - span.index);
        if (round > current) continue;
        const period = periods.get(round) ?? { round, ids: new Set(), pages: [], from: span.fromDate, to: span.toDate };
        if (saved?.mode !== "game-master") {
            if (saved) period.saved = saved;
            period.from ||= span.fromDate;
            period.to = span.toDate || period.to;
        }
        if (span.diaryRound !== null) period.pages = pages.get(span.diaryRound) ?? [];
        for (const id of list(saved?.eventIds)) period.ids.add(id);
        periods.set(round, period);
        if (round > 1 && !dates.has(round - 1)) dates.set(round - 1, period.from);
        if (!dates.get(round)) dates.set(round, period.to);
    }
    const nodes = [];
    for (const round of [...dates.keys()].sort((a, b) => a - b)) {
        const span = periods.get(round);
        if (span) {
            const world = [...span.ids].map(id => eventLookup.get(id))
                .filter(event => event && (!event.audience?.length || event.audience.includes(game?.country)));
            const firstHidden = world.findIndex(event => unseen?.has(event.id));
            const visible = firstHidden < 0 ? world : world.slice(0, firstHidden);
            const items = [
                ...span.pages.map(page => ({ page, date: page.date })),
                ...visible.map(event => ({ event, date: event.date })),
            ].sort((a, b) => compareGameDates(a.date, b.date));
            nodes.push({
                id: "events-" + round, kind: "events", round, items,
                from: dates.get(round - 1) || span.from, to: dates.get(round) || span.to,
                count: span.pages.length + world.length, unread: world.length - visible.length,
            });
        }
        const next = periods.get(round + 1);
        const snapshot = next?.saved;
        const orders = round === current ? list(actions).filter(order => !order?.status || order.status === "planned")
            : list(snapshot?.plannedActions ?? snapshot?.actions);
        const resolved = round === current || orders.length ? [] : list(actions).filter(order =>
            order?.status === "resolved" && order.resolvedRound === round + 1);
        // Older saves have only the plan copied into the resulting page.
        // An explicitly empty list means nothing was submitted by the player.
        const plans = round === current ? list(person?.plans) : Array.isArray(snapshot?.submittedPlans)
            ? snapshot.submittedPlans : list(next?.pages).filter(page => page.plan && !page.again).map(page => ({ text: page.plan }));
        nodes.push({
            id: "round-" + round, kind: "round", round, date: dates.get(round),
            restore: roundPoint(byRound.get(round), round, current, campaignId),
            actions: [...plans.map(plan => withApproach(plan, text(plan.text))).filter(Boolean), ...ordersOf([...orders, ...resolved], game?.country)],
        });
    }
    return nodes;
}

export const timelineStart = (nodes, eventId) =>
    (eventId && nodes.find(node => node.items?.some(item => item.event?.id === eventId)))
    || nodes.findLast(node => node.kind === "events") || nodes.at(-1);

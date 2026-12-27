/*! Orbis — what changes in the player's Actions panel, AGPL-3.0-or-later (see LICENSE). */
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { comingUp } from "../../runtime/comingUp.js";
import { normalizeActionEntry, normalizeProjectEntry } from "../../runtime/gameState.js";
import { partiesOf } from "../../runtime/homePolitics.js";
import { ballotOf, livesAsPerson, normalizePerson } from "../../runtime/person.js";
import { playerGoalEntryOf } from "../../runtime/playerGoal.js";
import { deriveNextMilestone, describeTimeline, isPlayerProject } from "../../runtime/projects.js";
import { WEEKDAYS } from "../../runtime/week.js";
import { changedRows, visibleRecord as visible, withApproach } from "./roundRows.js";

const list = value => Array.isArray(value) ? value : [];
const join = (...parts) => parts.filter(Boolean).join(" · ");
const date = value => formatGameDateReadable(value) || "";
const priority = { high: "High priority", normal: "Normal priority", low: "Low priority" };
const verification = { doubted: "Doubtful", confirmed: "Confirmed", refuted: "Fabricated" };

// A plan can contain a direction to the storyteller in braces. The player
// should still see that a plan goes away even if it was all direction.
const words = text => {
    let result = "", depth = 0;
    for (const char of text) {
        if (char === "{") depth++;
        else if (char === "}" && depth) depth--;
        else if (!depth) result += char;
    }
    return result.replace(/\s+/g, " ").trim() || "Private instructions";
};

// Match by stable identity, but keep the queue position in the displayed
// value. Reordering two plans can change how the next turn plays out.
function personal({ game, world }, rows) {
    const raw = world.person;
    // Normalise only the collections on the panel. This also skips walking
    // the whole diary and the player's contacts again for each round.
    const person = normalizePerson({
        name: raw.name, ready: raw.ready, plans: list(raw.plans).filter(visible),
        week: { hours: list(raw.week?.hours).filter(visible) },
        agreed: list(raw.agreed).filter(visible), pursuits: list(raw.pursuits).filter(visible), vote: raw.vote,
        threads: list(raw.threads).filter(visible), asks: list(raw.asks).filter(visible),
    });
    if (!person?.ready) return;
    const ballot = ballotOf(world, game.country, game.gameDate);
    if (ballot && person.vote?.date === ballot && person.vote.party && partiesOf(world, game.country).length > 1) {
        rows.plans.set("ballot", { label: "Your vote", value: date(ballot), signature: person.vote.party });
    }
    person.plans.forEach((plan, i) => {
        rows.plans.set("plan/" + plan.id, { label: "Plan", value: (i + 1) + ". " + withApproach(plan, words(plan.text)), signature: plan.text });
    });
    // Only arrangements made in conversation are shown in Under way.
    // Other hours, their notes and the rest of the timetable are private.
    for (const hour of person.week?.hours ?? []) {
        if (!hour.meeting || !hour.with || !hour.days.length) continue;
        rows.meetings.set("week/" + hour.id, {
            label: words(hour.meeting),
            value: join(hour.days.map(day => WEEKDAYS[day]).join(", "), hour.part,
                words(hour.with), hour.others && words(hour.others), hour.where && words(hour.where), hour.what !== hour.meeting && words(hour.what)),
        });
    }
    for (const one of person.agreed) {
        rows.meetings.set("agreed/" + one.id, {
            label: "Agreed",
            value: join(words(one.text), words(one.who), date(one.day), one.broken && "Not keeping"),
        });
    }
    for (const one of person.pursuits) {
        rows.goals.set(one.id, { label: "Under way", value: join(words(one.text), one.so && words(one.so)) });
    }
    for (const one of comingUp(person, { date: game.gameDate })) {
        if (one.kind === "agreed") continue;
        const waiting = one.kind === "asked";
        rows.goals.set(one.kind + "/" + one.id, {
            label: waiting ? "Waiting for a reply" : "Open",
            value: join(one.who, !waiting && words(one.what), date(one.day), one.planned && "Planned") || "Open",
            signature: waiting ? one.what : one.so,
        });
    }
}

function projectValue(project) {
    const next = deriveNextMilestone(project);
    return join(project.kind === "operation" && "Operation", project.status,
        !project.ongoing && project.progress + "%", priority[project.priority], verification[project.verification],
        project.secrecy !== "public" && project.secrecy, describeTimeline(project, "", date),
        next?.title && words(next.title), date(next?.date), next?.repeat, next?.completedCount && next.completedCount + "×",
        project.summary && words(project.summary), project.lastUpdate && words(project.lastUpdate), project.tags.map(words).join(", "));
}

export function* playerOrders(actions, country) {
    if (!country) return;
    for (const [index, raw] of list(actions).entries()) {
        if (!visible(raw)) continue;
        const order = normalizeActionEntry(raw);
        if (!order || order.status !== "planned" || order.source === "cabinet"
            || (order.ownerCode && order.ownerCode !== country)) continue;
        yield { raw, order, index };
    }
}

function government({ game, world, actions }, rows) {
    if (!game.country) return;
    for (const { raw, order } of playerOrders(actions, game.country)) {
        const number = rows.orders.size + 1;
        const move = order.unitRevert || order.source === "order";
        // Even the title of a diplomatic order can be the start of a
        // private message. Count its place in the queue without quoting it.
        const message = order.kind === "chat";
        const title = raw.title && order.title !== order.text && !order.title.endsWith("...") ? words(order.title) : "";
        rows.orders.set(raw.id || number, {
            label: move ? "Movement order" : "Order",
            value: number + ". " + (message ? "Diplomatic message" : join(title, words(order.text))),
            signature: message ? JSON.stringify([order.title, order.text, order.chatStarter]) : order.text,
        });
    }
    const playerGoals = Object.fromEntries(Object.entries(world.playerGoals ?? {}).filter(([, entry]) => visible(entry)));
    const goal = playerGoalEntryOf({ playerGoals }, game.country);
    if (goal) {
        const reading = goal.progress;
        rows.goals.set("goal", {
            label: "Goal", value: join(words(goal.text), reading && reading.progress + "%", reading?.summary && words(reading.summary)),
        });
        for (const [label, lines] of [["Reached", reading?.achieved], ["In the way", reading?.obstacles], ["Next steps", reading?.nextSteps]]) {
            if (lines?.length) rows.goals.set(label, { label, value: lines.map(words).join(" · ") });
        }
    }
    for (const raw of list(world.projects)) {
        if (!visible(raw)) continue;
        const project = normalizeProjectEntry(raw);
        if (!project || !isPlayerProject(project, game.country)) continue;
        rows.projects.set(raw.id || project.name, { label: words(project.name), value: projectValue(project) });
    }
}

function visibleActions(state) {
    const rows = { plans: new Map(), meetings: new Map(), goals: new Map(), orders: new Map(), projects: new Map() };
    if (livesAsPerson(state.world)) personal(state, rows);
    else government(state, rows);
    return rows;
}

// Both callers give the states in reading order. During a reveal, a
// removed order or a newly active project could give away the outcome.
export function roundActionChanges(from, to, unseen) {
    if (unseen?.size || from.game.country !== to.game.country || livesAsPerson(from.world) !== livesAsPerson(to.world)) {
        return { plans: [], meetings: [], goals: [], orders: [], projects: [] };
    }
    const left = visibleActions(from);
    const right = visibleActions(to);
    return Object.fromEntries(Object.keys(left).map(key => [key, changedRows(left[key], right[key])]));
}

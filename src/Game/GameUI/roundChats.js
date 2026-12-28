/*! Orbis — visible conversations before and after a return, AGPL-3.0-or-later (see LICENSE). */
import { advisorContacts, advisorMessagesFor, CHIEF_ADVISOR_THREAD, chiefAdvisorProfile } from "../../runtime/advisorThreads.js";
import { institutionsForPolity } from "../../runtime/institutions.js";
import { normalizePerson } from "../../runtime/person.js";
import { translateNow } from "../../runtime/translator.js";
import { withoutUnseenChats, withoutUnseenMessages } from "../../runtime/unseenEvents.js";
import { visibleRecord } from "./roundRows.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => String(value ?? "").trim().toLowerCase();

function threads(state, unseen) {
    const result = new Map();
    const life = state?.world?.person;
    const contacts = people => list(people).filter(visibleRecord).map(one => ({
        ...one, talk: withoutUnseenMessages(list(one.talk).filter(visibleRecord), unseen),
    }));
    const person = life && normalizePerson({ name: life.name, people: contacts(life.people), archive: contacts(life.archive) });
    if (person) {
        // LifeChat offers both lists together. A friend moving to the archive
        // does not erase a conversation. Government desks are off limits here.
        for (const one of [...person.people, ...list(person.archive)]) {
            result.set("talk-" + fold(one.name), { label: one.name, messages: one.talk, pinned: one.pinned });
        }
        return result;
    }

    const player = fold(state?.game?.country);
    let councils;
    for (const chat of withoutUnseenChats(list(state?.chat), unseen)) {
        if (!visibleRecord(chat) || chat.status === "closed" || (chat.player && fold(chat.player) !== player)) continue;
        const countries = list(chat.countries);
        // A government can see a council only as a member. A hearing in
        // ordinary Diplomacy is separate and can precede membership.
        if (chat.institutionId && !(chat.lifecycleInstitutionId && chat.lifecycleCaseIds?.length)) {
            councils ??= new Set(institutionsForPolity(state?.world, state?.game?.country)
                .map(({ institution }) => institution.id));
            if (!councils.has(chat.institutionId)) continue;
        } else if (!countries.length) continue;
        const names = countries.filter(country => !player || ![country?.name, country?.code, country].some(id => fold(id) === player))
            .map(country => typeof country === "string" ? country : country?.name).filter(Boolean);
        const label = chat.title || names.join(", ") || "Chat";
        const messages = list(chat.messages).filter(visibleRecord);
        if (!messages.length && chat.messages?.length) continue;
        result.set("chat-" + (chat.id ?? label), { label, messages });
    }

    const reports = new Set(list(state?.world?.reports).map(report => String(report?.id)));
    const desk = list(state?.advisor).filter(entry => visibleRecord(entry) && (!entry.player || fold(entry.player) === player));
    const chief = { id: CHIEF_ADVISOR_THREAD, name: chiefAdvisorProfile(desk)?.name || "Advisor" };
    for (const contact of [chief, ...advisorContacts(desk)]) {
        const messages = withoutUnseenMessages(advisorMessagesFor(desk, contact.id), unseen)
            .filter(line => line.role !== "notice" || reports.has(String(line.reportId)));
        result.set("advisor-" + contact.id, { label: contact.name, messages });
    }
    return result;
}

// Compare occurrences, not lengths: older lines can fall off a full talk as
// new ones arrive, and the same person can say the same words twice in a day.
// Never include the text, private summaries or contact details in the result.
const messageKey = line => typeof line === "string" ? line : JSON.stringify([
    line?.id, line?.role, line?.speaker, line?.me, line?.time ?? line?.date, line?.text, line?.reportId,
]);
function commonMessages(before, after) {
    const counts = new Map();
    for (const line of before) {
        const key = messageKey(line);
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    let common = 0;
    for (const line of after) {
        const key = messageKey(line);
        const count = counts.get(key);
        if (count) {
            counts.set(key, count - 1);
            common++;
        }
    }
    return common;
}

const size = thread => !thread ? "No chat" : thread.messages.length === 1 ? "1 message" : `${thread.messages.length} messages`;

export function roundChatChanges(fromState, toState, unseen = new Set(), direction = "return") {
    const before = threads(fromState, unseen);
    const after = threads(toState, unseen);
    const rows = [];
    for (const id of new Set([...before.keys(), ...after.keys()])) {
        const from = before.get(id);
        const to = after.get(id);
        const common = commonMessages(from?.messages ?? [], to?.messages ?? []);
        const removed = (from?.messages.length ?? 0) - common;
        const added = (to?.messages.length ?? 0) - common;
        // An empty diplomatic channel can itself be lost. An acquaintance
        // with whom the player has never spoken is not a lost conversation.
        const renamed = from && to && from.label !== to.label;
        const pinChanged = Boolean(from?.pinned) !== Boolean(to?.pinned);
        if (!removed && !added && !renamed && !pinChanged && (!id.startsWith("chat-") || (from && to))) continue;
        const status = thread => pinChanged && thread
            ? size(thread) + " · " + translateNow(thread.pinned ? "Pinned" : "Not pinned")
            : size(thread);
        rows.push({
            label: from?.label || to?.label,
            before: status(from),
            after: [
                renamed && to.label,
                status(to),
                removed && `${removed} removed`,
                added && (direction === "forward" ? `${added} added` : `${added} restored`),
            ].filter(Boolean).join(" · "),
        });
    }
    return rows;
}

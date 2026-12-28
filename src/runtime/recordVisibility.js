/*! Orbis — public and private records of a life, AGPL-3.0-or-later (see LICENSE). */
// Retain a single flag through the runtime's save and load normalization.
// Private entries still exist for the simulation, outside any player's view.
export const visibleRecord = item => item && !item.hidden && !item.secret && !item.private
    && item.visible !== false && item.revealed !== false && !item.unrevealed;
export const privacyOf = item => item && !visibleRecord(item) ? { private: true } : {};

// A named audience means a report is scoped, even if the player can read
// it. An empty audience is public, an empty document distribution is not.
export const publicRecord = item => item && typeof item === "object" && !Array.isArray(item)
    && visibleRecord(item) && !item.classified && !item.covert && item.visibleTo == null
    && (item.audience == null || (Array.isArray(item.audience) && !item.audience.length))
    && (item.visibility == null || item.visibility === "public")
    && (item.secrecy == null || ["open", "public"].includes(item.secrecy));

// Older accounts can mix a public result with a labelled internal note.
// Strip that section *before* shortening a quote. Only an explicit public
// section reopens it. Ordinary prose such as "private firms" stays intact.
const WITHHELD = /(?:\[(?:private|confidential|classified|internal|restricted|secret)\]|\b(?:private|confidential|classified|internal|restricted|secret|not for publication)(?:[ \t]+[\p{L}-]+){0,4}[ \t]*:)([\s\S]*?)(?=\[(?:public|declassified)\]|\b(?:public|declassified|released for publication)[ \t]*:|$)/giu;
export const publicText = (value, onWithheld) => String(value ?? "").replace(WITHHELD, (_, note) => {
    onWithheld?.(note);
    return "";
}).trim();

export const publicReports = events => events.filter(publicRecord).flatMap(event => {
    const title = publicText(event.title), description = publicText(event.description);
    if (!title || (event.description && !description)) return [];
    return [title === event.title && description === event.description ? event : { ...event, title, description }];
});

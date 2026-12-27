/*! Orbis — what the player knows they own or may do, AGPL-3.0-or-later (see LICENSE). */
import { visibleRecord } from "./roundRows.js";
import { abilityList } from "../../runtime/skills.js";
import { translateNow } from "../../runtime/translator.js";

// The same public values feed Myself and the round comparison. A loan does
// not transfer title. Never display the narrator's notes or a private fact.
export function lifeProperty(person) {
    const owned = new Set(), allowed = new Set();
    if (person?.name && person.ready) {
        for (const fact of person.facts ?? []) {
            if (!visibleRecord(fact) || !fact.of) continue;
            if (fact.kind === "owner" && fact.by === person.name) owned.add(fact.of);
            if (fact.kind === "permission" && !fact.revoked && fact.to === person.name && fact.by && fact.by !== person.name) {
                allowed.add(fact.by + " · " + fact.of);
            }
        }
    }
    return [
        { label: "What you own", items: [...owned] },
        { label: "Permission from", items: [...allowed] },
        { label: "What you can do", items: person?.ready ? abilityList(person.skills, translateNow).map(one => one.skill + " · " + one.title) : [] },
    ].filter(group => group.items.length);
}

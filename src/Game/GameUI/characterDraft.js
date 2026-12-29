/*! Orbis — reviewing new character fields before saving, AGPL-3.0-or-later (see LICENSE). */
import { fieldActive, fieldValue, MAX_FIELDS, sheetValues } from "../../runtime/lifeProfile.js";

// A suggestion is always a new personal field. The model cannot declare a
// preset, change a scripted result, or supply a condition or saved identity.
export function addFields(draft, suggestions = [{}]) {
    const room = Math.max(0, MAX_FIELDS - draft.fields.length);
    const additions = suggestions.slice(0, room).map(item => {
        const type = item.type === "number" ? "number" : "text";
        const dynamic = item.dynamic === true;
        const additive = dynamic && type === "number" && item.additive === true;
        return {
            key: item.key ?? "", type, custom: true, dynamic, additive,
            value: fieldValue({ type, dynamic, additive }, item.value) || (additive ? "0" : ""),
            asks: item.asks ?? "", added: true,
        };
    });
    return { ...draft, fields: [...draft.fields, ...additions] };
}

export function changeField(draft, index, patch) {
    const fields = draft.fields.map((field, i) => {
        if (i !== index || field.locked) return field;
        if (!patch) return field.custom ? null : field;
        if (!field.custom) return { ...field, value: patch.value ?? field.value };
        const next = { ...field, ...patch, key: field.added ? patch.key ?? field.key : field.key };
        if (!next.dynamic || next.type !== "number") next.additive = false;
        if (next.type !== field.type) next.value = fieldValue(next, next.value);
        if (next.additive && !next.value) next.value = "0";
        return next;
    }).filter(Boolean);
    return { ...draft, fields };
}

export function visibleFields(fields) {
    const values = sheetValues(fields);
    return fields.flatMap((field, index) => fieldActive(field, fields, values) ? [{ field, index }] : []);
}

export const characterValues = draft => ({
    ...draft, fields: draft.fields.map(({ added: _added, ...field }) => field),
});

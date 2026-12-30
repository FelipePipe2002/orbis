/*! Orbis — scenario editor controls, AGPL-3.0-or-later (see LICENSE). */
export function Field({ label, field, value, set, area, ...props }) {
    const Input = area ? "textarea" : "input";
    return <label className="oh-author-field">
        <span>{label}</span>
        <Input data-life-field={field} value={value ?? ""} onChange={event => set(event.target.value)} {...props} />
    </label>;
}

export function Choose({ label, field, value, set, children, ...props }) {
    return <label className="oh-author-field">
        <span>{label}</span>
        <select data-life-field={field} value={value ?? ""} onChange={event => set(event.target.value)} {...props}>
            {children}
        </select>
    </label>;
}

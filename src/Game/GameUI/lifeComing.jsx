/*! Open Historia — what a person must not forget © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "I forgot about Oliver's meet at dawn, because I played it a few days later: how can I know about it?" (a player, 2026-12-27). What is
// agreed, open or asked, with its day and who waits (runtime/comingUp.js), in three places: under Actions, where one writes what to do; in
// the Timeline, before the days pass in which it falls; and after the last page of the days. A press puts it into the box of the plans, to
// be changed or kept.
import { Button, Label, Meta, Section } from "./orbis/parts.jsx";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { asPlan, comingUp, dayInWords, forgotten, weekdayName } from "../../runtime/comingUp.js";
import { Words, openLife } from "./life.jsx";
import "./lifeComing.css";

const SOON_DAYS = 1;
const When = ({ one }) => {
    if (!one.day) return <span className="coming-when">No day named</span>;
    const date = formatGameDateReadable(one.day, "D MMMM") || one.day;
    return (
        <span className="coming-when" data-soon={one.left <= SOON_DAYS || undefined}>
            <b>{one.left < 0 ? "Was due" : one.left === 0 ? "Today" : one.left === 1 ? "Tomorrow" : weekdayName(one.day)}</b>{" "}<span data-no-translate>{date}</span>
        </span>
    );
};
const planIt = (one) => openLife("actions", { draft: asPlan(one, one.day ? dayInWords(one.day) : "") });

export const ComingList = ({ items, disabled = false }) => (
    <ul className="coming-list">
        {items.map((one) => (
            <li key={`${one.kind}-${one.id}`} data-life-coming={one.kind}>
                <When one={one} />
                <div className="coming-what">
                    <p data-no-translate><Words text={one.what} /></p>
                    {one.who && <Meta data-no-translate>{one.who}</Meta>}
                </div>
                {one.kind === "asked" ? <Button data-guide-control="life-answer" quiet disabled={disabled} onClick={() => openLife("chat", { who: one.who })}>Answer</Button>
                    : one.planned ? <Meta className="coming-kept">{one.kind === "agreed" ? "You will be there" : "Planned"}</Meta>
                        : <Button data-guide-control="life-plan-reminder" quiet disabled={disabled} onClick={() => planIt(one)}>Plan it</Button>}
            </li>
        ))}
    </ul>
);

// What is open just now: the first `most` of it, and the rest at a press. `within`: only what falls into so many days.
export const DoNotForget = ({ person, date, most = 4, within = 0, asked = true, disabled = false, onAll = null }) => {
    const all = comingUp(person, { date }).filter((one) => (asked || one.kind !== "asked") && (!within || (one.left !== null && one.left <= within)));
    if (!all.length) return null;
    return (
        <Section className="coming" data-life-do-not-forget={all.length}>
            <Label>Do not forget</Label>
            <ComingList items={all.slice(0, most)} disabled={disabled} />
            {onAll && all.length > most && <Button data-guide-control="life-all-reminders" quiet onClick={onAll}><span>Show everything that is open</span>{" "}<span data-no-translate>({all.length})</span></Button>}
        </Section>
    );
};

const BEFORE_MOST = 2;
// Before time passes: what falls into the days that are about to, and is not planned. (`days`: how many.)
export const BeforeThen = ({ person, date, days }) => {
    const all = Number.isFinite(days) && days > 0 ? forgotten(person, { date, days }) : [];
    if (!all.length) return null;
    return (
        <Section className="coming coming-before" role="status" data-life-before={all.length}>
            <Label>Not planned yet</Label>
            <Meta as="p">This falls into the days you are about to let pass. If you do nothing about it, they will show what comes of that.</Meta>
            <ComingList items={all.slice(0, BEFORE_MOST)} />
            {all.length > BEFORE_MOST && <Button data-guide-control="life-review-reminders" quiet onClick={() => openLife("actions")}><span>Show everything that is open</span>{" "}<span data-no-translate>({all.length})</span></Button>}
        </Section>
    );
};

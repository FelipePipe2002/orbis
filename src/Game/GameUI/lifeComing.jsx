/*! Open Historia — what a person must not forget © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "I forgot about Oliver's meet at dawn, because I played it a few days later: how can I know about it?" (a player, 2026-12-27). What is
// agreed, open or asked, with its day and who waits (runtime/comingUp.js), in three places: under Actions, where one writes what to do; in
// the Timeline, before the days pass in which it falls; and after the last page of the days. A press puts it into the box of the plans, to
// be changed or kept.
import { useMemo } from "react";
import { Button, Label, Meta, Section } from "./orbis/parts.jsx";
import { createCalendarLabels } from "../../runtime/localDates.js";
import { useInterfaceLanguage } from "../../runtime/useScenarioLanguagePack.js";
import { weekdayAt } from "../../runtime/week.js";
import { asPlan, comingUp, dayInWords } from "../../runtime/comingUp.js";
import { Words, openLife } from "./life.jsx";
import "./lifeComing.css";

const SOON_DAYS = 1;
export const useLifeCalendar = () => {
    const code = useInterfaceLanguage();
    return useMemo(() => createCalendarLabels(code), [code]);
};
const When = ({ one, calendar }) => {
    if (one.pastDue) return <span className="coming-when">
        <b>Was due</b>{" "}<span data-no-translate>{calendar.date(one.pastDue, "D MMMM YYYY")}</span>
    </span>;
    if (!one.day) return <span className="coming-when">No day named</span>;
    const relative = one.left < 0 ? "Was due" : one.left === 0 ? "Today" : one.left === 1 ? "Tomorrow" : "";
    return (
        <span className="coming-when" data-soon={one.left <= SOON_DAYS || undefined}>
            {relative ? <b>{relative}</b> : <b data-no-translate>{calendar.weekday(weekdayAt(one.day))}</b>}{" "}
            <span data-no-translate>{calendar.date(one.day)}</span>
        </span>
    );
};
const planIt = (one) => openLife("actions", { draft: asPlan(one, one.day ? dayInWords(one.day) : "") });

export const ComingList = ({ items, disabled = false }) => {
    const calendar = useLifeCalendar();
    return <ul className="coming-list">
        {items.map((one) => (
            <li key={`${one.kind}-${one.id}`} data-life-coming={one.kind}>
                <When one={one} calendar={calendar} />
                <div className="coming-what">
                    <p data-no-translate><Words text={one.what} /></p>
                    {one.who && <Meta data-no-translate>{one.who}</Meta>}
                </div>
                {one.kind === "weekly" ? <Meta className="coming-kept">{one.part}</Meta>
                    : one.kind === "asked" ? <Button data-guide-control="life-answer" quiet disabled={disabled} onClick={() => openLife("chat", { who: one.who })}>Answer</Button>
                    : one.planned ? <Meta className="coming-kept">{one.kind === "agreed" ? "You will be there" : "Planned"}</Meta>
                        : <Button data-guide-control="life-plan-reminder" quiet disabled={disabled || one.planListFull} onClick={() => planIt(one)}>Plan it</Button>}
            </li>
        ))}
    </ul>;
};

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

export const BeforeThen = ({ late, due }) => {
    const count = late.length + due.length;
    if (!count) return null;
    return (
        <Section className="coming coming-before" role="status" data-life-before={count}>
            {late.length > 0 && <><Label>Overdue</Label><ComingList items={late} /></>}
            {due.length > 0 && <><Label>Not planned yet</Label><ComingList items={due} /></>}
            {count > 2 && <Button data-guide-control="life-review-reminders" quiet onClick={() => openLife("actions", { tab: "going" })}>Show everything that is open</Button>}
        </Section>
    );
};

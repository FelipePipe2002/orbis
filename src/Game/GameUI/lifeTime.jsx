/*! Open Historia — time, for somebody living in it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What the Timeline (time.jsx TimelineSkipPanel) says to a person beside what it says to a government: the hour it is, and what they
// have set out to do in the days they are about to let pass. "The part of let time pass I think it should go in Timeline" (a player,
// 2026-12-24): it was among the plans.
import { Button, Label, Meta, Section } from "./orbis/parts.jsx";
import { partAfter, partNow } from "../../runtime/lifeClock.js";
import { Words, openLife } from "./life.jsx";
import { usePlanDraft } from "./planDraft.js";
import { BeforeThen, ComingList } from "./lifeComing.jsx";
import { planForTurn } from "./turnPreview.js";
import { withApproach } from "./roundRows.js";

export const PART_TOLD = Object.freeze({ morning: "in the morning", midday: "around midday", afternoon: "in the afternoon", evening: "in the evening", night: "at night" });
export const partTold = (person) => PART_TOLD[partNow(person)];
// Some hours on: { days: how many dates further, told }.
export const hoursOn = (person) => { const { part, nextDay } = partAfter(person); return { days: nextDay ? 1 : 0, told: PART_TOLD[part] }; };

export const SetOut = ({ person }) => {
    const draft = usePlanDraft().trim();
    const plans = person?.plans ?? [];
    const included = !!planForTurn(person, draft);
    return (
        <Section className="time-plans" data-life-set-out={plans.length + Number(included)}>
        <Label>What you set out to do</Label>
        {plans.length > 0 && <ul data-no-translate>{plans.map(plan => <li key={plan.id}>{withApproach(plan, plan.text)}</li>)}</ul>}
        {!plans.length && !draft && <Meta>Nothing yet. The days will bring what they bring.</Meta>}
        {draft && <div className="time-draft" data-included={included}>
            <strong>{included ? "Draft included in this turn" : "Draft stays here. Your plan list is full."}</strong>
            <p data-no-translate>{draft}</p>
        </div>}
        <Button data-guide-control="life-adjust-plans" quiet onClick={() => openLife("actions")}>{plans.length || draft ? "Change it" : "Write what you do"}</Button>
        </Section>
    );
};

export const Schedule = ({ preview, automatic }) => {
    const { meetings, limited, late, due, pursuits } = preview;
    return <>
        {automatic && <Meta>The next four weeks are shown. Time may stop sooner.</Meta>}
        {meetings.length > 0 && <Section className="coming" data-time-meetings={meetings.length}>
            <Label>Scheduled meetings</Label>
            {limited && <Meta>Weekly dates are shown for the first year.</Meta>}
            <ComingList items={meetings.slice(0, 3)} />
            {meetings.length > 3 && <details>
                <summary>More meetings <span data-no-translate>({meetings.length - 3})</span></summary>
                <ComingList items={meetings.slice(3)} />
            </details>}
        </Section>}
        {pursuits.length > 0 && <Section className="time-plans">
            <Label>Under way</Label>
            <ul data-no-translate>{pursuits.map(one => <li key={one.id}><Words text={one.text} /></li>)}</ul>
        </Section>}
        <BeforeThen late={late} due={due} />
    </>;
};

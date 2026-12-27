/*! Open Historia — time, for somebody living in it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What the Timeline (time.jsx TimelineSkipPanel) says to a person beside what it says to a government: the hour it is, and what they
// have set out to do in the days they are about to let pass. "The part of let time pass I think it should go in Timeline" (a player,
// 2026-12-24): it was among the plans.
import { Button, Label, Meta, Section } from "./orbis/parts.jsx";
import { partAfter, partNow } from "../../runtime/lifeClock.js";
import { Words, openLife } from "./life.jsx";
import { usePlanDraft } from "./planDraft.js";

export const PART_TOLD = Object.freeze({ morning: "in the morning", midday: "around midday", afternoon: "in the afternoon", evening: "in the evening", night: "at night" });
export const partTold = (person) => PART_TOLD[partNow(person)];
// Some hours on: { days: how many dates further, told }.
export const hoursOn = (person) => { const { part, nextDay } = partAfter(person); return { days: nextDay ? 1 : 0, told: PART_TOLD[part] }; };

export const SetOut = ({ person }) => {
    const draft = usePlanDraft().trim();
    const plans = [...(person?.plans ?? []).map((plan) => plan.text), ...(draft ? [draft] : [])];
    return (
        <Section className="time-plans" data-life-set-out={plans.length}>
        <Label>What you set out to do</Label>
        {plans.length > 0
            ? <ul data-no-translate>{plans.map((text, index) => <li key={person?.plans?.[index]?.id ?? "draft"}><Words text={text} /></li>)}</ul>
            : <Meta>Nothing yet. The days will bring what they bring.</Meta>}
        <Button data-guide-control="life-adjust-plans" quiet onClick={() => openLife("actions")}>{plans.length ? "Change it" : "Write what you do"}</Button>
        </Section>
    );
};

/*! Open Historia — who one is, in the country panel © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "Myself", beside "My country" (countryPanel.jsx): the same head, tabs, cards
// and ledgers as the country's (stats.jsx, homeFront.jsx, countryDossier.css),
// about a person. What others are good at is not shown: one does not see it.
import { Button, Figure, Icon, Paper, Prose } from "./orbis/parts.jsx";
import { useMemo, useState } from "react";
import { confirmSheetResult, sheetResults } from "../../runtime/sheetResults.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { isActiveFeatureEnabled, useFollowersEnabled } from "../../runtime/gameFeatures.js";
import { fameOf } from "../../runtime/fame.js";
import { compareGameDates, formatGameDateReadable } from "../../runtime/gameDates.js";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { visibleRecord } from "../../runtime/recordVisibility.js";
import { STORY_STYLES, styleOf } from "../../runtime/storyStyle.js";
import { isFar, isLost } from "../../runtime/lifeWorld.js";
import { forLife, hasLived, healthWord, moneyText, moodWord, sharedNews, whatTheyAre } from "../../runtime/person.js";
import { hasSkills, normalizeSkills } from "../../runtime/skills.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { FIND_PERSON } from "../Map/PersonMarker.jsx";
import { locationOf, schooling, startingItems, stillUnknown } from "./dossierData.js";
import { StandingCard } from "./homeFront.jsx";
import { Face, HEALTH_TOLD, MOOD_TOLD, changePerson, feelingColor, feelingTold, openLife, selectDate, selectLife, selectStory, useGifts, useLife } from "./life.jsx";
import { KeptRules } from "./keptRules.jsx";
import { LifeLore } from "./lifeLore.jsx";
import { LifeProgress } from "./lifeProgress.jsx";
import { abilities, possessions } from "./lifeProperty.js";
import { LifeRewrite, useLifeWriting } from "./lifeRewrite.jsx";
import { openRostraProfile } from "./rostraOpen.js";
import { RANK_TOLD } from "./rostraProfile.jsx";
import { SkillEditor, SkillList, StudyRecord, editedSkills } from "./skills.jsx";
import { Bar, cardStyle } from "./statParts.jsx";
import { EconomyCard, statsSubtabStyle } from "./stats.jsx";
import "./lifeChoices.css";
import "./lifeDossier.css";

const TABS = Object.freeze([
    ["life", "Overview"], ["attributes", "Attributes"], ["skills", "Skills"], ["people", "People"],
    ["money", "Inventory"], ["knowledge", "Knowledge"], ["background", "Backstory"], ["rules", "Rules"],
]);
const indexColor = (value) => (value < 25 ? "var(--orb-risk)" : value < 45 ? "var(--orb-watch)" : value < 65 ? "var(--orb-watch)" : "var(--orb-good)");
const textStyle = { color: "var(--orb-text)", fontSize: "var(--orb-base)", lineHeight: 1.5, margin: 0 };
const linkStyle = { background: "none", border: "none", color: "var(--orb-brass-lit)", cursor: "pointer", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 650, padding: "0.2rem 0", textAlign: "start" };

const Section = ({ title, children, ...rest }) => <section className="oh-country-ledger-section" {...rest}><div className="oh-country-ledger-header">{title}</div>{children}</section>;
const Link = ({ children, ...rest }) => <button type="button" className="oh-tap-row" style={linkStyle} {...rest}>{children}</button>;

const Gauge = ({ label, word, value }) => (
    <div>
        <div><strong>{label}</strong><Figure data-no-translate>{Math.round(value)}/100</Figure></div>
        <Bar value={value} color={indexColor(value)} />
        <span>{word}</span>
    </div>
);

// What they are good at: the player's to set until days have passed with it, and to practise from then on.
const Skills = ({ person, life, date, attributes, disabled }) => {
    const [draft, setDraft] = useState(null);
    const [error, setError] = useState("");
    const save = async (change) => {
        setError("");
        try { await changePerson((now) => ({ ...now, skills: normalizeSkills(change(now.skills ?? [])) })); return true; } catch (failure) {
            console.warn("[life] the skills could not be saved.", failure);
            setError("That could not be saved. Try again.");
            return false;
        }
    };
    const settle = async () => {
        const chosen = editedSkills(draft);
        if (await save(now => {
            const skills = normalizeSkills(now);
            // A player may have changed practice under Attributes while editing.
            const practice = new Map(skills.filter(visibleRecord).map(skill => [skill.name, skill.practice]));
            return [...skills.filter(one => one.private), ...chosen.map(skill => ({ ...skill, practice: practice.get(skill.name) })),
                ...skills.filter(one => !one.private && one.general && !chosen.some(other => other.name === one.name))];
        })) setDraft(null);
    };
    const study = !attributes && <StudyRecord person={person} date={date} />;
    if (!hasSkills(person.skills)) return <>{study}<p role="status" style={{ ...textStyle, marginTop: "1rem" }}>Finding out what you are good at…</p></>;
    return (
        <div data-life-skills="">
        {draft && person.skillsOpen ? (
            <div style={{ marginTop: "1rem" }}>
            <SkillEditor life skills={draft} disabled={disabled} onChange={setDraft} />
            <div style={{ display: "flex", gap: "1rem", marginTop: "0.8rem" }}><button data-guide-control="life-save-skills" type="button" className="oh-tap-row oh-life-main" disabled={disabled} onClick={settle}>Keep these</button><Link data-guide-control="life-cancel-skills" onClick={() => setDraft(null)}>Cancel</Link></div>
            </div>
        ) : (
            <>
            <div className="life-guidance">
                <p>Scores show what you can do now. Talent affects how quickly and how far you can improve. Select a row to set your practice.</p>
                {!attributes && person.skillsOpen && <Link data-guide-control="life-edit-skills" disabled={disabled} onClick={() => setDraft(person.skills.map((one) => ({ ...one, set: true, ...(one.general ? {} : { custom: true }) })))}>Edit starting skills before time passes</Link>}
            </div>
            {study}
            <SkillList attributes={attributes} subjects={life?.subjects} starts={schooling(person, life, date).starts}
                skills={person.skills} disabled={disabled}
                onPractice={(name, practice) => save((now) => now.map((one) => (one.name === name ? { ...one, practice } : practice === "all" && one.practice === "all" ? { ...one, practice: "" } : one)))}
                onLearn={(name) => save((now) => [...now, { name, value: 0, practice: "some" }])} />
            </>
        )}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </div>
    );
};

// How far what goes on in the country and the world reaches (runtime/person.js times).
const TIME_TOLD = Object.freeze({ 1: "People talk of it", 2: "It has changed your days", 3: "Life is upside down" });
const TIME_COLOR = Object.freeze({ 1: "var(--orb-muted)", 2: "var(--orb-watch)", 3: "var(--orb-risk)" });
// (What a scenario shows beside health and mood, runtime/lifeWorld.js gauges, in the words of its own.)
const GAUGE_TOLD = [[20, "Very low"], [40, "Low"], [60, "Moderate"], [80, "High"], [101, "Very high"]];
const Words = ({ person, disabled }) => {
    const [open, setOpen] = useState(false);
    const writing = useLifeWriting();
    if (open) return <div style={{ padding: "0 0.48rem" }}><LifeRewrite about={person.about} writing={writing} onDone={() => setOpen(false)} /></div>;
    return (
        <>
        <Paper><Prose data-no-translate>{person.about}</Prose></Paper>
        {!hasLived(person) && !person.castId && <div style={{ padding: "0 0.48rem" }}><Link data-guide-control="life-edit-character" disabled={disabled} onClick={() => setOpen(true)}>Change it and have your life written again</Link></div>}
        </>
    );
};
const StoryStyle = ({ person, disabled }) => {
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const choose = async event => {
        const style = event.target.value;
        setSaving(true);
        setFailed(false);
        try {
            await changePerson(now => {
                const { storyStyle: _previous, ...rest } = now;
                return style ? { ...rest, storyStyle: style } : rest;
            });
        } catch (error) {
            console.warn("[life] the story style could not be saved.", error);
            setFailed(true);
        } finally { setSaving(false); }
    };
    return (
        <div style={{ ...cardStyle, marginTop: "0.6rem" }}>
        <label htmlFor="oh-story-style" style={{ display: "block", fontWeight: 700 }}>Story style</label>
        <select data-guide-control="life-style" id="oh-story-style" aria-describedby="oh-story-style-help"
            className="oh-life-style"
            value={styleOf(person)} onChange={choose} disabled={disabled || saving}>
            <option value="">Scenario default</option>
            {Object.entries(STORY_STYLES).filter(([key]) => key !== "romance" || person.age >= 18)
                .map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
        <p id="oh-story-style-help" style={{ ...textStyle, color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>Choose the tone of future pages for this life. Your plans, appointments and past events stay the same.</p>
        {failed && <p role="alert">That could not be saved. Try again.</p>}
        </div>
    );
};

const MissedResults = ({ person, life, date, disabled }) => {
    const story = useRuntimeState("world", selectStory);
    const results = useMemo(() => sheetResults(life, person, story, date), [life, person, story, date]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);
    const confirm = async (result) => {
        setSaving(true);
        setError(false);
        try { await mutateWorldState((world) => confirmSheetResult(world, result, date)); }
        catch { setError(true); }
        finally { setSaving(false); }
    };
    return results.map((result) => (
        <div key={result.key} className="journal-request">
            <div>
                <strong>Check a result from your diary</strong>
                <p data-no-translate>“{result.title}” · {result.key}: {result.value}</p>
            </div>
            <Button data-guide-control="life-confirm-result" disabled={disabled || saving} onClick={() => confirm(result)}>Confirm result</Button>
            {error && <p role="alert">That could not be saved. Try again.</p>}
        </div>
    ));
};

const Items = ({ title, items }) => items?.length > 0 && (
    <Section title={title}>
        <ul className="personal-list" data-no-translate>
            {items.map((text, index) => <li key={index}>{text}</li>)}
        </ul>
    </Section>
);

const Changes = ({ entries }) => {
    if (!entries.length) return null;
    const rows = [...entries].reverse().map(({ date, label, before, after, reason, capped }, index) => (
        <div key={index} className="personal-change">
            <span data-no-translate>{formatGameDateReadable(date, "D MMM YYYY")}</span>
            <strong data-no-translate>{label}</strong>
            <Figure data-no-translate>{before} → {after}</Figure>
            {reason && <p><span data-no-translate>{reason}</span>{capped && <> · {after === 100 ? "Already at maximum" : "Already at minimum"}</>}</p>}
        </div>
    ));
    return (
        <Section title="Recent changes">
            {rows.slice(0, 3)}
            {rows.length > 3 && <details className="personal-passage">
                <summary>Earlier changes</summary>{rows.slice(3)}
            </details>}
        </Section>
    );
};

const Profile = ({ person, life, date }) => {
    const setup = person.setupFacts ?? {};
    const school = schooling(person, life, date);
    const facts = [
        ["Born", person.born && formatGameDateReadable(person.born, "D MMMM YYYY")],
        ["Birthplace", setup.birthplace],
        ["Nationality", setup.nationality],
        ["Ancestry", setup.ancestry],
        ["Occupation", person.work || setup.occupation],
        [person.sheet?.some(row => row.key.toLowerCase() === "school") ? "Enrolment" : "School", school.stage || (school.starts && <><span>Starts</span>{" "}{formatGameDateReadable(school.starts, "D MMMM YYYY")}</>)
            || (school.eligible && <span>Eligible to enrol</span>) || (school.attending && <span>Attending</span>)],
        ...(person.sheet ?? []).map(({ key, value }) => [<span data-no-translate>{key}</span>, value]),
    ].filter(([, value]) => value);
    if (!facts.length) return null;
    return (
        <Section title="Who you are">
            <dl data-life-sheet="">
                {facts.map(([key, value], index) => (
                    <div key={index}>
                        <dt>{key}</dt>
                        <dd data-no-translate={typeof value === "string" ? "" : undefined}>{value}</dd>
                    </div>
                ))}
            </dl>
        </Section>
    );
};

const Life = ({ person, life, date, disabled, followersEnabled }) => (
    <>
    <div className="personal-gauges">
        <Gauge label="Health" word={HEALTH_TOLD[healthWord(person.health)]} value={person.health} />
        <Gauge label="Mood" word={MOOD_TOLD[moodWord(person.mood)]} value={person.mood} />
        {Object.entries(person.gauges ?? {}).map(([name, value]) => <Gauge key={name} label={<span data-no-translate>{name}</span>} word={GAUGE_TOLD.find(([most]) => value < most)[1]} value={value} />)}
    </div>
    <Profile person={person} life={life} date={date} />
    <Changes entries={person.changes} />
    <MissedResults person={person} life={life} date={date} disabled={disabled} />
    {person.trouble && <Section title="What weighs on you"><p data-no-translate>{person.trouble}</p></Section>}
    <Items title="Your plans" items={person.plans?.map(plan => plan.text)} />
    <Items title="In progress" items={person.pursuits?.map(plan => plan.text)} />
    {person.standings?.length > 0 && <Section title="Standings">
        {person.standings.map(cup => (
            <div key={cup.id} data-life-standing={cup.id} style={{ marginBlockEnd: "0.6rem", overflowWrap: "anywhere" }}>
                <strong data-no-translate>{cup.name}</strong>
                <div data-no-translate>{cup.side} <b>{cup.won} – {cup.lost}</b> {cup.other}</div>
                <small>
                    <span data-no-translate>{cup.skill} · {cup.rival} · </span>
                    {cup.final ? <><span>Final</span>{" · "}{cup.won === cup.lost ? <span>Tied</span> : <b data-no-translate>{cup.won > cup.lost ? cup.side : cup.other}</b>}</>
                        : <><span>Until</span>{" "}<span data-no-translate>{formatGameDateReadable(cup.until, "D MMM YYYY")}</span></>}
                </small>
            </div>
        ))}
    </Section>}
    <Section title="Your life">
    <div style={{ display: "grid", gap: "0 1rem", gridTemplateColumns: followersEnabled ? "1fr 1fr" : "1fr" }}>
    {followersEnabled && <EconomyCard label={isActiveFeatureEnabled("socialMedia") ? "Followers" : "Know your name"} value={person.followers.toLocaleString("en-US")} sub={RANK_TOLD[fameOf(person.followers)]} />}
    <EconomyCard label="Where you are" value={locationOf(person)} />
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0 1.2rem", padding: "0.3rem 0.48rem 0" }}>
    {isActiveFeatureEnabled("socialMedia") && <Link data-guide-control="life-profile" onClick={openRostraProfile}>See your profile</Link>}
    </div>
    </Section>
    {person.times.length > 0 && (
        <Section title="What everybody lives with">
        {person.times.map((time) => (
            <div key={time.id} data-life-time={time.level} style={{ borderBottom: "1px solid var(--orb-line-soft)", padding: "0.5rem 0.48rem" }}>
            <div style={{ alignItems: "baseline", display: "flex", flexWrap: "wrap", gap: "0.1rem 0.6rem", justifyContent: "space-between" }}>
            <span data-no-translate style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700 }}>{time.name}</span>
            <span style={{ color: TIME_COLOR[time.level], fontSize: "var(--orb-small)", fontWeight: 700 }}>{TIME_TOLD[time.level]}</span>
            </div>
            {time.level > 1 && <p data-no-translate style={{ ...textStyle, marginTop: "0.25rem" }}>{time.them || time.seen}</p>}
            {time.level > 1 && time.signs[0] && <p data-no-translate style={{ ...textStyle, color: "var(--orb-muted)", fontSize: "var(--orb-small)", marginTop: "0.2rem" }}>{time.signs[0]}</p>}
            </div>
        ))}
        </Section>
    )}
    {person.term && <Section title="Where you live now"><p data-no-translate style={{ ...textStyle, padding: "0.5rem 0.48rem 0" }}>{person.term.lives || person.term.town}</p></Section>}
    {person.lives && <Section title={person.term ? "Home in the holidays" : "Home"}><p data-no-translate style={{ ...textStyle, padding: "0.5rem 0.48rem 0" }}>{person.lives}</p></Section>}
    </>
);

const Background = ({ person, disabled }) => (
    <>
    {person.setupFacts?.appearance && <Section title="Appearance"><p data-no-translate>{person.setupFacts.appearance}</p></Section>}
    {person.setupFacts?.history?.length > 0 && <Section title="Your past">
        {person.setupFacts.history.filter(visibleRecord).map(({ date, text }, index) => (
            <p key={index} data-no-translate><b>{formatGameDateReadable(date, "D MMM YYYY") || date}</b>{" · "}{text}</p>
        ))}
    </Section>}
    {person.about && <details className="personal-passage">
        <summary>In your words</summary>
        <Words person={person} disabled={disabled} />
    </details>}
    <Section title="The story behind you"><LifeLore person={person} disabled={disabled} /></Section>
    </>
);

const Knowledge = ({ person, showRules }) => {
    const setup = person.setupFacts ?? {};
    const rules = useRuntimeState("world", world => world?.kept?.rules);
    const records = rules?.filter(entry => visibleRecord(entry) && entry.record && entry.now);
    return (
        <>
        {setup.language && <Section title="Languages"><p data-no-translate>{setup.language}</p></Section>}
        <Items title="What you knew at the start" items={setup.knowledge} />
        <Items title="Still unknown" items={stillUnknown(person)} />
        <Items title="What you can do" items={abilities(person)} />
        <Section title="Your records">
            <p>Open Rules to correct your records.</p>
            <Button data-guide-control="life-review-records" quiet onClick={showRules}>Review rules and records</Button>
            {records?.map(entry => (
                <details key={entry.id} className="personal-passage">
                    <summary data-no-translate>
                        <b>{entry.what}</b>
                        {entry.date && <span>{formatGameDateReadable(entry.date, "D MMM YYYY")}</span>}
                    </summary>
                    <Paper><Prose data-no-translate>{entry.now}</Prose></Paper>
                </details>
            ))}
        </Section>
        </>
    );
};

const Rules = ({ person, disabled }) => (
    <Section title="Your rules for this game">
        <StoryStyle person={person} disabled={disabled} />
        <KeptRules disabled={disabled} />
    </Section>
);

const RecentNews = ({ one }) => {
    const latest = one.own && one.own.findLast((entry) => entry.known && !entry.secret);
    if (!latest) return null;
    return sharedNews(one).map((entry, index) => <p key={index} style={{ ...textStyle, color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>
        {entry === latest && <span>Lately: </span>}
        <span data-no-translate>{entry.date && <b style={{ color: "var(--orb-text)" }}>{formatGameDateReadable(entry.date, "D MMM YYYY")} · </b>}{entry.text}</span>
    </p>);
};

// Someone waiting for a reply comes first. For each group, keep the
// original order by feeling so a strained relationship stays visible.
const People = ({ person, life, date }) => {
    const storyNow = useRuntimeState("world", selectStory);
    const waiting = new Set(person.asks.map((ask) => ask.who));
    return (
        <>
        <Section title="People you know">
        <div style={{ display: "grid", gap: "0.6rem", padding: "0.6rem 0.25rem" }}>
        {!person.people.length && !person.archive?.length && <div className="life-guidance">
            <p>You haven’t met anyone yet. Step into a scene or make a plan to meet someone.</p>
            <Button data-guide-control="life-plan-link" quiet onClick={() => openLife("actions")}>Write a plan</Button>
        </div>}
        {person.archive?.length > 0 && <Link data-guide-control="life-older-contacts" onClick={() => openLife("chat")}>Find older contacts in Conversations</Link>}
        {person.week?.hours.some(hour => hour.meeting) && <Link data-guide-control="life-weekly" onClick={() => openLife("actions", { tab: "going" })}>See weekly meetings</Link>}
        {[...person.people].sort((one, other) => Number(waiting.has(other.name)) - Number(waiting.has(one.name)) || one.feels - other.feels).map((one) => (
            <StandingCard key={one.name} data-life-known={one.name} name={one.name} note={<span data-no-translate>{whatTheyAre(one)}</span>} mood={[feelingTold(one.feels), Math.round(one.feels) + "/100"].join(" · ")} color={feelingColor(one.feels)} value={one.feels} wants={person.asks.findLast(ask => ask.who === one.name)?.text}>
            {one.portrait && <p style={{ ...textStyle, color: "var(--orb-text)", fontSize: "var(--orb-small)" }} data-no-translate>{one.portrait}</p>}
            {visibleRecord(one.moment) && <div style={{ ...textStyle, marginBlock: "0.35rem", borderInlineStart: "2px solid var(--orb-muted)", paddingInlineStart: "0.55rem" }}>
                <b>{one.moment.kind}</b>{" · "}<span data-no-translate>{formatGameDateReadable(one.moment.date, "D MMM YYYY")}</span>
                <div data-no-translate style={{ fontStyle: "italic" }}>{one.moment.text}</div>
            </div>}
            {one.why?.text && !one.why.private && <p style={{ ...textStyle, color: one.why.up ? "var(--orb-good)" : "var(--orb-risk)", fontSize: "var(--orb-small)" }}><span aria-hidden="true"><Icon name={one.why.up ? "up" : "down"} /></span>{" "}<span>{one.why.up ? "Closer:" : "Colder:"}</span>{" "}<span data-no-translate>{one.why.text}</span></p>}
            <RecentNews one={one} />
            {forLife(one).length > 0 && <p style={{ ...textStyle, color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}><span style={{ color: "var(--orb-muted)" }}>Does not forget:</span>{" "}<span data-no-translate>{forLife(one).at(-1).text}</span></p>}
            {life && isLost(life, person, one, date, storyNow) ? <p style={{ ...textStyle, color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>Nobody knows how to reach them now.</p> : <div style={{ display: "flex", flexWrap: "wrap", gap: "0 1.2rem" }}>
            <Link data-guide-control="life-start-talk" onClick={() => openLife("chat", { who: one.name })}>{waiting.has(one.name) ? "Answer them" : isFar(life, person, one, date) ? "Write to them" : "Talk"}</Link>
            {!isFar(life, person, one, date) && <Link data-guide-control="life-outing" onClick={() => openLife("actions", { draft: `Go with ${one.name} to ` })}>Do something with them</Link>}
            </div>}
            </StandingCard>
        ))}
        </div>
        </Section>
        {person.lost?.length > 0 && (
            <Section title="Those you have lost">
            {person.lost.map((one) => <p key={one.name} data-no-translate style={{ ...textStyle, borderBottom: "1px solid var(--orb-line-soft)", padding: "0.45rem 0.48rem" }}><b>{one.name}</b> · {whatTheyAre(one)} · {formatGameDateReadable(one.date, "D MMMM YYYY")}</p>)}
            </Section>
        )}
        </>
    );
};

const Money = ({ person, date }) => {
    const { money } = person;
    const left = money.pay - money.costs;
    return (
        <>
        <Items title="Starting possessions" items={startingItems(person)} />
        {possessions(person).map(group => <Items key={group.label} title={group.label} items={group.items} />)}
        <Section title="Money">
        <div style={{ display: "grid", gap: "0 1rem", gridTemplateColumns: "1fr 1fr" }}>
        <EconomyCard label="In hand" value={moneyText(money.inHand, money.unit)} tone={money.inHand < 0 ? "var(--orb-risk)" : "var(--orb-good)"} />
        <EconomyCard label="Pay after bills" value={moneyText(left, money.unit)} sub="a month" tone={left < 0 ? "var(--orb-risk)" : undefined} />
        <EconomyCard label="Pay a month" value={moneyText(money.pay, money.unit)} />
        <EconomyCard label="Home, food and bills" value={moneyText(money.costs, money.unit)} sub="a month" />
        </div>
        </Section>
        {money.log.length > 0 && (
            <Section title="Coming and going">
            <ul style={{ listStyle: "none", margin: 0, padding: "0.35rem 0.48rem 0" }}>
            {[...money.log].sort((one, other) => compareGameDates(other.date, one.date)).slice(0, 14).map((entry, index) => (
                <li key={`${entry.date}-${index}`} style={{ borderBottom: "1px solid var(--orb-line-soft)", display: "grid", fontSize: "var(--orb-small)", gap: "0.6rem", gridTemplateColumns: "3.2rem minmax(0, 1fr) auto", padding: "0.45rem 0" }}>
                <span data-no-translate style={{ color: "var(--orb-muted)" }}>{formatGameDateReadable(entry.date, "D MMM") || date}</span>
                <span style={{ color: "var(--orb-text)", overflowWrap: "anywhere" }}>{entry.about}</span>
                <b data-no-translate style={{ color: entry.amount > 0 ? "var(--orb-good)" : "var(--orb-brass-bright)", fontVariantNumeric: "tabular-nums" }}>{entry.amount > 0 ? "+" : ""}{moneyText(entry.amount, money.unit)}</b>
                </li>
            ))}
            </ul>
            </Section>
        )}
        </>
    );
};

export const PersonDossier = ({ active, onClose }) => {
    const { person, turnRunning } = useLife(active);
    useGifts(active ? person : null, turnRunning);
    const date = useRuntimeState("game", selectDate);
    const life = useRuntimeState("world", selectLife);
    if (!person) return null;
    return <Sheet key={person.name} person={person} date={date} life={life} disabled={turnRunning} onClose={onClose} />;
};

const Sheet = ({ person, date, life, disabled, onClose }) => {
    const followersEnabled = useFollowersEnabled();
    const touch = useTouchPrimary();
    // Each visited section owns its scroll position and drafts. Switching to
    // a short section can't push another section back to the top.
    const [visited, setVisited] = useState(["life"]);
    const view = visited.at(-1);
    const choose = key => setVisited(previous => [...previous.filter(item => item !== key), key]);
    const find = () => {
        onClose?.();
        window.dispatchEvent(new CustomEvent(FIND_PERSON));
    };
    const shown = useMemo(() => ({
        ...person,
        ...Object.fromEntries(["skills", "people", "archive", "sheet", "lost", "asks", "times", "plans", "pursuits", "changes"]
            .map(key => [key, (person[key] ?? []).filter(visibleRecord)])),
    }), [person]);
    const common = { person: shown, date, life, disabled };
    const sections = {
        life: <Life {...common} followersEnabled={followersEnabled} />,
        attributes: <Skills {...common} attributes />,
        skills: <Skills {...common} />,
        people: <People {...common} />,
        money: <Money {...common} />,
        knowledge: <Knowledge {...common} showRules={() => choose("rules")} />,
        background: <Background {...common} />,
        rules: <Rules {...common} />,
    };
    return (
        <div data-life-dossier="">
            <div className="oh-country-hero">
                <Face name={person.name} size="3rem" />
                <div>
                    <div data-no-translate className="oh-country-hero-title">{person.name}</div>
                    <div className="personal-location">
                        {person.age > 0 && <strong><span>Age</span>{" "}<Figure data-no-translate>{person.age}</Figure></strong>}
                        {locationOf(person) && <span data-no-translate><Icon name="pin" /> {locationOf(person)}</span>}
                    </div>
                </div>
                {person.place && <Button quiet className="personal-map" data-guide-control="life-location"
                    title="Show on the map" aria-label="Show on the map" onClick={find}>
                    <Icon name="map" /><span>Show on the map</span>
                </Button>}
            </div>
            {person.ready ? <>
                <div className="oh-country-dossier-tabs" role="navigation" aria-label="Myself">
                    {TABS.map(([key, label]) => <button key={key} data-guide-control={`life-sheet-${key}`} type="button" aria-pressed={view === key} onClick={() => choose(key)} style={statsSubtabStyle(view === key, touch)}>{label}</button>)}
                </div>
                {TABS.filter(([key]) => visited.includes(key)).map(([key, label]) => (
                    <div key={key} className="oh-country-dossier-scroll" role="region" aria-label={label} hidden={view !== key} tabIndex={0}>
                        <div className="oh-country-content" data-view={key}>{sections[key]}</div>
                    </div>
                ))}
            </> : (
                <div className="oh-country-dossier-scroll" data-life-unwritten="">
                    <Section title="The AI is writing your life"><LifeProgress /></Section>
                    {person.about && <Section title="In your words"><Paper><Prose data-no-translate>{person.about}</Prose></Paper></Section>}
                </div>
            )}
        </div>
    );
};

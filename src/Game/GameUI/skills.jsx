/*! Open Historia — what somebody is good at, on screen © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A name, a bar, a value and the word for it (runtime/skills.js). SkillEditor
// sets them, as a life begins (PersonCreator.jsx) and until its first days have
// passed; SkillList shows them after that (life.jsx), where a player says what
// they practise day by day.

import { Icon } from "./orbis/parts.jsx";
import { useState } from "react";

import { CUSTOM_MOST, GENERAL, SKILL_NAME_MOST, levelOf } from "../../runtime/skills.js";
import { Bar, cardStyle } from "./statParts.jsx";
import "./skills.css";

export const LEVEL_TOLD = Object.freeze({
  none: "No experience", beginner: "Beginner", trained: "Trained", skilled: "Skilled", professional: "Professional", expert: "Expert", "world class": "World class", legend: "Legend",
  "very low": "Very low", low: "Low", average: "Average", high: "High", exceptional: "Exceptional", extraordinary: "Extraordinary",
});
const MEANS_TOLD = Object.freeze({
  none: "Has never done it.", beginner: "Knows the first steps.", trained: "Does it decently, for pleasure.", skilled: "Better than nearly all who do it for pleasure.", professional: "Good enough to live from it.", expert: "Among the best of the country.", "world class": "Among the best alive.", legend: "The best there has ever been.",
  "very low": "Everybody notices the lack of it.", low: "Less of it than most.", average: "As much of it as anybody.", high: "More of it than most.", exceptional: "Known for it wherever they go.", extraordinary: "What one in millions has.",
});
const GENERAL_TOLD = Object.freeze({
  Strength: "Lifting, hitting, hard work.", Agility: "Speed, balance, clever hands.", Intelligence: "Learning, reasoning, seeing through things.", Charisma: "Being liked, persuading, leading.", Willpower: "Keeping at it, resisting, bearing pain.", Creativity: "Ideas, art, finding another way.",
});
// From red to green and gold, as the country's indices go.
const LEVEL_COLOR = Object.freeze({
  none: "var(--orb-muted)", beginner: "var(--orb-watch)", trained: "var(--orb-watch)", skilled: "var(--orb-rare)", professional: "var(--orb-good)", expert: "var(--orb-good)", "world class": "var(--orb-info)", legend: "var(--orb-info)",
  "very low": "var(--orb-risk)", low: "var(--orb-watch)", average: "var(--orb-watch)", high: "var(--orb-rare)", exceptional: "var(--orb-good)", extraordinary: "var(--orb-info)",
});
const NAME_TOLD = Object.freeze({ Strength: "Strength", Agility: "Agility", Intelligence: "Intelligence", Charisma: "Charisma", Willpower: "Willpower", Creativity: "Creativity" });
const TALENT_TOLD = Object.freeze({ "no gift for it": "No gift for it", gifted: "Gifted", "a prodigy": "A prodigy" });
const PRACTICE_TOLD = Object.freeze({ "": "Not now", some: "Now and then", daily: "Every day", all: "Day and night" });

const SkillName = ({ skill }) => (skill.general ? <b>{NAME_TOLD[skill.name]}</b> : <b data-no-translate>{skill.name}</b>);

const Slider = ({ skill, label, disabled, onValue }) => <input data-guide-control="life-skill-level" type="range" min={0} max={100} step={1} aria-label={label} disabled={disabled} value={Math.round(skill?.value ?? 50)} onChange={(event) => onValue(Number(event.target.value))} />;

// `skills`: those that are settled; what everybody has and is not among them, the AI decides.
// `life`: a life that is being lived already: nothing is left to the AI any more.
export const SkillEditor = ({ skills, disabled = false, life = false, onChange }) => {
  const find = (name) => skills.find((one) => one.name === name);
  const custom = skills.map((skill, index) => ({ skill, index })).filter(({ skill }) => !Object.hasOwn(GENERAL, skill.name) || skill.custom);
  const put = (index, change) => onChange(skills.map((one, at) => (at === index ? { ...one, ...change, set: true } : one)));
  const setGeneral = (name, value) => (find(name) ? put(skills.indexOf(find(name)), { value }) : onChange([...skills, { name, value, set: true }]));
  return (
    <div className="oh-skills">
      <h4>What everybody has</h4>
      <div className="oh-skills-edit">
      {Object.keys(GENERAL).map((name) => {
        const skill = find(name);
        return (
          <div key={name} className="oh-skill is-general is-edited" title={GENERAL_TOLD[name]}>
            <b>{NAME_TOLD[name]}</b>
            <Slider skill={skill} label={NAME_TOLD[name]} disabled={disabled} onValue={(value) => setGeneral(name, value)} />
            <output data-no-translate>{skill ? Math.round(skill.value) : "–"}</output>
            <small>{skill ? LEVEL_TOLD[levelOf(skill.value, true).word] : "The AI decides"}</small>
            {skill?.set && !disabled && !life ? <button type="button" className="oh-skill-x" aria-label="Let the AI decide" title="Let the AI decide" onClick={() => onChange(skills.filter((one) => one !== skill))}><Icon name="undo" /></button> : <span />}
          </div>
        );
      })}
      </div>
      <h4>Custom skills</h4>
      <div className="oh-skills-edit">
      {custom.map(({ skill, index }) => (
        <div key={index} className="oh-skill is-edited">
          <input data-guide-control="life-skill-name" type="text" aria-label="Name of the skill" placeholder="Swimming" maxLength={SKILL_NAME_MOST} disabled={disabled} value={skill.name} onChange={(event) => put(index, { name: event.target.value, custom: true })} />
          <Slider skill={skill} label={skill.name || "Value of the skill"} disabled={disabled} onValue={(value) => put(index, { value })} />
          <output data-no-translate>{Math.round(skill.value)}</output>
          <small>{LEVEL_TOLD[levelOf(skill.value).word]}</small>
          <button data-guide-control="life-remove-skill" type="button" className="oh-skill-x" aria-label="Remove this skill" disabled={disabled} onClick={() => onChange(skills.filter((_, at) => at !== index))}><Icon name="close" /></button>
        </div>
      ))}
      </div>
      {custom.length < CUSTOM_MOST && <button data-guide-control="life-add-skill" type="button" className="oh-skills-add" disabled={disabled} onClick={() => onChange([...skills, { name: "", value: 25, set: true, custom: true }])}>+ Add a skill</button>}
      <p className="oh-skills-hint"><span>0 has never done it, 70 could live from it, 100 is the best there has ever been.</span>{!life && <>{" "}<span>Name none and the AI finds them in what you write about yourself.</span></>}</p>
    </div>
  );
};
// What the editor leaves behind: skills without a name are none.
export const editedSkills = (skills) => skills.filter((one) => one.name.trim()).map(({ custom, ...one }) => ({ ...one, name: one.name.trim() }));

export const SkillList = ({ skills, disabled = false, onPractice, onLearn }) => {
  const [open, setOpen] = useState("");
  const [fresh, setFresh] = useState("");
  const row = (skill) => {
    const { word } = levelOf(skill.value, skill.general);
    const shown = open === skill.name;
    const talent = skill.general ? "" : TALENT_TOLD[skill.talent];
    const more = skill.was !== undefined ? Math.round((skill.value - skill.was) * 100) / 100 : 0;
    return (
      <div key={skill.name} data-life-skill={skill.name} style={{ ...cardStyle, padding: 0 }}>
        <button data-guide-control="life-skill-detail" type="button" className="oh-skill" aria-expanded={shown} onClick={() => setOpen(shown ? "" : skill.name)}>
          <span className="oh-skill-head"><SkillName skill={skill} /><span><small>{LEVEL_TOLD[word]}</small><output data-no-translate>{Math.floor(skill.value)}<i>/100</i></output></span></span>
          <Bar value={Math.max(1, skill.value)} color={LEVEL_COLOR[word]} />
          {(skill.practice || skill.lesson || talent || more > 0) && <em>{[skill.lesson && <span key="lesson">School lessons</span>, talent && <span key="talent">{talent}</span>, skill.practice && <span key="practice">{PRACTICE_TOLD[skill.practice]}</span>, more > 0 && <span key="more"><span data-no-translate>+{more}</span>{" "}<span>lately</span></span>].filter(Boolean).flatMap((part, index) => (index ? [" · ", part] : [part]))}</em>}
        </button>
        {shown && (
          <div className="oh-skill-more">
            <p>{skill.general && <>{GENERAL_TOLD[skill.name]}{" "}</>}<span>{MEANS_TOLD[word]}</span></p>
            <div role="group" aria-label="How much you practise it">
              {Object.entries(PRACTICE_TOLD).map(([key, label]) => <button key={key} data-guide-control={`life-practice-${key || "none"}`} type="button" aria-pressed={skill.practice === key} disabled={disabled} onClick={() => onPractice(skill.name, key)}>{label}</button>)}
            </div>
            <p>{skill.practice === "all" ? "Nothing else exists: you learn fastest, and your health and mood pay for it." : skill.lesson ? "Lessons follow the school calendar. Choose how much extra practice to do on your own." : "You practise it by yourself while time passes. What you set out to do teaches you too."}</p>
          </div>
        )}
      </div>
    );
  };
  const learn = () => { const name = fresh.trim(); if (name) { onLearn(name); setFresh(""); setOpen(name); } };
  const custom = skills.filter((skill) => !skill.general);
  return (
    <div className="oh-skills">
      <section className="oh-country-ledger-section">
      <div className="oh-country-ledger-header">What everybody has</div>
      <div className="oh-skills-list">{skills.filter((skill) => skill.general).map(row)}</div>
      </section>
      <section className="oh-country-ledger-section">
      <div className="oh-country-ledger-header">Custom skills</div>
      <div className="oh-skills-list">{custom.sort((one, other) => other.value - one.value).map(row)}</div>
      {custom.length < CUSTOM_MOST && (
        <div className="oh-skills-new">
          <input data-guide-control="life-learn-name" aria-label="Begin to learn" placeholder="Begin to learn…" value={fresh} maxLength={SKILL_NAME_MOST} disabled={disabled} onChange={(event) => setFresh(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); learn(); } }} />
          <button data-guide-control="life-learn" type="button" className="oh-skills-add" aria-label="Add this skill" disabled={disabled || !fresh.trim()} onClick={learn}>+</button>
        </div>
      )}
      </section>
    </div>
  );
};

/*! Open Historia — how a life is told in a scenario, for its author to write © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// In the editor's Prompts, above those of a country's game: five passages that go to the requests of somebody's life
// (runtime/lifeGuide.js). Left empty, a life is told as the game tells it anywhere.
import { GUIDE_MOST, GUIDE_PARTS } from "../../runtime/lifeGuide.js";

const PART_TOLD = Object.freeze({
  pages: ["The pages of their days", "How scenes and days are told here: what one sees, what goes wrong, what the humour is like."],
  talk: ["How people talk", "Their way of speaking, how they address each other, what they do not say."],
  judge: ["What succeeds and what does not", "What somebody of which age can do, what it costs, which rules there are and who notices."],
  people: ["The people around somebody", "What sort of people they know, what they are called, what troubles they have."],
  paper: ["The paper", "How the newspaper of this world writes."],
});

export const LifeGuideEditor = ({ value = {}, cardStyle, fieldStyle, labelStyle, onChange }) => (
  <div data-life-guide="" style={cardStyle}>
    <div style={{ color: "var(--orb-text)", fontSize: "var(--orb-base)", fontWeight: 700 }}>Living as a person here</div>
    <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.45, margin: "0.2rem 0 0.9rem" }}>For whoever lives in this scenario as one person: how the AI writes their days. The rules of the world itself stand under Simulation Rules. What you leave empty is told as anywhere else.</div>
    <div style={{ display: "grid", gap: "0.9rem" }}>
      {GUIDE_PARTS.map((part) => (
        <label key={part} style={{ display: "block" }}>
          <span style={labelStyle}>{PART_TOLD[part][0]}</span>
          <span style={{ color: "var(--orb-muted)", display: "block", fontSize: "var(--orb-small)", lineHeight: 1.4, marginBottom: "0.35rem" }}>{PART_TOLD[part][1]}</span>
          <textarea value={value[part] ?? ""} maxLength={GUIDE_MOST} style={{ ...fieldStyle, minHeight: part === "paper" ? "4.5rem" : "7rem" }} onChange={(event) => onChange({ ...value, [part]: event.target.value })} />
        </label>
      ))}
    </div>
  </div>
);

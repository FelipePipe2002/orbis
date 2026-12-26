/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { passagesOf } from "./lore.js";
import { asStory, dayIn, isEmptyPiece, piecesOf, skillsIn, withoutNumbers, wordsOfPiece } from "./personText.js";

const SHEET = `# CHARACTER

**WHO SHE IS**

FULL NAME: Mara Lund

NICKNAME: None.

PERSONALITY:

Mara is slow to speak.

She laughs at the wrong moment.

---

**BACKGROUND**

**1980–1985 — The island**

- **Mother:** Ida, a net maker.
- **Father:** Unknown

She was born in a boathouse.

**SKILLS**

Rowing: 70/100
Fishing - 55 / 100
**Patience:** 90%
`;

test("a sheet falls into its pieces by its headings and entries", () => {
  const pieces = piecesOf(SHEET);
  assert.deepEqual(pieces.map((piece) => piece.under), [["WHO SHE IS", "FULL NAME"], ["WHO SHE IS", "NICKNAME"], ["WHO SHE IS", "PERSONALITY"], ["BACKGROUND", "1980–1985 — The island"], ["SKILLS"]]);
  assert.deepEqual(pieces.map(isEmptyPiece), [false, true, false, false, false]);
  assert.equal(wordsOfPiece(pieces[3]), "Mother: Ida, a net maker. Father: Unknown She was born in a boathouse.");
  assert.equal(isEmptyPiece(withoutNumbers(pieces[4])), true);
});

test("the story keeps every word, and its short lines stand together under their heading", () => {
  const long = `**BACKGROUND**\n\n${Array.from({ length: 300 }, (_, index) => `She caught the fish number ${index} that year.`).join("\n\n")}`;
  const story = asStory(piecesOf(long));
  const passages = passagesOf(story);
  assert.ok(passages.length < 40, `${passages.length} passages`);
  assert.ok(passages.every((one) => one.text.startsWith("Background: ")));
  for (const index of [0, 150, 299]) assert.ok(passages.some((one) => one.text.includes(`the fish number ${index} that`)));
  assert.match(asStory(piecesOf(SHEET).slice(3, 4)), /^Background, 1980–1985 — The island: Mother: Ida, a net maker\. Father: Unknown; She was born/);
});

test("without headings it is told apart by its paragraphs", () => {
  const paragraphs = Array.from({ length: 5 }, (_, index) => `Paragraph ${index}. ${"She rows out before the sun and comes home with it. ".repeat(5)}`);
  assert.equal(piecesOf(paragraphs.join("\n\n")).length, 5);
  assert.equal(piecesOf("She rows.").length, 1);
});

test("numbers of skills, by the names the scenario has, and days in any order", () => {
  assert.deepEqual(skillsIn(SHEET, ["Fishing"]).map((one) => [one.name, one.value]), [["Rowing", 70], ["Fishing", 55], ["Patience", 90]]);
  assert.deepEqual(skillsIn("strength: 7/10\nHe has 3 of 100 coins\nborn: 12/09/1979"), [{ name: "Strength", value: 70, set: true }]);
  assert.deepEqual(["May 15, 1991.", "11 years old — 12 September 1979", "on 1991-09-01", "3rd of March 1200", "in May"].map(dayIn), ["1991-05-15", "1979-09-12", "1991-09-01", "1200-03-03", ""]);
});

/*! Open Historia — a country's sheet as a small model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localStatSheet.test.js
//
// A country's first sheet needs two anchors beside its figures: how far real
// history holds, and what its income per head was (runtime/countryStatsCalibration.js).
// They are optional in the sheet's contract, because most sheets need neither,
// and only the prompt says when they are wanted. A local model is held to the
// contract and left them out of every first answer: a new game's country had no
// sheet at all, or, asked again, one whose rows were written before the anchor
// they are to agree with (Argentina at a third of its income, 2026-12-23).
//
// So for a local model the contract says what this call wants, the anchors come
// first, and a slip of the pen in them is mended here. Import-free, so it is tested.

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);

export const sheetToolForLocal = (tool, { population = false, economy = false } = {}) => {
  const { populationCalibration, economicCalibration, ...rest } = tool?.schema?.properties ?? {};
  if (!populationCalibration || !economicCalibration) return tool;
  const wanted = { ...(economy ? { economicCalibration } : {}), ...(population ? { populationCalibration } : {}) };
  return { ...tool, schema: { ...tool.schema, properties: { ...wanted, ...rest }, required: [...new Set([...Object.keys(wanted), ...list(tool.schema.required)])] } };
};

const yearIn = (value) => { const match = /(?:^|\D)(\d{4})(?:\D|$)/.exec(String(value ?? "")); return match ? Number(match[1]) : null; };
// What a dollar or euro of that year is worth in euros of 2026, near enough.
const worthIn2026 = (year) => 1 + Math.max(0, 2026 - year) * 0.02;
// How far the rows may stand from the anchor and still be the model's own judgement.
const NEAR = 1.15;

// { economicCalibration, components }: the anchors made to agree with one
// another, and the rows brought to the income per head they give, their pattern
// kept. Only where history still holds and no event is cited: what a campaign
// changed is not a slip.
export const mendLocalCalibration = ({ economicCalibration, populationCalibration, components, eligibleEvidenceIds = [] } = {}) => {
  if (!isRecord(economicCalibration)) return { economicCalibration, components };
  const mended = { ...economicCalibration, divergenceEventIds: list(economicCalibration.divergenceEventIds).filter((id) => list(eligibleEvidenceIds).includes(id)) };
  if (populationCalibration?.mode) mended.mode = populationCalibration.mode;
  const cutoff = yearIn(mended.historyAuthorityCutoff);
  if (cutoff && Number(mended.anchorYear) > cutoff) mended.anchorYear = cutoff;
  const rows = list(components);
  const people = rows.reduce((sum, row) => sum + Math.max(0, Number(row?.population) || 0), 0);
  const output = rows.reduce((sum, row) => sum + Math.max(0, Number(row?.population) || 0) * Math.max(0, Number(row?.gdpPerCapita) || 0), 0);
  const total = Number(mended.nominalGdpBillions) * 1e9;
  const each = Number(mended.nominalGdpPerCapita);
  if (mended.mode !== "historical_start" || !(people > 0) || !(total > 0) || !(each > 0)) return { economicCalibration: mended, components };
  // The total and the income per head are to be of the same people.
  const scope = total / each / people;
  if (scope < 0.6 || scope > 1.67) {
    // Of the two, the one nearer what the rows say was the one meant.
    const own = output / people || each;
    const off = (value) => Math.abs(Math.log(value / own));
    if (off(total / people) < off(each)) mended.nominalGdpPerCapita = Math.round((total / people) * 100) / 100;
    else mended.nominalGdpBillions = Math.round((each * people) / 1e7) / 100;
  }
  const year = Number(mended.anchorYear);
  const factor = Number(mended.rebasedGdpPerCapita2026Eur) / Number(mended.nominalGdpPerCapita);
  if (year >= 1990 && !(factor >= 0.75 && factor <= worthIn2026(year) * 1.25)) mended.rebasedGdpPerCapita2026Eur = Math.round(Number(mended.nominalGdpPerCapita) * worthIn2026(year));
  const now = output / people;
  const ratio = now / Number(mended.rebasedGdpPerCapita2026Eur);
  if (mended.divergenceEventIds.length || !(now > 0) || !(ratio > 0) || (ratio <= NEAR && ratio >= 1 / NEAR)) return { economicCalibration: mended, components };
  return { economicCalibration: mended, components: rows.map((row) => ({ ...row, gdpPerCapita: Math.max(1, Math.round(((Number(row?.gdpPerCapita) || 0) / ratio) * 100) / 100) })) };
};

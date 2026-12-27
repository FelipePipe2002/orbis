/*! Orbis — who would leave this battlefield, AGPL-3.0-or-later (see LICENSE). */

// The engine's empty selection means every formation belonging to the
// player on this field. Picking the full list by hand has the same effect.
export function withdrawalScope({ battlefield, day, peace, formations, selected }) {
  const selectedCount = selected.length;
  const all = selectedCount === 0 || selectedCount >= formations.length;
  const count = selectedCount || formations.length;
  return {
    battlefield, day, peace, formations, selected, all, count,
    label: all ? `All ${count}` : `${selectedCount} selected`,
  };
}

// A turn can land while the question is on screen. A new battlefield,
// new orders or a changed formation list invalidate the old confirmation,
// even when the number in the button happens to be the same.
const sameIds = (a, b) => a.length === b.length && a.every((id, index) => id === b[index]);
export function canConfirmWithdrawal(asked, current) {
  return Boolean(asked?.all && current.all && current.count > 0 && current.battlefield
    && asked.battlefield === current.battlefield && asked.day === current.day && asked.peace === current.peace
    && sameIds(asked.formations, current.formations) && sameIds(asked.selected, current.selected));
}

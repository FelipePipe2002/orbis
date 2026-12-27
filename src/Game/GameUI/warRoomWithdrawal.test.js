/*! Orbis — scope of a withdrawal, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { canConfirmWithdrawal, withdrawalScope } from "./warRoomWithdrawal.js";

const scope = extra => withdrawalScope({
  battlefield: "Northern Pass", day: "1986-05-05", peace: false,
  formations: [0, 2, 4], selected: [], ...extra,
});

test("a withdrawal of all formations needs the same check with or without an explicit selection", () => {
  for (const peace of [true, false]) {
    for (const selected of [[], [4, 2, 0]]) {
      const current = scope({ selected, peace });
      assert.equal(current.all, true);
      assert.equal(current.label, "All 3");
      assert.equal(canConfirmWithdrawal(null, current), false);
      assert.equal(canConfirmWithdrawal(structuredClone(current), current), true);
    }
    const limited = scope({ selected: [0, 4], peace });
    assert.equal(limited.label, "2 selected");
    assert.equal(limited.all, false);
    assert.equal(canConfirmWithdrawal(limited, limited), false);
  }
});

test("a confirmation cannot be used for other troops or a different turn or battlefield", () => {
  const asked = scope();
  for (const changed of [
    { selected: [0, 2, 4] }, { selected: [4] }, { formations: [1, 2, 4] }, { formations: [] },
    { battlefield: "Harbour" }, { day: "1986-05-06" }, { peace: true },
  ]) assert.equal(canConfirmWithdrawal(asked, scope(changed)), false);
  const empty = scope({ formations: [] });
  assert.equal(canConfirmWithdrawal(empty, empty), false);
});

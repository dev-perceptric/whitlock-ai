import assert from "node:assert/strict";
import { test } from "node:test";
import { monthGrid, moveDay, readDay, showDay } from "../lib/typed-day";

test("readDay takes the ways people type a date", () => {
  for (const typed of ["2024-03-04", "3/4/2024", "03/04/2024", "3-4-2024", "3.4.2024", "March 4, 2024", "mar 4 2024", "4 March 2024", " Mar. 4, 2024 "]) assert.equal(readDay(typed), "2024-03-04", typed);
});

test("readDay turns two-digit years into this century, or the last one when that is far ahead", () => {
  assert.equal(readDay("3/4/24", 2026), "2024-03-04");
  assert.equal(readDay("3/4/31", 2026), "2031-03-04");
  assert.equal(readDay("3/4/85", 2026), "1985-03-04");
});

test("readDay refuses days that do not exist and text that is not a date", () => {
  for (const typed of ["", "2/30/2024", "13/1/2024", "soon", "March 2024", "3/4", "0/1/2024", "2023-02-29", "Smarch 4, 2024"]) assert.equal(readDay(typed), null, typed);
});

test("showDay writes a date the way a US reader expects, in any time zone", () => {
  assert.equal(showDay("2024-03-04"), "Mar 4, 2024");
  assert.equal(showDay(""), "");
  assert.equal(readDay(showDay("2031-12-31")), "2031-12-31");
});

test("monthGrid lays out whole weeks from Sunday and marks days outside the month", () => {
  const feb = monthGrid(2024, 2);
  assert.equal(feb.length % 7, 0);
  assert.deepEqual(feb[0], { day: "2024-01-28", inMonth: false });
  assert.equal(feb.filter((d) => d.inMonth).length, 29);
  assert.equal(new Date(`${feb[0].day}T00:00:00Z`).getUTCDay(), 0);
});

test("moveDay steps by days and by months, keeping the day inside a short month", () => {
  assert.equal(moveDay("2024-02-28", { days: 1 }), "2024-02-29");
  assert.equal(moveDay("2024-12-31", { days: 7 }), "2025-01-07");
  assert.equal(moveDay("2024-01-31", { months: 1 }), "2024-02-29");
  assert.equal(moveDay("2024-01-15", { months: -1 }), "2023-12-15");
});

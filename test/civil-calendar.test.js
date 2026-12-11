import assert from "node:assert/strict";
import { test } from "node:test";
import {
  collectVisibleDayOffsets,
  getMonthWeekOffsets,
  weekStartOffset,
} from "@lekoala/web-utils/civil-calendar";

test("weeks start on the requested ISO weekday", () => {
  assert.equal(weekStartOffset(4, 1), -3);
  assert.equal(weekStartOffset(4, 7), -4);
  assert.equal(weekStartOffset(4, 3), -1);
  assert.equal(weekStartOffset(4, 4), 0);
});

test("month grids cover full weeks and can be padded", () => {
  assert.equal(getMonthWeekOffsets(1, 28, 1).length, 4);
  assert.equal(getMonthWeekOffsets(1, 28, 7).length, 5);
  const sixWeeks = getMonthWeekOffsets(6, 31, 1);
  assert.deepEqual(
    sixWeeks.map((week) => week.length),
    [7, 7, 7, 7, 7, 7],
  );
  assert.equal(sixWeeks[0][0], -5);
  assert.equal(sixWeeks[5][6], 36);
  assert.equal(getMonthWeekOffsets(1, 28, 1, 6)[5][6], 41);
});

test("month grids reject an invalid minimum week count", () => {
  for (const minimumWeeks of [-1, 4.5, NaN, Infinity]) {
    assert.throws(() => getMonthWeekOffsets(1, 28, 1, minimumWeeks), RangeError);
  }
  assert.equal(getMonthWeekOffsets(1, 28, 1, 0).length, 4);
});

test("collects visible days in either direction within the civil-day limit", () => {
  const hidden = new Set([6, 7]);
  assert.deepEqual(collectVisibleDayOffsets(5, 3, hidden), [0, 3, 4]);
  assert.deepEqual(collectVisibleDayOffsets(2, 3, hidden, -1, 4), [0, -1]);
  assert.deepEqual(collectVisibleDayOffsets(5, 1, hidden, -1, 0), []);
  assert.throws(() => collectVisibleDayOffsets(5, 1, new Set([1, 2, 3, 4, 5, 6, 7])), RangeError);
});

test("rejects directions and counts that could prevent a walk from terminating", () => {
  assert.throws(() => collectVisibleDayOffsets(5, 1, new Set([5]), 0), RangeError);
  assert.throws(() => collectVisibleDayOffsets(5, Infinity, new Set()), RangeError);
});

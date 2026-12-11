import assert from "node:assert/strict";
import { test } from "node:test";
import * as civil from "@lekoala/web-utils/civil-date";
import { Temporal } from "temporal-polyfill";

test("validates exact Gregorian dates and months", () => {
  for (const value of [
    null,
    "2024-2-29",
    "2024-02-29\n",
    "2024-02-29T00:00:00Z",
    "2024-02-30",
    "1900-02-29",
    "2024-00-01",
    "2024-01-00",
    "+010000-01-01",
  ]) {
    assert.equal(civil.parseCivilDate(value), null, JSON.stringify(value));
  }
  assert.deepEqual(civil.parseCivilDate("0000-02-29"), { year: 0, month: 2, day: 29 });
  assert.equal(civil.toISODate(99, 2, 28), "0099-02-28");
  assert.throws(() => civil.toISODate(1900, 2, 29), RangeError);
  assert.throws(() => civil.toISODate(2024, 1, 1.5), RangeError);
  assert.equal(civil.monthKey("2024-02-29"), "2024-02");
  assert.equal(civil.monthKey("0000-02"), "0000-02");
  assert.throws(() => civil.monthKey("2024-02\n"), RangeError);
  assert.throws(() => civil.monthKey("2024-13"), RangeError);
});

test("compares dates and returns signed differences", () => {
  assert.equal(civil.compareDates("0000-12-31", "0001-01-01"), -1);
  assert.equal(civil.compareDates("2024-01-01", "2024-01-01"), 0);
  assert.equal(civil.compareDates("2024-01-01", "2023-12-31"), 1);
  assert.throws(() => civil.compareDates("2024-02-30", "2024-02-30"), RangeError);
  assert.equal(civil.daysBetween("2024-02-28", "2024-03-01"), 2);
  assert.equal(civil.daysBetween("2024-03-01", "2024-02-28"), -2);
  assert.throws(() => civil.daysBetween("2024-02-30", "2024-03-01"), RangeError);
});

test("constrains month and year addition and rejects overflow", () => {
  assert.equal(civil.addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(civil.addMonths("2024-03-31", -1), "2024-02-29");
  assert.equal(civil.addYears("2024-02-29", 1), "2025-02-28");
  assert.equal(civil.shiftMonth("0099-12", 1), "0100-01");
  assert.equal(civil.shiftMonth("2024-01-31", -1), "2023-12");
  assert.throws(() => civil.addDays("0000-01-01", -1), RangeError);
  assert.throws(() => civil.addDays("9999-12-31", 1), RangeError);
  assert.throws(() => civil.addMonths("9999-12-01", 1), RangeError);
  assert.throws(() => civil.addYears("0000-01-01", -1), RangeError);
  assert.throws(() => civil.addYears("2024-01-01", 0.5), RangeError);
});

test("derives month edges and ISO weekdays and week numbers", () => {
  assert.equal(civil.isLeapYear(1900), false);
  assert.equal(civil.isLeapYear(2000), true);
  assert.equal(civil.daysInMonth(0, 2), 29);
  assert.equal(civil.daysInMonth(2100, 2), 28);
  assert.throws(() => civil.daysInMonth(2024, 13), RangeError);
  assert.equal(civil.startOfMonth("2024-02-29"), "2024-02-01");
  assert.equal(civil.endOfMonth("9999-12"), "9999-12-31");
  assert.equal(civil.civilWeekday("2021-01-03"), 7);
  assert.equal(civil.isoWeekNumber("2021-01-03"), 53);
});

test("agrees with Temporal across year transitions and civil date boundaries", () => {
  const anchors = [
    "0000-01-01",
    "0000-02-29",
    "0001-01-01",
    "0099-12-31",
    "0100-01-01",
    "1900-02-28",
    "2000-02-29",
    "2011-12-30",
    "2020-12-31",
    "2021-01-03",
    "2024-01-31",
    "2026-03-08",
    "2026-03-29",
    "2026-10-25",
    "2026-11-01",
    "9999-12-31",
  ];
  for (const value of anchors) {
    const date = Temporal.PlainDate.from(value);
    assert.equal(civil.civilWeekday(value), date.dayOfWeek, value);
    assert.equal(civil.isoWeekNumber(value), date.weekOfYear, value);
    assert.equal(civil.daysInMonth(date.year, date.month), date.daysInMonth, value);
    assert.equal(civil.isLeapYear(date.year), date.inLeapYear, value);
    for (const [unit, add] of [
      ["days", civil.addDays],
      ["months", civil.addMonths],
      ["years", civil.addYears],
    ]) {
      for (const amount of [-13, -1, 0, 1, 13]) {
        const expected = date.add({ [unit]: amount });
        if (expected.year < 0 || expected.year > 9999) {
          assert.throws(() => add(value, amount), RangeError);
          continue;
        }
        assert.equal(add(value, amount), expected.toString(), `${value} ${amount} ${unit}`);
        assert.equal(civil.daysBetween(value, expected.toString()), date.until(expected).days);
      }
    }
  }
});

test("ISO weekdays and week numbers agree with Temporal over a Gregorian cycle", () => {
  for (let date = Temporal.PlainDate.from("2000-01-01"); date.year < 2400; date = date.add({ days: 1 })) {
    const value = date.toString();
    assert.equal(civil.civilWeekday(value), date.dayOfWeek, value);
    assert.equal(civil.isoWeekNumber(value), date.weekOfYear, value);
  }
});

/**
 * Day offsets for civil calendar projections.
 * Callers normalize all weekdays, including firstDay and the entries in
 * hiddenDays, to integers from 1 (Monday) to 7 (Sunday) before calling.
 *
 * @module
 */
/**
 * Offset in civil days from a weekday back to its week start.
 * @param {number} weekday ISO weekday (Monday = 1, Sunday = 7)
 * @param {number} firstDay ISO weekday
 */
export function weekStartOffset(weekday, firstDay) {
  return 0 - ((weekday - firstDay + 7) % 7);
}

/**
 * Full weeks covering a month, as offsets from the first of that month.
 * @param {number} weekday ISO weekday of the first of the month
 * @param {number} daysInMonth
 * @param {number} firstDay ISO weekday
 * @param {number} [minimumWeeks] Non-negative integer minimum row count
 * @throws {RangeError} If minimumWeeks is negative or not an integer
 */
export function getMonthWeekOffsets(weekday, daysInMonth, firstDay, minimumWeeks = 0) {
  if (!Number.isInteger(minimumWeeks) || minimumWeeks < 0)
    throw new RangeError("Minimum weeks must be a non-negative integer");
  const start = weekStartOffset(weekday, firstDay);
  const count = Math.max(minimumWeeks, Math.ceil((daysInMonth - start) / 7));
  return Array.from({ length: count }, (_, row) =>
    Array.from({ length: 7 }, (_, day) => start + row * 7 + day),
  );
}

/**
 * Offsets of visible days from a starting weekday, in walking order.
 * @param {number} weekday ISO weekday at offset zero
 * @param {number} count
 * @param {ReadonlySet<number>} hiddenDays ISO weekdays
 * @param {1|-1} [direction]
 * @param {number} [calendarDayCount] Maximum number of civil days to inspect
 */
export function collectVisibleDayOffsets(
  weekday,
  count,
  hiddenDays,
  direction = 1,
  calendarDayCount = Infinity,
) {
  if (direction !== 1 && direction !== -1) throw new RangeError("Direction must be 1 or -1");
  if (!Number.isInteger(count) || count < 0) throw new RangeError("Count must be a non-negative integer");
  if (hiddenDays.size >= 7) throw new RangeError("At least one weekday must be visible");
  /** @type {number[]} */
  const offsets = [];
  let day = weekday;
  for (let offset = 0; Math.abs(offset) < calendarDayCount && offsets.length < count; offset += direction) {
    if (!hiddenDays.has(day)) offsets.push(offset);
    day = ((day + direction + 6) % 7) + 1;
  }
  return offsets;
}

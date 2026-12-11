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
export declare function weekStartOffset(weekday: number, firstDay: number): number;
/**
 * Full weeks covering a month, as offsets from the first of that month.
 * @param {number} weekday ISO weekday of the first of the month
 * @param {number} daysInMonth
 * @param {number} firstDay ISO weekday
 * @param {number} [minimumWeeks] Non-negative integer minimum row count
 * @throws {RangeError} If minimumWeeks is negative or not an integer
 */
export declare function getMonthWeekOffsets(weekday: number, daysInMonth: number, firstDay: number, minimumWeeks?: number): number[][];
/**
 * Offsets of visible days from a starting weekday, in walking order.
 * @param {number} weekday ISO weekday at offset zero
 * @param {number} count
 * @param {ReadonlySet<number>} hiddenDays ISO weekdays
 * @param {1|-1} [direction]
 * @param {number} [calendarDayCount] Maximum number of civil days to inspect
 */
export declare function collectVisibleDayOffsets(weekday: number, count: number, hiddenDays: ReadonlySet<number>, direction?: 1 | -1, calendarDayCount?: number): number[];

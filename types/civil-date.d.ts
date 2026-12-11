/**
 * Parse a canonical Gregorian date in years 0000..9999.
 * @param {unknown} value
 * @returns {{year: number, month: number, day: number} | null}
 */
export declare function parseCivilDate(value: unknown): {
    year: number;
    month: number;
    day: number;
} | null;
/** Format validated civil fields as YYYY-MM-DD. @param {number} year @param {number} month @param {number} day */
export declare function toISODate(year: number, month: number, day: number): string;
/** Return YYYY-MM from a canonical month or date. @param {string} value */
export declare function monthKey(value: string): string;
/** Compare canonical dates. @param {string} a @param {string} b @returns {-1|0|1} */
export declare function compareDates(a: string, b: string): -1 | 0 | 1;
/** Signed civil day difference (b - a). @param {string} a @param {string} b */
export declare function daysBetween(a: string, b: string): number;
/** Add signed civil days. @param {string} value @param {number} amount */
export declare function addDays(value: string, amount: number): string;
/** Add signed months, constraining the day in the target month. @param {string} value @param {number} amount */
export declare function addMonths(value: string, amount: number): string;
/** Add signed years, constraining the day in the target month. @param {string} value @param {number} amount */
export declare function addYears(value: string, amount: number): string;
/** Shift a canonical month or date by signed months and return YYYY-MM. @param {string} value @param {number} amount */
export declare function shiftMonth(value: string, amount: number): string;
/** Test a year in the Gregorian civil domain. @param {number} year */
export declare function isLeapYear(year: number): boolean;
/** @param {number} year @param {number} month @returns {28|29|30|31} */
export declare function daysInMonth(year: number, month: number): 28 | 29 | 30 | 31;
/** First date of a canonical month or date's month. @param {string} value */
export declare function startOfMonth(value: string): string;
/** Last date of a canonical month or date's month. @param {string} value */
export declare function endOfMonth(value: string): string;
/** ISO weekday, Monday = 1 and Sunday = 7. @param {string} value */
export declare function civilWeekday(value: string): number;
/** ISO 8601 week number. @param {string} value */
export declare function isoWeekNumber(value: string): number;

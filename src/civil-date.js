const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/** @param {number} year @param {number} month @param {number} day */
function utcDate(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

/** @param {Date} date */
function dateValue(date) {
  const year = date.getUTCFullYear();
  if (!(year >= 0 && year <= 9999)) throw new RangeError("Civil date must be in years 0000..9999");
  return date.toISOString().slice(0, 10);
}

/** @param {unknown} value */
function parse(value) {
  if (typeof value !== "string" || value.length !== 10 || !DATE.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || dateValue(date) !== value) return null;
  return date;
}

/** @param {string} value */
function requireDate(value) {
  const date = parse(value);
  if (!date) throw new RangeError(`Invalid civil date: ${value}`);
  return date;
}

/** @param {number} year */
function validateYear(year) {
  if (!Number.isInteger(year) || year < 0 || year > 9999)
    throw new RangeError("Civil year must be an integer in 0..9999");
}

/** @param {number} amount */
function validateAmount(amount) {
  if (!Number.isInteger(amount)) throw new RangeError("Civil date amount must be an integer");
}

/** @param {string} value */
function requireMonthOrDate(value) {
  return requireDate(
    typeof value === "string" && value.length === 7 && MONTH.test(value) ? `${value}-01` : value,
  );
}

/** @param {number} year @param {number} month */
function lastDayOfMonth(year, month) {
  return utcDate(year, month + 1, 0);
}

/** @param {Date} date */
function isoWeekday(date) {
  return date.getUTCDay() || 7;
}

/**
 * Parse a canonical Gregorian date in years 0000..9999.
 * @param {unknown} value
 * @returns {{year: number, month: number, day: number} | null}
 */
export function parseCivilDate(value) {
  const date = parse(value);
  return date && { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** Format validated civil fields as YYYY-MM-DD. @param {number} year @param {number} month @param {number} day */
export function toISODate(year, month, day) {
  const lastDay = daysInMonth(year, month);
  if (!Number.isInteger(day) || day < 1 || day > lastDay)
    throw new RangeError("Civil day must be valid in its month");
  return dateValue(utcDate(year, month, day));
}

/** Return YYYY-MM from a canonical month or date. @param {string} value */
export function monthKey(value) {
  return dateValue(requireMonthOrDate(value)).slice(0, 7);
}

/** Compare canonical dates. @param {string} a @param {string} b @returns {-1|0|1} */
export function compareDates(a, b) {
  const difference = daysBetween(b, a);
  return difference < 0 ? -1 : difference > 0 ? 1 : 0;
}

/** Signed civil day difference (b - a). @param {string} a @param {string} b */
export function daysBetween(a, b) {
  return (requireDate(b).getTime() - requireDate(a).getTime()) / MS_PER_DAY;
}

/** Add signed civil days. @param {string} value @param {number} amount */
export function addDays(value, amount) {
  validateAmount(amount);
  const date = requireDate(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return dateValue(date);
}

/** Add signed months, constraining the day in the target month. @param {string} value @param {number} amount */
export function addMonths(value, amount) {
  validateAmount(amount);
  const date = requireDate(value);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + amount, 1);
  const lastDay = lastDayOfMonth(date.getUTCFullYear(), date.getUTCMonth() + 1).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return dateValue(date);
}

/** Add signed years, constraining the day in the target month. @param {string} value @param {number} amount */
export function addYears(value, amount) {
  validateAmount(amount);
  return addMonths(value, amount * 12);
}

/** Shift a canonical month or date by signed months and return YYYY-MM. @param {string} value @param {number} amount */
export function shiftMonth(value, amount) {
  return addMonths(startOfMonth(value), amount).slice(0, 7);
}

/** Test a year in the Gregorian civil domain. @param {number} year */
export function isLeapYear(year) {
  return daysInMonth(year, 2) === 29;
}

/** @param {number} year @param {number} month @returns {28|29|30|31} */
export function daysInMonth(year, month) {
  validateYear(year);
  if (!Number.isInteger(month) || month < 1 || month > 12)
    throw new RangeError("Civil month must be an integer in 1..12");
  return /** @type {28|29|30|31} */ (lastDayOfMonth(year, month).getUTCDate());
}

/** First date of a canonical month or date's month. @param {string} value */
export function startOfMonth(value) {
  return `${monthKey(value)}-01`;
}

/** Last date of a canonical month or date's month. @param {string} value */
export function endOfMonth(value) {
  const date = requireMonthOrDate(value);
  return dateValue(lastDayOfMonth(date.getUTCFullYear(), date.getUTCMonth() + 1));
}

/** ISO weekday, Monday = 1 and Sunday = 7. @param {string} value */
export function civilWeekday(value) {
  return isoWeekday(requireDate(value));
}

/** ISO 8601 week number. @param {string} value */
export function isoWeekNumber(value) {
  const thursday = requireDate(value);
  thursday.setUTCDate(thursday.getUTCDate() + 4 - isoWeekday(thursday));
  const yearStart = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / (7 * MS_PER_DAY)) + 1;
}

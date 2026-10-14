/**
 * Convert words separated by any run of non-letter/non-number characters to
 * lower camel case. Unicode letters and combining marks are kept
 * (`café-bar` → `caféBar`), including decomposed input (`e` + U+0301).
 *
 * The input is lowercased first (which can itself produce combining marks,
 * e.g. `İ` → `i` + U+0307) and then NFC-normalized, so both precomposed and
 * decomposed text keep their accents instead of losing them.
 *
 * A trailing separator with no following letter is preserved.
 *
 * @example
 * camelize("foo-bar"); // "fooBar"
 * camelize("foo_bar"); // "fooBar"
 * camelize("foo.bar"); // "fooBar"
 * camelize("URL value"); // "urlValue"
 * camelize("hello-"); // "hello-"
 * camelize("café-bar"); // "caféBar"
 *
 * @param {string} value
 * @returns {string}
 */
export declare function camelize(value: string): string;
/**
 * Convert `-` followed by a lowercase letter or digit to camel case.
 * Uppercase after a dash, `_`, or `.` are left untouched.
 *
 * @example
 * dashToCamel("foo-bar"); // "fooBar"
 * dashToCamel("foo-BAR"); // "foo-BAR"
 * dashToCamel("foo_bar"); // "foo_bar"
 *
 * @param {string} value
 * @returns {string}
 */
export declare function dashToCamel(value: string): string;
/**
 * Convert camel case to dash case.
 * A `-` is inserted before each uppercase letter preceded by a lowercase letter or
 * digit, then the whole string is lowercased. Leading acronyms are not split.
 *
 * @example
 * camelToDash("fooBar"); // "foo-bar"
 * camelToDash("fooBAR"); // "foo-bar"
 * camelToDash("URLValue"); // "urlvalue"
 *
 * @param {string} value
 * @returns {string}
 */
export declare function camelToDash(value: string): string;
/**
 * Replace {key} placeholders with values from a flat object.
 * Unknown placeholders are preserved by default.
 *
 * @param {string} template
 * @param {Record<string, unknown>} values
 * @param {{ missing?: "keep" | "empty" }} [options]
 * @returns {string}
 */
export declare function interpolate(template: string, values: Record<string, unknown>, options?: {
    missing?: "keep" | "empty";
}): string;
/**
 * Remove combining diacritic marks while keeping the rest of the string.
 * Only combining marks (`\p{M}`) that are diacritics are removed, so
 * standalone ASCII characters such as `^`, `` ` `` and `·` are preserved.
 * The result is recomposed to NFC so precomposed text (e.g. hangul) keeps
 * its original code-unit length.
 *
 * Note: characters like `ł`, `ß` and `ø` have no decomposition and are kept
 * as-is by design.
 *
 * @param {string} value
 * @returns {string}
 */
export declare function stripDiacritics(value: string): string;
/**
 * @param {string} value
 * @returns {string}
 */
export declare function slugify(value: string): string;
